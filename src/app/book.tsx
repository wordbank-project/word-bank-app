import React, { useEffect, useRef, useState } from "react";

import { useIsFocused, usePreventRemove } from "@react-navigation/native";

import {
    ActivityIndicator,
    Keyboard,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from "react-native";
import { KeyboardAwareScrollView, KeyboardController, KeyboardToolbar } from "react-native-keyboard-controller";
import Animated from "react-native-reanimated";
import { type EdgeInsets, useSafeAreaInsets } from "react-native-safe-area-context";

import { Stack, router, useLocalSearchParams } from "expo-router";
import { randomWords } from "random-reads";

import { useColorScheme } from "@/context/theme-context";
import { useReadListFilter } from "@/context/read-list-filter-context";

import type { BookTextKind } from "@/models/book-text-kind";
import type { Language } from "@/models/language";
import { LANGUAGES } from "@/models/language";
import type { BookNotesAnalysis, BookReviewAnalysis, ReadListBook, ReadStatus } from "@/models/read-list-book";
import type { EditDraft, WordEntry } from "@/models/word-entry";

import { getTranslationLanguageCode, setTranslationLanguageCode } from "@/storage/settings/language-storage";
import {
    getReadList,
    removeReadListBook,
    setBookAnalysis,
    setReadBookStatus as persistReadStatus,
    upsertReadListBook,
} from "@/storage/read-list-storage";
import { StorageError } from "@/storage/storage-error";
import { getWords, setWords } from "@/storage/words-storage";

import { coverUri as coverImageUri } from "@/utils/book/cover-uri";
import { getDeviceLanguage } from "@/utils/device-language";
import { waitFor } from "@/utils/date";
import { sanitizeYearInput } from "@/utils/numeric-text-input";
import { capitalizePosLabel } from "@/utils/word/part-of-speech";
import { pickCoverImage } from "@/utils/book/pick-cover-image";
import { shareWord } from "@/utils/word/share-word";
import { showActionSheet } from "@/utils/dialogs/show-action-sheet";
import { analyzeBookNotes, analyzeBookReview } from "@/utils/api/analyze-api";
import { fetchSuggestions } from "@/utils/api/suggestions-api";
import { translateWord } from "@/utils/api/translate-api";
import { fetchDefinition } from "@/utils/api/words-api";
import { alertDialog } from "@/utils/dialogs/alert-dialog";

import { useBookTextAnalysis } from "@/hooks/use-book-text-analysis";
import { HIGHLIGHT_BORDER_STYLE, type HighlightFlash, useHighlightFlash } from "@/hooks/use-highlight-flash";
import { useResolvedSuggestions } from "@/hooks/use-resolved-suggestions";
import { useSavedLanguage } from "@/context/language-context";
import { useTypewriterPlaceholder } from "@/hooks/use-typewriter-placeholder";
import { useWordSuggestions } from "@/hooks/use-word-suggestions";

import { Colors, Fonts } from "@/styles/global";

import {
    EditDetailsSkeleton,
    LanguageModalSkeleton,
    NoteCardSkeleton,
    ReadStatusSkeleton,
    WordCardSkeletons,
    WordCountSkeleton,
    SaveButtonSkeleton,
    AddButtonSkeleton,
    AddWordInputSkeleton,
} from "@/components/skeletons/BookDetailSkeletons";
import BookTextInsight from "@/components/ai/BookTextInsight";
import ClearableTextInput from "@/components/controls/ClearableTextInput";
import CoverImage from "@/components/book/CoverImage";
import CoverPlaceholder from "@/components/book/CoverPlaceholder";
import DefinitionModal from "@/components/word/DefinitionModal";
import LanguageModal from "@/components/controls/LanguageModal";
import ReadStatusSelector from "@/components/book/ReadStatusSelector";
import StarRating from "@/components/star/StarRating";
import CoverModal from "@/components/book/CoverModal";
import LoadError from "@/components/ui/LoadError";
import UprightEmojis from "@/components/ui/UprightEmojis";

// Highlight keys for the two book-level cards. Word cards use the word itself as
// their key; the "__" prefix keeps these from ever clashing with a saved word.
const BOOK_NOTES_HIGHLIGHT_KEY = "__book-notes";
const REVIEW_HIGHLIGHT_KEY = "__review";

// How long the definition picker's `slide` Modal takes to close, and how long an
// animated scrollTo takes to land — waited out before flashing the glow.
const PICKER_CLOSE_MS = 350;
const SCROLL_SETTLE_MS = 300;

// Upper bound on waiting for the keyboard to close, so a dismiss() that never
// resolves (e.g. an odd keyboard/OEM) can't swallow the glow.
const KEYBOARD_CLOSE_MAX_MS = 800;

/**
 * Closes the keyboard and resolves once it's fully hidden (right away if it
 * already is), or after KEYBOARD_CLOSE_MAX_MS at the latest. Web has no
 * on-screen keyboard to wait for, so it resolves at once.
 *
 * @returns Resolves when the keyboard is gone.
 */
function dismissKeyboard(): Promise<void> {
    if (Platform.OS === "web") {
        Keyboard.dismiss();
        return Promise.resolve();
    }
    return Promise.race([KeyboardController.dismiss(), waitFor(KEYBOARD_CLOSE_MAX_MS)]);
}

/**
 * The book screen: add and edit words, set the reading status, rate the book, and write
 * notes and a review.
 */
export default function BookDetail() {
    const insets: EdgeInsets = useSafeAreaInsets();
    // placeholderTextColor needs a color value (not a class), so keep it themed here.
    const placeholderColor: string = Colors[useColorScheme()].textPlaceholder;

    const { key, title, author, year, cover_i, focusWord, focusSection } = useLocalSearchParams<{
        key: string;
        title: string;
        author: string;
        year: string;
        cover_i: string;
        focusWord?: string;
        focusSection?: BookTextKind;
    }>();

    const isCustomBook: boolean = key?.startsWith("custom_") ?? false;

    const [coverUri, setCoverUri] = useState<string | null>(coverImageUri(cover_i, "M"));
    const [coverVisible, setCoverVisible] = useState<boolean>(false);

    const [words, setWordsState] = useState<WordEntry[]>([]);

    // True until the initial AsyncStorage reads resolve — gates the skeletons so the
    // empty states ("No words added yet", "Add book notes…") never flash for books
    // that do have content.
    const [loadingWords, setLoadingWords] = useState<boolean>(true);
    const [loadingEntry, setLoadingEntry] = useState<boolean>(true);
    // The saved data exists but can't be read. It must not look empty, as saving would then replace it.
    const [wordsFailed, setWordsFailed] = useState<boolean>(false);
    const [entryFailed, setEntryFailed] = useState<boolean>(false);

    // Whether this screen's own storage reads (words + read-list entry) are done. Keeps
    // the language rows' skeletons up until then: their own data loads sooner, so they
    // would pop in before the rest of the screen.
    const screenDataReady: boolean = !loadingWords && !loadingEntry;

    const [input, setInput] = useState<string>("");
    const [loading, setLoading] = useState<boolean>(false);
    const [error, setError] = useState<string>("");
    const [editingWord, setEditingWord] = useState<string | null>(null);
    const [draft, setDraft] = useState<EditDraft>({ sentence: "", notes: "" });
    // Which word's definition picker is open (null = none).
    const [definitionPickerWord, setDefinitionPickerWord] = useState<string | null>(null);

    // The book's current title/author/year: seeded from the route params for an instant
    // first paint, then corrected from storage, and updated on every save. Cancel never
    // touches these; edits live in draftTitle/draftAuthor/draftYear.
    const [editingMeta, setEditingMeta] = useState<boolean>(false);
    const [metaTitle, setMetaTitle] = useState<string>(title ?? "");
    const [metaAuthor, setMetaAuthor] = useState<string>(author ?? "");
    const [metaYear, setMetaYear] = useState<string>(year ?? "");

    // The edit form's values, seeded each time the editor opens and dropped on Cancel/Save.
    // Separate from metaTitle/etc. so a cleared Author/Year ("") can't be confused with
    // "not loaded yet".
    const [draftTitle, setDraftTitle] = useState<string>("");
    const [draftAuthor, setDraftAuthor] = useState<string>("");
    const [draftYear, setDraftYear] = useState<string>("");

    const [wordAdded, setWordAdded] = useState<boolean>(false);

    // Book-level review and general notes (saved on the read-list entry).
    const [review, setReview] = useState<string>("");
    const [bookNotes, setBookNotes] = useState<string>("");
    const [editingReview, setEditingReview] = useState<boolean>(false);
    const [editingBookNotes, setEditingBookNotes] = useState<boolean>(false);
    const [reviewDraft, setReviewDraft] = useState<string>("");
    const [bookNotesDraft, setBookNotesDraft] = useState<string>("");
    const [rating, setRating] = useState<number>(0);

    // The AI's results for the notes and the review (saved on the read-list entry), and the
    // state of a new request for each.
    const [bookNotesAnalysis, setBookNotesAnalysis] = useState<BookNotesAnalysis | undefined>(undefined);
    const [bookReviewAnalysis, setBookReviewAnalysis] = useState<BookReviewAnalysis | undefined>(undefined);
    const notesInsight = useBookTextAnalysis("Couldn't analyze your notes. Check your connection and try again.");
    const reviewInsight = useBookTextAnalysis("Couldn't compare your review. Check your connection and try again.");

    const [inReadList, setInReadList] = useState<boolean>(false);
    const [readStatus, setReadStatus] = useState<ReadStatus>("want"); // Initial value is: "Want to read"

    // Restores the saved dictionary language from AsyncStorage on mount; setLanguage persists too.
    const { language, languageReady, setLanguage } = useSavedLanguage();

    // Optional "translate to" language for the per-word
    // independent of the dictionary language above.
    const [translateToLanguage, setTranslateToLanguage] = useState<Language>(LANGUAGES[0]);
    // Mirrors useSavedLanguage's languageReady, but for this independent
    // preference — true once the mount-time restore below has resolved, so its
    // LanguageModal row can show a skeleton instead of flashing LANGUAGES[0].
    const [translateToLanguageReady, setTranslateToLanguageReady] = useState<boolean>(false);

    // Cached translations, keyed `${word}:${toLangCode}` so switching the target
    // language never shows a stale result. null = fetched but no translation found.
    const [translations, setTranslations] = useState<Record<string, string | null>>({});
    const [translatingWord, setTranslatingWord] = useState<string | null>(null);

    // Waits for AI-generated example words for the current dictionary language to
    // settle, then commits to them (or random built-in words, if they fail/time
    // out/come back empty) once and for all — see useResolvedSuggestions. `null`
    // while still waiting.
    const suggestionWords: string[] | null = useResolvedSuggestions(
        () => fetchSuggestions(language.code).then((s) => s.words),
        () => randomWords(language.code, 50),
        language.code,
        languageReady,
    );

    // Types out one example word while the add-word field is empty, the screen is
    // focused, we're not editing, and a suggestion source has been resolved.
    // `suggestedWord` is added on Enter when empty.
    const isFocused: boolean = useIsFocused();
    const { text: typedWordPlaceholder, word: suggestedWord } = useTypewriterPlaceholder(
        suggestionWords ?? [],
        isFocused && !input && !editingWord && suggestionWords !== null,
    );

    // As-you-type dictionary suggestions (debounced): real words from Datamuse
    // (English) or the self-hosted wiktapi /search (other languages). Empty on
    // any failure — the chip row simply doesn't render.
    const suggestions: string[] = useWordSuggestions(input, language.code, isFocused && !editingWord && !loading);

    const notesRef = useRef<TextInput>(null);
    const sentenceRef = useRef<TextInput>(null);
    const reviewInputRef = useRef<TextInput>(null);
    // Which field gets autoFocus when a word's edit form opens — set by openWordEdit so
    // tapping the Sentence vs Notes text focuses the matching input. State (not a ref)
    // because it's read while rendering the form.
    const [focusField, setFocusField] = useState<"sentence" | "notes">("sentence");
    // Scroll-to-notes: the scroll view ref + the Book Notes section's y offset
    // (captured on layout), so the "Jump to notes & review" button can scroll straight there.
    const scrollRef = useRef<React.ComponentRef<typeof KeyboardAwareScrollView>>(null);
    const bookNotesInputRef = useRef<TextInput>(null);
    // Current scroll position, tracked via onScroll so keepInputAboveKeyboard can
    // scroll by a precise delta as a multiline input grows.
    const scrollOffset = useRef<number>(0);
    const bookNotesY = useRef<number>(0);
    // Offsets (captured on layout) so opening an editor can scroll that card's input
    // up above the keyboard immediately. onLayout is parent-relative, so a card's
    // scroll-content y = its container's y + the card's local y. `bookNotesY` (the
    // Notes section) is already a direct child of the scroll view → content coords.
    const wordsContainerY = useRef<number>(0); // words list container, in content coords
    const cardYs = useRef<Record<string, number>>({}); // each word card, relative to the list
    const reviewY = useRef<number>(0); // review card, relative to the Notes section
    // Ensures the "Have Read" → rate-and/or-review nudge only fires once per visit.
    const hasPromptedReviewOrRating = useRef<boolean>(false);

    // A word tapped on the Words List: scroll to its card once layout is known, then
    // flash it. Held in a ref so it only ever fires once per visit.
    const pendingFocusWord = useRef<string | null>(focusWord ?? null);
    // A rating or notes icon tapped in the Library: scroll to that card and flash it, once per visit.
    const pendingFocusSection = useRef<BookTextKind | null>(focusSection ?? null);
    const highlight: HighlightFlash = useHighlightFlash();

    // Global read-list filter state
    const { setFilter } = useReadListFilter();

    // The word whose definition picker is currently open, if any.
    const definitionPickerEntry: WordEntry | undefined = words.find((w) => w.word === definitionPickerWord);

    // On mount, restore the "translate to" language the user picked last time, or
    // start with the device's language.
    useEffect(() => {
        getTranslationLanguageCode().then((code) => {
            const saved = code ? LANGUAGES.find((language) => language.code === code) : undefined;
            setTranslateToLanguage(saved ?? getDeviceLanguage());
            setTranslateToLanguageReady(true);
        });
    }, []);

    // Once a word has been added, intercept "back" (button, swipe, header) and send the
    // user to the read list instead of back to the search screen. No-op until wordAdded is true.
    usePreventRemove(wordAdded, () => {
        router.navigate("/(tabs)/read-list");
    });

    useEffect(() => {
        // If words are added to a book, show them
        if (key) {
            getWords(key)
                .then(setWordsState)
                .catch(() => setWordsFailed(true))
                .finally(() => setLoadingWords(false));
        } else {
            setLoadingWords(false);
        }
    }, [key]);

    // Reflect whether this book is already on the read list (and its status) so the toggle shows current state.
    useEffect(() => {
        if (!key) {
            setLoadingEntry(false);
            return;
        }
        getReadList()
            .then((list) => {
                const entry = list.find((b) => b.key === key);
                setInReadList(!!entry);
                if (entry) {
                    setReadStatus(entry.status);
                    setReview(entry.review ?? "");
                    setBookNotes(entry.bookNotes ?? "");
                    setRating(entry.rating ?? 0);
                    setBookNotesAnalysis(entry.bookNotesAnalysis);
                    setBookReviewAnalysis(entry.bookReviewAnalysis);
                    // Storage is authoritative: it corrects the route params, e.g. for a
                    // just-created custom book whose author/year were saved after the title.
                    setMetaTitle(entry.title);
                    setMetaAuthor(entry.author);
                    setMetaYear(entry.year);
                    // The cover may have been changed since this page's URL was made.
                    setCoverUri(coverImageUri(entry.cover_i, "M"));
                }
            })
            .catch(() => setEntryFailed(true))
            .finally(() => setLoadingEntry(false));
    }, [key]);

    // Opened from a rating or notes icon in the Library: reveal that card. The content above
    // it pushes it down once it replaces its skeletons, so wait for that layout to settle.
    useEffect(() => {
        const section = pendingFocusSection.current;
        if (!screenDataReady || (section !== "review" && section !== "notes")) {
            return;
        }
        const timer = setTimeout(() => {
            pendingFocusSection.current = null; // consume: only once per visit
            const y = section === "review" ? bookNotesY.current + reviewY.current : bookNotesY.current;
            const highlightKey = section === "review" ? REVIEW_HIGHLIGHT_KEY : BOOK_NOTES_HIGHLIGHT_KEY;
            revealUpdated(y, highlightKey, Promise.resolve()).catch((error) => console.error(error));
        }, SCROLL_SETTLE_MS);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- run only when loading finishes, not on every render
    }, [screenDataReady]);

    /**
     * Builds a read-list entry from the current book metadata. `addedAt` is owned by
     * storage (see upsertReadListBook), so it's intentionally not part of this shape.
     *
     * @param overrides - Optional overrides for the entry's fields.
     * @returns The read-list entry with the current metadata and any overrides applied.
     */
    function buildReadListEntry(overrides?: Partial<Omit<ReadListBook, "addedAt">>): Omit<ReadListBook, "addedAt"> {
        return {
            key: key!,
            title: metaTitle,
            author: metaAuthor,
            year: metaYear,
            cover_i: coverUri ?? "",
            status: readStatus,
            review: review || undefined,
            bookNotes: bookNotes || undefined,
            rating: rating || undefined,
            bookNotesAnalysis,
            bookReviewAnalysis,
            ...overrides,
        };
    }

    /**
     * Saves the book to the read list, adding it if it isn't there yet.
     *
     * @param overrides - Fields to use instead of the current ones, e.g. a value that was just edited.
     * @returns Resolves once the book is saved.
     */
    async function saveReadListEntry(overrides?: Partial<Omit<ReadListBook, "addedAt">>): Promise<void> {
        await upsertReadListBook(buildReadListEntry(overrides));
        setInReadList(true);
    }

    /**
     * Adds the book to the read list with the given status, or just updates the
     * status if it's already on the list.
     *
     * @param status - The new read status.
     * @returns Resolves once the book is added to the read list.
     */
    async function persistToReadList(status: ReadStatus): Promise<void> {
        if (inReadList) {
            await persistReadStatus(key!, status);
        } else {
            await saveReadListEntry({ status });
        }
    }

    /**
     * If the book is marked "Have Read" but is still missing a review or a rating,
     * scrolls the review card into view and opens the review editor (if no review
     * exists yet). Only fires once per visit.
     *
     * @param status - The new read status.
     */
    function maybePromptForReviewOrRating(status: ReadStatus): void {
        if (status !== "read" || (review && rating) || hasPromptedReviewOrRating.current) {
            return;
        }
        // Only once per visit
        hasPromptedReviewOrRating.current = true;

        scrollCardIntoView(bookNotesY.current + reviewY.current);

        if (!review) {
            setReviewDraft("");
            setEditingReview(true);
            setTimeout(() => reviewInputRef.current?.focus(), 100);
        }
    }

    /**
     * Updates the book's read status, saving it to the read list and switching the
     * global filter so the book shows up there. Prompts for a review/rating if
     * the status is "Have Read" and the book is still missing one of them.
     *
     * @param status - The new read status.
     * @returns Resolves once the status is saved and the filter is switched.
     */
    async function handleChangeReadStatus(status: ReadStatus): Promise<void> {
        setReadStatus(status);
        await persistToReadList(status);
        // Switch the Read List to this status's filter so the book shows up there.
        setFilter(status);
        maybePromptForReviewOrRating(status);
    }

    /**
     * Saves the book to the read list with the current status, then navigates to the read list.
     *
     * @returns Resolves once the book is saved and navigation is complete.
     */
    async function saveToReadList(): Promise<void> {
        await persistToReadList(readStatus);
        setFilter(readStatus);
        router.navigate("/(tabs)/read-list");
    }

    /**
     * Opens the image picker to select a cover for the book. Saves it to the read list.
     *
     * @returns Resolves once the cover is saved, or right away if the user cancels.
     */
    async function handlePickCover(): Promise<void> {
        const uri = await pickCoverImage(coverUri !== null);
        if (!uri) {
            return;
        }
        setCoverUri(uri);
        await saveReadListEntry({ cover_i: uri });
    }

    /**
     * Deletes the book from the read list and removes all words associated with it.
     *
     * @param key - The key of the book to delete.
     * @returns Resolves when the book and its words have been removed.
     */
    async function handleDeleteReadListBook(key: string): Promise<void> {
        await removeReadListBook(key);
    }

    /**
     * Validates the typed draft-year input via sanitizeYearInput, updating
     * the draft year state only when the candidate is a valid intermediate
     * or final value (empty, a bare "-", or a real — optionally BC — year).
     *
     * @param inputCandidate - The text typed in the input field.
     */
    function validateDraftYear(inputCandidate: string): void {
        const allowedInput = sanitizeYearInput(inputCandidate);
        if (allowedInput !== null) {
            setDraftYear(allowedInput);
        }
    }

    /**
     * Saves the title, author and year to the read list. If all three are cleared, it
     * offers to delete the book instead.
     *
     * @returns Resolves once the metadata is saved or the book is deleted.
     */
    async function handleSaveMeta(): Promise<void> {
        const trimmedTitle = draftTitle.trim();
        const trimmedAuthor = draftAuthor.trim();
        const trimmedYear = draftYear.trim();
        if (!trimmedTitle && !trimmedAuthor && !trimmedYear) {
            // A book can't be saved simultaneously without a title, author and a year,
            // so if the user clears all three fields, delete the book instead of saving it.
            // Title is not required anymore so optional (placeholder title is used for new books if nothing is entered)
            // Delete and go back to the read list after confirmation from the user
            showActionSheet(
                "Delete this book?",
                "This permanently deletes this book and all words associated with it. This cannot be undone!",
                [
                    {
                        text: "Delete book and its words",
                        style: "destructive",
                        onPress: async () => {
                            try {
                                await handleDeleteReadListBook(key!);
                                router.navigate("/(tabs)/read-list");
                            } catch (error) {
                                console.error(error);
                                alertDialog("Something went wrong", "Could not delete your book. Please try again.");
                            }
                        },
                    },
                    { text: "Cancel", style: "cancel" },
                ],
            );
            return;
        }
        await saveReadListEntry({
            title: trimmedTitle,
            author: trimmedAuthor,
            year: trimmedYear,
        });
        // Commit the draft as the new current value immediately — a cleared
        // Author/Year needs to actually read as cleared (an empty string), not
        // fall back to whatever the old value was.
        setMetaTitle(trimmedTitle);
        setMetaAuthor(trimmedAuthor);
        setMetaYear(trimmedYear);
        setEditingMeta(false);
    }

    /**
     * Sets the rating for the book.
     * Saves it to the read list and marks the book as in the read list.
     *
     * @param next - The new rating (0.25–5, in quarter steps), or 0 when the current rating is tapped again to clear it.
     * @returns Resolves once the rating is saved and the book is marked as in the read list.
     */
    async function handleSetRating(next: number): Promise<void> {
        setRating(next);
        await saveReadListEntry({ rating: next || undefined });
    }

    /**
     * Saves the review to the read list and marks the book as in the read list.
     * Scrolls the review card into view and flashes it.
     *
     * @returns Resolves once the review is saved and the book is marked as in the read list.
     */
    async function handleSaveReview(): Promise<void> {
        const keyboardClosed = dismissKeyboard();

        const trimmedReview = reviewDraft.trim();
        setReview(trimmedReview);
        reviewInsight.clearError();
        // Clearing the review also drops its comparison, including one still on its way.
        if (!trimmedReview) {
            reviewInsight.cancel();
        }
        const keptAnalysis = trimmedReview ? bookReviewAnalysis : undefined;
        setBookReviewAnalysis(keptAnalysis);
        await saveReadListEntry({ review: trimmedReview || undefined, bookReviewAnalysis: keptAnalysis });
        setEditingReview(false);
        revealUpdated(bookNotesY.current + reviewY.current, REVIEW_HIGHLIGHT_KEY, keyboardClosed).catch((error) =>
            console.error(error),
        );
    }

    /**
     * Saves the book notes to the read list and marks the book as in the read list.
     * Scrolls the book notes card into view and flashes it.
     *
     * @returns Resolves once the book notes are saved and the book is marked as in the read list.
     */
    async function handleSaveBookNotes(): Promise<void> {
        const keyboardClosed = dismissKeyboard();

        const trimmedNotes = bookNotesDraft.trim();
        setBookNotes(trimmedNotes);
        notesInsight.clearError();
        // Clearing the notes also drops their analysis, including one still on its way.
        if (!trimmedNotes) {
            notesInsight.cancel();
        }
        const keptAnalysis = trimmedNotes ? bookNotesAnalysis : undefined;
        setBookNotesAnalysis(keptAnalysis);
        await saveReadListEntry({ bookNotes: trimmedNotes || undefined, bookNotesAnalysis: keptAnalysis });
        setEditingBookNotes(false);
        revealUpdated(bookNotesY.current, BOOK_NOTES_HIGHLIGHT_KEY, keyboardClosed).catch((error) =>
            console.error(error),
        );
    }

    /**
     * Shows a one-time heads-up that the notes leave the device (natively via
     * "don't show again", on web remembered after the first OK), then asks the server to explain them.
     */
    function handleAnalyzeBookNotes(): void {
        alertDialog(
            "Analyze your notes",
            "Your book notes, plus this book's title and author, are sent to the Word Bank server for an AI explanation. Nothing else is sent.",
            {
                dontShowAgain: { id: "analyze-book-notes", checkboxLabel: "Don't show this again" },
                onAcknowledge: () => {
                    // Starts the AI analysis and scroll the insight card into view
                    runBookNotesAnalysis().catch((error) => console.error(error));
                    scrollCardIntoView(bookNotesY.current + reviewY.current + 16); // Scroll to the AI insight card
                },
            },
        ).catch((error) => console.error(error));
    }

    /**
     * Requests an AI explanation of the current notes in the dictionary language, then
     * shows and saves it. On failure `notesInsight` shows an error instead.
     *
     * @returns Resolves once the result is saved, or the request failed.
     */
    async function runBookNotesAnalysis(): Promise<void> {
        const notes = bookNotes;
        const lang = language.code;
        const meaning = await notesInsight.run((signal) =>
            analyzeBookNotes(notes, lang, { title: metaTitle, author: metaAuthor }, signal),
        );
        if (!meaning) {
            return;
        }
        const analysis: BookNotesAnalysis = { meaning, notes, lang, createdAt: Date.now() };
        setBookNotesAnalysis(analysis);
        await setBookAnalysis(key!, { bookNotesAnalysis: analysis });
    }

    /** Same as handleAnalyzeBookNotes, for the review. */
    function handleAnalyzeReview(): void {
        alertDialog(
            "Compare your review",
            "Your review, plus this book's title and author, are sent to the Word Bank server for an AI comparison with how others received the book. Nothing else is sent.",
            {
                dontShowAgain: { id: "analyze-book-review", checkboxLabel: "Don't show this again" },
                onAcknowledge: () => {
                    runReviewAnalysis().catch((error) => console.error(error));
                    scrollCardIntoView(bookNotesY.current + reviewY.current);
                },
            },
        ).catch((error) => console.error(error));
    }

    /**
     * Same as runBookNotesAnalysis, for comparing the review with other readers' opinions.
     *
     * @returns Resolves once the result is saved, or the request failed.
     */
    async function runReviewAnalysis(): Promise<void> {
        const reviewToCompare = review;
        const lang = language.code;
        const meaning = await reviewInsight.run((signal) =>
            analyzeBookReview(reviewToCompare, lang, { title: metaTitle, author: metaAuthor }, signal),
        );
        if (!meaning) {
            return;
        }
        const analysis: BookReviewAnalysis = { meaning, review: reviewToCompare, lang, createdAt: Date.now() };
        setBookReviewAnalysis(analysis);
        await setBookAnalysis(key!, { bookReviewAnalysis: analysis });
    }

    /**
     * Updates the dictionary language, saving it to AsyncStorage so it persists across visits.
     *
     * @param language - The new dictionary language.
     */
    function handleSelectLanguage(language: Language): void {
        setLanguage(language); // saved too — see useSavedLanguage
    }

    /**
     * Updates the "translate to" language, saving it to AsyncStorage so it persists across visits.
     *
     * @param language - The new "translate to" language.
     */
    function handleSelectTranslateToLanguage(language: Language): void {
        setTranslateToLanguage(language);
        setTranslationLanguageCode(language.code).catch((error) => console.error(error));
    }

    /**
     * Fetches a word's translation and caches it per "Translate to" language, so switching
     * languages never shows a stale result.
     *
     * @param word - The word to translate.
     * @param fromLang - The code of the word's own language (see WordEntry's `sourceLanguage`).
     */
    async function handleTranslate(word: string, fromLang: string): Promise<void> {
        setTranslatingWord(word);
        const result = await translateWord(word, fromLang, translateToLanguage.code);
        setTranslations((prev) => ({ ...prev, [`${word}:${translateToLanguage.code}`]: result }));
        setTranslatingWord(null);
    }

    /**
     * Switches which of a word's definitions is shown. The chosen one is copied onto the
     * entry's display fields, so the card and the Words List both show it.
     *
     * @param word - The word to change.
     * @param index - The position of the chosen definition in the word's `definitions`.
     */
    async function handleSelectDefinition(word: string, index: number): Promise<void> {
        const current = words.find((w) => w.word === word);
        // Re-picking the definition that's already shown changes nothing so no save or glow needs to be added.
        if (!current || (current.selectedDefinition ?? 0) === index) {
            return;
        }
        const updated = words.map((w) => {
            const def = w.definitions?.[index];
            if (w.word !== word || !def) {
                return w;
            }
            return {
                ...w,
                selectedDefinition: index,
                partOfSpeech: def.partOfSpeech,
                definition: def.definition,
                exampleSentence: def.exampleSentence,
            };
        });
        if (!(await trySaveWords(updated))) {
            return;
        }
        revealUpdated(wordCardY(word), word, waitFor(PICKER_CLOSE_MS)).catch((error) => console.error(error));
    }

    /**
     * Updates the text of the add-word field.
     *
     * @param text - The new text.
     */
    function handleChangeInput(text: string): void {
        setInput(text);
    }

    /**
     * Looks up a word, saves it to the book and opens its edit form. Shows an inline error
     * if the word was already added or the lookup fails.
     *
     * @remarks
     * Shared by the Add button and the suggestion chips. The word is passed in because the
     * `input` state may not be updated yet when a chip is tapped.
     *
     * @param word - The word to add.
     */
    async function addWord(word: string): Promise<void> {
        if (words.some((w) => w.word === word)) {
            setError("Word already added.");
            revealUpdated(wordCardY(word), word, waitFor(PICKER_CLOSE_MS)).catch((error) => console.error(error));
            return;
        }
        setLoading(true);
        setError("");
        try {
            const newEntry = await fetchDefinition(word, language.code);

            // Only close the keyboard on pressing add button when a word is found
            // When it shows an error the keyboard stays open so the user can easily edit the input and try again
            Keyboard.dismiss();

            // Added timestamp for sorting by "Recently added" in the Words List
            await persistWords([{ ...newEntry, addedAt: Date.now(), sourceLanguage: language.code }, ...words]);
            // Adds the word to the public word wall if the user agreed to that. The first time it
            // asks, so wait for the answer before the edit form below opens the keyboard.
            await shareWord(newEntry);
            setWordAdded(true);
            setInput("");

            // Goes to the edit screen of the newly added word to encourage users to add sentence and notes.
            // Pre-fills the dictionary's own example sentence when there is one, same fallback as openWordEdit.
            setDraft({ sentence: newEntry.exampleSentence ?? "", notes: "" });

            // Set the editing word to the newly added word to open the edit form,
            // with the Sentence field focused.
            setFocusField("sentence");
            setEditingWord(newEntry.word);
        } catch (e) {
            setError(e instanceof Error ? e.message : "Failed to fetch definition.");
        } finally {
            setLoading(false);
        }
    }

    /** Adds the typed word, or the suggested word from the placeholder if the field is empty. */
    async function handleAddWord(): Promise<void> {
        // toLowerCase() was not correct here, since words with uppercase should also be searchable.
        let word = input.trim();
        if (!word) {
            // If a suggested word is available from the placeholder use that.
            word = suggestedWord;
            if (!word) {
                return;
            }
            setInput(word);
        }
        await addWord(word);
    }

    /**
     * Asks for confirmation, then removes a word from the book.
     *
     * @param word - The word to remove.
     */
    function handleDeleteWord(word: string): void {
        showActionSheet("Remove word?", `Remove "${word}" from this book?`, [
            {
                text: "Remove",
                style: "destructive",
                onPress: async () => {
                    await trySaveWords(words.filter((w) => w.word !== word));
                },
            },
            { text: "Cancel", style: "cancel" },
        ]);
    }

    /**
     * Scrolls a card near the top of the screen, so its inputs sit above the keyboard.
     *
     * @remarks
     * The card's top stays in place while its form expands below it. KeyboardAwareScrollView's
     * `bottomOffset` fine-tunes the gap.
     *
     * @param y - The card's y in the scroll content.
     */
    function scrollCardIntoView(y: number): void {
        const top = Math.max(y - 16, 0);
        // Immediate: mid-list cards (word sentence/notes) snap to the top right away.
        requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: top, animated: true }));
        // Follow-up: bottom-anchored cards (Book Notes / Review) can't reach `top`
        // until the keyboard's dynamic inset extends the scroll range — re-scroll
        // once it's shown. Idempotent (no-op) for cards already at `top`.
        setTimeout(() => scrollRef.current?.scrollTo({ y: top, animated: true }), 350);
    }

    /**
     * Scrolls to the word tapped on the Words List and flashes an outline around it, once per visit.
     *
     * @remarks
     * Needs two onLayout values that arrive in no fixed order, so both handlers call this and
     * the last one does the work.
     */
    function maybeScrollToFocusWord(): void {
        const word = pendingFocusWord.current;
        if (!word || wordsContainerY.current === 0 || cardYs.current[word] === undefined) {
            return;
        }
        pendingFocusWord.current = null; // consume: only once per visit

        scrollCardIntoView(wordsContainerY.current + cardYs.current[word]);
        highlight.trigger(word);
    }

    /**
     * Keeps a growing multiline input above the keyboard by scrolling just the part that
     * overlaps. A shrinking input has no overlap, so it never jumps back.
     *
     * @param ref - The input to keep visible.
     */
    function keepInputAboveKeyboard(ref: React.RefObject<TextInput | null>): void {
        // Native-only: react-native-web has no Keyboard.metrics (and no floating
        // keyboard to avoid), so this whole helper is a no-op on web.
        if (typeof Keyboard.metrics !== "function") {
            return;
        }
        const kb = Keyboard.metrics();
        if (!kb) {
            return; // keyboard not shown yet — focus handler already positioned it
        }
        const MARGIN = 24; // breathing room below the caret
        ref.current?.measureInWindow((_x, y, _w, h) => {
            const overlap = y + h + MARGIN - kb.screenY; // kb.screenY = keyboard top
            if (overlap > 0) {
                scrollRef.current?.scrollTo({ y: scrollOffset.current + overlap, animated: true });
            }
        });
    }

    /**
     * Opens a word's edit form, filled with its current sentence and notes.
     *
     * @remarks
     * Without a saved sentence it starts with the dictionary's example, so the user can accept
     * it instead of retyping it.
     *
     * @param item - The word to edit.
     * @param field - The input that gets the focus. Defaults to the sentence.
     */
    function openWordEdit(item: WordEntry, field: "sentence" | "notes" = "sentence"): void {
        setFocusField(field);
        setEditingWord(item.word);
        setDraft({ sentence: item.sentence ?? item.exampleSentence ?? "", notes: item.notes ?? "" });
        scrollCardIntoView(wordsContainerY.current + (cardYs.current[item.word] ?? 0));
    }

    /**
     * Saves the edited sentence and notes of a word, closes the form and flashes its card.
     *
     * @param word - The word being edited.
     */
    async function handleSaveEdit(word: string): Promise<void> {
        const keyboardClosed = dismissKeyboard();
        const updated = words.map((w) =>
            w.word === word
                ? { ...w, sentence: draft.sentence.trim() || undefined, notes: draft.notes.trim() || undefined }
                : w,
        );
        if (!(await trySaveWords(updated))) {
            return; // the form stays open, so nothing typed is lost
        }
        setEditingWord(null);
        revealUpdated(wordCardY(word), word, keyboardClosed).catch((error) => console.error(error));
    }

    /**
     * Scrolls a just-updated card near the top, then flashes the accent glow.
     *
     * @remarks
     * Waits for `settled` first: while the keyboard closes on native,
     * KeyboardAwareScrollView does its own scroll and would override ours.
     *
     * @param y - The card's y in the scroll content, or `undefined` if unknown (glow only).
     * @param highlightKey - Which card to flash (a word, or a BOOK_NOTES/REVIEW key).
     * @param settled - Resolves once whatever was closing (keyboard, picker) is done.
     * @returns Resolves once the glow has started.
     */
    async function revealUpdated(y: number | undefined, highlightKey: string, settled: Promise<void>): Promise<void> {
        await settled;
        if (y !== undefined) {
            scrollRef.current?.scrollTo({ y: Math.max(y - 16, 0), animated: true });
            await waitFor(SCROLL_SETTLE_MS);
        }
        highlight.trigger(highlightKey);
    }

    /**
     * The y of a word's card in the scroll content, or `undefined` before it has laid out.
     *
     * @param word - The card's word.
     * @returns The card's y.
     */
    function wordCardY(word: string): number | undefined {
        const cardY: number | undefined = cardYs.current[word];
        return cardY === undefined ? undefined : wordsContainerY.current + cardY;
    }

    /**
     * Saves and shows the book's words. Also puts the book on the read list if it isn't there
     * yet, so its words always belong to a saved book.
     *
     * @param updated - The full new list of words.
     * @throws StorageError if they don't fit, or the current words couldn't be read. Nothing is saved then.
     */
    async function persistWords(updated: WordEntry[]): Promise<void> {
        if (wordsFailed) {
            throw new StorageError("The words of this book couldn't be read, so this change wasn't saved.");
        }
        await setWords(key!, updated);
        setWordsState(updated);
        // Single collection: ensure the book is on the read list so its words aren't orphaned.
        if (!inReadList) {
            await saveReadListEntry();
        }
    }

    /**
     * Same as persistWords, but shows a message if it fails.
     *
     * @param updated - The full new list of words.
     * @returns Whether they were saved.
     */
    async function trySaveWords(updated: WordEntry[]): Promise<boolean> {
        try {
            await persistWords(updated);
            return true;
        } catch (error) {
            console.error(error);
            alertDialog(
                "Couldn't save",
                error instanceof StorageError ? error.message : "Something went wrong. Please try again.",
            );
            return false;
        }
    }

    if (entryFailed) {
        return <LoadError />;
    }

    return (
        <React.Fragment>
            <Stack.Screen
                options={{
                    title: metaTitle || "Book Detail",
                    headerShown: true,
                    headerBackVisible: true,
                    // iOS: disable the long-press back menu so it can't bypass the read-list redirect. Related to the usePreventRemove hook
                    // that redirects to the read list once a word has been added.
                    // This ensures users don't accidentally lose their changes by navigating back to the search screen.
                    headerBackButtonMenuEnabled: false,
                }}
            />

            <View className="flex-1 bg-background">
                {!editingWord && !wordsFailed && (
                    <View className="flex-row gap-2 p-3 pb-1">
                        {screenDataReady ? (
                            <React.Fragment>
                                <ClearableTextInput
                                    containerClassName="flex-1"
                                    className="rounded-lg border border-border-input bg-input p-3 text-[14px] android:leading-[21px] text-fg"
                                    placeholder={typedWordPlaceholder || "Add a word..."}
                                    placeholderTextColor={placeholderColor}
                                    value={input}
                                    onChangeText={(t) => {
                                        handleChangeInput(t);
                                        setError("");
                                    }}
                                    onSubmitEditing={handleAddWord}
                                    returnKeyType="done"
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                />
                                <Pressable
                                    className={`min-w-14 items-center justify-center rounded-lg bg-accent px-4 ${loading ? "opacity-60" : ""}`}
                                    onPress={handleAddWord}
                                    disabled={loading}
                                >
                                    {loading ? (
                                        <ActivityIndicator color="#fff" size="small" />
                                    ) : (
                                        <Text className="text-base font-semibold text-white">Add</Text>
                                    )}
                                </Pressable>
                            </React.Fragment>
                        ) : (
                            <React.Fragment>
                                <AddWordInputSkeleton />
                                <AddButtonSkeleton />
                            </React.Fragment>
                        )}
                    </View>
                )}

                {/* As-you-type dictionary suggestions — tap a chip to add that word. */}
                {!editingWord && !error && suggestions.length > 0 ? (
                    <ScrollView
                        horizontal
                        keyboardShouldPersistTaps="handled"
                        showsHorizontalScrollIndicator={false}
                        className="max-h-10 grow-0 px-3 mx-0 my-1"
                        contentContainerStyle={{ gap: 8, alignItems: "center" }}
                    >
                        {suggestions.map((suggestion) => (
                            <Pressable
                                key={suggestion}
                                onPress={() => {
                                    setInput(suggestion);
                                    addWord(suggestion);
                                }}
                                className="rounded-2xl border border-border bg-card px-3 py-1.5"
                            >
                                <Text className="text-[13px] font-medium text-accent">{suggestion}</Text>
                            </Pressable>
                        ))}
                    </ScrollView>
                ) : null}

                {error ? <Text className="mx-3 my-1 text-[13px] text-error">{error}</Text> : null}

                {languageReady && screenDataReady ? (
                    <LanguageModal selected={language} onSelect={handleSelectLanguage} />
                ) : (
                    <LanguageModalSkeleton />
                )}
                {translateToLanguageReady && screenDataReady ? (
                    <LanguageModal
                        selected={translateToLanguage}
                        onSelect={handleSelectTranslateToLanguage}
                        label="Translate to"
                    />
                ) : (
                    <LanguageModalSkeleton label="Translate to" />
                )}

                <KeyboardAwareScrollView
                    ref={scrollRef}
                    style={{ flex: 1 }}
                    contentContainerStyle={{ paddingBottom: 24 }}
                    keyboardShouldPersistTaps="handled"
                    onScroll={(e) => {
                        scrollOffset.current = e.nativeEvent.contentOffset.y;
                    }}
                    scrollEventThrottle={16}
                    // Adjust the space between the keyboard and the selected input to ensure the input is not covered by the keyboard.
                    bottomOffset={230}
                >
                    <View className="flex-row items-center gap-3.5 border-b border-border p-4">
                        <Pressable
                            onPress={coverUri ? () => setCoverVisible(true) : handlePickCover}
                            // A searched book without a cover has nothing to show or pick.
                            disabled={!coverUri && !isCustomBook}
                            accessibilityRole="button"
                            accessibilityLabel={coverUri ? "View cover" : "Pick cover image"}
                        >
                            <CoverImage
                                uri={coverUri}
                                className="h-40 w-30 rounded-lg"
                                placeholder={<CoverPlaceholder size={40} />}
                            />
                        </Pressable>
                        <CoverModal uri={coverUri} visible={coverVisible} onClose={() => setCoverVisible(false)} />
                        <View className="flex-1 justify-center gap-1.5">
                            {editingMeta ? (
                                <React.Fragment>
                                    <ClearableTextInput
                                        className="rounded-md border border-border-input bg-input text-sm p-3 android:leading-[21px] text-fg"
                                        value={draftTitle}
                                        onChangeText={setDraftTitle}
                                        placeholder="Title (optional)" // Title is optional now, so users can create a book without a title. Placeholder title will be used for new books if nothing is entered.
                                        placeholderTextColor={placeholderColor}
                                        returnKeyType="next"
                                    />
                                    <ClearableTextInput
                                        className="rounded-md border border-border-input bg-input text-sm p-3 android:leading-[21px] text-fg"
                                        value={draftAuthor}
                                        onChangeText={setDraftAuthor}
                                        placeholder="Author (optional)"
                                        placeholderTextColor={placeholderColor}
                                        returnKeyType="next"
                                    />
                                    <ClearableTextInput
                                        className="rounded-md border border-border-input bg-input text-sm p-3 android:leading-[21px] text-fg"
                                        value={draftYear}
                                        onChangeText={validateDraftYear}
                                        placeholder="Year (optional)"
                                        placeholderTextColor={placeholderColor}
                                        // "number-pad" has no minus key, which a BC year needs.
                                        // "numbers-and-punctuation" is iOS-only; elsewhere RN falls
                                        // back to the default keyboard, which has one.
                                        keyboardType={Platform.OS === "ios" ? "numbers-and-punctuation" : "default"}
                                        maxLength={5}
                                        returnKeyType="done"
                                        onSubmitEditing={handleSaveMeta}
                                    />
                                    <View className="mt-0.5 flex-row items-center gap-3">
                                        <Pressable
                                            className="rounded-md bg-accent px-3.5 py-1.5"
                                            onPress={handleSaveMeta}
                                        >
                                            <Text className="text-[13px] font-semibold text-white">Save</Text>
                                        </Pressable>
                                        <Pressable onPress={() => setEditingMeta(false)}>
                                            <Text className="text-[13px] font-medium text-muted">Cancel</Text>
                                        </Pressable>
                                    </View>
                                </React.Fragment>
                            ) : (
                                <React.Fragment>
                                    <Text className="text-xl font-bold text-fg" numberOfLines={3}>
                                        {metaTitle}
                                    </Text>
                                    {metaAuthor ? <Text className="text-base text-secondary">{metaAuthor}</Text> : null}
                                    {metaYear ? <Text className="text-sm text-muted">{metaYear}</Text> : null}
                                    {loadingWords ? (
                                        <WordCountSkeleton />
                                    ) : wordsFailed ? null : (
                                        <Text className="text-[13px] font-semibold text-accent">
                                            {words.length} {words.length === 1 ? "word" : "words"}
                                        </Text>
                                    )}
                                    {isCustomBook &&
                                        (loadingEntry ? (
                                            <EditDetailsSkeleton />
                                        ) : (
                                            <View className="mt-0.5 flex-row flex-wrap gap-x-4 gap-y-1.5">
                                                <Pressable
                                                    onPress={() => {
                                                        // Seed the form with a plain copy, not a `||` fallback, so
                                                        // an Author/Year cleared earlier stays empty.
                                                        setDraftTitle(metaTitle);
                                                        setDraftAuthor(metaAuthor);
                                                        setDraftYear(metaYear);
                                                        setEditingMeta(true);
                                                    }}
                                                    hitSlop={8}
                                                    className="self-start"
                                                >
                                                    <Text className="text-[13px] font-medium text-accent">
                                                        Edit details
                                                    </Text>
                                                </Pressable>
                                                {coverUri ? (
                                                    <Pressable
                                                        onPress={handlePickCover}
                                                        hitSlop={8}
                                                        className="self-start"
                                                    >
                                                        <Text className="text-[13px] font-medium text-accent">
                                                            Change cover
                                                        </Text>
                                                    </Pressable>
                                                ) : null}
                                            </View>
                                        ))}
                                    {words.length > 0 && (
                                        <Pressable
                                            onPress={() =>
                                                scrollRef.current?.scrollTo({ y: bookNotesY.current, animated: true })
                                            }
                                            hitSlop={8}
                                            className="mt-2 self-start rounded-2xl border border-accent bg-card px-3 py-1.5"
                                        >
                                            <Text className="text-xs font-semibold text-accent">
                                                Jump to notes & review ↓
                                            </Text>
                                        </Pressable>
                                    )}
                                </React.Fragment>
                            )}
                        </View>
                    </View>

                    <View
                        className="gap-2.5 p-3"
                        onLayout={(e) => {
                            wordsContainerY.current = e.nativeEvent.layout.y;
                            maybeScrollToFocusWord();
                        }}
                    >
                        <Text className="ml-0.5 text-[13px] font-semibold uppercase tracking-[0.5px] text-muted">
                            Words
                        </Text>
                        {loadingWords ? (
                            <WordCardSkeletons />
                        ) : wordsFailed ? (
                            <Text className="my-8 text-center text-[15px] text-error">
                                The words of this book couldn&apos;t be read. They&apos;re still saved on this device,
                                so you can&apos;t add or change words here, to keep them safe.
                            </Text>
                        ) : words.length === 0 ? (
                            <Text className="my-8 text-center text-[15px] text-muted">
                                No words added yet. Add one above. It will be saved to your{" "}
                                <Text className="italic text-muted">word bank</Text> per book.
                            </Text>
                        ) : (
                            words.map((item) => {
                                const isEditing = editingWord === item.word;
                                return (
                                    <View
                                        key={item.word}
                                        className="gap-1 rounded-[10px] bg-card p-3.5"
                                        onLayout={(e) => {
                                            cardYs.current[item.word] = e.nativeEvent.layout.y;
                                            maybeScrollToFocusWord();
                                        }}
                                    >
                                        {/* Brief accent outline marking the word we scrolled to.
                                            Absolutely positioned so it can't shift the card's layout
                                            (a real border would nudge every card by 2px). */}
                                        {highlight.activeKey === item.word ? (
                                            <Animated.View
                                                pointerEvents="none"
                                                style={[
                                                    StyleSheet.absoluteFill,
                                                    HIGHLIGHT_BORDER_STYLE,
                                                    highlight.style,
                                                ]}
                                            />
                                        ) : null}

                                        <View className="flex-row items-center gap-2">
                                            <Text className="text-[17px] font-bold text-fg">{item.word}</Text>
                                            {item.phonetic ? (
                                                <Text
                                                    className="flex-1 text-[13px] text-muted"
                                                    style={{ fontFamily: Fonts.mono }}
                                                >
                                                    {item.phonetic}
                                                </Text>
                                            ) : null}
                                            <Pressable
                                                className="ml-auto"
                                                hitSlop={8}
                                                onPress={() => {
                                                    if (isEditing) {
                                                        setEditingWord(null);
                                                    } else {
                                                        openWordEdit(item);
                                                    }
                                                }}
                                            >
                                                <Text className="text-[13px] font-medium text-accent">
                                                    {isEditing ? "Cancel" : "Edit"}
                                                </Text>
                                            </Pressable>
                                            {!isEditing && (
                                                <Pressable hitSlop={8} onPress={() => handleDeleteWord(item.word)}>
                                                    <Text className="text-[13px] font-medium text-error">Remove</Text>
                                                </Pressable>
                                            )}
                                        </View>

                                        <Text className="text-xs italic text-accent">
                                            {capitalizePosLabel(item.partOfSpeech)}
                                        </Text>
                                        <Text className="text-sm leading-5 text-body">{item.definition}</Text>

                                        {item.definitions && item.definitions.length > 1 ? (
                                            <Pressable
                                                hitSlop={8}
                                                className="mt-1 self-start"
                                                onPress={() => setDefinitionPickerWord(item.word)}
                                            >
                                                <Text className="text-[13px] font-medium text-accent">
                                                    Choose other definition ({item.definitions.length}) ›
                                                </Text>
                                            </Pressable>
                                        ) : null}

                                        {!isEditing &&
                                        (item.sourceLanguage ?? language.code) !== translateToLanguage.code
                                            ? (() => {
                                                  const cacheKey: string = `${item.word}:${translateToLanguage.code}`;
                                                  const cached: string | null | undefined = translations[cacheKey];
                                                  if (cached !== undefined) {
                                                      return cached ? (
                                                          <Text className="mt-1 text-[13px] leading-5 text-muted">
                                                              <Text className="font-semibold text-accent">
                                                                  {translateToLanguage.label}:{" "}
                                                              </Text>
                                                              {cached}
                                                          </Text>
                                                      ) : (
                                                          <Text className="mt-1 text-[13px] text-muted">
                                                              No {translateToLanguage.label} translation found.
                                                          </Text>
                                                      );
                                                  }
                                                  const isTranslating: boolean = translatingWord === item.word;
                                                  return (
                                                      <Pressable
                                                          hitSlop={8}
                                                          className="mt-1 self-start"
                                                          disabled={isTranslating}
                                                          onPress={() =>
                                                              handleTranslate(
                                                                  item.word,
                                                                  item.sourceLanguage ?? language.code,
                                                              )
                                                          }
                                                      >
                                                          <Text className="text-[13px] font-medium text-accent">
                                                              {isTranslating
                                                                  ? "Translating…"
                                                                  : `Translate to ${translateToLanguage.label} ›`}
                                                          </Text>
                                                      </Pressable>
                                                  );
                                              })()
                                            : null}

                                        {!isEditing && (item.sentence || item.exampleSentence) ? (
                                            <Pressable
                                                className="mt-1.5 gap-0.5"
                                                onPress={() => openWordEdit(item, "sentence")}
                                            >
                                                <Text className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted">
                                                    {item.sentence ? "Sentence" : "Example sentence"}
                                                </Text>
                                                {item.sentence ? (
                                                    <Text className="text-sm leading-5 text-meta">{item.sentence}</Text>
                                                ) : (
                                                    <Text className="text-sm italic leading-5 text-muted">
                                                        “<UprightEmojis text={item.exampleSentence ?? ""} />”
                                                    </Text>
                                                )}
                                            </Pressable>
                                        ) : null}

                                        {!isEditing && item.notes ? (
                                            <Pressable
                                                className="mt-1.5 gap-0.5"
                                                onPress={() => openWordEdit(item, "notes")}
                                            >
                                                <Text className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted">
                                                    Notes
                                                </Text>
                                                <Text className="text-sm leading-5 text-meta">{item.notes}</Text>
                                            </Pressable>
                                        ) : null}

                                        {isEditing ? (
                                            <View className="mt-2.5 gap-1.5 border-t border-border-edit pt-2.5">
                                                <View className="flex-row items-center justify-between">
                                                    <Text className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted">
                                                        Sentence
                                                    </Text>
                                                    <Text className="text-[11px] text-faded">
                                                        {draft.sentence.length}
                                                    </Text>
                                                </View>
                                                <ClearableTextInput
                                                    // autoFocus (not a delayed focus() call): on Android a timed
                                                    // focus() didn't open the keyboard when the field already had
                                                    // text; autoFocus focuses the input as it mounts.
                                                    autoFocus={focusField === "sentence"}
                                                    className="min-h-16 rounded-lg border border-border-input bg-input p-2.5 text-sm text-fg"
                                                    style={{ textAlignVertical: "top" }}
                                                    placeholder={
                                                        item.exampleSentence ??
                                                        `e.g. 'I encountered "${item.word}" while reading...'`
                                                    }
                                                    placeholderTextColor={placeholderColor}
                                                    value={draft.sentence}
                                                    onChangeText={(t) => setDraft({ ...draft, sentence: t })}
                                                    multiline
                                                    autoCorrect
                                                    ref={sentenceRef}
                                                    returnKeyType="next"
                                                    submitBehavior="submit"
                                                    // Close the keyboard and jump to the notes input after submitting the sentence
                                                    onSubmitEditing={() => {
                                                        Keyboard.dismiss();
                                                        setTimeout(() => notesRef.current?.focus(), 100);
                                                    }}
                                                />
                                                <Text className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted">
                                                    Notes
                                                </Text>
                                                <ClearableTextInput
                                                    ref={notesRef}
                                                    autoFocus={focusField === "notes"}
                                                    className="min-h-16 rounded-lg border border-border-input bg-input p-2.5 text-sm text-fg"
                                                    style={{ textAlignVertical: "top" }}
                                                    placeholder="e.g. Similar to 'optimistic', used in formal writing"
                                                    placeholderTextColor={placeholderColor}
                                                    value={draft.notes}
                                                    onChangeText={(t) => setDraft({ ...draft, notes: t })}
                                                    multiline
                                                    autoCorrect
                                                    returnKeyType="done"
                                                    onSubmitEditing={Keyboard.dismiss}
                                                />
                                                <Pressable
                                                    className="mt-1 items-center rounded-lg bg-accent py-2.5"
                                                    onPress={() => {
                                                        handleSaveEdit(item.word);
                                                    }}
                                                >
                                                    <Text className="text-[15px] font-semibold text-white">Save</Text>
                                                </Pressable>
                                            </View>
                                        ) : null}
                                    </View>
                                );
                            })
                        )}
                    </View>

                    <View
                        className="gap-2.5 p-3"
                        onLayout={(e) => {
                            bookNotesY.current = e.nativeEvent.layout.y;
                        }}
                    >
                        <Text className="ml-0.5 text-[13px] font-semibold uppercase tracking-[0.5px] text-muted">
                            Notes & review
                        </Text>
                        <View className="gap-1 rounded-[10px] bg-card p-3.5">
                            {/* Brief accent outline after saving the book notes, or when opened from the notes icon (see revealUpdated). */}
                            {highlight.activeKey === BOOK_NOTES_HIGHLIGHT_KEY ? (
                                <Animated.View
                                    pointerEvents="none"
                                    style={[StyleSheet.absoluteFill, HIGHLIGHT_BORDER_STYLE, highlight.style]}
                                />
                            ) : null}
                            <View className="flex-row items-center justify-between">
                                <Text className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted">
                                    Book Notes
                                </Text>
                                {!loadingEntry && (
                                    <Pressable
                                        className="ml-auto"
                                        hitSlop={8}
                                        onPress={() => {
                                            if (editingBookNotes) {
                                                setEditingBookNotes(false);
                                            } else {
                                                setBookNotesDraft(bookNotes);
                                                setEditingBookNotes(true);
                                                scrollCardIntoView(bookNotesY.current);
                                            }
                                        }}
                                    >
                                        <Text className="text-[13px] font-medium text-accent">
                                            {editingBookNotes ? "Cancel" : "Edit"}
                                        </Text>
                                    </Pressable>
                                )}
                            </View>
                            {loadingEntry ? (
                                <NoteCardSkeleton />
                            ) : editingBookNotes ? (
                                <React.Fragment>
                                    <ClearableTextInput
                                        ref={bookNotesInputRef}
                                        className="min-h-16 rounded-lg border border-border-input bg-input p-2.5 text-sm text-fg"
                                        style={{ textAlignVertical: "top" }}
                                        placeholder="General notes about this book…"
                                        placeholderTextColor={placeholderColor}
                                        value={bookNotesDraft}
                                        onChangeText={setBookNotesDraft}
                                        onContentSizeChange={() => {
                                            if (editingBookNotes) {
                                                keepInputAboveKeyboard(bookNotesInputRef);
                                            }
                                        }}
                                        multiline
                                        autoCorrect
                                        autoFocus
                                    />
                                    <Pressable
                                        className="mt-1 items-center rounded-lg bg-accent py-2.5"
                                        onPress={handleSaveBookNotes}
                                    >
                                        <Text className="text-[15px] font-semibold text-white">Save</Text>
                                    </Pressable>
                                </React.Fragment>
                            ) : bookNotes ? (
                                <React.Fragment>
                                    <Pressable
                                        onPress={() => {
                                            setBookNotesDraft(bookNotes);
                                            setEditingBookNotes(true);
                                            scrollCardIntoView(bookNotesY.current);
                                        }}
                                    >
                                        <Text className="text-sm leading-5 text-meta">{bookNotes}</Text>
                                    </Pressable>
                                    <BookTextInsight
                                        kind="notes"
                                        meaning={bookNotesAnalysis?.meaning}
                                        stale={bookNotesAnalysis?.notes !== bookNotes}
                                        analysis={notesInsight}
                                        onAnalyze={handleAnalyzeBookNotes}
                                    />
                                </React.Fragment>
                            ) : (
                                <Pressable
                                    onPress={() => {
                                        setBookNotesDraft("");
                                        setEditingBookNotes(true);
                                        scrollCardIntoView(bookNotesY.current);
                                    }}
                                >
                                    <Text className="text-sm text-muted">Add book notes…</Text>
                                </Pressable>
                            )}
                        </View>

                        <View
                            className="gap-1 rounded-[10px] bg-card p-3.5"
                            onLayout={(e) => {
                                reviewY.current = e.nativeEvent.layout.y;
                            }}
                        >
                            {/* Brief accent outline after saving the review, or when opened from a rating (see revealUpdated). */}
                            {highlight.activeKey === REVIEW_HIGHLIGHT_KEY ? (
                                <Animated.View
                                    pointerEvents="none"
                                    style={[StyleSheet.absoluteFill, HIGHLIGHT_BORDER_STYLE, highlight.style]}
                                />
                            ) : null}
                            <View className="flex-row items-center justify-between">
                                <Text className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted">
                                    My Review
                                </Text>
                                {!loadingEntry && (
                                    <Pressable
                                        className="ml-auto"
                                        hitSlop={8}
                                        onPress={() => {
                                            if (editingReview) {
                                                setEditingReview(false);
                                            } else {
                                                setReviewDraft(review);
                                                setEditingReview(true);
                                                scrollCardIntoView(bookNotesY.current + reviewY.current);
                                            }
                                        }}
                                    >
                                        <Text className="text-[13px] font-medium text-accent">
                                            {editingReview ? "Cancel" : "Edit"}
                                        </Text>
                                    </Pressable>
                                )}
                            </View>
                            <View className="flex-row items-center gap-2 pb-1">
                                <StarRating
                                    rating={rating}
                                    onChange={handleSetRating}
                                    size={32}
                                    showRateLink={!loadingEntry}
                                />
                            </View>
                            {loadingEntry ? (
                                <NoteCardSkeleton />
                            ) : editingReview ? (
                                <React.Fragment>
                                    <ClearableTextInput
                                        ref={reviewInputRef}
                                        className="min-h-16 rounded-lg border border-border-input bg-input p-2.5 text-sm text-fg"
                                        style={{ textAlignVertical: "top" }}
                                        placeholder="What did you think of this book?"
                                        placeholderTextColor={placeholderColor}
                                        value={reviewDraft}
                                        onChangeText={setReviewDraft}
                                        onContentSizeChange={() => {
                                            if (editingReview) {
                                                keepInputAboveKeyboard(reviewInputRef);
                                            }
                                        }}
                                        multiline
                                        autoCorrect
                                        autoFocus
                                    />
                                    <Pressable
                                        className="mt-1 items-center rounded-lg bg-accent py-2.5"
                                        onPress={handleSaveReview}
                                    >
                                        <Text className="text-[15px] font-semibold text-white">Save</Text>
                                    </Pressable>
                                </React.Fragment>
                            ) : review ? (
                                <React.Fragment>
                                    <Pressable
                                        onPress={() => {
                                            setReviewDraft(review);
                                            setEditingReview(true);
                                            scrollCardIntoView(bookNotesY.current + reviewY.current);
                                        }}
                                    >
                                        <Text className="text-sm leading-5 text-meta">{review}</Text>
                                    </Pressable>
                                    <BookTextInsight
                                        kind="review"
                                        meaning={bookReviewAnalysis?.meaning}
                                        stale={bookReviewAnalysis?.review !== review}
                                        analysis={reviewInsight}
                                        onAnalyze={handleAnalyzeReview}
                                    />
                                </React.Fragment>
                            ) : (
                                <Pressable
                                    onPress={() => {
                                        setReviewDraft("");
                                        setEditingReview(true);
                                        scrollCardIntoView(bookNotesY.current + reviewY.current);
                                    }}
                                >
                                    <Text className="text-sm text-muted">Add a review of the book…</Text>
                                </Pressable>
                            )}
                        </View>
                    </View>
                </KeyboardAwareScrollView>

                {!(editingWord || editingReview || editingBookNotes) && (
                    // paddingBottom comes from the safe-area inset so the footer clears the OS bar.
                    <View
                        className="gap-3 border-t border-border bg-background px-4 pt-3"
                        style={{ paddingBottom: Math.max(insets.bottom, 12) + 12 }}
                    >
                        {loadingEntry ? (
                            <ReadStatusSkeleton />
                        ) : (
                            <ReadStatusSelector value={readStatus} onChange={handleChangeReadStatus} />
                        )}
                        {loadingEntry ? (
                            <SaveButtonSkeleton />
                        ) : (
                            <Pressable
                                className="mt-1 items-center rounded-lg bg-accent py-2.5"
                                onPress={saveToReadList}
                            >
                                <Text className="text-[15px] font-semibold text-white">
                                    {inReadList ? "Update read list" : "Save to read list"}
                                </Text>
                            </Pressable>
                        )}
                    </View>
                )}
            </View>

            {definitionPickerEntry ? (
                <DefinitionModal
                    visible={!!definitionPickerWord}
                    onClose={() => setDefinitionPickerWord(null)}
                    word={definitionPickerEntry.word}
                    definitions={definitionPickerEntry.definitions ?? []}
                    selectedIndex={definitionPickerEntry.selectedDefinition ?? 0}
                    onSelect={(index) => handleSelectDefinition(definitionPickerEntry.word, index)}
                />
            ) : null}

            {editingWord ? <KeyboardToolbar /> : null}
        </React.Fragment>
    );
}
