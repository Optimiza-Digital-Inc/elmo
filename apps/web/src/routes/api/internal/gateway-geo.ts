import { randomUUID } from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";
import { issueGatewayBrandKey } from "@workspace/lib/auth/gateway-key";
import { db } from "@workspace/lib/db/db";
import { ensureOrganization } from "@workspace/lib/db/provisioning";
import { brands, member, organization, user } from "@workspace/lib/db/schema";
import { assertCanCreateBrand, withQuotaLock } from "@workspace/lib/entitlements";
import { cleanOnboardingUrl } from "@workspace/lib/onboarding";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { enqueueBrandResearch, getBrandResearchStatus } from "@/lib/analyze-brand-job";
import { ApiError, createApiHandler, withMethodGuard } from "@/lib/api/handler";
import { scopesToPermissions } from "@/lib/api/scopes";
import { createBrand, saveWizardOnboarding } from "@/server/onboarding-core";

const gatewayId = z.string().regex(/^gateway-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/);
const brandScope = z.object({ organizationId: gatewayId, brandId: gatewayId });
const sourceUrl = z
	.string()
	.max(2048)
	.refine((value) => cleanOnboardingUrl(value) === value);
const prompt = z.object({ prompt: z.string().trim().min(1).max(500), tags: z.array(z.string().max(64)).max(12) });
const operations = z.discriminatedUnion("operation", [
	brandScope.extend({
		operation: z.literal("provision"),
		userId: gatewayId,
		organizationName: z.string().trim().min(1).max(255),
		brandName: z.string().trim().min(1).max(255),
		website: sourceUrl.nullable(),
		profileUrl: sourceUrl.nullable(),
	}),
	brandScope.extend({
		operation: z.literal("analyze"),
		jobId: z.uuid(),
		url: sourceUrl,
		source: z.enum(["website", "profile"]),
		location: z.object({ country: z.string().max(200), city: z.string().max(200), serviceArea: z.string().max(200) }),
	}),
	brandScope.extend({ operation: z.literal("activate"), prompts: z.array(prompt).min(1).max(30) }),
]);

type Scope = z.infer<typeof brandScope>;
type Provision = Extract<z.infer<typeof operations>, { operation: "provision" }>;

function brandMissing() {
	return new ApiError(404, "Not Found", "The gateway brand is unavailable.");
}

async function provision(input: Provision) {
	const { organizationId, brandId, userId } = input;
	const apiKey = await withQuotaLock(organizationId, async (tx, afterCommit) => {
		await tx
			.insert(user)
			.values({ id: userId, name: "Gateway user", email: `${userId}@gateway.invalid`, banned: true })
			.onConflictDoNothing({ target: user.id });
		const existingOrg = await tx.query.organization.findFirst({ where: eq(organization.id, organizationId) });
		if (!existingOrg) {
			await ensureOrganization({ id: organizationId, name: input.organizationName }, tx);
			await tx.insert(member).values({
				id: randomUUID(),
				organizationId,
				userId,
				role: "owner",
				createdAt: new Date(),
			});
		}

		const existingBrand = await tx.query.brands.findFirst({ where: eq(brands.id, brandId) });
		if (existingBrand && existingBrand.organizationId !== organizationId) throw brandMissing();
		if (!existingBrand) {
			await assertCanCreateBrand(organizationId, tx);
			await createBrand({
				id: brandId,
				organizationId,
				name: input.brandName,
				website: input.website,
				profileLinks: input.profileUrl ? [input.profileUrl] : [],
				draft: true,
				conn: tx,
				afterCommit,
			});
		}

		return issueGatewayBrandKey(tx, { organizationId, brandId, permissions: scopesToPermissions(["read", "write"]) });
	});
	return Response.json({ organizationId, brandId, userId, apiKey }, { headers: { "Cache-Control": "no-store" } });
}

async function requireGatewayBrand({ organizationId, brandId }: Scope) {
	const brand = await db.query.brands.findFirst({
		where: and(eq(brands.id, brandId), eq(brands.organizationId, organizationId)),
	});
	if (!brand) throw brandMissing();
	return brand;
}

export const Route = createFileRoute("/api/internal/gateway-geo")({
	server: {
		handlers: withMethodGuard({
			GET: createApiHandler({
				adminOnly: true,
				query: brandScope.extend({ jobId: z.uuid() }),
				handle: async ({ query }) => {
					await requireGatewayBrand(query);
					const result = await getBrandResearchStatus({ ...query, stage: "analysis" });
					if (result.status !== "done" || result.stage !== "analysis") return { status: result.status };
					return { status: "done", prompts: result.suggestion.suggestedPrompts };
				},
			}),
			POST: createApiHandler({
				adminOnly: true,
				body: operations,
				handle: async ({ body }) => {
					if (body.operation === "provision") return provision(body);
					const brand = await requireGatewayBrand(body);
					if (body.operation === "analyze") {
						if (brand.onboarded) throw new ApiError(409, "Conflict", "The brand has already been activated.");
						const jobId = await enqueueBrandResearch({
							stage: "analysis",
							requestId: body.jobId,
							brandId: brand.id,
							brandName: brand.name,
							website: body.url,
							source: body.source,
							fetchWebsiteExcerpt: false,
							location: body.location,
							maxPrompts: 30,
							maxCompetitors: 0,
						});
						return { jobId };
					}

					await saveWizardOnboarding(
						{
							brandId: brand.id,
							prompts: body.prompts.map(({ prompt: value, tags }) => ({ value, tags, enabled: true })),
						},
						true,
					);
					return { status: "active" };
				},
			}),
		}),
	},
});
