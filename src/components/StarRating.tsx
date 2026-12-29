import { useRef, useState } from "react";

import { type AccessibilityActionEvent, Pressable, Text, View } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView, PanGesture } from "react-native-gesture-handler";

import { RATING_STEP, clampRating, ratingAtPosition, starFill } from "@/utils/star-rating";

import Star, { STAR_POSITIONS } from "@/components/Star";
import RatingModal from "@/components/modal/RatingModal";

// Padding inside each interactive star.
const STAR_PADDING_X: number = 2;
const STAR_PADDING_Y: number = 8;

// How far a finger moves sideways before it counts as a slide instead of a tap, and how far
// up or down before it's left to the page's scrolling.
const SLIDE_START_PX: number = 8;
const SLIDE_GIVE_UP_PX: number = 10;

// Sliding isn't possible with a screen reader, so it offers the quarter steps as actions.
const QUARTER_STEP_ACTIONS: { name: string; label: string }[] = [
    { name: "raise", label: "Raise rating by a quarter star" },
    { name: "lower", label: "Lower rating by a quarter star" },
];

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
 * The stars as an input. Tapping the left half of a star gives a half, the right half a whole
 * one, and tapping the current rating clears it. Sliding sideways picks quarters. The number
 * next to them (or "Rate" without a rating) opens a sheet with a larger slider.
 */
function InteractiveStarRating({ rating, onChange, size, showRateLink }: Required<StarRatingProps>) {
    // The rating under the finger during a slide, null otherwise. Only saved on release.
    const [slideRating, setSlideRating] = useState<number | null>(null);
    const [sliderOpen, setSliderOpen] = useState<boolean>(false);
    const isSliding = useRef<boolean>(false);

    const shownRating: number = slideRating ?? rating;
    const rowWidth: number = STAR_POSITIONS.length * (size + 2 * STAR_PADDING_X);

    /** Shows the rating under the finger. */
    function handleSlide(x: number): void {
        isSliding.current = true;
        setSlideRating(ratingAtPosition(x, rowWidth));
    }

    /**
     * Saves the rating where the finger was lifted. The last one shown can be off: Android
     * predicts where a moving finger is going, and a fast slide can skip the final update.
     */
    function handleRelease(x: number): void {
        const next: number = ratingAtPosition(x, rowWidth);
        if (next !== rating) {
            onChange(next);
        }
    }

    /** Ends the slide, whether it was released or cancelled. */
    function handleSlideEnd(): void {
        setSlideRating(null);
        // On web a short slide still ends in a click on the star, so handlePress has to be
        // able to see the slide until that click has passed.
        setTimeout(() => {
            isSliding.current = false;
        }, 0);
    }

    /** Sets the tapped rating, or clears it when it's the current one. */
    function handlePress(tapRating: number): void {
        if (isSliding.current) {
            return;
        }
        onChange(tapRating === rating ? 0 : tapRating);
    }

    /** Moves the rating a quarter star up or down for a screen reader. */
    function handleAccessibilityAction(event: AccessibilityActionEvent): void {
        const step: number = event.nativeEvent.actionName === "raise" ? RATING_STEP : -RATING_STEP;
        onChange(clampRating(rating + step));
    }

    const slideGesture: PanGesture = Gesture.Pan()
        .runOnJS(true)
        .activeOffsetX([-SLIDE_START_PX, SLIDE_START_PX])
        .failOffsetY([-SLIDE_GIVE_UP_PX, SLIDE_GIVE_UP_PX])
        .onStart((event) => handleSlide(event.x))
        .onUpdate((event) => handleSlide(event.x))
        .onEnd((event) => handleRelease(event.x))
        .onFinalize(handleSlideEnd);

    return (
        <View className="flex-row items-center gap-1.5">
            {/* Android only detects gestures inside a root view component. */}
            <GestureHandlerRootView style={{ width: rowWidth }}>
                <GestureDetector gesture={slideGesture} touchAction="pan-y">
                    <View className="flex-row" collapsable={false}>
                        {STAR_POSITIONS.map((starPosition) => (
                            // Spacing is padding inside each star, so the tap targets cover it. A hitSlop
                            // wouldn't do: the two halves' would overlap, and Android clips it to the parent.
                            <View
                                key={starPosition}
                                style={{ paddingHorizontal: STAR_PADDING_X, paddingVertical: STAR_PADDING_Y }}
                            >
                                <Star fill={starFill(shownRating, starPosition)} size={size} />
                                {[starPosition - 0.5, starPosition].map((tapRating) => (
                                    // Two halves of the star, each a separate tap target.
                                    <Pressable
                                        key={tapRating}
                                        className={`absolute bottom-0 top-0 w-1/2 ${tapRating === starPosition ? "right-0" : "left-0"}`}
                                        onPress={() => handlePress(tapRating)}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected: tapRating <= rating }}
                                        accessibilityLabel={`${tapRating} ${tapRating === 1 ? "star" : "stars"}`}
                                        accessibilityActions={QUARTER_STEP_ACTIONS}
                                        onAccessibilityAction={handleAccessibilityAction}
                                    />
                                ))}
                            </View>
                        ))}
                    </View>
                </GestureDetector>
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
