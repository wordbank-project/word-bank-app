import type { BookTextKind } from "@/models/book-text-kind";
import type { SentenceAnalysis } from "@/models/sentence-analysis";

import { FEED_API_BASE_URL } from "@/utils/api/feed-api-base";
import { isAbortError } from "@/utils/is-abort-error";

// Asks the Word Bank server to analyze a sentence, or a book's notes or review, returning the AI's explanation.

// Waits up to 25 seconds for a response, then aborts. The server itself has a 20-second timeout,
// so this is just a bit longer to allow for network latency.
const ANALYZE_TIMEOUT_MS = 25_000;

// Longest sentence the server accepts — mirrors MAX_SENTENCE_LENGTH there.
export const MAX_SENTENCE_LENGTH = 300;

// Longest book notes or review the server accepts — mirrors the 2000-char cap there.
export const MAX_BOOK_TEXT_LENGTH = 2000;

// Longest AI reply kept for each: a sentence explanation is short, a reply
// about book notes or a review runs much longer.
const MAX_SENTENCE_MEANING_LENGTH = 600;
const MAX_BOOK_TEXT_MEANING_LENGTH = 3000;

/**
 * Trims a string, collapses its whitespace, and cuts it to a max length.
 *
 * @param value - The value to clean.
 * @param max - The maximum length of the returned string.
 * @param keepParagraphs - Keep line breaks and paragraph breaks (at most one blank
 * line) instead of collapsing them into spaces.
 * @returns The cleaned string, or `''` if the input was not a string.
 */
function cleanString(value: unknown, max: number, keepParagraphs: boolean = false): string {
    if (typeof value !== "string") {
        return "";
    }
    if (!keepParagraphs) {
        return value.replace(/\s+/g, " ").trim().slice(0, max);
    }
    // Per line: keep the leading indent (tabs as 2 spaces — FormattedText reads it
    // for nested bullets), collapse the rest of the spaces/tabs, drop trailing ones;
    // then cap blank-line runs at one (a paragraph break).
    return value
        .replace(/\r\n?/g, "\n")
        .split("\n")
        .map((line) => {
            const indent = (/^[ \t]*/.exec(line)?.[0] ?? "").replace(/\t/g, "  ");
            const content = line.trim().replace(/[ \t]+/g, " ");
            return content ? indent + content : "";
        })
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
        .slice(0, max);
}

/**
 * Parses a server response into a `SentenceAnalysis`, or returns `null` if the
 * response is malformed or missing the expected fields.
 *
 * @param data - The server response to parse.
 * @param maxLength - The longest meaning to keep, in characters.
 * @param keepParagraphs - Keep the meaning's paragraph breaks.
 * @returns The parsed analysis, or `null` if the response was malformed.
 */
function parseAnalysis(data: unknown, maxLength: number, keepParagraphs: boolean): SentenceAnalysis | null {
    if (typeof data !== "object" || data === null) {
        return null;
    }
    const meaning = cleanString((data as Record<string, unknown>).meaning, maxLength, keepParagraphs);
    if (!meaning) {
        return null;
    }
    return { meaning };
}

/**
 * POSTs a JSON body to one of the server's analyze endpoints and parses the reply,
 * with the shared timeout, abort, and rate-limit handling every analyze call needs.
 *
 * @param url - The full endpoint URL, including the `lang` query param.
 * @param body - The JSON body to send.
 * @param maxLength - The longest meaning to keep, in characters.
 * @param keepParagraphs - Keep the meaning's paragraph breaks instead of flattening it to one line.
 * @param signal - Optional signal to abort the request (e.g. screen unmount).
 * @returns The analysis, `null` on any failure, or `'rate-limited'` on a `429`.
 */
