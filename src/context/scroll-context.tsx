import { createContext, useCallback, useContext, useState } from "react";

type ScrollContextType = {
    scrollY: number;
    setScrollY: (y: number) => void;
    scrollToTop: (() => void) | null;
    setScrollToTop: (fn: (() => void) | null) => void;
};

const ScrollContext = createContext<ScrollContextType>({
    scrollY: 0,
    setScrollY: () => {},
    scrollToTop: null,
    setScrollToTop: () => {},
});

/** Shares the active screen's scroll position and scroll-to-top function with the FAB. */
export function ScrollProvider({ children }: { children: React.ReactNode }) {
    const [scrollY, setScrollY] = useState(0);
    const [scrollToTop, setScrollToTopFn] = useState<(() => void) | null>(null);

    /**
     * Sets how the active screen scrolls to the top. Wrapped in a function, because React would
     * otherwise call `fn` itself to get the new state.
     *
     * @param fn - Scrolls to the top, or `null` when no screen can.
     */
    const setScrollToTop = useCallback((fn: (() => void) | null): void => {
        setScrollToTopFn(() => fn);
    }, []);

    return (
        <ScrollContext.Provider value={{ scrollY, setScrollY, scrollToTop, setScrollToTop }}>
            {children}
        </ScrollContext.Provider>
    );
}

/**
 * Reads the shared scroll state.
 *
 * @returns The scroll position, the scroll-to-top function, and their setters.
 */
export function useScrollContext() {
    return useContext(ScrollContext);
}
