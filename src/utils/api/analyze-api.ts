import type { SentenceAnalysis } from '@/models/sentence-analysis';

import { FEED_API_BASE_URL } from '@/utils/api/feed-api-base';
import { isAbortError } from '@/utils/is-abort-error';

// Asks the Word Bank server to analyze a sentence or a book's notes, returning the AI's explanation.

// Waits up to 25 seconds for a response, then aborts. The server itself has a 20-second timeout, 
// so this is just a bit longer to allow for network latency.
const ANALYZE_TIMEOUT_MS = 25_000;

// Longest sentence the server accepts — mirrors MAX_SENTENCE_LENGTH there.
export const MAX_SENTENCE_LENGTH = 300;

// Longest book notes the server accepts — mirrors the 2000-char cap there.
export const MAX_BOOK_NOTES_LENGTH = 2000;

// Longest AI reply kept for each: a sentence explanation is short, a book-notes
// explanation (meaning + any accuracy notes) runs much longer.
const MAX_SENTENCE_MEANING_LENGTH = 600;
const MAX_BOOK_NOTES_MEANING_LENGTH = 3000;

/**
 * Cleans a string to a known-safe value: trims, collapses whitespace, and
 * truncates to a max length. Returns `''` for non-strings.
 * @param {unknown} value the value to clean
 * @param {number} max the maximum length of the returned string
 * @param {boolean} [keepParagraphs] keep line breaks (e.g. Markdown bullet lists) and paragraph breaks (at most one blank line) instead of collapsing them into spaces
 * @returns {string} the cleaned string, or `''` if the input was not a string
 * 
 */
function cleanString(value: unknown, max: number, keepParagraphs: boolean = false): string {
    if (typeof value !== 'string') {
        return '';
    }
    if (!keepParagraphs) {
        return value.replace(/\s+/g, ' ').trim().slice(0, max);
    }
    // Per line: keep the leading indent (tabs as 2 spaces — FormattedText reads it
    // for nested bullets), collapse the rest of the spaces/tabs, drop trailing ones;
    // then cap blank-line runs at one (a paragraph break).
    return value
        .replace(/\r\n?/g, '\n')
        .split('\n')
        .map((line) => {
            const indent = (/^[ \t]*/.exec(line)?.[0] ?? '').replace(/\t/g, '  ');
            const content = line.trim().replace(/[ \t]+/g, ' ');
            return content ? indent + content : '';
        })
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
        .slice(0, max);
}

/**
 * Parses a server response into a `SentenceAnalysis`, or returns `null` if the
 * response is malformed or missing the expected fields.
 * @param {unknown} data the server response to parse
 * @param {number} maxLength the longest meaning to keep, in characters
 * @param {boolean} keepParagraphs keep the meaning's paragraph breaks
 * @returns {SentenceAnalysis | null} the parsed analysis, or `null` if the response was malformed
 * 
 */
function parseAnalysis(data: unknown, maxLength: number, keepParagraphs: boolean): SentenceAnalysis | null {
    if (typeof data !== 'object' || data === null) {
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
 * with the shared timeout, abort, and rate-limit handling both analyze calls need.
 *
 * @param {string} url The full endpoint URL, including the `lang` query param.
 * @param {Record<string, string>} body The JSON body to send.
 * @param {number} maxLength The longest meaning to keep, in characters.
 * @param {boolean} keepParagraphs Keep the meaning's paragraph breaks instead of flattening it to one line.
 * @param {AbortSignal} [signal] Optional signal to abort the request (e.g. screen unmount).
 * @returns {Promise<SentenceAnalysis | null | 'rate-limited'>} The analysis, `null` on any failure, or `'rate-limited'` on a `429`.
 *
 */
async function postAnalyze(
    url: string,
    body: Record<string, string>,
    maxLength: number,
    keepParagraphs: boolean,
    signal?: AbortSignal,
): Promise<SentenceAnalysis | null | 'rate-limited'> {
    try {
        const controller = new AbortController();
        const onAbort = () => controller.abort();
        signal?.addEventListener('abort', onAbort);
        const timeout = setTimeout(() => controller.abort(), ANALYZE_TIMEOUT_MS);
        try {
            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
                signal: controller.signal,
            });
            if (res.status === 429) {
                return 'rate-limited';
            }
            if (!res.ok) {
                return null;
            }
            const data = (await res.json()) as unknown;
            return parseAnalysis(data, maxLength, keepParagraphs);
        } finally {
            clearTimeout(timeout);
            signal?.removeEventListener('abort', onAbort);
        }
    } catch (error) {
        if (!isAbortError(error)) {
            console.error(error);
        }
        return null;
    }
}

/**
 * Returns the analysis, `null` when it couldn't be produced (offline, feature disabled
 * server-side, or an unusable reply), or `'rate-limited'` when either this app's own rate
 * limit or the LLM provider's own upstream limit was hit — distinguished from a plain `null`
 * so the screen can show "try again shortly" instead of a generic connection error.
 * @param {string} text the sentence to analyze
 * @param {string} lang the language code of the sentence
 * @param {AbortSignal} [signal] optional signal to abort the request (e.g. screen unmount)
 * @returns {Promise<SentenceAnalysis | null | 'rate-limited'>} a promise that resolves to the analysis, `null`, or `'rate-limited'`
 * 
 */
export async function analyzeSentence(
    text: string,
    lang: string,
    signal?: AbortSignal,
): Promise<SentenceAnalysis | null | 'rate-limited'> {
    const sentence = text.replace(/\s+/g, ' ').trim();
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
 * Asks the server to explain a book's notes — the meaning behind them, plus any mistakes or
 * skipped events it's confident about, never spoiling what comes after the notes. Same
 * return contract as `analyzeSentence`. Notes longer than `MAX_BOOK_NOTES_LENGTH` are cut
 * to it, matching the server's own cap.
 *
 * @param {string} notes The book notes to explain.
 * @param {string} lang The language code to explain them in.
 * @param {{ title: string; author: string }} book The book the notes are about, so the server can check them against it.
 * @param {AbortSignal} [signal] Optional signal to abort the request (e.g. screen unmount).
 * @returns {Promise<SentenceAnalysis | null | 'rate-limited'>} The analysis, `null`, or `'rate-limited'`.
 *
 */
export async function analyzeBookNotes(
    notes: string,
    lang: string,
    book: { title: string; author: string },
    signal?: AbortSignal,
): Promise<SentenceAnalysis | null | 'rate-limited'> {
    const trimmedNotes = notes.replace(/\s+/g, ' ').trim().slice(0, MAX_BOOK_NOTES_LENGTH);
    if (!trimmedNotes) {
        return null;
    }

    return postAnalyze(
        `${FEED_API_BASE_URL}/analyze/book-notes?lang=${encodeURIComponent(lang)}`,
        { notes: trimmedNotes, title: book.title.trim(), author: book.author.trim() },
        MAX_BOOK_NOTES_MEANING_LENGTH,
        true,
        signal,
    );
}
