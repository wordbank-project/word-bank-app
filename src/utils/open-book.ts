import { router } from "expo-router";

import type { BookNavParams } from "@/models/book-nav";
import type { BookTextKind } from "@/models/book-text-kind";
import type { ReadListBook } from "@/models/read-list-book";

// Ignore re-taps while a push is still transitioning — rapid taps on a list
// item would otherwise stack the book screen once per tap.
let lastOpenAt = 0;
const OPEN_COOLDOWN_MS = 800;

/**
 * Opens the book screen. Ignores a second call within the cooldown.
 *
 * @remarks
 * On web everything in `book` ends up in the URL, so pass only the fields of BookNavParams.
 * Use openSavedBook for a whole ReadListBook.
 *
 * @param book - The navigation params for the book.
 */
export function openBook(book: BookNavParams): void {
    const now = Date.now();
    if (now - lastOpenAt < OPEN_COOLDOWN_MS) {
        return;
    }
    lastOpenAt = now;
    router.push({
        pathname: '/book' as any,
        params: book,
    });
}

/**
 * Opens a book from the read list, optionally scrolled straight to its review or notes card.
 *
 * @param book - The saved book to open.
 * @param section - The card to scroll to. Omit to open at the top.
 */
export function openSavedBook(book: ReadListBook, section?: BookTextKind): void {
    openBook({
        key: book.key,
        title: book.title,
        author: book.author,
        year: book.year,
        cover_i: book.cover_i,
        focusSection: section,
    });
}
