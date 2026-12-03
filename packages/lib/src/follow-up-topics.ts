import { createHash } from "node:crypto";
import { fromMarkdown } from "mdast-util-from-markdown";

type MarkdownNode = ReturnType<typeof fromMarkdown>["children"][number];
type MarkdownText = { type: string; value?: string; children?: MarkdownText[] };

const MAX_FOLLOW_UP_LENGTH = 600;

const SOURCE_HEADING = /^(?:sources?|references|citations|further reading|المصادر|المراجع|مصادر|مراجع)\s*[:：]?$/iu;
const ENGLISH_RECOMMENDATION =
	/^(?:(?:the )?next (?:step|question|topic) (?:is|would be)\b|(?:i|we) (?:recommend|suggest)\b|you (?:could|should|may want to) (?:compare|check|explore|ask|look|verify|consider|try|research)\b|(?:it(?:'s| is) (?:worth|important to)|consider|try comparing)\b)/iu;
const ARABIC_RECOMMENDATION =
	/^(?:الخطوة التالية|السؤال التالي|الموضوع التالي|من المهم|من المفيد|من الأفضل|يستحسن|ينصح|انصح|ننصح|اقترح|نقترح|يمكنك (?:مقارنة|التحقق|البحث|استكشاف|مراجعة|تجربة)|جرب|قارن)(?:\s|[:：])/u;
const ENGLISH_GENERIC_OFFER =
	/^(?:(?:any |some |more |further )?(?:help|details|information|examples|clarification)|(?:expand|elaborate)(?: on (?:this|that|it|any of these points))?|(?:know|ask) (?:more|anything else)|(?:help (?:you )?with )?anything else|(?:help|assist) you(?: further)?|(?:this|that) (?:help|answer your question))$/u;
const ARABIC_GENERIC_OFFER =
	/^(?:ان (?:اوضح|افصل|اساعدك)|(?:معرفة )?(?:المزيد|مزيدا)(?: من (?:التفاصيل|المعلومات|المساعدة))?|(?:اي )?شيء اخر|مساعدة اضافية|(?:اي )?اسئلة اخرى|مساعدتك(?: في شيء اخر)?)$/u;
const GENERIC_STATEMENT =
	/^(?:let me know\b|feel free to (?:ask|reach out)\b|the next step is up to you\b|(?:اخبرني|لا تتردد)(?:\s|$))/u;
const SENTENCES = new Intl.Segmenter("en", { granularity: "sentence" });

function markdownText(node: MarkdownText): string {
	if (node.type === "text" || node.type === "inlineCode") return node.value ?? "";
	if (node.type === "break") return "\n";
	return node.children?.map(markdownText).join("") ?? "";
}

function isSourceHeading(node: MarkdownNode): boolean {
	return (node.type === "heading" || node.type === "paragraph") && SOURCE_HEADING.test(markdownText(node).trim());
}

function isSourceEntry(node: MarkdownNode): boolean {
	if (node.type === "list") return true;
	if (node.type !== "paragraph") return false;
	return node.children.some((child) => child.type === "link" || child.type === "linkReference");
}

function normalize(text: string): string {
	return text
		.normalize("NFKC")
		.toLowerCase()
		.replace(/[\u061c\u0640\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu, "")
		.replace(/[\u064b-\u065f\u0670]/gu, "")
		.replace(/[‘’]/gu, "'")
		.replace(/\s+/gu, " ")
		.trim()
		.replace(/[.!?؟。！？]+$/gu, "")
		.trimEnd();
}

function isGenericClosing(text: string): boolean {
	const englishOffer = text.replace(/^(?:(?:would you like|do you want) (?:me )?(?:to )?|can i |is there |does )/u, "");
	const arabicOffer = text.replace(/^هل (?:تريد|ترغب في|تود|تحتاج|لديك|يمكنني) /u, "");
	return (
		GENERIC_STATEMENT.test(text) || ENGLISH_GENERIC_OFFER.test(englishOffer) || ARABIC_GENERIC_OFFER.test(arabicOffer)
	);
}

export function extractFollowUpTopic(answer: string | null): { excerpt: string; key: string } | null {
	if (!answer?.trim()) return null;

	const blocks = fromMarkdown(answer).children.filter(
		(node) => node.type !== "definition" && node.type !== "thematicBreak",
	);
	const sources = blocks.map(isSourceHeading).lastIndexOf(true);
	const hasSourceFooter = sources !== -1 && blocks.slice(sources + 1).every(isSourceEntry);
	const closing = hasSourceFooter ? blocks[sources - 1] : blocks.at(-1);
	if (closing?.type !== "paragraph") return null;

	const sentences = Array.from(SENTENCES.segment(markdownText(closing).trim()), ({ segment }) => segment.trim());
	for (const excerpt of sentences.reverse()) {
		const key = normalize(excerpt);
		const cue = key.replace(/[أإآ]/gu, "ا");
		if (excerpt.length > MAX_FOLLOW_UP_LENGTH || key.split(" ").length < 4) continue;
		if (isGenericClosing(cue)) continue;
		const question = /[?؟？]+$/u.test(excerpt);
		if (question || ENGLISH_RECOMMENDATION.test(cue) || ARABIC_RECOMMENDATION.test(cue)) {
			return { excerpt, key: createHash("sha256").update(key).digest("hex") };
		}
	}
	return null;
}
