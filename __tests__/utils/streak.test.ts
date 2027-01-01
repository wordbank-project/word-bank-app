import { computeStreak, countToday, dayKey } from "@/utils/word/streak";

/**
 * Gives a moment in June 2026, in local time.
 *
 * @param day - The day of the month.
 * @param hour - The hour. Defaults to noon.
 * @returns The timestamp.
 */
function june(day: number, hour: number = 12): number {
    return new Date(2026, 5, day, hour).getTime();
}

const NOW = june(15);

describe("computeStreak", () => {
    it.each([
        ["no words", [], 0],
        ["only today", [june(15)], 1],
        ["three days in a row", [june(13), june(14), june(15)], 3],
        ["nothing yet today", [june(13), june(14)], 2],
        ["last word two days ago", [june(12), june(13)], 0],
        ["a gap", [june(11), june(12), june(14), june(15)], 2],
        ["several words on one day", [june(15, 8), june(15, 9), june(14)], 2],
    ])("%s", (_name, timestamps, expected) => {
        expect(computeStreak(timestamps, NOW)).toBe(expected);
    });
});

describe("countToday", () => {
    it("counts from local midnight", () => {
        expect(countToday([june(14, 23), june(15, 0), june(15, 11)], NOW)).toBe(2);
    });
});

describe("dayKey", () => {
    it("pads the month and day", () => {
        expect(dayKey(june(5))).toBe("2026-06-05");
    });
});
