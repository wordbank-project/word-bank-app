import React from "react";

import { LayoutAnimation, Pressable, Text, View } from "react-native";

import { useColorScheme } from "@/context/theme-context";

import type { BookNotesAnalysis } from "@/models/read-list-book";

import { ACCENT, Colors } from "@/styles/global";

import IconSymbol from "@/components/ui/IconSymbol";
import FormattedText from "@/components/FormattedText";
import LoadingDots from "@/components/LoadingDots";

// The collapsible "AI insight" section under a book's notes on the book screen:
// a tappable header that opens/closes the AI's explanation of the notes, plus a
// "Re-analyze" link. Purely presentational — book.tsx owns the analysis, the
// open/closed state, and the request itself.

type BookNotesInsightProps = {
    analysis: BookNotesAnalysis;
    expanded: boolean;
    onToggle: () => void;
    // True once the notes were edited after this analysis was generated.
    stale: boolean;
    analyzing: boolean;
    onReanalyze: () => void;
};

/**
 * Renders the AI insight section: a header row that toggles the explanation open
 * or closed, and — when open — the explanation, a hint if the notes changed since,
 * and a "Re-analyze" link.
 *
 * @param {BookNotesInsightProps} props The analysis to show, its open/closed state, and the toggle/re-analyze handlers.
 * @returns {React.JSX.Element} The rendered section.
 *
 */
export default function BookNotesInsight({ analysis, expanded, onToggle, stale, analyzing, onReanalyze }: BookNotesInsightProps): React.JSX.Element {
    const mutedColor = Colors[useColorScheme()].textMuted;

    /**
     * Animates the height change, then flips the open/closed state.
     *
     * @returns {void} Returns nothing.
     *
     */
    function handleToggle(): void {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        onToggle();
    }

    return (
        <View className="mt-2 gap-2 border-t border-border pt-3">
            <Pressable
                onPress={handleToggle}
                hitSlop={8}
                className="flex-row items-center gap-1.5"
                accessibilityRole="button"
                accessibilityLabel={expanded ? "Hide AI insight" : "Show AI insight"}
                accessibilityState={{ expanded }}
            >
                <IconSymbol name="sparkles" size={14} color={ACCENT} />
                <Text className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted">AI insight</Text>
                {stale && !expanded ? (
                    <Text className="text-[11px] text-muted">· notes changed</Text>
                ) : null}
                <IconSymbol
                    name="chevron.right"
                    size={18}
                    color={mutedColor}
                    style={{ marginLeft: "auto", transform: [{ rotate: expanded ? "90deg" : "0deg" }] }}
                />
            </Pressable>

            {expanded ? (
                <React.Fragment>
                    {stale ? (
                        <Text className="text-[12px] text-muted">Your notes changed since this was generated.</Text>
                    ) : null}
                    <FormattedText text={analysis.meaning} className="text-sm leading-5 text-fg" />
                    <Pressable
                        onPress={onReanalyze}
                        disabled={analyzing}
                        hitSlop={8}
                        className={`flex-row items-center self-start ${analyzing ? "opacity-60" : ""}`}
                    >
                        <Text className="text-[13px] font-medium text-accent">{analyzing ? "Analyzing" : "Re-analyze"}</Text>
                        {analyzing ? <LoadingDots className="text-[13px] font-medium text-accent" /> : null}
                    </Pressable>
                </React.Fragment>
            ) : null}
        </View>
    );
}
