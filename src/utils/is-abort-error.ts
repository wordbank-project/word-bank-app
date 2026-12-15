// A cancelled request is routine (superseded, screen unmounted), not a failure worth
// logging. Not under utils/api/, because hooks use this too.

/**
 * Checks whether an error is the AbortError of a cancelled request.
 *
 * @param error - The error to check.
 * @returns `true` if it's an AbortError.
 */
export function isAbortError(error: unknown): boolean {
    return error instanceof Error && error.name === 'AbortError';
}
