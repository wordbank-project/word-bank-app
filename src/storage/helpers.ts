import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

import { StorageError } from "@/storage/storage-error";

// Small helpers for reading/writing JSON in AsyncStorage, so each storage module
// doesn't repeat the parse + try/catch dance.

// Android can save a larger value, but can't read it back: a row has to fit in a 2 MB
// CursorWindow. This leaves a bit of room for the key and the window's own data.
const MAX_ANDROID_VALUE_BYTES = 2_080_000;

/**
 * Counts how many bytes a text takes up as UTF-8, which is how Android reads it back.
 *
 * @param text - The text.
 * @returns The number of bytes.
 */
function utf8Length(text: string): number {
    let bytes = 0;
    for (let i = 0; i < text.length; i++) {
        const code = text.charCodeAt(i);
        if (code < 0x80) {
            bytes += 1;
        } else if (code < 0x800 || (code >= 0xd800 && code <= 0xdfff)) {
            bytes += 2; // half of a surrogate pair, which takes 4 bytes together
        } else {
            bytes += 3;
        }
    }
    return bytes;
}

/**
 * Checks that a value can be read back after it's saved.
 *
 * @param value - The value to store.
 * @param message - What to tell the user if it's too large.
 * @returns The value as JSON.
 * @throws StorageError if it's too large.
 */
export function toStorableJSON(
    value: unknown,
    message: string = "There's too much data here to save on this device. This change wasn't saved.",
): string {
    const json = JSON.stringify(value);
    // No character takes more than 3 bytes per code unit, so most values need no counting.
    if (
        Platform.OS === "android" &&
        json.length * 3 > MAX_ANDROID_VALUE_BYTES &&
        utf8Length(json) > MAX_ANDROID_VALUE_BYTES
    ) {
        throw new StorageError(message);
    }
    return json;
}

/**
 * Reads and parses something the user made, such as their words. Use this for everything that
 * is changed and saved again: with a fallback, the next save would replace the real data.
 *
 * @param key - The storage key.
 * @param fallback - What to return when there is no value yet.
 * @returns The parsed value, or `fallback`.
 * @throws StorageError if there is a value, but it can't be read.
 */
export async function getUserData<T>(key: string, fallback: T): Promise<T> {
    try {
        const raw = await AsyncStorage.getItem(key);
        return raw ? (JSON.parse(raw) as T) : fallback;
    } catch (error) {
        console.error(`[storage] Failed to read "${key}":`, error);
        throw new StorageError("Some of your saved data couldn't be read, so nothing was changed.");
    }
}

/**
 * Reads and parses a setting, or other data that may be lost. For what the user made, use getUserData.
 *
 * @param key - The storage key.
 * @param fallback - What to return when there is no value, or it can't be read.
 * @returns The parsed value, or `fallback`.
 */
export async function getJSON<T>(key: string, fallback: T): Promise<T> {
    try {
        const raw = await AsyncStorage.getItem(key);
        return raw ? (JSON.parse(raw) as T) : fallback;
    } catch (error) {
        console.error(`[storage] Failed to read "${key}":`, error);
        return fallback;
    }
}

/**
 * Stores a value as JSON.
 *
 * @param key - The storage key.
 * @param value - The value to store.
 * @param tooLargeMessage - What to tell the user if it's too large, see toStorableJSON.
 * @throws StorageError if it's too large. Nothing is saved then.
 */
export async function setJSON<T>(key: string, value: T, tooLargeMessage?: string): Promise<void> {
    await AsyncStorage.setItem(key, toStorableJSON(value, tooLargeMessage));
}
