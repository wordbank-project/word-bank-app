import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Appearance, Platform, useColorScheme as useSystemColorScheme } from "react-native";

import { getTheme, setTheme } from "@/storage/settings/theme-storage";

import type { ColorScheme } from "@/models/theme";

type ThemeContextType = {
    colorScheme: ColorScheme;
    toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeContextType>({
    colorScheme: "light",
    toggleTheme: () => {},
});

/**
 * Picks the color scheme for the very first client render.
 *
 * @remarks
 * On web it reads `<html data-theme>`, which `+html.tsx`'s script has already set.
 * Correcting the theme after that render garbles the header title mid-transition.
 * See docs/web-theming.md.
 *
 * @param system - The live OS appearance (`useSystemColorScheme()`).
 * @returns The color scheme to seed `useState` with.
 */
function getInitialColorScheme(system: ColorScheme): ColorScheme {
    if (Platform.OS !== "web" || typeof document === "undefined") {
        return system;
    }
    const fromHtml = document.documentElement.dataset.theme;
    return fromHtml === "light" || fromHtml === "dark" ? fromHtml : system;
}

/** Holds the app's light or dark theme. Starts with the device's, then restores the saved choice. */
export function AppThemeProvider({ children }: { children: ReactNode }) {
    const system: ColorScheme = useSystemColorScheme() === "dark" ? "dark" : "light";
    const [colorScheme, setColorScheme] = useState<ColorScheme>(() => getInitialColorScheme(system));
    useEffect(() => {
        // Restore the saved theme on launch; keep the system default if none saved.
        getTheme().then((saved) => {
            if (saved) {
                setColorScheme(saved);
            }
        });
    }, []);

    // Make the theme tokens follow the app's own choice instead of the OS.
    // - Native: `Appearance.setColorScheme` (missing on react-native-web, so `?.`).
    // - Web: set `<html data-theme>`, which global.css puts above the media query.
    useEffect(() => {
        Appearance.setColorScheme?.(colorScheme);
        if (Platform.OS === "web" && typeof document !== "undefined") {
            document.documentElement.dataset.theme = colorScheme;
        }
    }, [colorScheme]);

    /** Switches between light and dark, and saves the choice. */
    function toggleTheme(): void {
        const next: ColorScheme = colorScheme === "light" ? "dark" : "light";
        setColorScheme(next);
        // persist the choice to device storage
        setTheme(next).catch((error) => console.error(error));
    }

    return <ThemeContext.Provider value={{ colorScheme, toggleTheme }}>{children}</ThemeContext.Provider>;
}

/**
 * Reads the current theme.
 *
 * @returns The color scheme, and `toggleTheme` to switch it.
 */
export function useTheme(): ThemeContextType {
    return useContext(ThemeContext);
}

/**
 * Reads the current color scheme: the app's own choice, not the device's.
 *
 * @returns `"light"` or `"dark"`.
 */
export function useColorScheme(): ColorScheme {
    return useContext(ThemeContext).colorScheme;
}
