import { useState, useEffect } from "react";

import { useIsFocused } from "@react-navigation/native";
import { randomBooks } from "random-reads";

import { useColorScheme } from "@/context/theme-context";

import { useSavedLanguage } from "@/context/language-context";
import { useTypewriterPlaceholder } from "@/hooks/use-typewriter-placeholder";
import { useResolvedSuggestions } from "@/hooks/use-resolved-suggestions";

import { Colors } from "@/styles/global";

import { fetchSuggestions } from "@/utils/api/suggestions-api";

import { Keyboard, View } from "react-native";

import ClearableTextInput from "@/components/controls/ClearableTextInput";
import SearchButton from "@/components/controls/SearchButton";

type SearchBarProps = {
    onSearch: (query: string) => void;
    loading: boolean;
};

/**
 * Picks random built-in book titles.
 *
 * @param languageCode - The language of the titles. English when `random-reads` doesn't have it.
 * @returns Up to 50 titles.
 */
function pickRandomBookTitles(languageCode: string): string[] {
    return randomBooks(languageCode, 50).map((book) => book.title);
}

/** The book search field with its button. Types out an example title while it's empty. */
export default function SearchBar({ onSearch, loading }: SearchBarProps) {
    // placeholderTextColor needs a color value (not a class), so keep it themed here.
    const placeholderColor = Colors[useColorScheme()].textPlaceholder;

    // Start with the built-in titles so there's no wait of a few seconds.
    // The AI titles only take over while no suggestion is showing, so one never changes on screen.
    const [titles, setTitles] = useState<string[]>(() => pickRandomBookTitles("en"));

    const [query, setQuery] = useState<string>("");

    // Restores the saved dictionary language from AsyncStorage on mount.
    const { language, languageReady } = useSavedLanguage();

    // AI suggestions for the current language, or null while loading.
    // Falls back to built-in titles if the fetch comes back empty.
    const suggestionTitles = useResolvedSuggestions(
        () => fetchSuggestions(language.code).then((s) => s.books.map((book) => book.title)),
        () => pickRandomBookTitles(language.code),
        language.code,
        languageReady,
    );

    const isFocused: boolean = useIsFocused();
    const isSuggesting: boolean = isFocused && !query;

    // Swaps the built-int titles for the AI ones once they're loaded
    useEffect(() => {
        if (isSuggesting || !suggestionTitles) {
            return;
        }
        setTitles(suggestionTitles);
    }, [isSuggesting, suggestionTitles]);

    // Types out the placeholder text
    const { text: typedPlaceholder, word } = useTypewriterPlaceholder(titles, isSuggesting);

    /** Searches for the typed text, or for the example title if the field is empty. */
    function handleSearch(): void {
        Keyboard.dismiss();
        // if placeholder is shown use that as the search query instead of showing empty results for empty query
        const searchedWord = query.trim() || word;
        if (!searchedWord) {
            return;
        }
        setQuery(searchedWord);
        onSearch(searchedWord);
    }

    return (
        <View className="py-3">
            <ClearableTextInput
                placeholder={typedPlaceholder || "Search a book, author..."}
                containerClassName="mb-2"
                // The unusual padding/size classes are deliberate: `p-3` (not px-3 py-3) so Android
                // doesn't drop the padding, and an explicit size with the line-height re-added for
                // Android only, since a lineHeight on iOS pushes typed text below centre. See AGENTS.md.
                className="rounded-lg border border-border-input bg-input p-3 text-[14px] android:leading-[21px] text-fg"
                placeholderTextColor={placeholderColor}
                value={query}
                onChangeText={setQuery}
                onSubmitEditing={handleSearch}
                returnKeyType="search"
                autoCorrect={false}
                autoCapitalize="none"
            />
            <SearchButton onPress={handleSearch} loading={loading} suggestion={word} style={{ marginBottom: 16 }} />
        </View>
    );
}
