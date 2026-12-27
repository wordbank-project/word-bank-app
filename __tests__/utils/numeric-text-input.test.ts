import { sanitizeYearInput } from "@/utils/numeric-text-input";

describe("sanitizeYearInput", () => {
    it.each([
        ["1965", "1965"],
        ["19a6 5", "1965"],
        ["19655", "1965"],
        ["-400", "-400"],
        ["-", "-"],
        ["", ""],
        ["abc", ""],
        ["4-00", "400"],
    ])("turns %j into %j", (typed, expected) => {
        expect(sanitizeYearInput(typed)).toBe(expected);
    });

    it.each(["0", "-0", "000"])("rejects %j, as there is no year zero", (typed) => {
        expect(sanitizeYearInput(typed)).toBeNull();
    });
});
