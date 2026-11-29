import { IconArrowRight, IconCloud } from "@tabler/icons-react";
import { buttonVariants } from "@workspace/ui/components/button";
import { useDeploymentFeatures } from "@/hooks/use-deployment-features";

import { LOCALEYES_DASHBOARD_URL } from "@/lib/localeyes-links";

export function DemoSignupCta() {
	if (!useDeploymentFeatures()?.promotesCloud) return null;

	return (
		<a
			href={LOCALEYES_DASHBOARD_URL}
			target="_blank"
			rel="noopener"
			className={buttonVariants({ variant: "secondary", size: "sm" })}
		>
			<IconCloud />
			Track Your Brand
			<IconArrowRight />
		</a>
	);
}
