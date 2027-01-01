// Word translation for the book screen's "Translate to". Uses Google Translate's
// unofficial endpoint: free, no key, and better for single words than the free keyed
// alternatives. It's undocumented, so any failure resolves to null instead of throwing.

import { isAbortError } from "@/utils/is-abort-error";

const TRANSLATE_TIMEOUT_MS = 4000;

type TranslateSegment = [translated: string, original: string, ...rest: unknown[]];
type TranslateResponse = [TranslateSegment[], ...unknown[]];

/**
 * Translates a single word. The endpoint echoes back words it can't translate; that
 * counts as a failure too.
 *
 * @param word - The word to translate.
 * @param from - The source language code (ISO 639).
 * @param to - The target language code (ISO 639).
 * @param signal - Cancels a superseded request.
 * @returns The translated word, or `null` on any failure.
 */
export async function translateWord(
    word: string,
    from: string,
    to: string,
    signal?: AbortSignal,
): Promise<string | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TRANSLATE_TIMEOUT_MS);
    /** Passes the caller's abort on to this request. */
    const onOuterAbort = (): void => controller.abort();
    signal?.addEventListener("abort", onOuterAbort);
    try {
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(from)}&tl=${encodeURIComponent(to)}&dt=t&q=${encodeURIComponent(word)}`;
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) {
            return null;
        }
        const data = (await res.json()) as TranslateResponse;
        const segments = data?.[0] ?? [];
        const translated = segments
            .map((seg) => seg[0])
            .join("")
            .trim();

        if (!translated || translated.toLowerCase() === word.trim().toLowerCase()) {
            return null; // empty or just echoed the input back — no real translation
        }
        return translated;
    } catch (error) {
        if (!isAbortError(error)) {
            console.error(error);
        }
        return null; // includes AbortError
    } finally {
        clearTimeout(timer);
        signal?.removeEventListener("abort", onOuterAbort);
    }
}
