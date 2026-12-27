import { FEED_API_BASE_URL } from "@/utils/api/feed-api-base";

import { SuggestedBook, Suggestions } from "@/models/suggestion";

// The server fires two live LLM completions in parallel (Promise.all, no caching, no rate
// limit) to build this response, so a cold call costs one round trip, not two — but each list
// is verbose to generate (up to 80 words / 40 books), so keep it close to ANALYZE_TIMEOUT_MS
// rather than the usual 5s.
const SUGGESTIONS_TIMEOUT_MS = 7_000;

const MAX_WORDS = 80;
const MAX_BOOKS = 40;
const MAX_SENTENCES = 3;

const EMPTY: Suggestions = { words: [], books: [], sentences: [] };

// In-memory only: resets on app restart, no TTL. Never caches an empty/failed result, so a
// transiently-down (or cold-started) server gets retried on the next screen mount instead of
// being stuck empty for the rest of the session.
const cache = new Map<string, Suggestions>();

/**
 * Cleans a plain string list (words or sentences) out of the model's reply: keeps
 * only non-empty string entries, trimmed, capped at `max`.
 *
 * @param value - The raw `words`/`sentences` field from the server response.
 * @param max - The maximum number of entries to keep.
 * @returns The cleaned, trimmed strings, capped at `max`.
 */
function cleanList(value: unknown, max: number): string[] {
    if (!Array.isArray(value)) {
        return [];
    }
    const cleaned: string[] = [];
    for (const item of value) {
        if (typeof item !== "string") {
            continue;
        }
        const trimmed = item.trim();
        if (trimmed) {
            cleaned.push(trimmed);
        }
        if (cleaned.length >= max) {
            break;
        }
    }
    return cleaned;
}

/**
 * Cleans the server's book list: drops every entry that isn't a complete
 * `{ title, author, year }`.
 *
 * @param value - The raw `books` field from the server response.
 * @returns The cleaned suggestions, capped at `MAX_BOOKS`.
 */
function cleanBookList(value: unknown): SuggestedBook[] {
    if (!Array.isArray(value)) {
        return [];
    }
    const cleaned: SuggestedBook[] = [];
    for (const item of value) {
        if (typeof item !== "object" || item === null) {
            continue;
        }
        const { title, author, year } = item as Record<string, unknown>;
        if (typeof title !== "string" || typeof author !== "string") {
            continue;
        }
        const trimmedTitle = title.trim();
        const trimmedAuthor = author.trim();
        // The model sometimes gives the year as a number rather than a string.
        const trimmedYear = String(year ?? "").trim();
        if (!trimmedTitle || !trimmedAuthor || !trimmedYear) {
            continue;
        }
        cleaned.push({ title: trimmedTitle, author: trimmedAuthor, year: trimmedYear });
        if (cleaned.length >= MAX_BOOKS) {
            break;
        }
    }
    return cleaned;
}

/**
 * Rebuilds a `Suggestions` object from the server's raw JSON response, re-validating
 * every field client-side rather than trusting the network.
 *
 * @param data - The raw parsed JSON response body.
 * @returns The cleaned `words`/`books`/`sentences` lists, each `[]` if
 * `data` isn't a well-shaped object.
 */
function parseSuggestions(data: unknown): Suggestions {
    if (typeof data !== "object" || data === null) {
        return EMPTY;
    }
    const record = data as Record<string, unknown>;
    return {
        words: cleanList(record.words, MAX_WORDS),
        books: cleanBookList(record.books),
        sentences: cleanList(record.sentences, MAX_SENTENCES),
    };
}

/**
 * Fetches AI-generated example words, books and sentences for a language. Never throws.
 *
 * @remarks
 * Non-empty results are cached in memory per `lang` for the app session. A `429` is
 * logged with `console.warn`, since the UI has nowhere to show it.
 *
 * @param lang - The language code to get suggestions for. Defaults to `'en'`.
 * @returns The suggestions, or three empty lists on any failure.
 */
export async function fetchSuggestions(lang = "en"): Promise<Suggestions> {
    const cached = cache.get(lang);
    if (cached) {
        return cached;
    }

    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), SUGGESTIONS_TIMEOUT_MS);
        try {
            const res = await fetch(`${FEED_API_BASE_URL}/suggestions?lang=${encodeURIComponent(lang)}`, {
                signal: controller.signal,
            });
            if (res.status === 429) {
                console.warn(
                    `[suggestions-api] rate limited (429) for lang="${lang}" — using the built-in suggestions`,
                );
                return EMPTY;
            }
            if (!res.ok) {
                return EMPTY;
            }
            const data = (await res.json()) as unknown;
            const parsed = parseSuggestions(data);
            if (parsed.words.length > 0 || parsed.books.length > 0 || parsed.sentences.length > 0) {
                cache.set(lang, parsed);
            }
            return parsed;
        } finally {
            clearTimeout(timeout);
        }
    } catch {
        return EMPTY;
    }
}