async function postAnalyze(
    url: string,
    body: Record<string, string>,
    maxLength: number,
    keepParagraphs: boolean,
    signal?: AbortSignal,
): Promise<SentenceAnalysis | null | "rate-limited"> {
    try {
        const controller = new AbortController();
        /** Passes the caller's abort on to this request. */
        const onAbort = (): void => controller.abort();
        signal?.addEventListener("abort", onAbort);
        const timeout = setTimeout(() => controller.abort(), ANALYZE_TIMEOUT_MS);
        try {
            const res = await fetch(url, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body),
                signal: controller.signal,
            });
            if (res.status === 429) {
                return "rate-limited";
            }
            if (!res.ok) {
                return null;
            }
            const data = (await res.json()) as unknown;
            return parseAnalysis(data, maxLength, keepParagraphs);
        } finally {
            clearTimeout(timeout);
            signal?.removeEventListener("abort", onAbort);
        }
    } catch (error) {
        if (!isAbortError(error)) {
            console.error(error);
        }
        return null;
    }
}

/**
 * Asks the server to explain what a sentence means. Never throws.
 *
 * @param text - The sentence to analyze.
 * @param lang - The language code of the sentence.
 * @param signal - Aborts the request, e.g. on screen unmount.
 * @returns The analysis, `'rate-limited'` if our server or the LLM provider hit a
 * limit, or `null` on any other failure.
 */
export async function analyzeSentence(
    text: string,
    lang: string,
    signal?: AbortSignal,
): Promise<SentenceAnalysis | null | "rate-limited"> {
    const sentence = text.replace(/\s+/g, " ").trim();
    if (!sentence || sentence.length > MAX_SENTENCE_LENGTH) {
        return null;
    }

    return postAnalyze(
        `${FEED_API_BASE_URL}/analyze/sentences?lang=${encodeURIComponent(lang)}`,
        { text: sentence },
        MAX_SENTENCE_MEANING_LENGTH,
        false,
        signal,
    );
}

/**
 * Sends a reader's notes or review of a book to its analyze endpoint. Never throws.
 *
 * @param kind - Which one it is, and also the name of the body field it's sent in.
 * @param text - The notes or review, cut to `MAX_BOOK_TEXT_LENGTH`.
 * @param lang - The language code to answer in.
 * @param book - The book the text is about.
 * @param signal - Aborts the request, e.g. on screen unmount.
 * @returns The analysis, `null`, or `'rate-limited'`, as in `analyzeSentence`.
 */
async function analyzeBookText(
    kind: BookTextKind,
    text: string,
    lang: string,
    book: { title: string; author: string },
    signal?: AbortSignal,
): Promise<SentenceAnalysis | null | "rate-limited"> {
    const trimmedText = text.replace(/\s+/g, " ").trim().slice(0, MAX_BOOK_TEXT_LENGTH);
    if (!trimmedText) {
        return null;
    }

    return postAnalyze(
        `${FEED_API_BASE_URL}/analyze/book-${kind}?lang=${encodeURIComponent(lang)}`,
        { [kind]: trimmedText, title: book.title.trim(), author: book.author.trim() },
        MAX_BOOK_TEXT_MEANING_LENGTH,
        true,
        signal,
    );
}

/**
 * Asks the server to explain a book's notes: their meaning, plus mistakes or skipped
 * events, without spoilers. Never throws.
 *
 * @param notes - The notes to explain.
 * @param lang - The language code to explain them in.
 * @param book - The book the notes are about, so the server can check them against it.
 * @param signal - Aborts the request, e.g. on screen unmount.
 * @returns The analysis, `null`, or `'rate-limited'`, as in `analyzeSentence`.
 */
export async function analyzeBookNotes(
    notes: string,
    lang: string,
    book: { title: string; author: string },
    signal?: AbortSignal,
): Promise<SentenceAnalysis | null | "rate-limited"> {
    return analyzeBookText("notes", notes, lang, book, signal);
}

/**
 * Asks the server how a review compares with the general opinion of the book. That comes
 * from what the AI model learned, not from a lookup of real reviews. Never throws.
 *
 * @param review - The review to compare.
 * @param lang - The language code to answer in.
 * @param book - The reviewed book.
 * @param signal - Aborts the request, e.g. on screen unmount.
 * @returns The analysis, `null`, or `'rate-limited'`, as in `analyzeSentence`.
 */
export async function analyzeBookReview(
    review: string,
    lang: string,
    book: { title: string; author: string },
    signal?: AbortSignal,
): Promise<SentenceAnalysis | null | "rate-limited"> {
    return analyzeBookText("review", review, lang, book, signal);
}
