import { useState } from "react";

import { type AccessibilityActionEvent, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView, PanGesture } from "react-native-gesture-handler";
import { EdgeInsets, useSafeAreaInsets } from "react-native-safe-area-context";

import { MAX_RATING, RATING_STEP, ratingOnTrack } from "@/utils/book/star-rating";

import { STAR_POSITIONS } from "@/components/star/Star";
import StarInput from "@/components/star/StarInput";

const THUMB_SIZE: number = 28;
// Taller than the thumb, so it's easy to grab.
const TOUCH_HEIGHT: number = 48;
const STAR_SIZE: number = 32;

const SCALE: number[] = [0, ...STAR_POSITIONS];

const SLIDER_ACTIONS: { name: string }[] = [{ name: "increment" }, { name: "decrement" }];

type RatingModalProps = {
    visible: boolean;
    /** The saved rating, where the slider starts. */
    rating: number;
    /** Called when the sheet closes with a new rating, or with 0 to clear it. */
    onSave: (rating: number) => void;
    onClose: () => void;
};

/** A bottom sheet with stars and a slider to pick a rating from 0 to 5. Closing it in any way saves. */
export default function RatingModal({ visible, rating, onSave, onClose }: RatingModalProps) {
    const insets: EdgeInsets = useSafeAreaInsets();
    // The picked rating, or null until it changes.
    const [draft, setDraft] = useState<number | null>(null);
    // The rating under the finger while sliding over the stars, null otherwise.
    const [slideRating, setSlideRating] = useState<number | null>(null);

    const pickedRating: number = draft ?? rating;
    const shownRating: number = slideRating ?? pickedRating;

    /** Saves the picked rating if it changed, and closes the sheet. */
    function handleClose(): void {
        if (shownRating !== rating) {
            onSave(shownRating);
        }
        // So the next opening starts at the saved rating.
        setDraft(null);
        setSlideRating(null);
        onClose();
    }

    return (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
            {/* Android only detects gestures inside a root view, and a modal needs its own. */}
            <GestureHandlerRootView style={{ flex: 1 }}>
                <View className="flex-1 justify-end">
                    {/* Behind the sheet, not around it: on web, a drag that ends outside the sheet
                        would otherwise count as a click here and close it. */}
                    <Pressable
                        className="bg-black/40"
                        style={StyleSheet.absoluteFill}
                        onPress={handleClose}
                        accessibilityRole="button"
                        accessibilityLabel="Save and close"
                    />
                    <View
                        className="rounded-t-2xl bg-background px-5 pt-4"
                        style={{ paddingBottom: insets.bottom + 16 }}
                    >
                        {/* Keeps the slider a handy length on a wide screen. */}
                        <View className="w-full max-w-[480px] self-center">
                            <View className="flex-row items-center justify-between">
                                <Text className="text-base font-bold text-fg">Your rating</Text>
                                <Pressable
                                    onPress={handleClose}
                                    hitSlop={12}
                                    accessibilityRole="button"
                                    accessibilityLabel="Save and close"
                                >
                                    <Text className="text-base text-muted">✕</Text>
                                </Pressable>
                            </View>

                            <Text className="mt-2 text-center text-[40px] font-bold leading-[48px] text-fg">
                                {shownRating}
                            </Text>
                            <View className="-mt-1 mb-1 items-center">
                                <StarInput
                                    rating={pickedRating}
                                    shownRating={shownRating}
                                    size={STAR_SIZE}
                                    onSlide={setSlideRating}
                                    onChange={setDraft}
                                />
                            </View>

                            <RatingSlider value={shownRating} onChange={setDraft} />

                            <View className="mt-5 flex-row items-center justify-between">
                                <Pressable
                                    className={shownRating === 0 ? "opacity-40" : ""}
                                    disabled={shownRating === 0}
                                    onPress={() => setDraft(0)}
                                    hitSlop={12}
                                    accessibilityRole="button"
                                >
                                    <Text className="text-[15px] font-medium text-muted">Clear</Text>
                                </Pressable>
                                <Pressable
                                    className="items-center rounded-lg bg-accent px-8 py-2.5"
                                    onPress={handleClose}
                                    accessibilityRole="button"
                                >
                                    <Text className="text-[15px] font-semibold text-white">Save</Text>
                                </Pressable>
                            </View>
                        </View>
                    </View>
                </View>
            </GestureHandlerRootView>
        </Modal>
    );
}

/** A 0–5 slider in quarter steps. Dragging or tapping anywhere on it moves the thumb there. */
function RatingSlider({ value, onChange }: { value: number; onChange: (value: number) => void }) {
    const [width, setWidth] = useState<number>(0);

    // The thumb's centre moves over this part, so the thumb stays inside at both ends.
    const trackWidth: number = Math.max(0, width - THUMB_SIZE);
    const thumbLeft: number = (value / MAX_RATING) * trackWidth;

    /**
     * Moves the thumb to the finger.
     *
     * @param x - The finger's distance from the slider's left edge.
     */
    function handleTouch(x: number): void {
        if (trackWidth > 0) {
            onChange(ratingOnTrack(x - THUMB_SIZE / 2, trackWidth));
        }
    }

    /**
     * Moves the rating a quarter star up or down for a screen reader.
     *
     * @param event - The screen reader's action, "increment" or "decrement".
     */
    function handleAccessibilityAction(event: AccessibilityActionEvent): void {
        const step: number = event.nativeEvent.actionName === "increment" ? RATING_STEP : -RATING_STEP;
        onChange(Math.min(MAX_RATING, Math.max(0, value + step)));
    }

    // onBegin runs as soon as the finger is down, so a tap works too. onEnd takes the position
    // where it was lifted, because Android predicts where a moving finger is going.
    const dragGesture: PanGesture = Gesture.Pan()
        .runOnJS(true)
        .minDistance(0)
        .onBegin((event) => handleTouch(event.x))
        .onUpdate((event) => handleTouch(event.x))
        .onEnd((event) => handleTouch(event.x));

    return (
        <View>
            <GestureDetector gesture={dragGesture} touchAction="none">
                <View
                    className="justify-center"
                    style={{ height: TOUCH_HEIGHT }}
                    collapsable={false}
                    onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
                    accessible
                    accessibilityRole="adjustable"
                    accessibilityLabel="Rating"
                    aria-valuemin={0}
                    aria-valuemax={MAX_RATING}
                    aria-valuenow={value}
                    aria-valuetext={`${value} of ${MAX_RATING} stars`}
                    accessibilityActions={SLIDER_ACTIONS}
                    onAccessibilityAction={handleAccessibilityAction}
                >
                    <View className="h-1.5 rounded-full bg-border" style={{ marginHorizontal: THUMB_SIZE / 2 }}>
                        <View className="h-1.5 rounded-full bg-accent" style={{ width: thumbLeft }} />
                    </View>
                    <View
                        className="absolute rounded-full border-[3px] border-white bg-accent"
                        style={{
                            left: thumbLeft,
                            top: (TOUCH_HEIGHT - THUMB_SIZE) / 2,
                            width: THUMB_SIZE,
                            height: THUMB_SIZE,
                            boxShadow: "0 1px 4px rgba(0, 0, 0, 0.35)",
                        }}
                    />
                </View>
            </GestureDetector>
            {/* Each number is as wide as the thumb, so it sits right under the thumb's stop. */}
            <View className="flex-row justify-between">
                {SCALE.map((mark) => (
                    <Text key={mark} className="text-center text-[12px] text-muted" style={{ width: THUMB_SIZE }}>
                        {mark}
                    </Text>
                ))}
            </View>
        </View>
    );
}
