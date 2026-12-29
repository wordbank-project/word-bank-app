import { getJSON, setJSON } from "@/storage/storage";

// Engagement state: the daily word goal and the word-of-the-day reveal.
// Both are small, local-only values (AsyncStorage), in line with the app's
// no-account, no-tracking design.

const GOAL_KEY = "daily_word_goal";
const WOTD_KEY = "word_of_the_day";

const DEFAULT_GOAL = 3;

/**
 * Reads how many words the user wants to add per day.
 *
 * @returns The saved goal, or 3 if there is none or it isn't a positive number.
 */
export async function getDailyGoal(): Promise<number> {
    const goal = await getJSON<number>(GOAL_KEY, DEFAULT_GOAL);
    return Number.isFinite(goal) && goal > 0 ? goal : DEFAULT_GOAL;
}

/**
 * Saves the daily word goal.
 *
 * @param goal - The number of words per day.
 */
export async function setDailyGoal(goal: number): Promise<void> {
    await setJSON(GOAL_KEY, goal);
}

// The day's word and whether the user has revealed it — persisted so the card
// stays revealed for the rest of the day (a new day picks a new word).
export type WordOfTheDay = {
    date: string; // local YYYY-MM-DD
    word: string;
    revealed: boolean;
};

/**
 * Reads the last picked word of the day. It can be from an earlier day, so check its `date`.
 *
 * @returns The saved word, or `null` if there is none or it can't be read.
 */
export async function getWordOfTheDay(): Promise<WordOfTheDay | null> {
    return getJSON<WordOfTheDay | null>(WOTD_KEY, null);
}

/**
 * Saves the word of the day, and whether it's revealed.
 *
 * @param state - The word, its date and whether it's revealed.
 */
export async function setWordOfTheDay(state: WordOfTheDay): Promise<void> {
    await setJSON(WOTD_KEY, state);
}
