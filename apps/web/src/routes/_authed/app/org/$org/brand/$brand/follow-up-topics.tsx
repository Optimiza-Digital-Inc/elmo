import { useMutation, useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button, buttonVariants } from "@workspace/ui/components/button";
import { Card, CardContent } from "@workspace/ui/components/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@workspace/ui/components/collapsible";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@workspace/ui/components/dialog";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { Label } from "@workspace/ui/components/label";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Textarea } from "@workspace/ui/components/textarea";
import { ArrowUpRight, ChevronDown, Cpu, Plus } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { z } from "zod";
import { FilterBar, FilterTriggerButton } from "@/components/filter-bar";
import { ListPagination } from "@/components/list-pagination";
import { FilterSection, PageHeader } from "@/components/page-header";
import { PromptsFilterDropdown } from "@/components/prompts-filter-dropdown";
import { useBrandId } from "@/hooks/use-brand-id";
import { useDeploymentFeatures } from "@/hooks/use-deployment-features";
import { joinTags, splitTags, useListFilters } from "@/hooks/use-list-filters";
import { useInvalidatePromptsSummary } from "@/hooks/use-prompts-summary";
import { useBrandParams } from "@/hooks/use-route-params";
import { pageHead } from "@/lib/route-head";
import { getModelDisplayName } from "@/lib/utils";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { getFollowUpTopicFiltersFn, listFollowUpSourcesFn, listFollowUpTopicsFn } from "@/server/follow-up-topics";
import { updatePromptsFn } from "@/server/prompts";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/follow-up-topics")({
	staticData: { crumb: "Follow-Up Topics" },
	validateSearch: (search: Record<string, unknown>): { prompts?: string; engine?: string } => ({
		prompts: typeof search.prompts === "string" ? search.prompts : undefined,
		engine: typeof search.engine === "string" && search.engine.length <= 100 ? search.engine : undefined,
	}),
	head: pageHead({ description: "Find the questions and next steps AI engines suggest in their answers." }),
	component: FollowUpTopicsPage,
});

type TopicScope = Omit<Parameters<typeof listFollowUpTopicsFn>[0]["data"], "page">;
type Topic = Awaited<ReturnType<typeof listFollowUpTopicsFn>>["topics"][number];

const uuid = z.uuid();
const ALL_ENGINES = "all-engines";
const formatDate = (date: string) => new Date(date).toLocaleDateString(undefined, { dateStyle: "medium" });

