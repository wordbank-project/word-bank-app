import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import type { Language } from "@/models/language";
import { LANGUAGES } from "@/models/language";
import { getLanguageCode, setLanguageCode } from "@/storage/settings/language-storage";
import { getDefaultDictionaryLanguage } from "@/utils/device-language";

export type SavedLanguage = {
    language: Language;
    languageReady: boolean;
    setLanguage: (language: Language) => void;
};

const LanguageContext = createContext<SavedLanguage>({
    language: LANGUAGES[0],
    languageReady: false,
    setLanguage: () => {},
});

/**
 * Restores the saved dictionary language once, app-wide, and saves every change. Without a saved
 * one it starts in the device's language (see `getDefaultDictionaryLanguage`).
 *
 * @remarks
 * In a context, so a change on one screen shows up on every other screen right away.
 */
export function AppLanguageProvider({ children }: { children: ReactNode }) {
    const [language, setLanguageState] = useState<Language>(LANGUAGES[0]);
    const [languageReady, setLanguageReady] = useState<boolean>(false);

    useEffect(() => {
        getLanguageCode().then((code) => {
            const savedLanguage = code ? LANGUAGES.find((l) => l.code === code) : undefined;
            // Not saved, so it keeps following the device language until someone picks another language.
            setLanguageState(savedLanguage ?? getDefaultDictionaryLanguage());
            setLanguageReady(true);
        });
    }, []);

    /**
     * Updates the app-wide saved dictionary language, and persists it to AsyncStorage.
     *
     * @param language - The new language to save.
     */
    function setLanguage(language: Language): void {
        setLanguageState(language);
        setLanguageCode(language.code).catch((error) => console.error(error));
    }

    return (
        <LanguageContext.Provider value={{ language, languageReady, setLanguage }}>{children}</LanguageContext.Provider>
    );
}

/**
 * Reads (and can update) the app-wide saved dictionary language.
 *
 * @returns `language` (LANGUAGES[0] until restored), `languageReady`
 * (true once the app-launch restore has resolved), and `setLanguage` (updates it
 * everywhere and persists the choice).
 */
export function useSavedLanguage(): SavedLanguage {
    return useContext(LanguageContext);
}
