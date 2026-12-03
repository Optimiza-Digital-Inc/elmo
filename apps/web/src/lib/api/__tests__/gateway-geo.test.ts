import { afterEach, expect, it, vi } from "vitest";
import { Route } from "@/routes/api/internal/gateway-geo";

type Handler = (context: { request: Request; params: Record<string, string> }) => Promise<Response>;
const handlers = Route.options.server?.handlers as { GET: Handler; POST: Handler };
const url = "https://gateway.invalid/api/internal/gateway-geo";
const body = {
	operation: "provision",
	organizationId: "gateway-f9e02012-8f66-4350-868f-b0405ec2f50a",
	brandId: "incorrect-scope",
};

afterEach(() => vi.unstubAllEnvs());

it("requires the backend's gateway credential before processing a profile creation", async () => {
	const request = new Request(url, { method: "POST", body: JSON.stringify(body) });
	await expect(handlers.POST({ request, params: {} })).resolves.toMatchObject({ status: 401 });
});

it("validates the requested scope when the backend authenticates", async () => {
	vi.stubEnv("DEPLOYMENT_MODE", "local");
	vi.stubEnv("ADMIN_API_KEYS", "test-gateway-fixture-key");
	const request = new Request(url, {
		method: "POST",
		headers: { Authorization: "Bearer test-gateway-fixture-key", "Content-Type": "application/json" },
		body: JSON.stringify(body),
	});
	await expect(handlers.POST({ request, params: {} })).resolves.toMatchObject({ status: 400 });
});
