import type { ReadListBook, ReadStatus } from "@/models/read-list-book";
import { READ_STATUS_LABELS } from "@/models/read-list-book";

import { useColorScheme } from "@/context/theme-context";
import { Colors, Fonts } from "@/styles/global";
import { coverUri } from "@/utils/book/cover-uri";
import { Pressable, Text, View } from "react-native";

import CoverImage from "@/components/book/CoverImage";
import CoverPlaceholder from "@/components/book/CoverPlaceholder";
import StarRating from "@/components/star/StarRating";
import IconSymbol from "@/components/ui/IconSymbol";

// Per-status badge styling (border/fill) and label color.
const STATUS_BADGE: Record<ReadStatus, string> = {
    want: "border-border",
    currently_reading: "border-accent",
    read: "border-accent bg-accent",
};
const STATUS_TEXT: Record<ReadStatus, string> = {
    want: "text-muted",
    currently_reading: "text-accent",
    read: "text-white",
};

type ReadListItemProps = {
    item: ReadListBook;
    wordCount: number | undefined; // undefined while it's loading, or if the words can't be read
    onPress: () => void;
    onPressRating: () => void;
    onPressNotes: () => void;
    onRemove: () => void;
    onChangeStatus: () => void;
};

/**
 * One book on the read list: cover, title, reading status, rating, notes icon and word
 * count. Tapping the status badge changes it, the stars and notes icon open that part of the book, and ✕ removes the book.
 */
export default function ReadListItem({
    item,
    wordCount,
    onPress,
    onPressRating,
    onPressNotes,
    onRemove,
    onChangeStatus,
}: ReadListItemProps) {
    const colors = Colors[useColorScheme()];
    const cover = coverUri(item.cover_i, "S");

    return (
        <View className="flex-row items-center border-b border-border">
            <Pressable className="flex-1 flex-row items-center gap-3 py-3" onPress={onPress}>
                <CoverImage uri={cover} className="h-16 w-12 rounded" placeholder={<CoverPlaceholder size={20} />} />
                <View className="flex-1 gap-0.5">
                    <Text
                        className="text-[15px] font-semibold text-fg"
                        style={{ fontFamily: Fonts.serif }}
                        numberOfLines={2}
                    >
                        {item.title}
                    </Text>
                    {item.author ? (
                        <Text className="text-[13px] text-secondary" numberOfLines={1}>
                            {item.author}
                        </Text>
                    ) : null}
                    {item.year ? <Text className="text-xs text-muted">{item.year}</Text> : null}
                    <Pressable
                        onPress={onChangeStatus}
                        hitSlop={6}
                        className={`mt-1 self-start rounded border px-1.75 py-0.5 ${STATUS_BADGE[item.status]}`}
                        accessibilityRole="button"
                        accessibilityLabel={`Status: ${READ_STATUS_LABELS[item.status]}. Tap to change.`}
                    >
                        <Text className={`text-[11px] font-semibold ${STATUS_TEXT[item.status]}`}>
                            {READ_STATUS_LABELS[item.status]}
                        </Text>
                    </Pressable>
                    {item.rating || item.bookNotes ? (
                        // Wide gap, so the two tap areas (with their hitSlop) don't overlap.
                        <View className="mt-1 min-h-7 flex-row items-center gap-4 self-start">
                            {item.rating ? (
                                <Pressable
                                    onPress={onPressRating}
                                    hitSlop={6}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Rating: ${item.rating}. Tap to see your review.`}
                                >
                                    <StarRating rating={item.rating} size={12} />
                                </Pressable>
                            ) : null}
                            {item.bookNotes ? (
                                <Pressable
                                    onPress={onPressNotes}
                                    hitSlop={8}
                                    accessibilityRole="button"
                                    accessibilityLabel="Has notes. Tap to see your notes."
                                >
                                    <IconSymbol name="note.text" size={16} color={colors.textMuted} />
                                </Pressable>
                            ) : null}
                        </View>
                    ) : null}
                </View>
                <View className="min-w-11 items-center">
                    <Text className="text-xl font-bold text-accent">{wordCount ?? "–"}</Text>
                    <Text className="text-[11px] text-muted">{wordCount === 1 ? "word" : "words"}</Text>
                </View>
            </Pressable>
            <Pressable onPress={onRemove} className="p-3" hitSlop={8}>
                <Text className="text-base text-remove-icon">✕</Text>
            </Pressable>
        </View>
    );
}
