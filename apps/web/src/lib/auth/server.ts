/**
 * Auth instance for the web app.
 *
 * Created once at module scope using the shared factory from @workspace/lib,
 * with deployment-specific options injected based on DEPLOYMENT_MODE.
 *
 * This is the single source of truth for the server-side auth object.
 * All server functions, middleware, and route handlers import from here.
 */
import { getDeploymentModeFromEnv } from "@workspace/config/env";
import { getDeploymentFeatures } from "@workspace/deployment";
import { getCloudAuthOptions } from "@workspace/deployment/auth-hooks/cloud";
import { getWhitelabelAuthOptions } from "@workspace/deployment/auth-hooks/whitelabel";
import { type CreateAuthOptions, createAuth } from "@workspace/lib/auth/server";
import { countUsers, ensurePersonalOrg, provisionLocalOrg } from "@workspace/lib/db/provisioning";

function getLocalAuthOptions(): CreateAuthOptions {
	const { readOnly, selfServeSignup } = getDeploymentFeatures();
	if (readOnly) return { disableSignUp: true };
	if (selfServeSignup) {
		return {
			databaseHooks: {
				session: {
					create: {
						// Signing in again can finish provisioning if the signup request was interrupted.
						before: async (session) => {
							await ensurePersonalOrg(session.userId);
						},
					},
				},
			},
		};
	}

	return {
		databaseHooks: {
			user: {
				create: {
					before: async () => {
						if ((await countUsers()) > 0) {
							throw new Error("This instance is already bootstrapped. Sign in with the existing account instead.");
						}
					},
					after: async (user) => {
						await provisionLocalOrg({ userId: user.id });
					},
				},
			},
		},
	};
}

function getDeploymentAuthOptions(): CreateAuthOptions {
	switch (getDeploymentModeFromEnv()) {
		case "whitelabel":
			return getWhitelabelAuthOptions();
		case "demo":
			// Demo deployments authenticate only the provisioned demo user.
			return { disableSignUp: true };
		case "cloud": {
			// Full cloud auth stack (email verification, Google OAuth, Resend
			// transactional email, team invitations, disposable-domain blocking,
			// invite-only allowlist, and umbrella-org provisioning). The cloud
			// package owns the entire hook chain — this case is a single call.
			return getCloudAuthOptions();
		}
		case "local":
			return getLocalAuthOptions();
	}
}

export const auth = createAuth(getDeploymentAuthOptions());

// The runtime's unhandled-rejection log drops the error's `cause`.
auth.$context.catch((error: unknown) => {
	console.error("[auth] init failed:", error);
	throw error;
});
