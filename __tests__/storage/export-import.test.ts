import AsyncStorage from "@react-native-async-storage/async-storage";

import type { WordBankExport } from "@/models/export-import";
import type { AnalysisHistoryEntry } from "@/models/sentence-analysis";
import type { ReadListBook } from "@/models/read-list-book";
import type { WordEntry } from "@/models/word-entry";
import type { WordStat } from "@/models/word-stat";

import { getAnalysisHistory, setAnalysisHistory } from "@/storage/analysis-storage";
import { ImportFormatError, parseImportFile } from "@/storage/backup/export-format";
import { applyImport, buildExport } from "@/storage/backup/export-import";
import { getMemoryStats, setMemoryStats } from "@/storage/memory-stats-storage";
import { getReadList, setReadList } from "@/storage/read-list-storage";
import { getWords, setWords } from "@/storage/words-storage";

const BOOK: ReadListBook = {
    key: "b1",
    title: "Dune",
    author: "Frank Herbert",
    year: "1965",
    cover_i: "12345",
    status: "read",
    addedAt: 1000,
    review: "Loved it",
    bookNotes: "Spice",
    rating: 5,
    bookNotesAnalysis: { meaning: "About spice", notes: "Spice", lang: "en", createdAt: 1500 },
    bookReviewAnalysis: { meaning: "Many readers agree", review: "Loved it", lang: "en", createdAt: 1600 },
};

const WORD: WordEntry = {
    word: "spice",
    phonetic: "/spaɪs/",
    partOfSpeech: "noun",
    definition: "A seasoning",
    exampleSentence: "Add some spice.",
    definitions: [
        { partOfSpeech: "noun", definition: "A seasoning", exampleSentence: "Add some spice." },
        { partOfSpeech: "verb", definition: "To season" },
    ],
    selectedDefinition: 0,
    sentence: "The spice must flow.",
    notes: "Key word",
    addedAt: 1100,
    sourceLanguage: "en",
};

const ANALYSIS: AnalysisHistoryEntry = {
    text: "Hello there",
    lang: "en",
    analysis: { meaning: "A greeting" },
    createdAt: 1200,
};
const STAT: WordStat = { word: "spice", stillLearning: 1, knewIt: 3, lastReviewedAt: 1300 };

/** Saves one book, word, analysis and memory stat on the "device". */
async function seed(): Promise<void> {
    await setReadList([BOOK]);
    await setWords(BOOK.key, [WORD]);
    await setAnalysisHistory([ANALYSIS]);
    await setMemoryStats([STAT]);
}

/**
 * Builds a backup file.
 *
 * @param overrides - The fields that differ from an empty, valid backup.
 * @returns The file's text.
 */
function backupFile(overrides: Record<string, unknown> = {}): string {
    return JSON.stringify({
        formatName: "word-bank-backup",
        formatVersion: 1,
        books: [],
        analyses: [],
        memoryStats: [],
        ...overrides,
    });
}

beforeEach(async () => {
    await AsyncStorage.clear();
});

describe("export, then import", () => {
    it("gives the same data back", async () => {
        await seed();
        const file = JSON.stringify(await buildExport());
        await AsyncStorage.clear();

        const parsed = parseImportFile(file);
        const result = await applyImport(parsed.data, "replace");

        expect(parsed).toMatchObject({ skippedBooks: 0, skippedWords: 0, skippedAnalyses: 0, skippedMemoryStats: 0 });
        expect(result).toEqual({ booksAdded: 1, booksMerged: 0, wordsAdded: 1, analysesAdded: 1, memoryStatsAdded: 1 });
        expect(await getReadList()).toEqual([BOOK]);
        expect(await getWords(BOOK.key)).toEqual([WORD]);
        expect(await getAnalysisHistory()).toEqual([ANALYSIS]);
        expect(await getMemoryStats()).toEqual([STAT]);
    });

    it("leaves out covers that only exist on this device", async () => {
        await setReadList([{ ...BOOK, cover_i: "file:///photo.jpg" }]);
        expect((await buildExport()).books[0].book.cover_i).toBe("");
    });
});

