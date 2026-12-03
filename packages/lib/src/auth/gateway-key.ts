import { createHmac } from "node:crypto";
import { defaultKeyHasher } from "@better-auth/api-key";
import { API_KEY_PREFIX, API_KEY_RATE_LIMIT_PER_MINUTE } from "@workspace/config/constants";
import type { DbConnection } from "../db/db-connection";
import { apikey } from "../db/schema";
import { getKeyring } from "../secrets/crypto";

export async function issueGatewayBrandKey(
	tx: DbConnection,
	input: { organizationId: string; brandId: string; permissions: Record<string, string[]> },
): Promise<string> {
	const keyring = getKeyring();
	if (!keyring) throw new Error("The gateway requires an ELMO encryption key.");

	const derive = (secret: Uint8Array) =>
		API_KEY_PREFIX + createHmac("sha256", secret).update(`gateway-brand-api-key\0${input.brandId}`).digest("base64url");
	const key = derive(keyring.primary);
	const hash = await defaultKeyHasher(key);
	const id = `gateway-key-${input.brandId}`;
	const now = new Date();
	const [inserted] = await tx
		.insert(apikey)
		.values({
			id,
			name: "Gateway tracking key",
			start: key.slice(0, API_KEY_PREFIX.length + 4),
			referenceId: input.organizationId,
			prefix: API_KEY_PREFIX,
			key: hash,
			permissions: JSON.stringify(input.permissions),
			metadata: JSON.stringify({ brandIds: [input.brandId] }),
			rateLimitMax: API_KEY_RATE_LIMIT_PER_MINUTE,
			createdAt: now,
			updatedAt: now,
		})
		.onConflictDoNothing({ target: apikey.id })
		.returning({ id: apikey.id });
	if (inserted) return key;

	const existing = await tx.query.apikey.findFirst({ where: (row, { eq }) => eq(row.id, id) });
	if (!existing?.enabled || existing.referenceId !== input.organizationId) {
		throw new Error("The gateway key is unavailable.");
	}
	// The same key can be returned after a lost response, including during encryption-key rotation.
	for (const secret of keyring.byId.values()) {
		const candidate = derive(secret);
		if ((await defaultKeyHasher(candidate)) === existing.key) return candidate;
	}
	throw new Error("The gateway key cannot be recovered.");
}
