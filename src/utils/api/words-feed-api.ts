import { FEED_API_BASE_URL, FEED_REQUEST_TIMEOUT_MS } from '@/utils/api/feed-api-base';
import type { FeedWordMeta } from '@/models/feed-word-meta';

// Client for word-bank-server's public words feed (`/v1/words`): adds a saved word, and
// reads back the most-saved ones.
//
// Privacy: only the word and its public dictionary values are ever sent. Never the book,
// language, sentence, notes, or who the user is.

/**
 * Adds a word and its public dictionary values to the words feed.
 *
 * @remarks
 * Fire-and-forget: it returns right away, never throws, and ignores any failure, so it
 * can't affect adding a word.
 *
 * @param word - The word to contribute.
 * @param meta - Its public definition, part of speech and phonetic.
 */
export function postWordToFeed(word: string, meta: FeedWordMeta = {}): void {
    try {
        if (!word?.trim()) {
            return;
        }

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), FEED_REQUEST_TIMEOUT_MS);

        fetch(`${FEED_API_BASE_URL}/words`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                word: word.trim().toLowerCase(),
                definition: meta.definition?.trim() || undefined,
                partOfSpeech: meta.partOfSpeech?.trim() || undefined,
                phonetic: meta.phonetic?.trim() || undefined,
            }),
            signal: controller.signal,
        })
            .catch(() => { })
            .finally(() => clearTimeout(timeout));
    } catch (error) {
        // Swallow everything (e.g. a synchronous fetch/JSON failure) — must never throw.
        console.error(error);
    }
}

type WordRow = { word: string; count: number };

/**
 * Fetches the most-saved words of all time. Only reads the public list, and never throws.
 *
 * @param limit - How many words to return, most-saved first. Defaults to 50.
 * @returns The most-saved words, or `[]` on any failure.
 */
export async function fetchMostSavedWords(limit = 50): Promise<string[]> {
    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), FEED_REQUEST_TIMEOUT_MS);
        try {
            const res: Response = await fetch(
                `${FEED_API_BASE_URL}/words?order=top&limit=${limit}`,
                { signal: controller.signal },
            );
            if (!res.ok) {
                return [];
            }
            const data: WordRow[] = (await res.json()) as WordRow[];
            return Array.isArray(data) ? data.map((row: WordRow) => row.word).filter(Boolean) : [];
        } finally {
            clearTimeout(timeout);
        }
    } catch (error) {
        // Network error, abort, or bad JSON — caller keeps its fallback list.
        console.error(error)
        return [];
    }
}
