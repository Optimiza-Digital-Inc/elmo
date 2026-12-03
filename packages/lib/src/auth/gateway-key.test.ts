import { defaultKeyHasher } from "@better-auth/api-key";
import { afterEach, expect, it, vi } from "vitest";
import type { DbConnection } from "../db/db-connection";
import type { apikey } from "../db/schema";
import { issueGatewayBrandKey } from "./gateway-key";

type KeyRow = typeof apikey.$inferInsert;

function fixture() {
	const rows = new Map<string, KeyRow>();
	const tx = {
		insert: () => ({
			values: (row: KeyRow) => ({
				onConflictDoNothing: () => ({
					returning: async () => {
						if (rows.has(row.id)) return [];
						rows.set(row.id, { ...row, enabled: true });
						return [{ id: row.id }];
					},
				}),
			}),
		}),
		query: { apikey: { findFirst: async () => [...rows.values()][0] } },
	} as unknown as DbConnection;
	return { tx, rows };
}

afterEach(() => vi.unstubAllEnvs());

it("returns the original brand key on retry and stores only its verification hash", async () => {
	const originalSecret = Buffer.alloc(32, 1).toString("base64");
	vi.stubEnv("ELMO_ENCRYPTION_KEY", originalSecret);
	vi.stubEnv("ELMO_ENCRYPTION_KEY_OLD", "");
	const { tx, rows } = fixture();
	const input = { organizationId: "test-org", brandId: "test-brand", permissions: { data: ["read", "write"] } };

	const key = await issueGatewayBrandKey(tx, input);
	expect(key).toMatch(/^localeyes_/);
	expect([...rows.values()]).toEqual([
		expect.objectContaining({
			referenceId: "test-org",
			metadata: JSON.stringify({ brandIds: ["test-brand"] }),
			permissions: JSON.stringify(input.permissions),
			key: await defaultKeyHasher(key),
		}),
	]);
	expect([...rows.values()][0]?.key).not.toBe(key);

	vi.stubEnv("ELMO_ENCRYPTION_KEY", Buffer.alloc(32, 2).toString("base64"));
	vi.stubEnv("ELMO_ENCRYPTION_KEY_OLD", originalSecret);
	await expect(issueGatewayBrandKey(tx, input)).resolves.toBe(key);
	expect(rows.size).toBe(1);

	await expect(issueGatewayBrandKey(fixture().tx, { ...input, brandId: "different-brand" })).resolves.not.toBe(key);
});
