import React, { useEffect, useMemo, useState } from "react";

import { router, useLocalSearchParams } from "expo-router";
import { randomBooks } from "random-reads";
import { Platform, Pressable, Text, View } from "react-native";
import { KeyboardAwareScrollView, KeyboardToolbar } from "react-native-keyboard-controller";

import ClearableTextInput from "@/components/controls/ClearableTextInput";
import CoverImage from "@/components/book/CoverImage";
import CoverPlaceholder from "@/components/book/CoverPlaceholder";
import CoverModal from "@/components/book/CoverModal";
import ReadStatusSelector from "@/components/book/ReadStatusSelector";

import { useColorScheme } from "@/context/theme-context";
import { useReadListFilter } from "@/context/read-list-filter-context";

import { useResolvedSuggestions } from "@/hooks/use-resolved-suggestions";
import { useSavedLanguage } from "@/context/language-context";
import { useTypewriterPlaceholder } from "@/hooks/use-typewriter-placeholder";

import type { ReadStatus } from "@/models/read-list-book";

import { upsertReadListBook } from "@/storage/read-list-storage";

import { Colors } from "@/styles/global";

import { coverUri as toCoverUri } from "@/utils/book/cover-uri";
import { openBook } from "@/utils/book/open-book";
import { pickCoverImage } from "@/utils/book/pick-cover-image";
import { fetchCoverId } from "@/utils/api/book-cover-api";
import { fetchSuggestions } from "@/utils/api/suggestions-api";
import { sanitizeYearInput } from "@/utils/numeric-text-input";

import { useIsFocused } from "@react-navigation/native";

/**
 * The Custom Book screen: create a book by hand, with an AI-suggested example as the
 * placeholder.
 */
