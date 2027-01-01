/* One candidate meaning returned by the dictionary, as shown in the definition picker. */
export type WordDefinition = {
    partOfSpeech: string;
    definition: string;
    exampleSentence?: string; // a sample sentence from the dictionary, used as a placeholder text
};

export type WordEntry = {
    word: string;
    phonetic?: string;
    // The currently selected definition, denormalized for cheap display and so words
    // saved before this feature (no `definitions` array) still render.
    partOfSpeech: string;
    definition: string;
    exampleSentence?: string; // a sample sentence from the dictionary, used as a placeholder text
    definitions?: WordDefinition[]; // every meaning the dictionary returned
    selectedDefinition?: number; // index into `definitions` that's currently shown
    sentence?: string; // the user's own example sentence
    notes?: string;
    addedAt?: number; // ms epoch when the word was added; drives the "Recently added" sort
    updatedAt?: number; // when the word last changed; set by storage, see change-tracking.ts
    // The dictionary language when this word was added, so "Translate to" keeps the right
    // source language after the user switches. Missing on older words, which fall back to
    // the current dictionary language.
    sourceLanguage?: string;
};

// A saved word denormalized with its source book's info — the shape getAllWords()
// returns, so callers (Words List, the Memory tab) can display or navigate to the
// source book without a second lookup.
export type WordWithBook = WordEntry & {
    bookKey: string;
    bookTitle: string;
    bookAuthor: string;
    bookYear: string;
    bookCover: string;
};

export type EditDraft = {
    sentence: string;
    notes: string;
};
