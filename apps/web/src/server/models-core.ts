/** The whole catalogue is listed, not just what the operator wired up, so a
 * client can tell "we don't run this" from "this isn't a model". */
import { parseModelFilter } from "@workspace/config/model-filter";
import { getModelMeta, KNOWN_MODELS } from "@workspace/config/models";
import { PREMIUM_MODELS } from "@workspace/config/plans";
import { parseScrapeTargets } from "@workspace/config/scrape-targets";
import { getDeployment } from "@workspace/deployment";
import { db } from "@workspace/lib/db/db";
import { brands } from "@workspace/lib/db/schema";
import { eq } from "drizzle-orm";
import type * as z from "zod";
import type { AnalyticsScope } from "@/lib/analytics-sql";
import type { modelSchema } from "@/lib/api/schemas/models";

export type ModelSummary = z.infer<typeof modelSchema>;

function configuredModels(): Set<string> {
	try {
		return new Set(parseScrapeTargets(process.env.SCRAPE_TARGETS).map((target) => target.model));
	} catch {
		return new Set();
	}
}

export function modelCatalogue(): ModelSummary[] {
	const configured = configuredModels();
	const premium = new Set(PREMIUM_MODELS);
	return Object.keys(KNOWN_MODELS).map((id) => ({
		id,
		label: getModelMeta(id).label,
		premiumCapable: premium.has(id),
		configured: configured.has(id),
	}));
}

export async function resolveDashboardModelScope(
	brandId: string,
	model: string | undefined,
): Promise<Pick<AnalyticsScope, "model" | "models">> {
	if (getDeployment().mode !== "local") return { model };

	const [brand] = await db.select({ enabledModels: brands.enabledModels }).from(brands).where(eq(brands.id, brandId));
	const models = [...configuredModels()].filter((id) => brand?.enabledModels?.includes(id) ?? true);
	const selected = model && parseModelFilter(model);
	return { model: selected && models.includes(selected.model) ? model : undefined, models };
}
