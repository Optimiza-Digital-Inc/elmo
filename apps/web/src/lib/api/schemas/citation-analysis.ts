import { z } from "zod";

const count = z.int().nonnegative();
const counts = z.record(z.string(), count);
const timeSeries = z.array(z.object({ date: z.iso.date(), shares: counts }));
const domain = z.object({ domain: z.string(), category: z.string() });
const page = domain.extend({ url: z.string() });

export const citationAnalysisSchema = z.object({
	totals: z.object({ citations: count, uniqueDomains: count, uniqueUrls: count }),
	tags: z.array(z.string()),
	categoryCounts: counts,
	pageTypeDistribution: z.array(z.object({ pageType: z.string(), count })),
	citationTimeSeries: timeSeries,
	pageTypeTimeSeries: timeSeries,
	whatsChanged: z.object({
		newDomains: z.array(domain.extend({ count })),
		droppedDomains: z.array(domain.extend({ previousCount: count })),
		newUrls: z.array(page.extend({ count, promptCount: count })),
		droppedUrls: z.array(page.extend({ currentCount: count, previousCount: count })),
	}),
	competitorOnlyPrompts: z.array(
		z.object({ id: z.uuid(), value: z.string(), competitorCitationCount: count, uniqueCompetitors: count }),
	),
	channels: z.object({
		totalCitations: count,
		subjects: z.array(
			z.object({
				id: z.string(),
				name: z.string(),
				kind: z.enum(["brand", "competitor"]),
				domain: z.string().optional(),
			}),
		),
		overall: counts,
		channels: z.array(z.object({ key: z.string(), label: z.string(), citations: count, bySubject: counts })),
	}),
	google: z.object({
		shopping: z.object({
			totalCitations: count,
			brandCount: count,
			competitorCount: count,
			productCounts: z.object({ all: count, brand: count, competitor: count }),
			products: z.array(
				z.object({
					name: z.string(),
					count,
					attribution: z.enum(["brand", "competitor", "other"]),
					competitorName: z.string().optional(),
					promptCount: count,
				}),
			),
		}),
		search: z.object({
			totalCitations: count,
			queryCount: count,
			queries: z.array(z.object({ query: z.string(), count, promptCount: count })),
		}),
	}),
	subreddits: z.array(
		z.object({
			name: z.string(),
			count,
			newPages: count,
			totalPages: count,
			allNew: z.boolean(),
			hasDropped: z.boolean(),
			urls: z.array(z.object({ url: z.string(), title: z.string().optional(), count, isNew: z.boolean().optional() })),
		}),
	),
});

export const citationFlowSchema = z.object({
	domain: z.string(),
	totalCitations: count,
	pageCount: count,
	sectionCount: count,
	showSections: z.boolean(),
	engines: z.array(z.object({ model: z.string(), count })),
	nodes: z.array(
		z.object({
			id: z.string(),
			kind: z.enum(["engine", "section", "page", "more"]),
			name: z.string(),
			value: count,
			model: z.string().optional(),
			url: z.string().optional(),
			title: z.string().optional(),
			hiddenCount: count.optional(),
			byModel: counts,
		}),
	),
	links: z.array(z.object({ source: count, target: count, value: count, model: z.string() })),
});

export const citationAnalysisResponse = z.union([
	z.object({ brandId: z.string(), analysis: citationAnalysisSchema }),
	z.object({ brandId: z.string(), flow: citationFlowSchema }),
]);
