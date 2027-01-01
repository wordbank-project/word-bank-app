import AsyncStorage from "@react-native-async-storage/async-storage";

import type { ReadListBook, ReadListFilter, ReadStatus } from "@/models/read-list-book";
import { READ_LIST_FILTERS } from "@/models/read-list-book";
import { WordWithBook } from "@/models/word-entry";

import { clearAnalysisHistory } from "@/storage/analysis-storage";
import { clearMemoryStats } from "@/storage/memory-stats-storage";
import { liveRecords, trackChanges, type StoredList } from "@/storage/change-tracking";
import { getJSON, setJSON } from "@/storage/helpers";
import { getWords, removeAllWords, removeWords } from "@/storage/words-storage";

export type { ReadListBook, ReadStatus, ReadListFilter } from "@/models/read-list-book";

const READ_LIST_KEY = "read_list";

const READ_LIST_FILTER_KEY = "read_list_filter";

type StoredBooks = StoredList<ReadListBook, "key">;

/**
 * Loads the read list as it is in storage, so with what's left of deleted books. Books saved by
 * an older version are updated to the current shape first, and saved again.
 *
 * @returns The stored list, or `[]` if there is none or it can't be read.
 */
async function getStoredBooks(): Promise<StoredBooks> {
    const books = await getJSON<StoredBooks>(READ_LIST_KEY, []);

    // One-time migrations for books saved by older versions:
    //  - the "reading" status was renamed to "currently_reading"
    //  - the book-level "notes" field was renamed to "bookNotes"
    let changed = false;
    const migrated = books.map((book) => {
        if ("deletedAt" in book) {
            return book;
        }
        const legacy = book as ReadListBook & { notes?: string };

        let status = book.status;
        if ((status as string) === "reading") {
            status = "currently_reading" as ReadStatus;
        }

        const hasLegacyNotes = legacy.notes !== undefined && book.bookNotes === undefined;
        if (status === book.status && !hasLegacyNotes) {
            return book;
        }

        changed = true;
        const next: ReadListBook & { notes?: string } = { ...book, status };
        if (hasLegacyNotes) {
            next.bookNotes = legacy.notes;
            delete next.notes;
        }
        return next;
    });

    if (changed) {
        // Not setReadList: a migration isn't an edit, so it must not change `updatedAt`.
        await setJSON(READ_LIST_KEY, migrated);
    }
    return migrated;
}

/**
 * Loads the read list.
 *
 * @returns The books, or `[]` if there are none or they can't be read.
 */
export async function getReadList(): Promise<ReadListBook[]> {
    return liveRecords(await getStoredBooks());
}

/**
 * Saves the read list, replacing the one that was there. Also keeps track of what changed and
 * what was deleted, see trackChanges.
 *
 * @param books - The full new list of books.
 */
export async function setReadList(books: ReadListBook[]): Promise<void> {
    await setJSON(READ_LIST_KEY, trackChanges(await getStoredBooks(), books, "key", Date.now()));
}

/**
 * Loads every saved word across every book on the read list, each tagged with
 * its source book's info.
 *
 * @returns All words, denormalized with their book's
 * key/title/author/year/cover so callers can display or navigate without a second lookup.
 */
export async function getAllWords(): Promise<WordWithBook[]> {
    const books = await getReadList();
    const perBook = await Promise.all(books.map((book) => getWords(book.key)));
    return books.flatMap((book, i) =>
        perBook[i].map((word) => ({
            ...word,
            bookKey: book.key,
            bookTitle: book.title,
            bookAuthor: book.author,
            bookYear: book.year,
            bookCover: book.cover_i,
        })),
    );
}

/**
 * Adds a book to the top of the list, or updates it if it's already saved.
 *
 * @param book - The book, without `addedAt`: this function sets that for a new book, and keeps it for a saved one.
 * @returns The updated list.
 */
export async function upsertReadListBook(book: Omit<ReadListBook, "addedAt">): Promise<ReadListBook[]> {
    const books = await getReadList();
    const idx = books.findIndex((b) => b.key === book.key);

    if (idx >= 0) {
        // Already saved: update it but keep the original "added" date.
        books[idx] = { ...books[idx], ...book };
    } else {
        // New book: add it to the top and stamp the "added" date now.
        books.unshift({ ...book, addedAt: Date.now() });
    }

    await setReadList(books);
    return books;
}

/**
 * Removes a book from the read list, together with its words.
 *
 * @param bookKey - The book's key.
 * @returns The updated list.
 */
export async function removeReadListBook(bookKey: string): Promise<ReadListBook[]> {
    const books = await getReadList();
    const updated = books.filter((b) => b.key !== bookKey);
    // The book goes first: if the second step fails, no listed book has lost its words.
    await setReadList(updated);
    await removeWords([bookKey]);
    return updated;
}

/**
 * Changes a book's reading status.
 *
 * @param bookKey - The book's key.
 * @param status - The new status.
 * @returns The updated list.
 */
export async function setReadBookStatus(bookKey: string, status: ReadStatus): Promise<ReadListBook[]> {
    const books = await getReadList();
    const updatedReadBookStatus = books.map((book) => (book.key === bookKey ? { ...book, status } : book));
    await setReadList(updatedReadBookStatus);
    return updatedReadBookStatus;
}

/**
 * Saves an AI analysis on a book, leaving its other fields as they are in storage. The
 * request can take a while, so the book may have been edited or removed in the meantime.
 *
 * @param bookKey - The book the analysis belongs to. Nothing is saved if it's no longer on the list.
 * @param analysis - The notes or review analysis to save.
 */
export async function setBookAnalysis(
    bookKey: string,
    analysis: Pick<ReadListBook, "bookNotesAnalysis"> | Pick<ReadListBook, "bookReviewAnalysis">,
): Promise<void> {
    const books = await getReadList();
    await setReadList(books.map((book) => (book.key === bookKey ? { ...book, ...analysis } : book)));
}

/**
 * Delete all book data, including the read list, words, analysis history, and
 * Memory-tab practice stats. Nothing stays behind, also not which books or words were deleted.
 */
export async function clearAllBookData(): Promise<void> {
    await removeAllWords();
    await AsyncStorage.removeItem(READ_LIST_KEY);
    await clearAnalysisHistory();
    await clearMemoryStats();
}

/**
 * Reads back the saved read list filter.
 *
 * @returns The saved read list filter, or `null` if none is set
 * (or the value is unreadable/invalid) so the caller can fall back to the default.
 */
export async function getReadListFilter(): Promise<ReadListFilter | null> {
    try {
        const saved = await AsyncStorage.getItem(READ_LIST_FILTER_KEY);
        return READ_LIST_FILTERS.includes(saved as ReadListFilter) ? (saved as ReadListFilter) : null;
    } catch (error) {
        console.error(error);
        return null;
    }
}

/**
 * Saves the chosen read list filter.
 *
 * @param filter - The chosen filter to save.
 */
export async function setReadListFilter(filter: ReadListFilter): Promise<void> {
    await AsyncStorage.setItem(READ_LIST_FILTER_KEY, filter);
}
