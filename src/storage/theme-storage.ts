/* Saves and restores the user's light/dark theme choice across sessions. */

import AsyncStorage from "@react-native-async-storage/async-storage";

import type { ColorScheme } from "@/models/theme";

const THEME_KEY = "app_theme";

/**
 * Reads the saved theme.
 *
 * @returns The theme, or `null` if there is none or it can't be read, so the caller can use the device's.
 */
export async function getTheme(): Promise<ColorScheme | null> {
    try {
        const saved = await AsyncStorage.getItem(THEME_KEY);
        return saved === "light" || saved === "dark" ? saved : null;
    } catch (error) {
        console.error(error);
        return null;
    }
}

/**
 * Saves the chosen theme.
 *
 * @param scheme - The theme to save.
 */
export async function setTheme(scheme: ColorScheme): Promise<void> {
    await AsyncStorage.setItem(THEME_KEY, scheme);
}
