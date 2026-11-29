import { createFileRoute, Link } from "@tanstack/react-router";
import { ApiDocs } from "@/components/api-docs";
import { Logo } from "@/components/logo";
import { pageHead } from "@/lib/route-head";

export const Route = createFileRoute("/api/v1/docs/")({
	head: pageHead({ title: "API Docs", description: "Browse the REST API this deployment serves." }),
	component: () => (
		<main className="mx-auto max-w-7xl space-y-8 px-4 py-8 md:px-8">
			<Link to="/app" className="inline-flex">
				<Logo />
			</Link>
			<ApiDocs />
		</main>
	),
});
