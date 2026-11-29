import { describe, expect, it } from "vitest";
import { deploymentApiReference, deploymentOpenApiSpec } from "../openapi";

const ELMO = { name: "Elmo", url: "https://app.elmohq.com" };
const AGENCY = { name: "Acme Visibility", url: "https://visibility.acme.com" };

describe("deploymentOpenApiSpec", () => {
	it("answers with the host the spec was fetched from", () => {
		const spec = deploymentOpenApiSpec(ELMO, "https://app.elmohq.com");

		expect(spec.servers).toEqual([{ url: "https://app.elmohq.com/api/v1", description: "Elmo API" }]);
	});

	it("does not leak the vendor into a whitelabel deployment", () => {
		const spec = deploymentOpenApiSpec(AGENCY, "https://visibility.acme.com");

		expect(spec.info.title).toBe("Acme Visibility API");
		expect(spec.info.contact).toEqual({ name: "Acme Visibility", url: "https://visibility.acme.com" });
		expect(spec.servers?.[0]).toEqual({
			url: "https://visibility.acme.com/api/v1",
			description: "Acme Visibility API",
		});
	});

	it("serves a self-hosted instance its own address, port and all", () => {
		const spec = deploymentOpenApiSpec({ name: "Elmo", url: "http://localhost:3000" }, "http://localhost:3000");

		expect(spec.servers?.[0].url).toBe("http://localhost:3000/api/v1");
	});

	// The operator's canonical URL is a separate question from where this
	// request landed, and a stale one must not send callers somewhere they
	// cannot reach.
	it("takes the server from the request even when the configured URL differs", () => {
		const spec = deploymentOpenApiSpec(ELMO, "https://staging.elmohq.com");

		expect(spec.servers?.[0].url).toBe("https://staging.elmohq.com/api/v1");
		expect(spec.info.contact).toEqual(ELMO);
	});

	it("leaves the operations alone", () => {
		const spec = deploymentOpenApiSpec(ELMO, "https://app.elmohq.com");

		expect(Object.keys(spec.paths as object)).toContain("/brands");
	});
});

describe("the dashboard API reference", () => {
	it("shows deployment branding and keeps the original license in the machine-readable specification", () => {
		const branding = { name: "LocalEyes", url: "https://dashboard.localeyes.ai" };
		const reference = deploymentApiReference(branding, branding.url);

		expect(reference.info.title).toBe("LocalEyes API");
		expect(reference.info.description).toContain("LocalEyes tracks");
		expect(reference.info.license).toBeUndefined();
		expect(JSON.stringify(reference)).not.toMatch(/\bElmo\b|elmohq\.com|elmo_/);
		expect(Object.keys(reference.paths as object)).toContain("/brands");
		expect(deploymentOpenApiSpec(branding, branding.url).info.license).toBeDefined();
	});
});
