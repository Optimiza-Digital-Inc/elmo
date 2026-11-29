import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authed/app/org/$org/settings/skill")({
	beforeLoad: ({ params }) => {
		throw redirect({ to: "/app/org/$org/settings/mcp", params, replace: true });
	},
});
