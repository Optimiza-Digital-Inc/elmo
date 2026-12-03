import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button, buttonVariants } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import { ArrowLeft } from "lucide-react";
import { useMemo, useState } from "react";
import { z } from "zod";
import { BrandPromptLink } from "@/components/brand-prompt-link";
import { ALL_MODELS_VALUE, FilterBar } from "@/components/filter-bar";
import { ListPagination } from "@/components/list-pagination";
import { FilterSection, PageHeader } from "@/components/page-header";
import { PromptsFilterDropdown } from "@/components/prompts-filter-dropdown";
import { ResponseCard, ResponseCardSkeletons } from "@/components/response-card";
import { SentimentFilterCard } from "@/components/sentiment-filter";
import { useBrandId } from "@/hooks/use-brand-id";
import { useBrand } from "@/hooks/use-brands";
import { useCrispChat } from "@/hooks/use-crisp-chat";
import { joinTags, splitTags, useListFilters } from "@/hooks/use-list-filters";
import { usePromptsSummary } from "@/hooks/use-prompts-summary";
import { useResponseSearch, useResponseSentimentCounts } from "@/hooks/use-responses";
import { useBrandParams } from "@/hooks/use-route-params";
import { type SentimentSearch, useSentimentSearch, validateSentimentSearch } from "@/hooks/use-sentiment-search";
import { useSiteIcons } from "@/hooks/use-site-icons";
import { pageHead } from "@/lib/route-head";
import { getRecordedResponseFn } from "@/server/responses";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/responses")({
	staticData: { crumb: "Responses" },
	// Comma-joined IDs, like `tags`, so a filtered view stays linkable.
	validateSearch: (search: Record<string, unknown>): ResponsesSearch => ({
		prompts: typeof search.prompts === "string" && search.prompts ? search.prompts : undefined,
		runId: z.uuid().safeParse(search.runId).data,
		...validateSentimentSearch(search),
	}),
	head: pageHead({ description: "Read and search every AI answer to your prompts." }),
	component: ResponsesRoute,
});

interface ResponsesSearch extends SentimentSearch {
	prompts?: string;
	runId?: string;
}

function ResponsesRoute() {
	const runId = Route.useSearch({ select: (search) => search.runId });
	return runId ? <RecordedResponse runId={runId} /> : <ResponsesPage />;
}

function RecordedResponse({ runId }: { runId: string }) {
	const brandId = useBrandId();
	const params = useBrandParams();
	const { data: brand } = useBrand(brandId);
	const { domainFor } = useSiteIcons(brandId);
	const { data, isPending, isError, refetch } = useQuery({
		queryKey: ["recorded-response", brandId, runId],
		queryFn: () => getRecordedResponseFn({ data: { brandId, runId } }),
	});
	return (
		<PageHeader title="Recorded Answer" subtitle="The answer returned by the AI engine for this prompt.">
			<div className="space-y-4 pb-8">
				<Link
					to="/app/org/$org/brand/$brand/follow-up-topics"
					params={params}
					className={buttonVariants({ variant: "ghost", size: "sm" })}
				>
					<ArrowLeft aria-hidden /> Follow-Up Topics
				</Link>
				{isPending ? (
					<ResponseCardSkeletons count={1} />
				) : isError ? (
					<div className="space-y-2 text-sm text-muted-foreground">
						<p>Couldn't load this recorded answer.</p>
						<Button variant="outline" size="sm" onClick={() => refetch()}>
							Try Again
						</Button>
					</div>
				) : !data ? (
					<EmptyState message="This recorded answer is unavailable." />
				) : (
					<>
						{data.followUp && (
							<div className="space-y-2 rounded-xl border bg-muted/40 p-4">
								<h2 className="text-sm font-medium">Follow-Up Topic</h2>
								<p dir="auto" className="whitespace-pre-line break-words text-start">
									{data.followUp}
								</p>
							</div>
						)}
						<ResponseCard
							run={data}
							text={data.textContent}
							prompt={
								<BrandPromptLink
									promptId={data.promptId}
									search={{ tab: "responses" }}
									className="font-medium hover:underline"
								>
									<bdi>{data.promptValue}</bdi>
								</BrandPromptLink>
							}
							brandName={brand?.name}
							domainFor={domainFor}
							expanded
						/>
					</>
				)}
			</div>
		</PageHeader>
	);
}

