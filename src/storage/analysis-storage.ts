import AsyncStorage from "@react-native-async-storage/async-storage";

import type { AnalysisHistoryEntry, SentenceAnalysis } from "@/models/sentence-analysis";
import { MAX_ANALYSES_ENTRIES } from "@/models/sentence-analysis";

import { getUserData, setJSON } from "@/storage/helpers";

// Saves and restores the user's sentence analyses history across sessions.

const ANALYSES_KEY = "sentence_analyses";

/**
 * Reads back the past analyses, newest first.
 *
 * @returns The list of entries (newest first, capped), or `[]` if there are none.
 * @throws StorageError if they can't be read.
 */
export async function getAnalysisHistory(): Promise<AnalysisHistoryEntry[]> {
    return getUserData<AnalysisHistoryEntry[]>(ANALYSES_KEY, []);
}

/**
 * Prepends an analysis and returns the new list (newest first, capped).
 * Re-analyzing the same sentence in the same language moves the existing entry
 * to the top instead of duplicating it.
 *
 * @param text - The analyzed sentence.
 * @param lang - The language code of the sentence.
 * @param analysis - The AI's analysis of the sentence.
 * @returns The new list of entries (newest first, capped).
 */
export async function addAnalysis(
    text: string,
    lang: string,
    analysis: SentenceAnalysis,
): Promise<AnalysisHistoryEntry[]> {
    const existing = await getAnalysisHistory();
    const entry: AnalysisHistoryEntry = { text, lang, analysis, createdAt: Date.now() };
    const deduped = existing.filter((item) => !(item.lang === lang && item.text.toLowerCase() === text.toLowerCase()));
    const next = [entry, ...deduped].slice(0, MAX_ANALYSES_ENTRIES);
    await setJSON(ANALYSES_KEY, next);
    return next;
}

/**
 * Removes one entry by its createdAt timestamp and returns the new list.
 *
 * @param createdAt - The timestamp of the entry to remove.
 * @returns The new list of entries (newest first, capped).
 */
export async function removeAnalysis(createdAt: number): Promise<AnalysisHistoryEntry[]> {
    const next = (await getAnalysisHistory()).filter((item) => item.createdAt !== createdAt);
    await setJSON(ANALYSES_KEY, next);
    return next;
}

/**
 * Wipes the whole analysis history.
 * Only used in the "Clear history" button in the More tab, so the user can start fresh.
 *
 * @returns The cleared list (always `[]`).
 */
export async function clearAnalysisHistory(): Promise<AnalysisHistoryEntry[]> {
    await AsyncStorage.removeItem(ANALYSES_KEY);
    return [];
}

/**
 * Overwrites the whole analysis history. Used by data import to restore a
 * backup's analyses, merged or otherwise, without going through addAnalysis.
 *
 * @param entries - The full history to store (newest first, already capped).
 */
export async function setAnalysisHistory(entries: AnalysisHistoryEntry[]): Promise<void> {
    await setJSON(ANALYSES_KEY, entries);
}
