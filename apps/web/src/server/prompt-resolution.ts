/**
 * Server-only prompt resolution shared by the visibility and analysis server
 * functions.
 *
 * This lives in its own module — rather than being exported from a server-fn
 * file like `server/visibility.ts` — on purpose. A server fn file's `.handler`
 * bodies (and the imports only they use) get tree-shaken out of the client
 * bundle. But the moment a helper like this is *exported* from such a file and
 * imported elsewhere, the bundler must keep it, which dragged `db` → pg →
 * `Buffer` into the visibility page's client bundle ("Buffer is not defined").
 * Keeping it here, imported only inside server-fn handlers, stays strippable.
 */
import { db } from "@workspace/lib/db/db";
import { prompts } from "@workspace/lib/db/schema";
import { effectiveTags, matchesTagFilter } from "@workspace/lib/tag-utils";
import { and, eq } from "drizzle-orm";

export interface ResolvedPrompt {
	id: string;
	value: string;
	sentimentOnly: boolean;
	systemTags: string[];
	tags: string[];
}

/** Resolve prompt IDs server-side to keep large lists out of request URLs. */
export async function resolveFilteredPrompts(
	brandId: string,
	opts: { tags?: string; search?: string; includeSentimentOnly?: boolean },
): Promise<ResolvedPrompt[]> {
	const allPrompts = await db
		.select({
			id: prompts.id,
			value: prompts.value,
			sentimentOnly: prompts.sentimentOnly,
			systemTags: prompts.systemTags,
			tags: prompts.tags,
		})
		.from(prompts)
		.where(
			and(
				eq(prompts.brandId, brandId),
				eq(prompts.enabled, true),
				opts.includeSentimentOnly ? undefined : eq(prompts.sentimentOnly, false),
			),
		);

	const tagFilter = parseTagFilter(opts.tags);
	const search = opts.search?.toLowerCase();

	return allPrompts
		.filter((p) => matchesTagFilter(effectiveTags(p), tagFilter) && (!search || p.value.toLowerCase().includes(search)))
		.map((p) => ({
			id: p.id,
			value: p.value,
			sentimentOnly: p.sentimentOnly,
			systemTags: p.systemTags || [],
			tags: p.tags || [],
		}));
}

export function parseTagFilter(tags: string | undefined): string[] {
	return tags?.split(",").filter(Boolean) || [];
}