function ResponsesPage() {
	const brandId = useBrandId();
	const { model, lookback, tags, search: query } = useListFilters();

	const { data: brand } = useBrand(brandId);
	const { launcher } = useCrispChat();
	const { domainFor } = useSiteIcons(brandId);
	const trackedTargets = brand?.trackedTargets ?? [];
	const modelParam = model === ALL_MODELS_VALUE ? undefined : model;

	const { data: promptsSummary } = usePromptsSummary(brandId, { lookback, model: modelParam });
	const availableTags = promptsSummary?.availableTags ?? [];

	const promptsParam = Route.useSearch({ select: (s) => s.prompts });
	const promptIds = useMemo(() => splitTags(promptsParam), [promptsParam]);
	const navigate = Route.useNavigate();
	const setPromptIds = (next: string[]) =>
		navigate({
			search: (prev) => ({ ...prev, prompts: joinTags(next) }),
			replace: true,
			resetScroll: false,
		});

	const { sentiment, sort, setSentiment, setSort } = useSentimentSearch();

	// A new search starts from its first page.
	const filterKey = JSON.stringify([query, lookback, modelParam, tags, promptIds, sentiment, sort]);
	const [paging, setPaging] = useState({ filterKey, page: 0 });
	const page = paging.filterKey === filterKey ? paging.page : 0;
	const setPage = (next: number) => {
		setPaging({ filterKey, page: next });
		window.scrollTo({ top: 0 });
	};

	// Placeholder data is the previous page or search, still on screen while the next one loads.
	const search = { query, lookback, model: modelParam, tags, promptIds };
	const { data, isLoading, isPlaceholderData, error } = useResponseSearch(brandId, {
		...search,
		sentiment,
		sort,
		page,
	});
	const { data: sentimentFilterCounts } = useResponseSentimentCounts(brandId, search);

	const infoContent = (
		<p>
			Every answer the AI engines gave to your prompts. Search finds responses containing the exact text you type,
			ignoring case.
		</p>
	);

	const empty = emptyMessage(data, error, sentimentFilterCounts?.all);
	let content: React.ReactNode;
	if (isLoading && !data) {
		content = <ResponseCardSkeletons count={3} />;
	} else if (empty || !data) {
		content = <EmptyState message={empty ?? ""} />;
	} else {
		content = (
			<div
				// Bottom padding keeps the pager clear of the floating support chat button.
				className={cn(
					"space-y-4 transition-opacity",
					launcher === "floating" && "pb-20",
					isPlaceholderData && "opacity-50",
				)}
				aria-busy={isPlaceholderData}
			>
				{data.matches.map((match) => (
					<ResponseCard
						key={match.id}
						run={match}
						text={match.textContent}
						highlight={data.query ?? undefined}
						prompt={
							<BrandPromptLink
								promptId={match.promptId}
								search={{ tab: "responses" }}
								className="font-medium hover:underline"
							>
								{match.promptValue || "(untitled prompt)"}
							</BrandPromptLink>
						}
						brandName={brand?.name}
						domainFor={domainFor}
					/>
				))}
				<ListPagination page={page} pageSize={data.pageSize} totalItems={data.matchedRuns} onPageChange={setPage} />
			</div>
		);
	}

	return (
		<PageHeader title="Responses" subtitle="Every AI answer to your prompts." infoContent={infoContent}>
			<FilterSection>
				<FilterBar
					availableTags={availableTags}
					trackedTargets={trackedTargets}
					showSearch
					searchPlaceholder="Search responses..."
					showModelSelector
					extraControls={
						<PromptsFilterDropdown
							prompts={promptsSummary?.prompts ?? []}
							selected={promptIds}
							onChange={setPromptIds}
						/>
					}
					resultCount={data?.matchedRuns}
					resultTotal={data?.totalRuns}
					searching={isPlaceholderData}
				/>
			</FilterSection>
			<div className="space-y-4">
				{sentimentFilterCounts && sentimentFilterCounts.all > 0 && (
					<SentimentFilterCard
						counts={sentimentFilterCounts}
						value={sentiment}
						onChange={setSentiment}
						sort={sort}
						onSortChange={setSort}
					/>
				)}
				{content}
			</div>
		</PageHeader>
	);
}

function emptyMessage(
	data: { totalRuns: number; matches: unknown[]; query: string | null } | undefined,
	error: unknown,
	/** Answers the search finds before the sentiment filter; with some, it's the filter that left none. */
	searchMatches: number | undefined,
): string | null {
	if (error && !data) return "Couldn't load responses right now. Reload the page to try again.";
	if (!data || data.totalRuns === 0) {
		return "No responses for the selected filters yet. Responses appear once your prompts have been run.";
	}
	if (data.matches.length > 0) return null;
	return data.query && !searchMatches
		? `No responses contain "${data.query}" in this period.`
		: "No responses match the selected filters in this period.";
}

function EmptyState({ message }: { message: string }) {
	return <div className="py-12 text-center text-muted-foreground text-sm">{message}</div>;
}