export default function CustomBookScreen() {
    // placeholderTextColor needs a color value (not a class), so keep it themed here.
    const placeholderColor = Colors[useColorScheme()].textPlaceholder;

    const [title, setTitle] = useState<string>("");
    const [author, setAuthor] = useState<string>("");
    const [year, setYear] = useState<string>("");
    const [coverUri, setCoverUri] = useState<string | null>(null);
    const [coverVisible, setCoverVisible] = useState<boolean>(false);
    const [readStatus, setReadStatus] = useState<ReadStatus>("want");

    // Restores the saved dictionary language from AsyncStorage on mount.
    const { language, languageReady } = useSavedLanguage();

    // Waits for AI-generated book (title/author/year) suggestions to settle, then
    // commits to them (or random built-in books, if they fail/time out/come back
    // empty) once and for all — see useResolvedSuggestions. `null` while still waiting.
    const suggestions = useResolvedSuggestions(
        () => fetchSuggestions(language.code).then((s) => s.books),
        () => randomBooks(language.code, 50),
        language.code,
        languageReady,
    );

    // Gives back an array of the titles from the suggested books object
    // useMemo, because we only want to redo it when the suggestions array changes
    const suggestionTitles = useMemo(() => (suggestions ?? []).map((suggestion) => suggestion.title), [suggestions]);

    // Types out one example title while the field is empty, the tab is focused, and
    // a suggestion source has been resolved. `word` is the placeholder title,
    // accepted on Enter when the field is empty.
    const isFocused = useIsFocused();
    const { text: typedPlaceholder, word: placeHolderTitle } = useTypewriterPlaceholder(
        suggestionTitles,
        isFocused && !title && suggestions !== null,
    );

    // We find the author and year that is linked to the suggested title
    const matchedSuggestion = (suggestions ?? []).find((suggestion) => suggestion.title === placeHolderTitle);

    // When the matched suggestion changes,
    // we update the author and year placeholders to match the new suggestion
    // from the AI or fallback list array of objects.
    const [authorPlaceholder, setAuthorPlaceholder] = useState<string>("");
    const [yearPlaceholder, setYearPlaceholder] = useState<string>("");

    // The suggested book's OpenLibrary cover id, '' while loading or if there's none.
    const [suggestedCoverId, setSuggestedCoverId] = useState<string>("");

    // A picked image always wins. The suggested cover only counts while the title and
    // author are untouched, since it may not match the user's own.
    const bookCover: string = coverUri ?? (title.trim() || author.trim() ? "" : suggestedCoverId);
    const bookCoverUri: string | null = toCoverUri(bookCover, "M");

    // If the user navigates to this screen with a title query param, prefill the title input with it.
    const { title: titleQueryParam } = useLocalSearchParams<{ title?: string }>();

    // Global read-list filter state
    const { setFilter } = useReadListFilter();

    useEffect(() => {
        if (titleQueryParam) {
            setTitle(titleQueryParam);
            setAuthorPlaceholder("");
            setYearPlaceholder("");
            router.setParams({ title: undefined });
        }
    }, [titleQueryParam]);

    useEffect(() => {
        if (!matchedSuggestion || title) {
            return;
        }
        setAuthorPlaceholder(matchedSuggestion.author);
        setYearPlaceholder(matchedSuggestion.year);
    }, [matchedSuggestion, title]);

    // Looks up the suggested book's cover.
    useEffect(() => {
        setSuggestedCoverId("");
        if (!matchedSuggestion) {
            return;
        }
        const controller = new AbortController();
        fetchCoverId(matchedSuggestion.title, matchedSuggestion.author, controller.signal).then((coverId) => {
            if (coverId !== null && !controller.signal.aborted) {
                setSuggestedCoverId(String(coverId));
            }
        });
        return () => controller.abort();
    }, [matchedSuggestion]);

    /** Lets the user pick a cover image. Keeps the current one if they cancel. */
    async function handlePickImage(): Promise<void> {
        const uri = await pickCoverImage(coverUri !== null);
        if (uri) {
            setCoverUri(uri);
        }
    }

    /**
     * Saves the new book, opens it and empties the form. Fields left empty get the suggestion
     * shown as their placeholder.
     *
     * @remarks
     * Goes to the Read List first, so going back from the book ends up there.
     */
    async function handleCreate(): Promise<void> {
        // if placeholder title is shown use that as the title instead of showing an error for empty title
        const bookTitle = title.trim() || placeHolderTitle;
        // if placeholder author or year is shown use that (the sticky placeholder,
        // not the live matchedSuggestion, so what's actually shown gets saved)
        const bookAuthor = author.trim() || authorPlaceholder;
        const bookYear = year.trim() || yearPlaceholder;
        const key = `custom_${Date.now()}`;

        await upsertReadListBook({
            key,
            title: bookTitle,
            author: bookAuthor,
            year: bookYear,
            cover_i: bookCover,
            status: readStatus,
        });

        setFilter(readStatus);

        router.navigate("/(tabs)/read-list");
        openBook({ key, title: bookTitle, author: bookAuthor, year: bookYear, cover_i: bookCover });
        setTitle("");
        setAuthor("");
        setYear("");
        setCoverUri(null);
        setReadStatus("want");
    }

    /**
     * Validates the typed year input via sanitizeYearInput, updating the
     * year state only when the candidate is a valid intermediate or final
     * value (empty, a bare "-", or a real — optionally BC — year).
     *
     * @param inputCandidate - The text typed in the input field.
     */
    function validateCustomInput(inputCandidate: string): void {
        const allowedInput = sanitizeYearInput(inputCandidate);
        if (allowedInput !== null) {
            setYear(allowedInput);
        }
    }

    return (
        <React.Fragment>
            {/* KeyboardAwareScrollView is third-party (no className) — wrap it for the bg. */}
            <View className="flex-1 bg-background">
                <KeyboardAwareScrollView
                    style={{ flex: 1 }}
                    contentContainerStyle={{ padding: 16, gap: 16 }}
                    keyboardShouldPersistTaps="handled"
                    bottomOffset={80}
                >
                    <View className="flex-row items-center gap-4">
                        <Pressable
                            onPress={() => setCoverVisible(true)}
                            disabled={!bookCoverUri}
                            accessibilityRole="button"
                            accessibilityLabel="View cover"
                        >
                            <CoverImage
                                // Remounts per cover, so each one gets its own loading state.
                                key={bookCoverUri ?? "none"}
                                uri={bookCoverUri}
                                className="h-32 w-24 rounded-lg"
                                placeholder={<CoverPlaceholder size={32} />}
                            />
                        </Pressable>
                        <CoverModal uri={bookCoverUri} visible={coverVisible} onClose={() => setCoverVisible(false)} />
                        <Pressable className="rounded-lg border border-accent px-4 py-2" onPress={handlePickImage}>
                            <Text className="text-sm font-medium text-accent">
                                {coverUri ? "Change image" : "Pick cover image"}
                            </Text>
                        </Pressable>
                    </View>

                    <View className="gap-1.5">
                        <Text className="text-[13px] font-semibold uppercase tracking-[0.5px] text-muted">Title</Text>
                        <ClearableTextInput
                            testID="custom-book-title"
                            className="rounded-lg border bg-input pt-3 pr-3.5 pb-3 pl-3.5 text-[14px] android:leading-[21px] text-fg border-border-input"
                            placeholder={typedPlaceholder || "Loading..."}
                            placeholderTextColor={placeholderColor}
                            value={title}
                            onChangeText={setTitle}
                            returnKeyType="next"
                        />
                    </View>

                    <View className="gap-1.5">
                        <Text className="text-[13px] font-semibold uppercase tracking-[0.5px] text-muted">Author</Text>
                        <ClearableTextInput
                            className="rounded-lg border border-border-input bg-input pt-3 pr-3.5 pb-3 pl-3.5 text-[14px] android:leading-[21px] text-fg"
                            testID="custom-book-author"
                            placeholder={authorPlaceholder || (title ? "Author" : "Loading...")}
                            placeholderTextColor={placeholderColor}
                            value={author}
                            onChangeText={setAuthor}
                            returnKeyType="next"
                        />
                    </View>

                    <View className="gap-1.5">
                        <Text className="text-[13px] font-semibold uppercase tracking-[0.5px] text-muted">Year</Text>
                        <ClearableTextInput
                            className="rounded-lg border border-border-input bg-input pt-3 pr-3.5 pb-3 pl-3.5 text-[14px] android:leading-[21px] text-fg"
                            testID="custom-book-year"
                            placeholder={yearPlaceholder || (title ? "Year" : "Loading...")}
                            placeholderTextColor={placeholderColor}
                            value={year}
                            onChangeText={validateCustomInput}
                            // "number-pad" has no minus key on either platform, so a BC year
                            // (e.g. "-400") needs a keyboard that actually offers one.
                            // "numbers-and-punctuation" is iOS-only; RN silently falls back to
                            // the default keyboard elsewhere, which still has a "-" key.
                            keyboardType={Platform.OS === "ios" ? "numbers-and-punctuation" : "default"}
                            maxLength={5}
                            returnKeyType="done"
                            onSubmitEditing={handleCreate}
                        />
                    </View>

                    <View className="gap-1.5">
                        <Text className="text-[13px] font-semibold uppercase tracking-[0.5px] text-muted">
                            Reading status
                        </Text>
                        <ReadStatusSelector value={readStatus} onChange={setReadStatus} />
                    </View>

                    <Pressable className="items-center rounded-[10px] bg-accent py-3.5" onPress={handleCreate}>
                        <Text className="text-base font-bold text-white">Create Book</Text>
                    </Pressable>
                </KeyboardAwareScrollView>
            </View>
            <KeyboardToolbar />
        </React.Fragment>
    );
}
