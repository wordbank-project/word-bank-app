import React from "react";

import { LayoutAnimation, Pressable, Text, View } from "react-native";

import { useColorScheme } from "@/context/theme-context";

import type { BookTextAnalysis } from "@/hooks/use-book-text-analysis";

import type { BookTextKind } from "@/models/book-text-kind";

import { ACCENT, Colors } from "@/styles/global";

import IconSymbol from "@/components/ui/IconSymbol";
import FormattedText from "@/components/ai/FormattedText";
import LoadingDots from "@/components/ui/LoadingDots";

// The AI part under a book's notes or review on the book screen: a button to ask for an
// analysis, then the collapsible "AI insight" section with the result. Purely
// presentational: book.tsx owns the saved result, useBookTextAnalysis the request state.

type InsightTexts = {
    button: string;
    changedShort: string;
    changed: string;
    disclaimer?: string;
};

const TEXTS: Record<BookTextKind, InsightTexts> = {
    notes: {
        button: "Analyze notes",
        changedShort: "· notes changed",
        changed: "Your notes changed since this was generated.",
    },
    review: {
        button: "Compare with other readers",
        changedShort: "· review changed",
        changed: "Your review changed since this was generated.",
        disclaimer: "The AI's general impression of how this book was received, not actual reviews.",
    },
};

type BookTextInsightProps = {
    kind: BookTextKind;
    /** The saved AI text, if there is one. */
    meaning?: string;
    /** True once the notes or review were edited after this analysis was generated. */
    stale: boolean;
    analysis: BookTextAnalysis;
    onAnalyze: () => void;
};

/**
 * Renders the analyze button while there is no result yet, otherwise the "AI insight"
 * section: a header that opens or closes the text, a hint if the notes or review changed
 * since, and a "Re-analyze" link. Shows a request error below either one.
 */
export default function BookTextInsight({
    kind,
    meaning,
    stale,
    analysis,
    onAnalyze,
}: BookTextInsightProps): React.JSX.Element {
    const mutedColor = Colors[useColorScheme()].textMuted;
    const texts = TEXTS[kind];
    const { analyzing, error, expanded, toggleExpanded } = analysis;

    /** Animates the height change, then flips the open/closed state. */
    function handleToggle(): void {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        toggleExpanded();
    }

    return (
        <React.Fragment>
            {meaning ? (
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
                        <Text className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted">
                            AI insight
                        </Text>
                        {stale && !expanded ? (
                            <Text className="text-[11px] text-muted">{texts.changedShort}</Text>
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
                            {stale ? <Text className="text-[12px] text-muted">{texts.changed}</Text> : null}
                            <FormattedText text={meaning} className="text-sm leading-5 text-fg" />
                            {texts.disclaimer ? (
                                <Text className="text-[12px] text-muted">{texts.disclaimer}</Text>
                            ) : null}
                            <Pressable
                                onPress={onAnalyze}
                                disabled={analyzing}
                                hitSlop={8}
                                className={`flex-row items-center self-start ${analyzing ? "opacity-60" : ""}`}
                            >
                                <Text className="text-[13px] font-medium text-accent">
                                    {analyzing ? "Analyzing" : "Re-analyze"}
                                </Text>
                                {analyzing ? <LoadingDots className="text-[13px] font-medium text-accent" /> : null}
                            </Pressable>
                        </React.Fragment>
                    ) : null}
                </View>
            ) : (
                <Pressable
                    onPress={onAnalyze}
                    disabled={analyzing}
                    className={`mt-2 flex-row items-center gap-1.5 self-start rounded-full border border-accent px-3 py-1.5 ${analyzing ? "opacity-60" : ""}`}
                    accessibilityRole="button"
                >
                    <IconSymbol name="sparkles" size={14} color={ACCENT} />
                    {analyzing ? (
                        <View className="flex-row items-center">
                            <Text className="text-[13px] font-semibold text-accent">Analyzing</Text>
                            <LoadingDots className="text-[13px] font-semibold text-accent" />
                        </View>
                    ) : (
                        <Text className="text-[13px] font-semibold text-accent">{texts.button}</Text>
                    )}
                </Pressable>
            )}
            {error ? <Text className="mt-2 text-[12px] text-error">{error}</Text> : null}
        </React.Fragment>
    );
}
