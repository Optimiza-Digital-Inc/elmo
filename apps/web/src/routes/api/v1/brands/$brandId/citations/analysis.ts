import { createFileRoute } from "@tanstack/react-router";
import { cleanAndValidateDomain } from "@workspace/lib/citations/domain-categories";
import { z } from "zod";
import { resolveAnalyticsWindow } from "@/lib/api/analytics-range";
import { ApiError, createApiHandler, withMethodGuard } from "@/lib/api/handler";
import { analyticsQuery } from "@/lib/api/query";
import { citationAnalysisResponse } from "@/lib/api/schemas/citation-analysis";
import { requireBrandInScope } from "@/lib/api/scope";
import { readCitationAnalysis } from "@/server/citations";

const querySchema = analyticsQuery.extend({
	domain: z
		.string()
		.min(1)
		.max(253)
		.refine((value) => cleanAndValidateDomain(value) !== null)
		.optional(),
});

export const Route = createFileRoute("/api/v1/brands/$brandId/citations/analysis")({
	server: {
		handlers: withMethodGuard({
			GET: createApiHandler({
				response: citationAnalysisResponse,
				query: querySchema,
				scopes: ["read"],
				handle: async ({ auth, params, query }) => {
					const brand = await requireBrandInScope(auth, params.brandId);
					const window = resolveAnalyticsWindow(query.start, query.end);
					if (Date.parse(window.to) - Date.parse(window.from) > 90 * 86_400_000) {
						throw new ApiError(400, "Validation Error", "Citation analysis supports windows of up to 90 days");
					}
					return readCitationAnalysis(brand.id, window, query);
				},
			}),
		}),
	},
});
