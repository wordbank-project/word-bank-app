import AsyncStorage from "@react-native-async-storage/async-storage";

// Small helpers for reading/writing JSON in AsyncStorage, so each storage module
// doesn't repeat the parse + try/catch dance.

/**
 * Reads and parses a value.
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
 */
export async function setJSON<T>(key: string, value: T): Promise<void> {
    await AsyncStorage.setItem(key, JSON.stringify(value));
}
