import { IconCheck } from "@tabler/icons-react";
import { platformTierMembers } from "@workspace/config/plans";
import { ModelIcon } from "@workspace/ui/brand/model-icon";
import { LOCALEYES_CONTACT_URL, LOCALEYES_WEBSITE_URL } from "@/lib/localeyes-links";

const ENGINES = [...platformTierMembers("scraped"), ...platformTierMembers("api")];

const CLOUD_BULLETS = [
	"Track your AI visibility across major platforms",
	"Benchmark against your competitors",
	"Analyze citations to find opportunities",
];

const LOCAL_BULLETS = [
	"Track your AI visibility across major platforms",
	"Manage unlimited prompts, brands, and seats",
	"Configure your own model and scraper providers",
];

export function SalesPanel({ variant }: { variant: "cloud" | "self-hosted" }) {
	const bullets = variant === "cloud" ? CLOUD_BULLETS : LOCAL_BULLETS;

	return (
		<div className="flex flex-1 flex-col justify-between gap-8">
			<h2 className="text-3xl font-semibold leading-[1.1] tracking-tight text-balance">
				See How AI Talks About Your Brand
			</h2>

			<ul className="space-y-2.5">
				{bullets.map((bullet) => (
					<li key={bullet} className="flex items-start gap-2.5 text-sm">
						<IconCheck className="mt-0.5 size-4 shrink-0 text-primary" />
						<span>{bullet}</span>
					</li>
				))}
			</ul>

			<EngineStrip />
		</div>
	);
}

function EngineStrip() {
	return (
		<div>
			<p className="font-mono text-[10px] uppercase leading-none tracking-[0.2em] text-muted-foreground">Tracking</p>
			<ul className="mt-3 flex flex-wrap gap-1.5">
				{ENGINES.map((engine) => (
					<li
						key={engine.model}
						className="inline-flex items-center gap-1.5 rounded-md border bg-card px-2 py-1 text-[11px] leading-none"
					>
						<ModelIcon iconId={engine.iconId} className="size-3 shrink-0 text-muted-foreground" />
						{engine.label}
					</li>
				))}
			</ul>
		</div>
	);
}

export function SalesFooterLinks() {
	return (
		<div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
			<a href={LOCALEYES_WEBSITE_URL} className="hover:text-foreground">
				LocalEyes Website
			</a>
			<a href={LOCALEYES_CONTACT_URL} className="hover:text-foreground">
				Contact
			</a>
		</div>
	);
}
