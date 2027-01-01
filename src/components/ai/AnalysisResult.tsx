import React from "react";

import { Text, View } from "react-native";

import type { SentenceAnalysis } from "@/models/sentence-analysis";

import FormattedText from "@/components/ai/FormattedText";
import UprightEmojis from "@/components/ui/UprightEmojis";

type AnalysisResultProps = {
    sentence: string;
    analysis: SentenceAnalysis;
};

/** A label for a section of the analysis result, e.g. "Meaning". */
function Label({ children }: { children: React.ReactNode }) {
    return <Text className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted">{children}</Text>;
}

/** The result card of the Analyze screen: the sentence, and what it means according to the AI. */
export default function AnalysisResult({ sentence, analysis }: AnalysisResultProps) {
    return (
        <View className="gap-3.5 rounded-[10px] bg-card p-3.5">
            <Text className="text-[15px] italic leading-5.5 text-secondary">
                “<UprightEmojis text={sentence} />”
            </Text>

            <View className="gap-1 border-t border-border pt-3">
                <Label>Meaning</Label>
                <FormattedText text={analysis.meaning} className="text-[15px] leading-5.5 text-fg" />
            </View>
        </View>
    );
}
