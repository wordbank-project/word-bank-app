import type { WordDefinition, WordEntry } from "@/models/word-entry";
import { FEED_API_BASE_URL } from "@/utils/api/feed-api-base";
import { timedFetch } from "@/utils/word/dict-utils";
import { isAbortError } from "@/utils/is-abort-error";

/**
 * Our own wiktapi.dev instance, used for every word lookup.
 *
 * @remarks
 * It carries the `en`, `nl`, `fr` and `el` editions. Any other language gives a 404, just like
 * an unknown word. Set EXPO_PUBLIC_DICT_API_URL to use another server; see
 * docs/dictionary-api.md.
 */
const PUBLIC_API_BASE_URL = "https://dict.wordbankapp.com";

const API_BASE_URL = process.env.EXPO_PUBLIC_DICT_API_URL ?? PUBLIC_API_BASE_URL;

// The part of wiktapi.dev's /definitions response we use. Not the bare /word route,
// which leaves out the part of speech. Full schema: <API_BASE_URL>/_openapi.json.
//
//   definition (one part of speech, e.g. "noun")
//     └─ senses[]  (the distinct meanings of that word)
//          └─ glosses[]  (the human-readable definition text)

// A sense = one specific meaning: its gloss is the definition text, and
// `examples` holds sentences that use the word in context.
type WiktExample = { text?: string };
type WiktSense = { glosses?: string[]; raw_glosses?: string[]; examples?: WiktExample[] };
// A definition = one part-of-speech entry (`pos`), holding all its senses.
type WiktDefinition = { pos?: string; lang_code?: string; senses?: WiktSense[] };
// The endpoint returns one definition per part of speech the word has.
type DefinitionsResponse = { word?: string; edition?: string; definitions?: WiktDefinition[] };

/**
 * Picks the gloss text out of a wiktapi.dev sense.
 *
 * @param sense - One sense (specific meaning) of a word.
 * @returns The sense's first gloss, or `undefined` if it has none.
 */
function firstGloss(sense: WiktSense): string | undefined {
    return (sense.glosses ?? sense.raw_glosses ?? [])[0];
}

// Caps how many definitions we keep/store per word — some words return dozens.
const MAX_DEFINITIONS = 50;

/**
 * Builds a `WordEntry` from the flattened list of candidate definitions: dedupes
 * exact duplicates, caps the count, and denormalizes the first one as the
 * selected definition so existing display code and old saved words keep working.
 *
 * @param word - The word being looked up.
 * @param definitions - Every candidate definition found, in order.
 * @param phonetic - The word's phonetic transcription, if the source provided one.
 * @returns The built entry, with `definitions[0]` denormalized onto the top-level fields.
 */
function buildEntry(word: string, definitions: WordDefinition[], phonetic?: string): WordEntry {
    const seen = new Set<string>();
    const unique = definitions
        .filter((d) => {
            if (!d.definition) {
                return false;
            }
            const id = `${d.partOfSpeech}|${d.definition}`;
            if (seen.has(id)) {
                return false;
            }
            seen.add(id);
            return true;
        })
        .slice(0, MAX_DEFINITIONS);

    if (unique.length === 0) {
        throw new Error(`No definition found for: ${word}`);
    }

    const first = unique[0];
    return {
        word,
        phonetic,
        partOfSpeech: first.partOfSpeech,
        definition: first.definition,
        exampleSentence: first.exampleSentence,
        definitions: unique,
        selectedDefinition: 0,
    };
}

// Minimal shape we rely on from wiktapi.dev's /pronunciations endpoint.
type PronunciationSound = { ipa?: string };
type PronunciationEntry = { sounds?: PronunciationSound[] };
type PronunciationsResponse = { pronunciations?: PronunciationEntry[] };

/**
 * Fetches a word's phonetic (IPA) transcription, which `/definitions` doesn't include.
 *
 * @param word - The word to look up.
 * @param language - The dictionary language code (e.g. "nl"), used as both the
 * wiktapi.dev "edition" and the ?lang= filter.
 * @returns The first IPA transcription found, or `undefined` if there is none or on any failure.
 */
async function fetchPhonetic(word: string, language: string): Promise<string | undefined> {
    try {
        const url = `${API_BASE_URL}/v1/${language}/word/${encodeURIComponent(word)}/pronunciations?lang=${encodeURIComponent(language)}`;

        const res = await timedFetch(url);
        if (!res.ok) {
            return undefined;
        }
        const data: PronunciationsResponse = await res.json();
        for (const entry of data.pronunciations ?? []) {
            const ipa = entry.sounds?.find((s) => s.ipa)?.ipa;
            if (ipa) {
                return ipa;
            }
        }
        return undefined;
    } catch (error) {
        console.error(error);
        return undefined;
    }
}

/**
 * Looks up a word's definitions via wiktapi.dev.
 *
 * @param word - The word to look up.
 * @param language - The dictionary language code (e.g. "nl"), used as both the
 * wiktapi.dev "edition" and the ?lang= filter.
 * @returns The built entry.
 * @throws Error if the word isn't found, or has no usable definitions.
 */
