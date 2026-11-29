import { IconScale, IconWorld } from "@tabler/icons-react";
import { useRouteContext } from "@tanstack/react-router";
import { isElmoHosted, showsLegalLinks } from "@workspace/config/legal";
import type { ClientConfig } from "@workspace/config/types";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { openCookiePreferences } from "@workspace/ui/lib/cookie-consent";
import { LOCALEYES_PRIVACY_URL, LOCALEYES_TERMS_URL, LOCALEYES_WEBSITE_URL } from "@/lib/localeyes-links";

export function NavAppInfo() {
	const context = useRouteContext({ strict: false }) as { clientConfig?: ClientConfig };
	const mode = context.clientConfig?.mode;

	if (mode === "whitelabel") return null;

	const linkClass =
		"text-muted-foreground hover:text-foreground inline-flex size-7 items-center justify-center rounded-md transition-colors";

	return (
		<div className="mx-2 mt-1 flex items-center gap-2 border-t border-sidebar-border/60 px-1 pt-2">
			<span className="flex-1 text-xs font-medium text-muted-foreground">v{__APP_VERSION__}</span>
			<div className="flex items-center gap-1">
				<Tooltip>
					<TooltipTrigger
						render={
							<a
								href={LOCALEYES_WEBSITE_URL}
								target="_blank"
								className={linkClass}
								rel="noopener"
								aria-label="LocalEyes Website"
							/>
						}
					>
						<IconWorld className="size-4" />
					</TooltipTrigger>
					<TooltipContent>LocalEyes Website</TooltipContent>
				</Tooltip>
				{showsLegalLinks(mode) && (
					<DropdownMenu>
						<DropdownMenuTrigger className={linkClass} aria-label="Legal" title="Legal">
							<IconScale className="size-4" />
						</DropdownMenuTrigger>
						<DropdownMenuContent align="start" side="top" className="w-48">
							<DropdownMenuItem render={<a href={LOCALEYES_TERMS_URL} target="_blank" rel="noreferrer" />}>
								Terms of Service
							</DropdownMenuItem>
							<DropdownMenuItem render={<a href={LOCALEYES_PRIVACY_URL} target="_blank" rel="noreferrer" />}>
								Privacy Policy
							</DropdownMenuItem>
							{isElmoHosted(mode) && (
								<>
									<DropdownMenuSeparator />
									<DropdownMenuItem onClick={openCookiePreferences}>Cookie Preferences</DropdownMenuItem>
								</>
							)}
						</DropdownMenuContent>
					</DropdownMenu>
				)}
			</div>
		</div>
	);
}
