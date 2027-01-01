import { useState } from "react";

import { Pressable, Text, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { starFill } from "@/utils/book/star-rating";

import Star, { STAR_POSITIONS } from "@/components/star/Star";
import RatingModal from "@/components/star/RatingModal";
import StarInput from "@/components/star/StarInput";

type StarRatingProps = {
    /** Current rating, 0–5 in steps of 0.25. */
    rating: number;
    /** Called with the picked rating, or 0 to clear it. Omit for a read-only display. */
    onChange?: (rating: number) => void;
    size?: number;
    /** Whether an interactive rating of 0 shows a "Rate" link. Defaults to true. */
    showRateLink?: boolean;
};

/** Renders a 0–5 star rating with its number: read-only, or interactive with `onChange`. */
export default function StarRating({ rating, onChange, size = 28, showRateLink = true }: StarRatingProps) {
    if (onChange) {
        return <InteractiveStarRating rating={rating} onChange={onChange} size={size} showRateLink={showRateLink} />;
    }

    return (
        <View className="flex-row items-center gap-1 mx-0 my-2">
            {STAR_POSITIONS.map((starPosition) => (
                <Star key={starPosition} fill={starFill(rating, starPosition)} size={size} />
            ))}
            {rating > 0 ? <Text className="ml-0.5 text-[11px] text-muted">{rating}</Text> : null}
        </View>
    );
}

/**
 * The stars as an input, with the rating next to them. Pressing that number (or "Rate" without
 * a rating) opens a sheet with a larger slider.
 */
function InteractiveStarRating({ rating, onChange, size, showRateLink }: Required<StarRatingProps>) {
    // The rating under the finger during a slide, null otherwise. Only saved on release.
    const [slideRating, setSlideRating] = useState<number | null>(null);
    const [sliderOpen, setSliderOpen] = useState<boolean>(false);

    const shownRating: number = slideRating ?? rating;

    return (
        <View className="flex-row items-center gap-1.5">
            {/* Android only detects gestures inside a root view component. */}
            <GestureHandlerRootView>
                <StarInput
                    rating={rating}
                    shownRating={shownRating}
                    size={size}
                    onSlide={setSlideRating}
                    onChange={onChange}
                />
            </GestureHandlerRootView>

            {/* Shows the value that is gonna be saved. Pressing it opens the slider. */}
            {shownRating > 0 || showRateLink ? (
                <Pressable
                    className="px-1.5 py-2"
                    onPress={() => setSliderOpen(true)}
                    hitSlop={{ top: 6, bottom: 6, right: 12 }}
                    accessibilityRole="button"
                    accessibilityLabel={
                        shownRating > 0 ? `Rating ${shownRating}, change with a slider` : "Rate with a slider"
                    }
                >
                    <Text className="text-[13px] font-semibold text-accent">{shownRating || "Rate"}</Text>
                </Pressable>
            ) : null}
            <RatingModal visible={sliderOpen} rating={rating} onSave={onChange} onClose={() => setSliderOpen(false)} />
        </View>
    );
}
