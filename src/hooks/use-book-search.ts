import type { Book } from "@/models/book";
import { isAbortError } from "@/utils/is-abort-error";
import { useRef, useState } from "react";

const PAGE_SIZE = 20;
const API_URL = "https://openlibrary.org/search.json";
// Only the fields the UI uses — keeps the OpenLibrary response small and fast.
const SEARCH_FIELDS = "key,title,author_name,first_publish_year,cover_i";

export type BookSearchState = {
    books: Book[];
    loading: boolean;
    loadingMore: boolean;
    searched: boolean;
    loadMoreError: boolean;
    query: string;
    search: (query: string) => void;
    loadMore: () => void;
    retryLoadMore: () => void;
};

/**
 * Searches OpenLibrary for books, one page at a time.
 *
 * @returns The results, the loading and error state, and the functions to search and load more.
 */
export function useBookSearch(): BookSearchState {
    const [books, setBooks] = useState<Book[]>([]);
    const [loading, setLoading] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [searched, setSearched] = useState(false);
    const [loadMoreError, setLoadMoreError] = useState(false);
    const [query, setQuery] = useState<string>("");

    // Refs hold pagination state so onEndReached closures always read current values
    const offsetRef = useRef(0);
    const totalRef = useRef(0);
    const activeQueryRef = useRef("");
    const abortRef = useRef<AbortController | null>(null);

    /**
     * Starts a new search, and cancels the one that is still running. Does nothing when empty.
     *
     * @param query - The text to search for.
     */
    async function search(query: string): Promise<void> {
        const trimmed = query.trim();
        if (!trimmed) {
            return;
        }

        abortRef.current?.abort();
        abortRef.current = new AbortController();

        activeQueryRef.current = trimmed;
        offsetRef.current = 0;
        totalRef.current = 0;

        setLoading(true);
        setSearched(true);
        setBooks([]);
        setLoadMoreError(false);
        setQuery(trimmed);

        try {
            const res = await fetch(
                `${API_URL}?q=${encodeURIComponent(trimmed)}&fields=${SEARCH_FIELDS}&limit=${PAGE_SIZE}&offset=0`,
                { signal: abortRef.current.signal },
            );
            const data = await res.json();
            const results: Book[] = data.docs ?? [];
            setBooks(results);
            totalRef.current = data.numFound ?? 0;
            offsetRef.current = results.length;
        } catch (e) {
            if (isAbortError(e)) {
                return;
            }
            setBooks([]);
        } finally {
            setLoading(false);
        }
    }

    /** Loads the next page of the current search and adds it to the results. */
    async function fetchNextPage(): Promise<void> {
        setLoadingMore(true);
        setLoadMoreError(false);
        try {
            const res = await fetch(
                `${API_URL}?q=${encodeURIComponent(activeQueryRef.current)}&fields=${SEARCH_FIELDS}&limit=${PAGE_SIZE}&offset=${offsetRef.current}`,
                { signal: abortRef.current?.signal },
            );
            const data = await res.json();
            const results: Book[] = data.docs ?? [];
            setBooks((prev) => [...prev, ...results]);
            offsetRef.current += results.length;
        } catch (e) {
            if (isAbortError(e)) {
                return;
            }
            setLoadMoreError(true);
        } finally {
            setLoadingMore(false);
        }
    }

    /** Loads the next page when the list reaches its end. Waits for `retryLoadMore` after an error. */
    function loadMore(): void {
        if (loadingMore || loading || loadMoreError || offsetRef.current >= totalRef.current) {
            return;
        }
        fetchNextPage();
    }

    /** Tries the next page again after it failed to load. */
    function retryLoadMore(): void {
        if (loadingMore || loading || offsetRef.current >= totalRef.current) {
            return;
        }
        fetchNextPage();
    }

    return { books, loading, loadingMore, searched, loadMoreError, query, search, loadMore, retryLoadMore };
}
