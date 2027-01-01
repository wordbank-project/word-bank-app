import { useEffect, useState } from "react";

import { getWebCover, isWebCover } from "@/storage/web-cover-storage";

/**
 * Turns a cover URI into one an `Image` can show. Only a cover picked on web needs loading
 * first (see web-cover-storage.ts); any other URI is returned as it is.
 *
 * @param uri - The cover's URI, as built by `coverUri`.
 * @returns The URI to show, `undefined` while it loads, or `null` if there is no image.
 */
export function useCoverSource(uri: string | null | undefined): string | null | undefined {
    const [loaded, setLoaded] = useState<{ uri: string; source: string | null } | null>(null);

    useEffect(() => {
        if (!uri || !isWebCover(uri)) {
            return;
        }
        let cancelled = false;
        let objectUrl: string | null = null;
        getWebCover(uri)
            .catch((error) => {
                console.error(error);
                return null;
            })
            .then((image) => {
                if (cancelled) {
                    return;
                }
                objectUrl = image && URL.createObjectURL(image);
                setLoaded({ uri, source: objectUrl });
            });
        return () => {
            cancelled = true;
            if (objectUrl) {
                URL.revokeObjectURL(objectUrl);
            }
        };
    }, [uri]);

    if (!uri) {
        return null;
    }
    if (!isWebCover(uri)) {
        return uri;
    }
    return loaded?.uri === uri ? loaded.source : undefined;
}
