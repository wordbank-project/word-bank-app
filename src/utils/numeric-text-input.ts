// Strips a typed candidate down to digits only — shared by every text
// input that only accepts digits, typed progressively.

/**
 * Strips typed text down to its digits, optionally keeping a leading minus sign (a year
 * like "-400" is BC).
 *
 * @param inputCandidate - The text typed in the input field.
 * @param isNegativeAllowed - Whether to keep a leading "-". Defaults to `false`.
 * @returns The digits, with the leading "-" if allowed.
 */
export function digitsOnly(inputCandidate: string, isNegativeAllowed: boolean = false): string {
    const digits = inputCandidate.replace(/[^0-9]/g, "");
    if (!isNegativeAllowed) {
        return digits;
    }
    const isNegative = inputCandidate.trim().startsWith("-");
    return isNegative ? `-${digits}` : digits;
}

/**
 * Cleans a typed book year: at most 4 digits, plus an optional leading "-" for BC.
 *
 * @param inputCandidate - The text typed in the input field.
 * @returns The year, `""` if cleared, or a bare `"-"` while a BC year is being typed.
 * `null` means reject it and keep the field's previous value.
 */
export function sanitizeYearInput(inputCandidate: string): string | null {
    const digitsAndSign = digitsOnly(inputCandidate, true);
    const isNegative = digitsAndSign.startsWith("-");
    const digits = (isNegative ? digitsAndSign.slice(1) : digitsAndSign).slice(0, 4);
    const sanitized = isNegative ? `-${digits}` : digits;
    if (sanitized === "" || sanitized === "-" || parseInt(sanitized)) {
        return sanitized;
    }
    return null;
}
