import { clampRating, ratingAtPosition, roundToQuarter, starFill } from "@/utils/book/star-rating";

describe("roundToQuarter", () => {
    it.each([
        [3.25, 3.25],
        [3.7, 3.75],
        [3.1, 3],
        [0, 0],
        [5, 5],
    ])("rounds %p to %p", (rating, expected) => {
        expect(roundToQuarter(rating)).toBe(expected);
    });
});

describe("clampRating", () => {
    it.each([
        [0, 0.25],
        [2.5, 2.5],
        [5.25, 5],
    ])("limits %p to %p", (rating, expected) => {
        expect(clampRating(rating)).toBe(expected);
    });
});

describe("ratingAtPosition", () => {
    // 100 wide: each star is 20, each quarter 5.
    it.each([
        [-30, 0.25],
        [0, 0.25],
        [4, 0.25],
        [6, 0.5],
        [20, 1],
        [62, 3.25],
        [100, 5],
        [400, 5],
    ])("gives position %p a rating of %p", (x, expected) => {
        expect(ratingAtPosition(x, 100)).toBe(expected);
    });
});

describe("starFill", () => {
    it.each([
        [0, [0, 0, 0, 0, 0]],
        [3.25, [1, 1, 1, 0.25, 0]],
        [4.5, [1, 1, 1, 1, 0.5]],
        [5, [1, 1, 1, 1, 1]],
    ])("fills the stars for a rating of %p", (rating, expected) => {
        expect([1, 2, 3, 4, 5].map((star) => starFill(rating, star))).toEqual(expected);
    });
});
