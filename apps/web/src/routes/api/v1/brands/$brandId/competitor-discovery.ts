import { createFileRoute } from "@tanstack/react-router";
import { dedupeAliases } from "@workspace/lib/citations/domain-categories";
import { competitors } from "@workspace/lib/db/schema";
import { assertCompetitorCap, withQuotaLock } from "@workspace/lib/entitlements";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { ApiError, createApiHandler, withMethodGuard } from "@/lib/api/handler";
import { competitorSchema } from "@/lib/api/schemas/competitors";
import { requireBrandInScope } from "@/lib/api/scope";
import { resolveBusinessNames } from "@/lib/business-identity";
import { readCompetitorDiscovery } from "@/lib/competitor-discovery-read";
import { queueCompetitorHistory, toCompetitorSummary } from "@/server/competitors-core";

const discoveryResponse = z.object({
	brandId: z.string(),
	prompts: z.array(z.object({ id: z.uuid(), value: z.string(), processed: z.int(), total: z.int() })),
	businesses: z.array(z.object({ name: z.string(), mentions: z.int(), position: z.number(), tracked: z.boolean() })),
});

export const Route = createFileRoute("/api/v1/brands/$brandId/competitor-discovery")({
	server: {
		handlers: withMethodGuard({
			GET: createApiHandler({
				query: z.object({ promptId: z.uuid().optional() }),
				response: discoveryResponse,
				scopes: ["read"],
				handle: async ({ auth, params, query }) => {
					const brand = await requireBrandInScope(auth, params.brandId);
					const { prompts, businesses } = await readCompetitorDiscovery(brand.id, query.promptId);
					if (query.promptId && !prompts.some(({ id }) => id === query.promptId)) {
						throw new ApiError(404, "Not Found", "Prompt not found for this brand.");
					}
					return {
						brandId: brand.id,
						prompts,
						businesses: businesses.map(({ name, mentions, position, tracked }) => ({
							name,
							mentions,
							position,
							tracked,
						})),
					};
				},
			}),
			POST: createApiHandler({
				body: z.object({ name: z.string().trim().min(1).max(500) }),
				response: competitorSchema,
				scopes: ["write"],
				handle: async ({ auth, params, body }) => {
					const brand = await requireBrandInScope(auth, params.brandId);
					const { businesses } = await readCompetitorDiscovery(brand.id);
					const candidate = businesses.find(({ name }) => name === body.name);
					if (!candidate) throw new ApiError(404, "Not Found", "Discovered business not found for this brand.");

					const competitor = await withQuotaLock(brand.organizationId, async (tx, afterCommit) => {
						const tracked = await tx.select().from(competitors).where(eq(competitors.brandId, brand.id));
						const [resolved] = resolveBusinessNames(
							[candidate.name],
							tracked.map((row) => ({ name: row.name, aliases: row.aliases, own: false })),
						);
						const existing = tracked.find(({ name }) => name === resolved.name);
						if (existing) return existing;

						await assertCompetitorCap(brand.id, 1, tx);
						const [inserted] = await tx
							.insert(competitors)
							.values({ brandId: brand.id, name: candidate.name, aliases: dedupeAliases(candidate.aliases) })
							.returning();
						afterCommit(() => queueCompetitorHistory(brand.id));
						return inserted;
					});
					return toCompetitorSummary(competitor);
				},
			}),
		}),
	},
});
