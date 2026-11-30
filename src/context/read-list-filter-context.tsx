import { createContext, useContext, useEffect, useState, type ReactNode, type Context } from "react";

import type { ReadListFilter } from "@/models/read-list-book";
import { getReadListFilter, setReadListFilter } from "@/storage/read-list-storage";

// App-wide Read List status filter. Restored from AsyncStorage once on launch and
// persisted on every change. Shared through context (not the Read List's own
// useState) so any screen — book.tsx, custom-book.tsx, the Read List itself — can
// set it and the Read List shows it immediately, however it is navigated back to
// (back button, swipe, "Update read list", after creating a custom book).

export type ReadListFilterState = {
    filter: ReadListFilter;
    setFilter: (next: ReadListFilter) => void;
};

const ReadListFilterContext: Context<ReadListFilterState> = createContext<ReadListFilterState>({
    filter: 'all',
    setFilter: () => { },
});

/**
 * Provides the app-wide Read List filter to every screen below it.
 *
 * @param {{ children: ReactNode }} props The subtree that can read and update the filter.
 * @returns {JSX.Element} The provider wrapping `children`.
 *
 */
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
     * @param {ReadListFilter} next The filter to switch to.
     * @returns {void} Returns nothing.
     *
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
 * @returns {ReadListFilterState} `filter` ('all' until restored) and `setFilter`
 * (updates it everywhere and persists the choice).
 *
 */
export function useReadListFilter(): ReadListFilterState {
    return useContext(ReadListFilterContext);
}
