import type { WordWithBook } from "@/models/word-entry";

import { buildDeck } from "@/utils/word/build-deck";

/**
 * Builds a saved word with only its text filled in.
 *
 * @param word - The word.
 * @returns The saved word.
 */
function savedWord(word: string): WordWithBook {
    return {
        word,
        partOfSpeech: "",
        definition: "",
        bookKey: "",
        bookTitle: "",
        bookAuthor: "",
        bookYear: "",
        bookCover: "",
    };
}

const POOL = ["one", "two", "Three", "four"].map(savedWord);

/**
 * Lists the words of a deck in a fixed order, as decks are shuffled.
 *
 * @param deck - The deck.
 * @returns Its words, sorted.
 */
function sortedWords(deck: WordWithBook[]): string[] {
    return deck.map((w) => w.word).sort();
}

describe("buildDeck", () => {
    it("uses every word for 'all', and for a round bigger than the pool", () => {
        expect(sortedWords(buildDeck(POOL, "all", new Set()))).toEqual(["Three", "four", "one", "two"]);
        expect(buildDeck(POOL, 10, new Set())).toHaveLength(4);
    });

    it("picks words that aren't known yet first", () => {
        const deck = buildDeck(POOL, 2, new Set(["one", "three"]));
        expect(sortedWords(deck)).toEqual(["four", "two"]);
    });

    it("fills the rest of the round with known words", () => {
        const deck = buildDeck(POOL, 3, new Set(["one", "two", "three"]));
        expect(deck).toHaveLength(3);
        expect(deck[0].word).toBe("four");
    });

    it("gives an empty deck for an empty pool, and leaves the pool as it was", () => {
        expect(buildDeck([], 5, new Set())).toEqual([]);
        buildDeck(POOL, "all", new Set());
        expect(POOL.map((w) => w.word)).toEqual(["one", "two", "Three", "four"]);
    });
});
