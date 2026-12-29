// Pure helpers for the words-added streak and daily goal. Everything is
// computed locally from the words' `addedAt` timestamps — no network, no new
// stored state — so the streak works offline and costs nothing in privacy.

/**
 * Turns a timestamp into its calendar day in the local timezone, e.g. "2026-07-05".
 *
 * @param ts - The timestamp, in milliseconds.
 * @returns The day as `YYYY-MM-DD`.
 */
export function dayKey(ts: number): string {
    const d = new Date(ts);
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${m}-${day}`;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Counts the days in a row with at least one word added, back from today. Without a word today
 * it counts back from yesterday, so the streak isn't shown as 0 before the day's first word.
 *
 * @param timestamps - When each word was added, in milliseconds.
 * @param now - The current time, in milliseconds. Defaults to the real time.
 * @returns The number of days, or 0 without a word today or yesterday.
 */
export function computeStreak(timestamps: number[], now: number = Date.now()): number {
    const days = new Set(timestamps.map(dayKey));
    if (days.size === 0) {
        return 0;
    }
    // Anchor on today if it has words, otherwise on yesterday.
    let cursor = now;
    if (!days.has(dayKey(cursor))) {
        cursor -= DAY_MS;
        if (!days.has(dayKey(cursor))) {
            return 0;
        }
    }
    let streak = 0;
    while (days.has(dayKey(cursor))) {
        streak += 1;
        cursor -= DAY_MS;
    }
    return streak;
}

/**
 * Counts the words added today (local time).
 *
 * @param timestamps - When each word was added, in milliseconds.
 * @param now - The current time, in milliseconds. Defaults to the real time.
 * @returns The number of words.
 */
export function countToday(timestamps: number[], now: number = Date.now()): number {
    const today = dayKey(now);
    return timestamps.filter((ts) => dayKey(ts) === today).length;
}
