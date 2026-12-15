import { useEffect, useState } from 'react';

import { fetchWordSuggestions } from '@/utils/api/words-api';

const DEBOUNCE_MS = 250;
const MIN_CHARS = 2;
const MAX_SUGGESTIONS = 6;

/**
 * Debounced as-you-type dictionary suggestions for the add-word input. Aborts the
 * running request on every change, and fails silently.
 *
 * @param input - The current add-word field value.
 * @param languageCode - The dictionary language to search in.
 * @param enabled - Whether to fetch at all. Pass `false` for an empty result, e.g.
 * while the field is blurred or a word is being edited.
 * @returns Up to `MAX_SUGGESTIONS` matching words, or `[]` if disabled, too short,
 * or the request failed.
 */
export function useWordSuggestions(input: string, languageCode: string, enabled: boolean): string[] {
    const [suggestions, setSuggestions] = useState<string[]>([]);

    useEffect(() => {
        const query = input.trim().toLowerCase();
        if (!enabled || query.length < MIN_CHARS) {
            setSuggestions([]);
            return;
        }
        const controller = new AbortController();
        const timer = setTimeout(() => {
            fetchWordSuggestions(query, languageCode, MAX_SUGGESTIONS, controller.signal).then((words) => {
                if (!controller.signal.aborted) {
                    setSuggestions(words.slice(0, MAX_SUGGESTIONS));
                }
            });
        }, DEBOUNCE_MS);
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [input, languageCode, enabled]);

    return suggestions;
}
