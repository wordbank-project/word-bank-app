import React from "react";

import { Pressable, Text, View } from "react-native";

import { Fonts } from "@/styles/global";

import { capitalizePosLabel } from "@/utils/word/part-of-speech";

import UprightEmojis from "@/components/ui/UprightEmojis";

import type { WordWithBook } from "@/models/word-entry";

type WordListItemProps = {
    item: WordWithBook;
    onPress: () => void;
};

/**
 * One word on the Words List. Mirrors the word card from book.tsx without its edit options,
 * and adds the source book.
 */
function WordListItem({ item, onPress }: WordListItemProps) {
    return (
        <Pressable className="gap-1 rounded-[10px] bg-card p-3.5" onPress={onPress}>
            <View className="flex-row items-center gap-2">
                <Text className="text-[17px] font-bold text-fg">{item.word}</Text>
                {item.phonetic ? (
                    <Text className="flex-1 text-[13px] text-muted" style={{ fontFamily: Fonts.mono }}>
                        {item.phonetic}
                    </Text>
                ) : null}
            </View>

            <Text className="text-xs italic text-accent">{capitalizePosLabel(item.partOfSpeech)}</Text>
            <Text className="text-sm leading-5 text-body">{item.definition}</Text>

            {item.sentence ? (
                <Text className="mt-0.5 text-[13px] italic leading-5 text-muted" numberOfLines={2}>
                    “<UprightEmojis text={item.sentence} />”
                </Text>
            ) : null}

            <Text className="mt-1.5 text-xs text-muted" numberOfLines={1}>
                From “{item.bookTitle}”
            </Text>
        </Pressable>
    );
}

// Memoized so rows don't re-render on every keystroke in the words-list search box —
// each card only re-renders when its own props change.
export default React.memo(WordListItem);
