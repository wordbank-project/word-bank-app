import { ACCENT } from "@/styles/global";
import { capitalizePosLabel, normalizePos, POS_COLORS, posColor } from "@/utils/word/part-of-speech";

describe("part of speech", () => {
    it.each([
        ["adj", "adjective"],
        [" ADV ", "adverb"],
        ["Noun", "noun"],
        ["phrase", "phrase"],
        ["", ""],
    ])("normalizes %j to %j", (raw, expected) => {
        expect(normalizePos(raw)).toBe(expected);
    });

    it("gives every spelling the same color, and the accent color to the rest", () => {
        expect(posColor("adj")).toBe(POS_COLORS.adjective);
        expect(posColor("Adjective")).toBe(POS_COLORS.adjective);
        expect(posColor("phrase")).toBe(ACCENT);
    });

    it("capitalizes the label", () => {
        expect(capitalizePosLabel("adj")).toBe("Adjective");
        expect(capitalizePosLabel("")).toBe("");
    });
});
