import { useDeploymentFeatures } from "@/hooks/use-deployment-features";
import { LOCALEYES_DASHBOARD_URL } from "@/lib/localeyes-links";
import { READ_ONLY_REFUSED } from "@/lib/read-only-errors";

export function WriteErrorMessage({ message }: { message: string }) {
	const promotesCloud = useDeploymentFeatures()?.promotesCloud;
	if (message !== READ_ONLY_REFUSED || !promotesCloud) return <>{message}</>;

	return (
		<span>
			The demo is read-only. Track your own brand with{" "}
			<a
				href={LOCALEYES_DASHBOARD_URL}
				target="_blank"
				rel="noopener"
				className="font-medium underline underline-offset-4"
			>
				LocalEyes
			</a>
			.
		</span>
	);
}
