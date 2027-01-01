import {
    CURRENT_FORMAT_VERSION,
    EXPORT_FORMAT_NAME,
    mergeAnalyses,
    mergeMemoryStats,
    mergeWords,
    stripLocalCoverUri,
} from "@/storage/backup/export-format";
import { getAnalysisHistory, setAnalysisHistory } from "@/storage/analysis-storage";
import { clearAllBookData, getReadList, ReadListBook, setReadList } from "@/storage/read-list-storage";
import { getMemoryStats, setMemoryStats } from "@/storage/memory-stats-storage";
import { toStorableJSON } from "@/storage/helpers";
import { StorageError } from "@/storage/storage-error";
import { getWords, setWords } from "@/storage/words-storage";

import type { WordEntry } from "@/models/word-entry";
import type { ExportedBook, ImportMode, ImportResult, WordBankExport } from "@/models/export-import";

import { version as appVersion } from "../../../package.json";
import { WordStat } from "@/models/word-stat";
import { AnalysisHistoryEntry } from "@/models/sentence-analysis";

// The AsyncStorage side of backup export/import: builds a WordBankExport from the
// current library, and applies a parsed one (merge or replace). The file format and
// merge logic are in export-format.ts.

/**
 * Checks that everything an import is about to write can be read back later. Runs before the
 * first write, so that an import that doesn't fit changes nothing.
 *
 * @param books - The full read list to save.
 * @param words - The words to save, per book.
 * @param others - The other lists to save.
 * @throws StorageError if something is too large.
 */
function checkImportFits(books: ReadListBook[], words: Map<string, WordEntry[]>, others: unknown[]): void {
    for (const book of books) {
        toStorableJSON(
            words.get(book.key) ?? [],
            `"${book.title}" has more words than can be saved on this device. Nothing was changed.`,
        );
    }
    for (const list of [books, ...others]) {
        toStorableJSON(list, "This backup is too large for this device. Nothing was changed.");
    }
}

/**
 * Checks whether this device has any saved data. Without any, merge and replace do the
 * same, so the import skips that question.
 *
 * @returns `true` if at least one book, analysis, or memory stat is saved, also if it can't be read.
 */
export async function hasExistingData(): Promise<boolean> {
    try {
        const lists = await Promise.all([getReadList(), getAnalysisHistory(), getMemoryStats()]);
        return lists.some((list) => list.length > 0);
    } catch (error) {
        if (error instanceof StorageError) {
            return true;
        }
        throw error;
    }
}

/**
 * Snapshots every book, its words, the sentence-analysis history, and the
 * Memory tab's per-word practice stats into an exportable backup, stripping
 * any cover image that's local to this device (see stripLocalCoverUri).
 *
 * @returns The full backup, ready to be written to a file.
 * @throws StorageError if something can't be read, as the backup would be incomplete.
 */
export async function buildExport(): Promise<WordBankExport> {
    const books: ReadListBook[] = await getReadList();
    const exportedBooks: ExportedBook[] = await Promise.all(
        books.map(async (book: ReadListBook) => ({
            book: { ...book, cover_i: stripLocalCoverUri(book.cover_i) },
            words: await getWords(book.key).catch(() => {
                throw new StorageError(
                    `The words of "${book.title}" couldn't be read, so no backup was made. It would have been incomplete.`,
                );
            }),
        })),
    );
    const analyses: AnalysisHistoryEntry[] = await getAnalysisHistory();
    const memoryStats: WordStat[] = await getMemoryStats();

    return {
        formatName: EXPORT_FORMAT_NAME,
        formatVersion: CURRENT_FORMAT_VERSION,
        exportedAt: Date.now(),
        appVersion,
        books: exportedBooks,
        analyses,
        memoryStats,
    };
}

/**
 * Applies a parsed backup to on-device storage, either merging it on top of
 * the existing books/words/analyses or replacing everything with the file's
 * contents.
 *
 * @param data - The sanitized backup data to apply (see parseImportFile).
 * @param mode - "merge" to add on top of existing data (existing data always wins on conflicts), "replace" to wipe first and restore exactly.
 * @returns How many books/words/analyses/memory stats were added or merged.
 * @throws StorageError if the result doesn't fit, or the current data can't be read. Nothing is changed then.
 */
export async function applyImport(data: WordBankExport, mode: ImportMode): Promise<ImportResult> {
    if (mode === "replace") {
        const books = data.books.map((entry: ExportedBook) => entry.book);
        const words = new Map(data.books.map((entry: ExportedBook) => [entry.book.key, entry.words]));
        checkImportFits(books, words, [data.analyses, data.memoryStats]);

        // Wipes the read list, every book's words, the analysis history, and
        // the memory stats — all four are restored from the file right after,
        // so this is correct (not just "book data" being cleared, everything
        // the backup carries is).
        await clearAllBookData();
        await Promise.all(data.books.map((entry: ExportedBook) => setWords(entry.book.key, entry.words)));
        await setReadList(books);
        await setAnalysisHistory(data.analyses);
        await setMemoryStats(data.memoryStats);

        const wordsAdded = data.books.reduce((sum, entry) => sum + entry.words.length, 0);
        return {
            booksAdded: data.books.length,
            booksMerged: 0,
            wordsAdded,
            analysesAdded: data.analyses.length,
            memoryStatsAdded: data.memoryStats.length,
        };
    }

    // merge mode: add new books/words/analyses/memory stats on top of existing ones,
    // but never overwrite anything already on-device. Existing data always wins on conflicts.
    // First work out the full result, and only then write it.

    const existingBooks: ReadListBook[] = await getReadList();
    const existingKeys: Set<string> = new Set(existingBooks.map((b) => b.key));
    const nextBooks: ReadListBook[] = [...existingBooks];
    const wordsToSave: Map<string, WordEntry[]> = new Map();
    let booksAdded: number = 0;
    let booksMerged: number = 0;
    let wordsAdded: number = 0;

    for (const entry of data.books) {
        if (!existingKeys.has(entry.book.key)) {
            // New book: add it (and its words) as-is from the file.
            nextBooks.push(entry.book);
            wordsToSave.set(entry.book.key, entry.words);
            booksAdded++;
            wordsAdded += entry.words.length;
            continue;
        }
        // Already on-device: its review/bookNotes/rating/status are left
        // untouched — only its words are merged, and the existing word always
        // wins over an incoming copy (see mergeWords).
        const existingWords = await getWords(entry.book.key);
        const { merged, added } = mergeWords(existingWords, entry.words);
        if (added > 0) {
            wordsToSave.set(entry.book.key, merged);
        }
        booksMerged++;
        wordsAdded += added;
    }

    const existingAnalyses: AnalysisHistoryEntry[] = await getAnalysisHistory();

    const { merged: mergedAnalyses, added: analysesAdded } = mergeAnalyses(existingAnalyses, data.analyses);
    const existingMemoryStats: WordStat[] = await getMemoryStats();
    const { merged: mergedMemoryStats, added: memoryStatsAdded } = mergeMemoryStats(
        existingMemoryStats,
        data.memoryStats,
    );

    checkImportFits(nextBooks, wordsToSave, [mergedAnalyses, mergedMemoryStats]);

    for (const [bookKey, words] of wordsToSave) {
        await setWords(bookKey, words);
    }
    await setReadList(nextBooks);
    if (analysesAdded > 0) {
        await setAnalysisHistory(mergedAnalyses);
    }
    if (memoryStatsAdded > 0) {
        await setMemoryStats(mergedMemoryStats);
    }

    return { booksAdded, booksMerged, wordsAdded, analysesAdded, memoryStatsAdded };
}
