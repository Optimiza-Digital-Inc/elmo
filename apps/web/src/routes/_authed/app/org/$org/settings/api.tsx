import { createFileRoute } from "@tanstack/react-router";
import { ApiDocs } from "@/components/api-docs";
import { pageHead } from "@/lib/route-head";

export const Route = createFileRoute("/_authed/app/org/$org/settings/api")({
	staticData: { crumb: "API Docs" },
	head: pageHead({ description: "Browse the REST API this deployment serves." }),
	component: ApiDocs,
});
