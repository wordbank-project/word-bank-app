import AsyncStorage from "@react-native-async-storage/async-storage";
import type { WordEntry } from "@/models/word-entry";

import { getUserData, setJSON } from "@/storage/helpers";
import { SORT_MODE_KEY } from "@/storage/settings/words-list-storage";

export type { WordEntry, EditDraft } from "@/models/word-entry";

const WORDS_KEY_PREFIX = "words_";

/**
 * Builds the storage key for a book's words.
 *
 * @param bookKey - The book's key.
 * @returns The storage key.
 */
function wordKey(bookKey: string): string {
    return `${WORDS_KEY_PREFIX}${bookKey}`;
}

/**
 * Loads a book's saved words.
 *
 * @param bookKey - The book's key.
 * @returns The words, or `[]` if there are none.
 * @throws StorageError if they can't be read.
 */
export async function getWords(bookKey: string): Promise<WordEntry[]> {
    return getUserData<WordEntry[]>(wordKey(bookKey), []);
}

/**
 * Saves a book's words, replacing the ones that were there.
 *
 * @param bookKey - The book's key.
 * @param words - The full new list of words.
 * @throws StorageError if the words together are too large. Nothing is saved then.
 */
export async function setWords(bookKey: string, words: WordEntry[]): Promise<void> {
    await setJSON(
        wordKey(bookKey),
        words,
        "This book has reached the most words that can be saved on this device. This change wasn't saved.",
    );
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
 * Finds the storage keys of all saved words, also of books that are no longer on the read list.
 *
 * @returns The storage keys.
 */
async function getAllWordKeys(): Promise<string[]> {
    const keys: readonly string[] = await AsyncStorage.getAllKeys();
    return keys.filter((key) => key.startsWith(WORDS_KEY_PREFIX) && key !== SORT_MODE_KEY);
}

/**
 * Checks whether any words are stored, also of books that are no longer on the read list.
 *
 * @returns `true` if there is at least one book with stored words.
 */
export async function hasStoredWords(): Promise<boolean> {
    return (await getAllWordKeys()).length > 0;
}

/**
 * Removes all words of every book. That includes words left behind by older versions, which
 * kept them when a book was removed in the Library.
 */
export async function removeAllWords(): Promise<void> {
    const keys: string[] = await getAllWordKeys();
    if (keys.length === 0) {
        return;
    }
    await AsyncStorage.multiRemove(keys);
}

/**
 * Counts the words of many books at once, in a single storage read instead of one per book.
 * That keeps the Read List fast as it grows.
 *
 * @param bookKeys - The keys of the books.
 * @returns The number of words per book key. A book whose words can't be read is left out.
 */
export async function getWordCounts(bookKeys: string[]): Promise<Record<string, number>> {
    if (bookKeys.length === 0) {
        return {};
    }
    const counts: Record<string, number> = {};
    let pairs: readonly (readonly [string, string | null])[];
    try {
        pairs = await AsyncStorage.multiGet(bookKeys.map(wordKey));
    } catch (error) {
        // One unreadable book fails the whole read, so read them one by one.
        console.error("[words-storage] Failed to read all word counts at once:", error);
        for (const bookKey of bookKeys) {
            const words = await getWords(bookKey).catch(() => null);
            if (words) {
                counts[bookKey] = words.length;
            }
        }
        return counts;
    }
    pairs.forEach(([, raw], i) => {
        try {
            counts[bookKeys[i]] = raw ? (JSON.parse(raw) as unknown[]).length : 0;
        } catch (error) {
            console.error(`[words-storage] Failed to read word count for "${bookKeys[i]}":`, error);
        }
    });
    return counts;
}
