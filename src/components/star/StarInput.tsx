import { useRef } from "react";

import { type AccessibilityActionEvent, Pressable, View } from "react-native";
import { Gesture, GestureDetector, PanGesture } from "react-native-gesture-handler";

import { RATING_STEP, clampRating, ratingAtPosition, starFill } from "@/utils/book/star-rating";

import Star, { STAR_POSITIONS } from "@/components/star/Star";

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

type StarInputProps = {
    /** The rating before the slide. */
    rating: number;
    /** What the stars show, which follows the finger during a slide. */
    shownRating: number;
    size: number;
    /** The rating under the finger, or null when the slide ends. */
    onSlide: (rating: number | null) => void;
    /** Called on release or tap, with 0 to clear it. */
    onChange: (rating: number) => void;
};

/**
 * A row of stars to pick a rating with. Tapping the left half of a star gives a half, the right
 * half a whole one, and tapping the current rating clears it. Sliding sideways picks quarters.
 *
 * @remarks
 * Needs a `GestureHandlerRootView` around it: Android only detects gestures inside one.
 */
export default function StarInput({ rating, shownRating, size, onSlide, onChange }: StarInputProps) {
    const isSliding = useRef<boolean>(false);

    const rowWidth: number = STAR_POSITIONS.length * (size + 2 * STAR_PADDING_X);

    /**
     * Shows the rating under the finger.
     *
     * @param x - The finger's distance from the row's left edge.
     */
    function handleSlide(x: number): void {
        isSliding.current = true;
        onSlide(ratingAtPosition(x, rowWidth));
    }

    /**
     * Passes on the rating where the finger was lifted. The last one shown can be off: Android
     * predicts where a moving finger is going, and a fast slide can skip the final update.
     *
     * @param x - The finger's distance from the row's left edge.
     */
    function handleRelease(x: number): void {
        const next: number = ratingAtPosition(x, rowWidth);
        if (next !== rating) {
            onChange(next);
        }
    }

    /** Ends the slide, whether it was released or cancelled. */
    function handleSlideEnd(): void {
        onSlide(null);
        // On web a short slide still ends in a click on the star, so handlePress has to be
        // able to see the slide until that click has passed.
        setTimeout(() => {
            isSliding.current = false;
        }, 0);
    }

    /**
     * Picks the tapped rating, or clears it when it's the current one.
     *
     * @param tapRating - The rating of the tapped half star.
     */
    function handlePress(tapRating: number): void {
        if (isSliding.current) {
            return;
        }
        onChange(tapRating === rating ? 0 : tapRating);
    }

    /**
     * Moves the rating a quarter star up or down for a screen reader.
     *
     * @param event - The screen reader's action, "raise" or "lower".
     */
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
        <GestureDetector gesture={slideGesture} touchAction="pan-y">
            <View className="flex-row" style={{ width: rowWidth }} collapsable={false}>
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
    );
}
