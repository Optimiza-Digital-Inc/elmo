import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { ApiError, createApiHandler, withMethodGuard } from "@/lib/api/handler";
import { requireBrandInScope } from "@/lib/api/scope";
import {
	enqueuePromptSuggestions,
	getPromptSuggestionsStatus,
	PromptSuggestionLimitError,
} from "@/lib/suggest-prompts-job";

const suggestionStatus = z.discriminatedUnion("status", [
	z.object({ status: z.literal("pending") }),
	z.object({
		status: z.literal("done"),
		prompts: z.array(z.object({ prompt: z.string(), tags: z.array(z.string()) })),
	}),
	z.object({ status: z.literal("failed"), error: z.string() }),
]);

export const Route = createFileRoute("/api/v1/brands/$brandId/prompt-suggestions")({
	server: {
		handlers: withMethodGuard({
			GET: createApiHandler({
				query: z.object({ jobId: z.uuid() }),
				response: suggestionStatus,
				scopes: ["write"],
				handle: async ({ auth, params, query }) => {
					const brand = await requireBrandInScope(auth, params.brandId);
					return getPromptSuggestionsStatus(brand.id, query.jobId);
				},
			}),
			POST: createApiHandler({
				response: z.object({ jobId: z.uuid(), remaining: z.int().nonnegative() }),
				status: 202,
				scopes: ["write"],
				mapError: (error) =>
					error instanceof PromptSuggestionLimitError
						? new ApiError(429, "Too Many Requests", error.message)
						: undefined,
				handle: async ({ auth, params }) => {
					const brand = await requireBrandInScope(auth, params.brandId);
					return enqueuePromptSuggestions({ brandId: brand.id, exclude: [] });
				},
			}),
		}),
	},
});
