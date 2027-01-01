import type { ChangeTimestamps, DeletedRecord } from "@/models/change-tracking";

// Keeps `updatedAt` and `deletedAt` right for the lists in storage. Callers save the full new
// list, and the difference with the stored one shows what was added, changed or deleted.
// No AsyncStorage imports, so it stays unit-testable.

/** A list as it is in storage: the live records, followed by what's left of the deleted ones. */
export type StoredList<T, IdField extends keyof T> = (T | DeletedRecord<T, IdField>)[];

/**
 * Checks whether a stored record is what's left of a deleted one.
 *
 * @param record - A record from storage.
 * @returns `true` if it was deleted.
 */
function isDeleted<T extends object, IdField extends keyof T>(
    record: T | DeletedRecord<T, IdField>,
): record is DeletedRecord<T, IdField> {
    return "deletedAt" in record;
}

/**
 * Leaves out the deleted records of a stored list.
 *
 * @param stored - The list from storage.
 * @returns The records the app can show.
 */
export function liveRecords<T extends object, IdField extends keyof T>(stored: StoredList<T, IdField>): T[] {
    return stored.filter((record): record is T => !isDeleted<T, IdField>(record));
}

/**
 * Turns a record into text to compare it with another version. Ignores `updatedAt`, the order
 * of the fields, and fields that are `undefined` (storage drops those).
 *
 * @param record - The record.
 * @returns The text, which is the same for two records with the same content.
 */
function contentOf(record: object): string {
    return JSON.stringify(
        Object.entries(record)
            .filter(([field, value]) => field !== "updatedAt" && value !== undefined)
            .sort(([a], [b]) => (a < b ? -1 : 1)),
    );
}

/**
 * Builds the list to store when `next` replaces `stored`.
 *
 * @remarks
 * - A changed record gets `updatedAt: now`, an unchanged one keeps what it had.
 * - A new record keeps its own `updatedAt` (an imported one has it), or starts at `addedAt`. If
 *   it was deleted before it gets `now`, so that it's newer than the deletion.
 * - A record that's missing from `next` was deleted.
 *
 * @param stored - The list that's in storage now.
 * @param next - The full new list of live records.
 * @param idField - The field that identifies a record.
 * @param now - The current time (ms since epoch).
 * @returns The list to store: `next` in the same order, then the deleted records.
 */
export function trackChanges<T extends ChangeTimestamps, IdField extends keyof T>(
    stored: StoredList<T, IdField>,
    next: T[],
    idField: IdField,
    now: number,
): StoredList<T, IdField> {
    const storedById = new Map(stored.map((record) => [record[idField], record]));
    const nextIds = new Set<unknown>(next.map((record) => record[idField]));

    const live = next.map((record): T => {
        const before = storedById.get(record[idField]);
        if (!before) {
            return { ...record, updatedAt: record.updatedAt ?? record.addedAt ?? now };
        }
        if (isDeleted<T, IdField>(before) || contentOf(before) !== contentOf(record)) {
            return { ...record, updatedAt: now };
        }
        return before;
    });

    const deleted = stored
        .filter((record) => !nextIds.has(record[idField]))
        .map((record): DeletedRecord<T, IdField> => {
            if (isDeleted<T, IdField>(record)) {
                return record;
            }
            return { [idField]: record[idField], deletedAt: now } as DeletedRecord<T, IdField>;
        });

    return [...live, ...deleted];
}
