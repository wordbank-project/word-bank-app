import { createContext, useContext, useEffect, useState, type ReactNode, type Context } from "react";

import type { ReadListFilter } from "@/models/read-list-book";
import { getReadListFilter, setReadListFilter } from "@/storage/read-list-storage";

// The Read List's status filter, restored once on launch and saved on every change.
// In a context, so book.tsx and custom-book.tsx can set it too, and the Read List
// shows it however the user gets back there.

export type ReadListFilterState = {
    filter: ReadListFilter;
    setFilter: (next: ReadListFilter) => void;
};

const ReadListFilterContext: Context<ReadListFilterState> = createContext<ReadListFilterState>({
    filter: 'all',
    setFilter: () => { },
});

/** Provides the app-wide Read List filter to every screen below it. */
export function ReadListFilterProvider({ children }: { children: ReactNode }) {
    const [filter, setFilterState] = useState<ReadListFilter>('all'); // Initial value is All books in the read-list.tsx

    useEffect(() => {
        getReadListFilter().then((storedFilter: ReadListFilter | null) => {
            if (storedFilter) {
                setFilterState(storedFilter);
            }
        });
    }, []);

    /**
     * Updates the app-wide Read List filter and persists it for the next launch.
     *
     * @param next - The filter to switch to.
     */
    function setFilter(next: ReadListFilter): void {
        setFilterState(next);
        setReadListFilter(next)
            .catch((error) => (console.error(error)));
    }

    return (
        <ReadListFilterContext.Provider value={{ filter, setFilter }}>
            {children}
        </ReadListFilterContext.Provider>
    );
}

/**
 * Reads (and can update) the app-wide Read List filter.
 *
 * @returns `filter` ('all' until restored) and `setFilter`
 * (updates it everywhere and persists the choice).
 */
export function useReadListFilter(): ReadListFilterState {
    return useContext(ReadListFilterContext);
}
