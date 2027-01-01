import AsyncStorage from "@react-native-async-storage/async-storage";
import type { WordEntry } from "@/models/word-entry";

import { liveRecords, trackChanges, type StoredList } from "@/storage/change-tracking";
import { getJSON, setJSON } from "@/storage/helpers";
import { SORT_MODE_KEY } from "@/storage/settings/words-list-storage";

export type { WordEntry, EditDraft } from "@/models/word-entry";

const WORDS_KEY_PREFIX = "words_";

type StoredWords = StoredList<WordEntry, "word">;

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
 * @returns The words, or `[]` if there are none or they can't be read.
 */
export async function getWords(bookKey: string): Promise<WordEntry[]> {
    return liveRecords(await getJSON<StoredWords>(wordKey(bookKey), []));
}

/**
 * Saves a book's words, replacing the ones that were there. Also keeps track of what changed
 * and what was deleted, see trackChanges.
 *
 * @param bookKey - The book's key.
 * @param words - The full new list of words.
 */
export async function setWords(bookKey: string, words: WordEntry[]): Promise<void> {
    const stored = await getJSON<StoredWords>(wordKey(bookKey), []);
    await setJSON(wordKey(bookKey), trackChanges(stored, words, "word", Date.now()));
}

/**
 * Removes all words of the given books, in a single storage call. Doesn't keep track of the
 * separate words: the deleted book already says that they are gone.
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
            counts[bookKeys[i]] = raw ? liveRecords(JSON.parse(raw) as StoredWords).length : 0;
        } catch (error) {
            console.error(`[words-storage] Failed to read word count for "${bookKeys[i]}":`, error);
            counts[bookKeys[i]] = 0;
        }
    });
    return counts;
}