function FollowUpTopicsPage() {
	const brandId = useBrandId();
	const params = useBrandParams();
	const { lookback } = useListFilters();
	const { prompts, engine } = Route.useSearch();
	const navigate = Route.useNavigate();
	const scope: TopicScope = {
		brandId,
		lookback,
		engine,
		promptIds: prompts ? splitTags(prompts).filter((id) => uuid.safeParse(id).success) : undefined,
		timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
	};
	const scopeKey = JSON.stringify(scope);
	const [paging, setPaging] = useState({ scopeKey, page: 0 });
	const page = paging.scopeKey === scopeKey ? paging.page : 0;
	const [promptCreated, setPromptCreated] = useState(false);
	const readOnly = useDeploymentFeatures()?.readOnly ?? false;

	const { data: options, isPending: filtersPending } = useQuery({
		queryKey: ["follow-up-topic-filters", brandId],
		queryFn: () => getFollowUpTopicFiltersFn({ data: { brandId } }),
		staleTime: 30_000,
	});
	const { data, isPending, isError, refetch } = useQuery({
		queryKey: ["follow-up-topics", scope, page],
		queryFn: () => listFollowUpTopicsFn({ data: { ...scope, page } }),
		staleTime: 30_000,
	});

	return (
		<PageHeader
			title="Follow-Up Topics"
			subtitle="Questions and next steps AI engines suggest at the end of their answers."
			infoContent="Elmo looks for specific follow-up questions and actionable recommendations in the closing paragraph of recorded answers."
		>
			<FilterSection>
				<FilterBar
					trackedTargets={[]}
					showSearch={false}
					showModelSelector={false}
					extraControls={
						<>
							<EngineFilter
								engines={options?.engines ?? []}
								value={engine}
								disabled={filtersPending}
								onChange={(next) =>
									navigate({ search: (prev) => ({ ...prev, engine: next }), replace: true, resetScroll: false })
								}
							/>
							<PromptsFilterDropdown
								prompts={options?.prompts ?? []}
								selected={scope.promptIds ?? []}
								onChange={(next) =>
									navigate({
										search: (prev) => ({ ...prev, prompts: joinTags(next) }),
										replace: true,
										resetScroll: false,
									})
								}
							/>
						</>
					}
				/>
			</FilterSection>
			<div role="status">
				{promptCreated && (
					<div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/40 px-4 py-2 text-sm">
						<p>Tracked prompt created.</p>
						<Link
							to="/app/org/$org/brand/$brand/settings/prompts"
							params={params}
							className={buttonVariants({ variant: "ghost", size: "sm" })}
						>
							Manage Prompts <ArrowUpRight aria-hidden />
						</Link>
					</div>
				)}
			</div>
			{isPending ? (
				<div className="space-y-3" role="status" aria-label="Loading follow-up topics" aria-busy="true">
					<Skeleton className="h-28 w-full rounded-xl" />
					<Skeleton className="h-28 w-full rounded-xl" />
					<Skeleton className="h-28 w-full rounded-xl" />
				</div>
			) : isError ? (
				<TopicNotice>
					<p>Couldn't load follow-up topics.</p>
					<Button variant="outline" size="sm" onClick={() => refetch()}>
						Try Again
					</Button>
				</TopicNotice>
			) : data.topics.length === 0 ? (
				<TopicNotice>
					<p>No follow-up topics found for the selected filters and date range.</p>
				</TopicNotice>
			) : (
				<div className="space-y-3">
					{data.topics.map((topic) => (
						<TopicCard
							key={`${scopeKey}:${topic.key}`}
							topic={topic}
							scope={scope}
							onPromptCreated={readOnly ? undefined : () => setPromptCreated(true)}
						/>
					))}
					<ListPagination
						page={page}
						pageSize={data.pageSize}
						totalItems={data.total}
						onPageChange={(next) => {
							setPaging({ scopeKey, page: next });
							window.scrollTo({ top: 0 });
						}}
					/>
				</div>
			)}
		</PageHeader>
	);
}

function TopicNotice({ children }: { children: ReactNode }) {
	return <div className="space-y-3 rounded-xl border py-10 text-center text-sm text-muted-foreground">{children}</div>;
}

