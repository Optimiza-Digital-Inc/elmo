import { useRouteContext } from "@tanstack/react-router";
import type { ClientConfig } from "@workspace/config/types";
import { cn } from "@workspace/ui/lib/utils";

import { LOCALEYES_PRIVACY_URL, LOCALEYES_TERMS_URL } from "@/lib/localeyes-links";

export function LegalConsentNotice({ action, className }: { action: string; className?: string }) {
	const context = useRouteContext({ strict: false }) as { clientConfig?: ClientConfig };
	if (context.clientConfig?.mode !== "cloud") return null;

	const linkClass = "underline underline-offset-2 hover:text-foreground";

	return (
		<p className={cn("text-center text-xs text-muted-foreground", className)}>
			By {action} you agree to LocalEyes’{" "}
			<a href={LOCALEYES_TERMS_URL} target="_blank" rel="noreferrer" className={linkClass}>
				Terms of Service
			</a>{" "}
			and{" "}
			<a href={LOCALEYES_PRIVACY_URL} target="_blank" rel="noreferrer" className={linkClass}>
				Privacy Policy
			</a>
			.
		</p>
	);
}
