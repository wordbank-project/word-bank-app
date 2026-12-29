import { type Language, LANGUAGES } from "@/models/language";

// The languages our own dictionary server has. LANGUAGES lists more, for people who run their
// own server, but starting in one of those would mean finding no definitions at all.
const HOSTED_LANGUAGE_CODES: string[] = ["en", "nl", "fr", "el"];
const FALLBACK_CODE: string = "en";

// Codes a device can report for a language that LANGUAGES has under another code. Android
// still uses the old codes for Hebrew and Indonesian.
const CODE_ALIASES: Record<string, string> = { nb: "no", nn: "no", fil: "tl", iw: "he", in: "id" };

/**
 * Finds the app's language for a locale.
 *
 * @param locale - A locale such as "fr-BE".
 * @returns The locale's language, or English if the app doesn't have it.
 */
export function languageForLocale(locale: string): Language {
    const deviceCode: string = locale.split(/[-_]/)[0].toLowerCase();
    const code: string = CODE_ALIASES[deviceCode] ?? deviceCode;
    return LANGUAGES.find((language) => language.code === code) ?? fallbackLanguage();
}

/**
 * Gives the language to use when the device's isn't available.
 *
 * @returns English, or the first language if English is ever removed from the list.
 */
function fallbackLanguage(): Language {
    return LANGUAGES.find((language) => language.code === FALLBACK_CODE) ?? LANGUAGES[0];
}

/**
 * Reads the device's language, which "Translate to" starts with.
 *
 * @remarks
 * Uses `Intl` instead of `expo-localization`, because that's a native module: an over-the-air
 * update that needs it would crash on installs built without it.
 *
 * @returns The device's language (the browser's on web), or English if the app doesn't have it.
 */
export function getDeviceLanguage(): Language {
    try {
        // Only browsers have navigator.language.
        const locale: string = globalThis.navigator?.language ?? Intl.DateTimeFormat().resolvedOptions().locale;
        return languageForLocale(locale);
    } catch (error) {
        console.error(error);
        return fallbackLanguage();
    }
}

/**
 * Picks the dictionary language to start with, for someone who hasn't chosen one.
 *
 * @returns The device's language if our dictionary server has it, otherwise English.
 */
export function getDefaultDictionaryLanguage(): Language {
    const deviceLanguage: Language = getDeviceLanguage();
    return HOSTED_LANGUAGE_CODES.includes(deviceLanguage.code) ? deviceLanguage : fallbackLanguage();
}
