// The maths behind the 0–5 star rating, which goes in quarter steps. Kept out of
// StarRating.tsx so it can be unit-tested.

export const MAX_RATING = 5;
export const RATING_STEP = 0.25;

/**
 * Rounds a rating to the nearest quarter star.
 *
 * @param rating - Any number.
 * @returns The nearest multiple of 0.25.
 */
export function roundToQuarter(rating: number): number {
    return Math.round(rating / RATING_STEP) * RATING_STEP;
}

/**
 * Keeps a rating between the lowest one that can be given (a quarter star) and the highest.
 *
 * @param rating - The rating to limit.
 * @returns The rating, from 0.25 to 5.
 */
export function clampRating(rating: number): number {
    return Math.min(MAX_RATING, Math.max(RATING_STEP, rating));
}

/**
 * Converts a finger's position on the row of stars to a rating. The quarter under the
 * finger counts as filled, so the far right of a star gives the whole star.
 *
 * @param x - The distance from the row's left edge. May lie outside the row.
 * @param rowWidth - The width of the row of stars.
 * @returns The rating, from 0.25 to 5 in quarter steps.
 */
export function ratingAtPosition(x: number, rowWidth: number): number {
    const steps: number = MAX_RATING / RATING_STEP;
    return clampRating(Math.ceil((x / rowWidth) * steps) * RATING_STEP);
}

/**
 * Converts a position on the slider's track to the nearest quarter star. Unlike
 * `ratingAtPosition`, it can give 0.
 *
 * @param x - The distance from the track's left end. May lie outside the track.
 * @param trackWidth - The width of the track.
 * @returns The rating, from 0 to 5 in quarter steps.
 */
export function ratingOnTrack(x: number, trackWidth: number): number {
    return Math.min(MAX_RATING, Math.max(0, roundToQuarter((x / trackWidth) * MAX_RATING)));
}

/**
 * Works out how much of one star is filled.
 *
 * @param rating - The current rating.
 * @param starPosition - The star's position, 1–5.
 * @returns The filled part, from 0 (empty) to 1 (full).
 */
export function starFill(rating: number, starPosition: number): number {
    return Math.min(1, Math.max(0, rating - (starPosition - 1)));
}
