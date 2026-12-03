import { describe, expect, it } from "vitest";
import { extractFollowUpTopic } from "./follow-up-topics";

describe("recorded answer follow-ups", () => {
	it("preserves a specific Arabic question in the closing paragraph", () => {
		const question = "هل تفضل زيارة متحف للفنون أم تريد ترشيح متحف للتاريخ الطبيعي؟";
		expect(extractFollowUpTopic(`تختلف ساعات العمل بين المتاحف.\n\n**${question}**`)?.excerpt).toBe(question);
	});

	it("captures an actionable statement before a sources footer", () => {
		const recommendation = "The next step is to compare delivery times across nearby restaurants.";
		const answer = `Here are three options.\n\n${recommendation}\n\n### Sources\n- [Guide](https://example.com)`;
		expect(extractFollowUpTopic(answer)?.excerpt).toBe(recommendation);
	});

	it("captures Arabic recommendations and ignores generic offers in the same paragraph", () => {
		const recommendation = "الخطوة التالية هي مقارنة الأسعار في الأحياء القريبة.";
		expect(extractFollowUpTopic(`${recommendation} هل تريد المزيد من التفاصيل؟`)?.excerpt).toBe(recommendation);
	});

	it.each([
		"Would you like more details?",
		"Can I help with anything else?",
		"Does that answer your question?",
		"هل تريد المزيد من المعلومات؟",
		"هل ترغب في معرفة المزيد؟",
		"Overall, these are the most popular options.",
		"Would you prefer a milder curry or something spicier?\n\nHere are the restaurants we chose.",
		"\x60\x60\x60\nWould you prefer a milder curry or something spicier?\n\x60\x60\x60",
		"- Would you prefer a milder curry or something spicier?",
	])("leaves irrelevant text out of the report", (answer) => {
		expect(extractFollowUpTopic(answer)).toBeNull();
	});

	it("groups formatting and punctuation variants without combining different questions", () => {
		const topic = extractFollowUpTopic("Would you prefer red curry or green curry?");
		expect(topic?.key).toBeTruthy();
		expect(extractFollowUpTopic("**Would you prefer red curry**  or green curry？")?.key).toBe(topic?.key);
		expect(extractFollowUpTopic("Would you prefer red curry or yellow curry?")?.key).not.toBe(topic?.key);
	});
});