async function fetchFromWiktapi(word: string, language: string): Promise<WordEntry> {
    // e.g. GET https://dict.wordbankapp.com/v1/nl/word/hond/definitions?lang=nl

    const url = `${API_BASE_URL}/v1/${language}/word/${encodeURIComponent(word)}/definitions?lang=${encodeURIComponent(language)}`;

    const res = await timedFetch(url);
    if (!res.ok) {
        throw new Error(`No definition found for: ${word}`);
    }

    const data: DefinitionsResponse = await res.json();

    // Flatten every definition (part of speech) → sense into one list. Each sense's
    // gloss is the definition text; its first example becomes the placeholder hint.
    const definitions: WordDefinition[] = [];
    for (const definition of data.definitions ?? []) {
        for (const sense of definition.senses ?? []) {
            const gloss = firstGloss(sense);
            if (!gloss) {
                continue;
            }
            definitions.push({
                partOfSpeech: (definition.pos ?? "").toLowerCase(),
                definition: gloss.trim(),
                exampleSentence: sense.examples?.find((e) => e.text)?.text?.trim(),
            });
        }
    }

    return buildEntry(word, definitions);
}

/**
 * Looks up a word's definitions and its phonetic transcription.
 *
 * @remarks
 * The two requests run together, so the phonetic adds no latency. If it fails, the
 * word just has none.
 *
 * @param word - The word to look up.
 * @param language - The dictionary language code. Defaults to `'en'`.
 * @returns The looked-up word, with all its definitions.
 * @throws Error if the word isn't found, or has no usable definitions.
 */
export async function fetchDefinition(word: string, language = "en"): Promise<WordEntry> {
    const [entryResult, phoneticResult] = await Promise.allSettled([
        fetchFromWiktapi(word, language),
        fetchPhonetic(word, language),
    ]);
    if (entryResult.status === "rejected") {
        throw entryResult.reason;
    }
    const phonetic = phoneticResult.status === "fulfilled" ? phoneticResult.value : undefined;
    const entry = entryResult.value;
    if (!phonetic) {
        return entry;
    }

    return { ...entry, phonetic };
}

// As-you-type suggestions. Every failure resolves to [], so an unreachable server never
// breaks the add-word input.

const SUGGESTIONS_TIMEOUT_MS = 3000;

// The languages word-bank-server has a word list for (its src/word/word-list.ts).
const WORD_LIST_LANGUAGES: string[] = ["en", "nl", "fr", "el"];

// word-bank-server answers { words: [...] }, wiktapi's /search { results: [{ word }] }.
type SuggestionsResponse = { words?: string[]; results?: { word?: string }[] };

/**
 * Builds the URL that suggests words for a language.
 *
 * @remarks
 * Our word lists are ranked by how common a word is (`flo` → floor, flowers) and leave out
 * misspellings and swear words. wiktapi's `/search` does neither, so it's only for the
 * languages without a list, and never a backup for the others.
 *
 * @param prefix - The characters typed so far.
 * @param language - The dictionary language code.
 * @param limit - The maximum number of suggestions to ask for.
 * @returns The full request URL.
 */
function suggestionsUrl(prefix: string, language: string, limit: number): string {
    const typed: string = encodeURIComponent(prefix);
    const lang: string = encodeURIComponent(language);
    if (WORD_LIST_LANGUAGES.includes(language)) {
        return `${FEED_API_BASE_URL}/words/suggest?lang=${lang}&q=${typed}&limit=${limit}`;
    }
    return `${API_BASE_URL}/v1/${lang}/search?q=${typed}&lang=${lang}&limit=${limit}`;
}

/**
 * Finds dictionary words that start with a prefix, for autocomplete. Never throws.
 *
 * @param prefix - The characters typed so far.
 * @param language - The dictionary language code.
 * @param limit - The maximum number of suggestions to return. Defaults to `8`.
 * @param signal - Cancels a superseded request while the user keeps typing.
 * @returns The matching words (deduped, lowercased), or `[]` on any failure.
 */
export async function fetchWordSuggestions(
    prefix: string,
    language: string,
    limit = 8,
    signal?: AbortSignal,
): Promise<string[]> {
    // Own timeout + external signal (timedFetch throws and takes no signal;
    // AbortSignal.any isn't reliably available on Hermes).
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), SUGGESTIONS_TIMEOUT_MS);
    /** Passes the caller's abort on to this request. */
    const onOuterAbort = (): void => controller.abort();
    signal?.addEventListener("abort", onOuterAbort);
    try {
        const res = await fetch(suggestionsUrl(prefix, language, limit), { signal: controller.signal });
        if (!res.ok) {
            return [];
        }
        const data: SuggestionsResponse = await res.json();
        const found: (string | undefined)[] = data.words ?? data.results?.map((row) => row.word) ?? [];

        const seen = new Set<string>();
        const words: string[] = [];
        for (const entry of found) {
            const word = entry?.trim().toLowerCase(); // the app stores words lowercased
            if (word && !seen.has(word)) {
                seen.add(word);
                words.push(word);
            }
        }
        return words;
    } catch (error) {
        if (!isAbortError(error)) {
            console.error(error);
        }
        return []; // includes AbortError — callers check their own signal before applying
    } finally {
        clearTimeout(timer);
        signal?.removeEventListener("abort", onOuterAbort);
    }
}
