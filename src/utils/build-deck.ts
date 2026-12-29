import type { WordWithBook } from "@/models/word-entry";
import type { RoundSize } from "@/models/round-size";

import { shuffle } from "@/utils/random";

// Builds the Memory tab's practice-round deck from the saved-word pool (all words in the app).

/**
 * Builds a round from the word pool. Words not yet known this session come first;
 * known words only fill the remaining slots.
 *
 * @param words - The full saved-word pool to draw from.
 * @param size - How many words this round should have ("all" = every word).
 * @param knownThisSession - Lowercased word text marked "Knew it" so far this session.
 * @returns This round's deck, not-yet-known words first.
 */
export function buildDeck(words: WordWithBook[], size: RoundSize, knownThisSession: Set<string>): WordWithBook[] {
    /**
     * Checks whether a word was marked "Knew it" this session.
     *
     * @param word - The word to check.
     * @returns Whether it's already known.
     */
    const isKnown = (word: WordWithBook) => knownThisSession.has(word.word.trim().toLowerCase());
    const combined = [...shuffle(words.filter((w) => !isKnown(w))), ...shuffle(words.filter(isKnown))];
    return size === "all" ? combined : combined.slice(0, size);
}
