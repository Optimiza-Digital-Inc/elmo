import type { DbConnection } from "@workspace/lib/db/db-connection";
import { promptRuns, runExtractions } from "@workspace/lib/db/schema";
import { extractFollowUpTopic } from "@workspace/lib/follow-up-topics";
import { sql } from "drizzle-orm";

type Position = {
	created_at: string;
	id: string;
};

type StoredAnswer = Position & {
	text_content: string;
};

const DAY_MS = 86_400_000;
const BATCH_SIZE = 250;

export async function backfillFollowUpTopics(
	conn: DbConnection,
	startedAt: Date,
	position: Position | null,
	onStep: (position: Position, changed: number) => Promise<void>,
): Promise<number> {
	const from = new Date(startedAt.getTime() - 30 * DAY_MS).toISOString();
	const to = startedAt.toISOString();
	let total = 0;

	for (;;) {
		const after = position
			? sql`AND (r.created_at, r.id) > (${position.created_at}::timestamptz, ${position.id}::uuid)`
			: sql``;
		const { rows } = await conn.execute<StoredAnswer>(sql`
			SELECT r.created_at::text AS created_at, r.id, e.text_content
			FROM ${promptRuns} AS r
			JOIN ${runExtractions} AS e ON e.run_id = r.id
			WHERE r.created_at >= ${from}::timestamptz AND r.created_at < ${to}::timestamptz
				AND e.text_content IS NOT NULL AND e.follow_up_key IS NULL
				${after}
			ORDER BY r.created_at, r.id
			LIMIT ${BATCH_SIZE}
		`);
		if (rows.length === 0) return total;

		const topics = rows.flatMap((row) => {
			const topic = extractFollowUpTopic(row.text_content);
			return topic
				? [sql`(${row.id}::uuid, ${row.text_content}::text, ${topic.excerpt}::text, ${topic.key}::text)`]
				: [];
		});
		let changed = 0;
		if (topics.length > 0) {
			const result = await conn.execute(sql`
				UPDATE ${runExtractions} AS e
				SET follow_up_excerpt = v.excerpt, follow_up_key = v.key
				FROM (VALUES ${sql.join(topics, sql`, `)}) AS v(run_id, answer, excerpt, key)
				WHERE e.run_id = v.run_id AND e.follow_up_key IS NULL AND e.text_content = v.answer
			`);
			changed = result.rowCount ?? 0;
		}

		const { created_at, id } = rows[rows.length - 1];
		position = { created_at, id };
		await onStep(position, changed);
		total += changed;
	}
}
