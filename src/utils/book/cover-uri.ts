/**
 * Builds a usable image URL for a book cover.
 *
 * @param coverI - An OpenLibrary cover id, or the URI of an image (e.g. a picked `file://` one), which is kept as it is.
 * @param size - The size of an OpenLibrary cover, small or medium. Defaults to `"S"`.
 * @returns The image's URL, or `null` when there's no usable cover, so callers can show a placeholder.
 */
export function coverUri(coverI: string | number | null | undefined, size: "S" | "M" = "S"): string | null {
    if (!coverI) {
        return null;
    }
    const value = String(coverI);
    // Older versions saved this temporary link on web. It no longer works after a reload.
    if (value.startsWith("blob:")) {
        return null;
    }
    return value.includes("://") ? value : `https://covers.openlibrary.org/b/id/${value}-${size}.jpg`;
}

/**
 * Swaps an OpenLibrary cover URL for its large version. Any other image (e.g. a
 * picked file) is returned as-is.
 *
 * @param uri - The image URI, as built by `coverUri`.
 * @returns The large cover's URL, or `uri` unchanged.
 */
export function largeCoverUri(uri: string): string {
    if (!uri.startsWith("https://covers.openlibrary.org/")) {
        return uri;
    }
    return uri.replace(/-[SM]\.jpg$/, "-L.jpg");
}
