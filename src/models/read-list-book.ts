export type ReadStatus = "want" | "currently_reading" | "read";

export type ReadListFilter = "all" | "want" | "currently_reading" | "read";

// A record that maps each ReadStatus to a human-readable label
export const READ_STATUS_LABELS: Record<ReadStatus, string> = {
    want: "Want to read",
    currently_reading: "Currently reading",
    read: "Have Read",
};

// A record that maps each ReadListFilter to a human-readable label
export const READ_STATUS_FILTER_LABELS: Record<ReadListFilter, string> = {
    all: "All",
    want: "Want to read",
    currently_reading: "Currently reading",
    read: "Have Read",
};

export const READ_STATUS_ORDER: ReadStatus[] = ["want", "currently_reading", "read"];

// Every valid ReadListFilter value, "all" plus each real status — used to
// validate a saved filter read back from storage (see read-list-storage.ts).
export const READ_LIST_FILTERS: ReadListFilter[] = ["all", ...READ_STATUS_ORDER];

// An AI explanation of a book's notes (see analyzeBookNotes in analyze-api.ts),
// saved on the book so reopening it doesn't trigger a new AI call.
export type BookNotesAnalysis = {
    meaning: string; // the AI's explanation
    notes: string; // the notes it explained — differs from bookNotes once they're edited
    lang: string; // the language code the explanation is in
    createdAt: number; // when it was generated (ms since epoch)
};

// The AI's comparison of a review with how the book was generally received (see
// analyzeBookReview in analyze-api.ts), saved for the same reason.
export type BookReviewAnalysis = {
    meaning: string; // the AI's comparison
    review: string; // the review it compared — differs from the book's review once that's edited
    lang: string; // the language code the comparison is in
    createdAt: number; // when it was generated (ms since epoch)
};

export type ReadListBook = {
    key: string;
    title: string;
    author: string;
    year: string;
    cover_i: string;
    status: ReadStatus;
    addedAt: number;
    updatedAt?: number; // when the book last changed, not its words; set by storage, see change-tracking.ts
    review?: string; // user's overall review of the book (optional)
    bookNotes?: string; // general notes about the book (optional)
    rating?: number; // 0–5 star rating of the book, in steps of 0.25 (optional)
    bookNotesAnalysis?: BookNotesAnalysis; // latest AI explanation of bookNotes (optional)
    bookReviewAnalysis?: BookReviewAnalysis; // latest AI comparison of review (optional)
};
