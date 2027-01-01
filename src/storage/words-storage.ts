import AsyncStorage from "@react-native-async-storage/async-storage";
import type { WordEntry } from "@/models/word-entry";

import { getJSON, setJSON } from "@/storage/helpers";

export type { WordEntry, EditDraft } from "@/models/word-entry";

/**
 * Builds the storage key for a book's words.
 *
 * @param bookKey - The book's key.
 * @returns The storage key.
 */
function wordKey(bookKey: string): string {
    return `words_${bookKey}`;
}

/**
 * Loads a book's saved words.
 *
 * @param bookKey - The book's key.
 * @returns The words, or `[]` if there are none or they can't be read.
 */
export async function getWords(bookKey: string): Promise<WordEntry[]> {
    return getJSON<WordEntry[]>(wordKey(bookKey), []);
}

/**
 * Saves a book's words, replacing the ones that were there.
 *
 * @param bookKey - The book's key.
 * @param words - The full new list of words.
 */
export async function setWords(bookKey: string, words: WordEntry[]): Promise<void> {
    await setJSON(wordKey(bookKey), words);
}

/**
 * Removes all words of the given books, in a single storage call.
 *
 * @param bookKeys - The keys of the books.
 */
export async function removeWords(bookKeys: string[]): Promise<void> {
    if (bookKeys.length === 0) {
        return;
    }
    await AsyncStorage.multiRemove(bookKeys.map(wordKey));
}

/**
 * Counts the words of many books at once, in a single storage read instead of one per book.
 * That keeps the Read List fast as it grows.
 *
 * @param bookKeys - The keys of the books.
 * @returns The number of words per book key. It's 0 for a book whose words can't be read.
 */
export async function getWordCounts(bookKeys: string[]): Promise<Record<string, number>> {
    if (bookKeys.length === 0) {
        return {};
    }
    const pairs = await AsyncStorage.multiGet(bookKeys.map(wordKey));
    const counts: Record<string, number> = {};
    pairs.forEach(([, raw], i) => {
        try {
            counts[bookKeys[i]] = raw ? (JSON.parse(raw) as unknown[]).length : 0;
        } catch (error) {
            console.error(`[words-storage] Failed to read word count for "${bookKeys[i]}":`, error);
            counts[bookKeys[i]] = 0;
        }
    });
    return counts;
}
