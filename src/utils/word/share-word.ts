import type { WordEntry } from "@/models/word-entry";
import { getWordSharing, setWordSharing } from "@/storage/settings/word-sharing-storage";
import { alertDialog } from "@/utils/dialogs/alert-dialog";
import { postWordToFeed } from "@/utils/api/words-feed-api";

/**
 * Asks whether saved words may be shared on the public word wall.
 *
 * @returns `true` after Share, `false` after Keep private. Nothing else closes the dialog.
 */
function askToShareWords(): Promise<boolean> {
    return new Promise((resolve, reject) => {
        alertDialog(
            "Share your words?",
            "The words you save can appear on the public word wall on wordbankapp.com. Only the word and its dictionary information are sent, never your books, sentences or notes.\n\nYou can change this at any time under More.",
            {
                confirmLabel: "Share",
                cancelLabel: "Keep private",
                mustChoose: true,
                onAcknowledge: () => resolve(true),
                onCancel: () => resolve(false),
            },
        ).catch(reject);
    });
}

/**
 * Shares a saved word on the public word wall, if the user agreed to that. Asks them the first
 * time, and remembers the answer. Never throws, so it can't affect saving the word.
 *
 * @param entry - The saved word. Only the word and its dictionary values are sent.
 * @returns Resolves once the user has answered, or right away if they already did.
 */
export async function shareWord(entry: WordEntry): Promise<void> {
    try {
        let sharing: boolean | null = await getWordSharing();
        if (sharing === null) {
            sharing = await askToShareWords();
            await setWordSharing(sharing);
        }
        if (!sharing) {
            return;
        }
        postWordToFeed(entry.word, {
            definition: entry.definition,
            partOfSpeech: entry.partOfSpeech,
            phonetic: entry.phonetic,
        });
    } catch (error) {
        console.error(error);
    }
}
