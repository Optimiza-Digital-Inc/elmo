import { createServerFn } from "@tanstack/react-start";
import { promptRuns, prompts, runExtractions } from "@workspace/lib/db/schema";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { isoInstant, queryPg, scopeFilter } from "@/lib/analytics-sql";
import { requireBrandSession } from "@/lib/auth/helpers";
import { lookbackSchema } from "@/lib/lookback";
import { resolveBrandWindow } from "@/server/brand-window";

const PAGE_SIZE = 15;
const SOURCE_PAGE_SIZE = 5;
const scopeSchema = z.object({
	brandId: z.string(),
	lookback: lookbackSchema,
	timezone: z.string(),
	promptIds: z.array(z.uuid()).optional(),
	engine: z.string().max(100).optional(),
});
const pageSchema = z.number().int().min(0).max(1_000_000);

type TopicScope = z.infer<typeof scopeSchema>;

const matches = sql`
	FROM ${promptRuns} AS r
	JOIN ${runExtractions} AS e ON e.run_id = r.id AND e.follow_up_key IS NOT NULL
	JOIN ${prompts} AS p ON p.id = r.prompt_id AND p.brand_id = r.brand_id AND NOT p.sentiment_only
`;

async function filteredMatches(data: TopicScope) {
	await requireBrandSession(data.brandId);
	const {
		fromDateStr: from,
		toDateStr: to,
		timezone,
	} = await resolveBrandWindow(data.brandId, data.lookback, data.timezone);
	return sql`${matches}
		WHERE ${scopeFilter({ brandId: data.brandId, from, to, timezone, promptIds: data.promptIds }, { time: "created_at", alias: "r" })}
		${data.engine ? sql`AND r.model = ${data.engine}` : sql``}`;
}

interface FollowUpTopic {
	key: string;
	excerpt: string;
	count: number;
	engines: string[];
	last_seen: string;
	latest_run_id: string;
	total: number;
}

export const listFollowUpTopicsFn = createServerFn({ method: "GET" })
	.validator(scopeSchema.extend({ page: pageSchema }))
	.handler(async ({ data }) => {
		const matching = await filteredMatches(data);
		const topics = await queryPg<FollowUpTopic>(sql`
			WITH grouped AS (
				SELECT e.follow_up_key AS key,
					(array_agg(e.follow_up_excerpt ORDER BY r.created_at DESC, r.id DESC))[1] AS excerpt,
					(array_agg(r.id ORDER BY r.created_at DESC, r.id DESC))[1] AS latest_run_id,
					count(*)::int AS count,
					array_agg(DISTINCT r.model ORDER BY r.model) AS engines,
					max(r.created_at) AS last_seen
				${matching}
				GROUP BY e.follow_up_key
			)
			SELECT key, excerpt, latest_run_id, count, engines, ${isoInstant(sql`last_seen`)} AS last_seen,
				count(*) OVER ()::int AS total
			FROM grouped
			ORDER BY count DESC, grouped.last_seen DESC, key
			LIMIT ${PAGE_SIZE} OFFSET ${data.page * PAGE_SIZE}
		`);
		return { topics, total: topics[0]?.total ?? 0, pageSize: PAGE_SIZE };
	});

interface FollowUpSource {
	id: string;
	engine: string;
	prompt: string;
	created_at: string;
	total: number;
}

export const listFollowUpSourcesFn = createServerFn({ method: "GET" })
	.validator(scopeSchema.extend({ topicKey: z.string().regex(/^[a-f0-9]{64}$/), page: pageSchema }))
	.handler(async ({ data }) => {
		const matching = await filteredMatches(data);
		const sources = await queryPg<FollowUpSource>(sql`
			SELECT r.id, r.model AS engine, p.value AS prompt, ${isoInstant(sql`r.created_at`)} AS created_at,
				count(*) OVER ()::int AS total
			${matching} AND e.follow_up_key = ${data.topicKey}
			ORDER BY r.created_at DESC, r.id DESC
			LIMIT ${SOURCE_PAGE_SIZE} OFFSET ${data.page * SOURCE_PAGE_SIZE}
		`);
		return { sources, total: sources[0]?.total ?? 0, pageSize: SOURCE_PAGE_SIZE };
	});

export const getFollowUpTopicFiltersFn = createServerFn({ method: "GET" })
	.validator(z.object({ brandId: z.string() }))
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		const rows = await queryPg<{ id: string; value: string; engine: string }>(sql`
			SELECT DISTINCT p.id, p.value, r.model AS engine
			${matches} WHERE r.brand_id = ${data.brandId}
		`);
		return {
			prompts: Array.from(new Map(rows.map(({ id, value }) => [id, { id, value }])).values()),
			engines: Array.from(new Set(rows.map(({ engine }) => engine))),
		};
	});