function EngineFilter({
	engines,
	value,
	disabled,
	onChange,
}: {
	engines: string[];
	value?: string;
	disabled: boolean;
	onChange: (value: string | undefined) => void;
}) {
	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={
					<FilterTriggerButton
						icon={<Cpu className="size-3.5" />}
						label={value ? getModelDisplayName(value) : "All Engines"}
						active={!!value}
						disabled={disabled}
					/>
				}
			/>
			<DropdownMenuContent align="start">
				<DropdownMenuRadioGroup
					value={value ?? ALL_ENGINES}
					onValueChange={(next) => onChange(next === ALL_ENGINES ? undefined : next)}
				>
					<DropdownMenuRadioItem value={ALL_ENGINES}>All Engines</DropdownMenuRadioItem>
					{[...engines].sort().map((engine) => (
						<DropdownMenuRadioItem value={engine} key={engine}>
							{getModelDisplayName(engine)}
						</DropdownMenuRadioItem>
					))}
				</DropdownMenuRadioGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

function TopicCard({
	topic,
	scope,
	onPromptCreated,
}: {
	topic: Topic;
	scope: TopicScope;
	onPromptCreated?: () => void;
}) {
	const [open, setOpen] = useState(false);
	return (
		<Card className="py-4">
			<Collapsible open={open} onOpenChange={setOpen}>
				<CardContent className="space-y-3">
					<p dir="auto" className="whitespace-pre-line break-words text-start text-base font-medium">
						{topic.excerpt}
					</p>
					<div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
						<div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
							<span>
								{topic.count.toLocaleString()} {topic.count === 1 ? "answer" : "answers"}
							</span>
							<span>{topic.engines.map(getModelDisplayName).join(", ")}</span>
							<span>
								Last seen <time dateTime={topic.last_seen}>{formatDate(topic.last_seen)}</time>
							</span>
						</div>
						<div className="flex flex-wrap items-center gap-2">
							{topic.count === 1 ? (
								<SourceLink runId={topic.latest_run_id} />
							) : (
								<CollapsibleTrigger render={<Button type="button" variant="outline" size="sm" />}>
									{open ? "Hide Sources" : "View Sources"}
									<ChevronDown className={open ? "rotate-180" : undefined} aria-hidden />
								</CollapsibleTrigger>
							)}
							{onPromptCreated && (
								<CreateTrackedPrompt brandId={scope.brandId} excerpt={topic.excerpt} onCreated={onPromptCreated} />
							)}
						</div>
					</div>
					{topic.count > 1 && (
						<CollapsibleContent>{open && <TopicSources scope={scope} topicKey={topic.key} />}</CollapsibleContent>
					)}
				</CardContent>
			</Collapsible>
		</Card>
	);
}

function TopicSources({ scope, topicKey }: { scope: TopicScope; topicKey: string }) {
	const [page, setPage] = useState(0);
	const { data, isPending, isError, refetch } = useQuery({
		queryKey: ["follow-up-sources", scope, topicKey, page],
		queryFn: () => listFollowUpSourcesFn({ data: { ...scope, topicKey, page } }),
		staleTime: 30_000,
	});
	if (isPending)
		return (
			<p className="pt-2 text-sm text-muted-foreground" role="status">
				Loading sources…
			</p>
		);
	if (isError) {
		return (
			<div className="flex items-center gap-2 pt-2 text-sm text-muted-foreground">
				<p>Couldn't load sources.</p>
				<Button type="button" variant="ghost" size="sm" onClick={() => refetch()}>
					Try Again
				</Button>
			</div>
		);
	}
	return (
		<div className="border-t">
			<ul className="divide-y">
				{data.sources.map((source) => (
					<li key={source.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
						<div className="min-w-0 text-sm">
							<p dir="auto" className="break-words text-start">
								{source.prompt}
							</p>
							<p className="text-muted-foreground">
								{getModelDisplayName(source.engine)} ·{" "}
								<time dateTime={source.created_at}>{formatDate(source.created_at)}</time>
							</p>
						</div>
						<SourceLink runId={source.id} />
					</li>
				))}
			</ul>
			<ListPagination page={page} pageSize={data.pageSize} totalItems={data.total} onPageChange={setPage} />
		</div>
	);
}

function SourceLink({ runId }: { runId: string }) {
	const params = useBrandParams();
	return (
		<Link
			to="/app/org/$org/brand/$brand/responses"
			params={params}
			search={{ runId }}
			className={buttonVariants({ variant: "outline", size: "sm" })}
		>
			View Source Answer <ArrowUpRight aria-hidden />
		</Link>
	);
}

function CreateTrackedPrompt({
	brandId,
	excerpt,
	onCreated,
}: {
	brandId: string;
	excerpt: string;
	onCreated: () => void;
}) {
	const [open, setOpen] = useState(false);
	const [value, setValue] = useState(excerpt);
	const inputId = useId();
	const writeError = useWriteErrorMessage();
	const invalidatePrompts = useInvalidatePromptsSummary();
	const save = useMutation({
		mutationFn: (value: string) => updatePromptsFn({ data: { brandId, prompts: [{ value, enabled: true }] } }),
		onSuccess: () => {
			invalidatePrompts(brandId);
			setOpen(false);
			onCreated();
		},
	});
	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (save.isPending) return;
				if (next) {
					setValue(excerpt);
					save.reset();
				}
				setOpen(next);
			}}
		>
			<DialogTrigger render={<Button type="button" variant="outline" size="sm" />}>
				<Plus aria-hidden /> Create Tracked Prompt
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Create Tracked Prompt</DialogTitle>
					<DialogDescription>Edit the wording to make it a standalone prompt for your brand.</DialogDescription>
				</DialogHeader>
				<form
					className="space-y-4"
					onSubmit={(event) => {
						event.preventDefault();
						if (!save.isPending && value.trim()) save.mutate(value.trim());
					}}
				>
					<div className="space-y-2">
						<Label htmlFor={inputId}>Prompt</Label>
						<Textarea
							id={inputId}
							dir="auto"
							rows={4}
							value={value}
							onChange={(event) => setValue(event.target.value)}
							required
							disabled={save.isPending}
						/>
					</div>
					{save.isError && (
						<p className="text-sm text-destructive" role="alert">
							{writeError(save.error, "Couldn't create the tracked prompt.")}
						</p>
					)}
					<DialogFooter>
						<DialogClose render={<Button type="button" variant="outline" disabled={save.isPending} />}>
							Cancel
						</DialogClose>
						<Button type="submit" disabled={save.isPending || !value.trim()}>
							{save.isPending ? "Creating…" : "Create Prompt"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
