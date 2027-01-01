import { getJSON, setJSON } from "@/storage/helpers";

// Remembers whether the user wants their saved words on the public word wall. A setting, so
// clearAllBookData leaves it alone. The key must not start with "words_", see removeAllWords.

const WORD_SHARING_KEY = "share_saved_words";

/**
 * Reads back whether saved words may be shared on the word wall.
 *
 * @returns The user's choice, or `null` if they haven't been asked yet (or it can't be read).
 */
export async function getWordSharing(): Promise<boolean | null> {
    const saved = await getJSON<unknown>(WORD_SHARING_KEY, null);
    return typeof saved === "boolean" ? saved : null;
}

/**
 * Saves whether saved words may be shared on the word wall.
 *
 * @param enabled - Whether to share them.
 */
export async function setWordSharing(enabled: boolean): Promise<void> {
    await setJSON(WORD_SHARING_KEY, enabled);
}
