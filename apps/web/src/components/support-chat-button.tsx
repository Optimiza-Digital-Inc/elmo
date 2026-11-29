import { IconMessageCircle } from "@tabler/icons-react";
import { Button, buttonVariants } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import { useCrispChat } from "@/hooks/use-crisp-chat";
import { useDeploymentFeatures, useDeploymentMode } from "@/hooks/use-deployment-features";
import { openCrispChat } from "@/lib/crisp";
import { LOCALEYES_CONTACT_URL } from "@/lib/localeyes-links";

export function SupportChatButton() {
	const { launcher, unread } = useCrispChat();
	const mode = useDeploymentMode();
	const promotesCloud = useDeploymentFeatures()?.promotesCloud;
	const className = "relative cursor-pointer text-muted-foreground hover:text-foreground";
	const label = (
		<>
			<IconMessageCircle />
			<span className="hidden sm:inline">Support</span>
		</>
	);

	if (launcher === "none" && (mode === "cloud" || promotesCloud)) {
		return (
			<a
				href={LOCALEYES_CONTACT_URL}
				target="_blank"
				rel="noopener"
				aria-label="Contact Support"
				className={cn(buttonVariants({ variant: "ghost", size: "sm" }), className)}
			>
				{label}
			</a>
		);
	}
	if (launcher !== "header") return null;

	return (
		<Button
			variant="ghost"
			size="sm"
			onClick={openCrispChat}
			aria-label={unread > 0 ? `Support chat, ${unread} unread` : "Support chat"}
			className={className}
		>
			{label}
			{unread > 0 && (
				<span className="absolute top-1 right-1 size-2 rounded-full bg-primary ring-2 ring-background" aria-hidden />
			)}
		</Button>
	);
}
