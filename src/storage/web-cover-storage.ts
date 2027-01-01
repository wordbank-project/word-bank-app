import { Platform } from "react-native";

// Cover images picked on web. The browser only gives a temporary blob: link to a picked file,
// so a copy of the image is kept in IndexedDB. A book's cover_i holds a short reference to it,
// which also keeps the image out of localStorage (about 5 MB in total) and out of the URL.

const WEB_COVER_PREFIX = "web-cover://";

const DB_NAME = "word-bank-covers";
const STORE_NAME = "covers";

const MAX_WIDTH = 800;
const MAX_HEIGHT = 1200;
const JPEG_QUALITY = 0.8;

// A cover that no book uses is kept for a day, as its book may not be saved yet.
const UNUSED_COVER_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * Checks whether an image URI refers to a cover kept by this module.
 *
 * @param uri - The image URI.
 * @returns `true` for a reference made by `saveWebCover`.
 */
export function isWebCover(uri: string): boolean {
    return uri.startsWith(WEB_COVER_PREFIX);
}

/**
 * Runs one request on the covers database, creating the database if needed.
 *
 * @param mode - Whether the request only reads, or also writes.
 * @param run - Makes the request.
 * @returns The result of the request, once it's fully saved.
 */
async function withCovers<T>(mode: IDBTransactionMode, run: (covers: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
    try {
        return await new Promise<T>((resolve, reject) => {
            const transaction = db.transaction(STORE_NAME, mode);
            const request = run(transaction.objectStore(STORE_NAME));
            transaction.oncomplete = () => resolve(request.result);
            transaction.onerror = () => reject(transaction.error);
            transaction.onabort = () => reject(transaction.error);
        });
    } finally {
        db.close();
    }
}

/**
 * Makes a JPEG copy of an image that is small enough to keep.
 *
 * @param image - The picked image.
 * @returns The copy, at most 800 × 1200 pixels.
 * @throws Error if the browser can't read the image.
 */
async function resizeImage(image: Blob): Promise<Blob> {
    const bitmap = await createImageBitmap(image);
    const scale = Math.min(1, MAX_WIDTH / bitmap.width, MAX_HEIGHT / bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));

    const context = canvas.getContext("2d");
    if (!context) {
        throw new Error("Could not resize the cover image.");
    }
    // JPEG has no transparency: without this, see-through parts turn black.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    return new Promise((resolve, reject) => {
        canvas.toBlob(
            (blob) => (blob ? resolve(blob) : reject(new Error("Could not resize the cover image."))),
            "image/jpeg",
            JPEG_QUALITY,
        );
    });
}

/**
 * Keeps a copy of a picked image, so it's still there after the page is reloaded. Web only.
 *
 * @param blobUri - The temporary `blob:` link to the picked image.
 * @returns The reference to store as the book's `cover_i`.
 * @throws Error if the image can't be read or saved.
 */
export async function saveWebCover(blobUri: string): Promise<string> {
    const picked = await (await fetch(blobUri)).blob();
    const image = await resizeImage(picked);
    // The time comes first, see pruneWebCovers.
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    await withCovers("readwrite", (covers) => covers.put(image, id));
    return WEB_COVER_PREFIX + id;
}

/**
 * Loads a cover image. Web only.
 *
 * @param uri - The reference made by `saveWebCover`.
 * @returns The image, or `null` if it's not in this browser.
 */
export async function getWebCover(uri: string): Promise<Blob | null> {
    const image = await withCovers<unknown>("readonly", (covers) => covers.get(uri.slice(WEB_COVER_PREFIX.length)));
    return image instanceof Blob ? image : null;
}

/**
 * Deletes the images that no book uses anymore, except ones picked in the last day. Does
 * nothing on native, and never throws: a leftover image does no harm.
 *
 * @param usedCovers - The `cover_i` of every book on the read list.
 */
export async function pruneWebCovers(usedCovers: string[]): Promise<void> {
    if (Platform.OS !== "web") {
        return;
    }
    try {
        const used = new Set(usedCovers);
        const ids = await withCovers("readonly", (covers) => covers.getAllKeys());
        for (const id of ids.map(String)) {
            const age = Date.now() - parseInt(id, 10);
            if (!used.has(WEB_COVER_PREFIX + id) && age > UNUSED_COVER_MAX_AGE_MS) {
                await withCovers("readwrite", (covers) => covers.delete(id));
            }
        }
    } catch (error) {
        console.error("[storage] Failed to remove unused covers:", error);
    }
}

/** Deletes all cover images, for "Delete all data". Does nothing on native, and never throws. */
export async function clearWebCovers(): Promise<void> {
    if (Platform.OS !== "web") {
        return;
    }
    try {
        await withCovers("readwrite", (covers) => covers.clear());
    } catch (error) {
        console.error("[storage] Failed to remove the covers:", error);
    }
}
