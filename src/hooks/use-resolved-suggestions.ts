import { useEffect, useState } from "react";

/**
 * Fetches a list of suggestions once per `key`, with a backup for when there are none.
 *
 * @param fetch - Fetches the suggestions. Must not throw.
 * @param fallback - Gives the backup list. Only called when the fetch comes back empty.
 * @param key - What the suggestions are for, e.g. a language code. A new key fetches again.
 * @param ready - Whether `key` is final. Nothing is fetched until it is.
 * @returns The list, or `null` while waiting, so a placeholder doesn't change right after showing.
 */
export function useResolvedSuggestions<T>(
    fetch: () => Promise<T[]>,
    fallback: () => T[],
    key: string,
    ready: boolean,
): T[] | null {
    const [resolved, setResolved] = useState<T[] | null>(null);

    useEffect(() => {
        if (!ready) {
            return;
        }
        let cancelled = false;
        setResolved(null); // a new key (e.g. language change) starts a fresh wait
        fetch().then((items) => {
            if (!cancelled) {
                setResolved(items.length > 0 ? items : fallback());
            }
        });
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ready, key]);

    return resolved;
}
