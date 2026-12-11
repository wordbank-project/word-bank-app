// Finds the cover of a suggested book on the Custom Book screen. The AI suggestions
// only give a title, author and year: a cover id is OpenLibrary's own number, so it
// has to be looked up there. A cover is a nice extra, so this never throws and
// resolves to null on any failure.

import { isAbortError } from '@/utils/is-abort-error';

const API_URL = 'https://openlibrary.org/search.json';
const COVER_TIMEOUT_MS = 8_000;

/**
 * Looks up a book's OpenLibrary cover id by title and author.
 *
 * @param {string} title The book's title.
 * @param {string} author The book's author.
 * @param {AbortSignal} [signal] Optional signal to cancel the request.
 * @returns {Promise<number | null>} The cover id, or `null` if there's none or on any failure.
 *
 */
export async function fetchCoverId(title: string, author: string, signal?: AbortSignal): Promise<number | null> {
    const controller: AbortController = new AbortController();
    const timer: ReturnType<typeof setTimeout> = setTimeout(() => controller.abort(), COVER_TIMEOUT_MS);
    const onOuterAbort = () => controller.abort();
    signal?.addEventListener('abort', onOuterAbort);
    try {
        const url = `${API_URL}?title=${encodeURIComponent(title)}&author=${encodeURIComponent(author)}&limit=1&fields=cover_i`;
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) {
            return null;
        }
        const data = await res.json();
        const coverId: unknown = data?.docs?.[0]?.cover_i;
        console.log("coverId:", coverId);

        return typeof coverId === 'number' ? coverId : null;
    } catch (error) {
        if (!isAbortError(error)) {
            console.error(error);
        }
        return null; // includes AbortError
    } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onOuterAbort);
    }
}
