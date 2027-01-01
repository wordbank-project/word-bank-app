// What books and words keep so that two devices can compare their copies later (sync).

/** The timestamps of a saved record (ms since epoch). */
export type ChangeTimestamps = {
    addedAt?: number;
    // When the content last changed. Missing on records saved by older versions that weren't
    // edited since; use `addedAt` for those.
    updatedAt?: number;
};

/**
 * What stays behind when a record is deleted: only what identifies it and when it was deleted.
 * Its content (notes, sentences, a review) is really gone.
 */
export type DeletedRecord<T, IdField extends keyof T> = Pick<T, IdField> & { deletedAt: number };