describe("applyImport", () => {
    const incoming: WordBankExport = {
        formatName: "word-bank-backup",
        formatVersion: 1,
        exportedAt: 0,
        appVersion: "1.0.0",
        books: [
            {
                book: { ...BOOK, review: "From the file" },
                words: [
                    { ...WORD, word: " SPICE ", sentence: "From the file" },
                    { ...WORD, word: "dune" },
                ],
            },
            { book: { ...BOOK, key: "b2", title: "Emma" }, words: [{ ...WORD, word: "ball" }] },
        ],
        analyses: [
            { ...ANALYSIS, text: "HELLO THERE" },
            { ...ANALYSIS, text: "Goodbye", createdAt: 9000 },
        ],
        memoryStats: [
            { ...STAT, knewIt: 99 },
            { ...STAT, word: "dune" },
        ],
    };

    it("merge adds what is new and keeps what is on the device", async () => {
        await seed();
        const result = await applyImport(incoming, "merge");

        expect(result).toEqual({ booksAdded: 1, booksMerged: 1, wordsAdded: 2, analysesAdded: 1, memoryStatsAdded: 1 });
        const books = await getReadList();
        expect(books.map((b) => b.key)).toEqual(["b1", "b2"]);
        expect(books[0]).toEqual(BOOK);
        expect(await getWords("b1")).toEqual([WORD, { ...WORD, word: "dune" }]);
        expect((await getWords("b2")).map((w) => w.word)).toEqual(["ball"]);
        expect((await getAnalysisHistory()).map((a) => a.text)).toEqual(["Goodbye", "Hello there"]);
        expect(await getMemoryStats()).toEqual([STAT, { ...STAT, word: "dune" }]);
    });

    it("replace removes what was on the device", async () => {
        await setReadList([{ ...BOOK, key: "old" }]);
        await setWords("old", [WORD]);
        await applyImport(incoming, "replace");

        expect((await getReadList()).map((b) => b.key)).toEqual(["b1", "b2"]);
        expect(await getWords("old")).toEqual([]);
    });
});

describe("parseImportFile with a broken file", () => {
    beforeEach(() => {
        jest.spyOn(console, "error").mockImplementation(() => {});
    });
    afterEach(() => {
        jest.restoreAllMocks();
    });

    it.each([
        ["invalid JSON", "{ not json", "valid JSON"],
        ["another app's JSON", JSON.stringify({ hello: "world" }), "doesn't look like a Word Bank backup"],
        ["no version", backupFile({ formatVersion: undefined }), "doesn't look like a Word Bank backup"],
        ["a newer version", backupFile({ formatVersion: 999 }), "newer version"],
    ])("rejects %s", (_name, raw, message) => {
        expect(() => parseImportFile(raw)).toThrow(ImportFormatError);
        expect(() => parseImportFile(raw)).toThrow(message);
    });

    it("drops and counts unreadable entries, and keeps the rest", () => {
        const parsed = parseImportFile(
            backupFile({
                books: [
                    { book: BOOK, words: [WORD, { definition: "no word" }, null] },
                    { book: { title: "No key" } },
                    "junk",
                ],
                analyses: [ANALYSIS, { text: "No analysis", lang: "en" }],
                memoryStats: [STAT, {}],
            }),
        );

        expect(parsed).toMatchObject({ skippedBooks: 2, skippedWords: 2, skippedAnalyses: 1, skippedMemoryStats: 1 });
        expect(parsed.data.books).toEqual([{ book: BOOK, words: [WORD] }]);
        expect(parsed.data.analyses).toEqual([ANALYSIS]);
        expect(parsed.data.memoryStats).toEqual([STAT]);
    });

    it("replaces invalid values with defaults", () => {
        const book = { key: "b1", title: "Dune", status: "nonsense", rating: 11, year: 1965 };
        const parsed = parseImportFile(backupFile({ books: [{ book }] }));

        expect(parsed.data.books[0].book).toMatchObject({ status: "want", author: "", year: "", cover_i: "" });
        expect(parsed.data.books[0].book.rating).toBeUndefined();
    });

    it("keeps quarter-star ratings and rounds anything in between", () => {
        const books = [3.25, 3.7, 4].map((rating) => ({ book: { ...BOOK, key: `b${rating}`, rating } }));
        const parsed = parseImportFile(backupFile({ books }));

        expect(parsed.data.books.map(({ book }) => book.rating)).toEqual([3.25, 3.75, 4]);
    });
});
