import { useEffect, useRef, useState } from "react";
import type { ViewStyle } from "react-native";
import {
    ReduceMotion,
    useAnimatedStyle,
    useSharedValue,
    withDelay,
    withSequence,
    withTiming,
    type AnimatedStyle,
} from "react-native-reanimated";

import { ACCENT } from "@/styles/global";

// Flashes a highlight: an accent border appears at full opacity, holds briefly, then
// fades out. Shared by book.tsx, analyze.tsx and WordOfTheDayCard.tsx.

// Render this as `<Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, HIGHLIGHT_BORDER_STYLE, style]} />`,
// only while `activeKey` (or, for a single-target caller, a plain truthiness
// check) says it should be visible.
export const HIGHLIGHT_BORDER_STYLE: ViewStyle = { borderWidth: 2, borderColor: ACCENT, borderRadius: 10 };

// Sentinel key for callers with only one possible highlight target (no need
// to track *which* one, just whether it's currently flashing).
const DEFAULT_KEY = "default";

export type HighlightFlash = {
    /** The key currently flashing, or `null` if none. With several targets, compare it to your own key. */
    activeKey: string | null;
    /** The animated opacity style to spread onto the highlight overlay. */
    style: AnimatedStyle<ViewStyle>;
    /** Starts the flash, optionally for a specific `key` (multi-target callers). */
    trigger: (key?: string) => void;
};

/**
 * Shared "flash a highlight" effect — fires an accent-border overlay at full
 * opacity, holds for 1200ms, then fades out over 500ms and unmounts.
 *
 * @returns `activeKey`/`style` to render the overlay with, and `trigger` to start the flash.
 */
export function useHighlightFlash(): HighlightFlash {
    const [activeKey, setActiveKey] = useState<string | null>(null);
    const opacity = useSharedValue(0);
    const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        return () => {
            if (timer.current) {
                clearTimeout(timer.current);
            }
        };
    }, []);

    /**
     * Starts the flash. Starting it again restarts the timer.
     *
     * @param key - Which target to flash. Only needed with more than one.
     */
    function trigger(key: string = DEFAULT_KEY): void {
        setActiveKey(key);
        // One sequence, not two assignments: on native the delayed fade could start from the
        // old value (0) and stay invisible. ReduceMotion.Never, because with "Remove
        // animations" or battery saver on, Android would jump straight to the invisible end.
        opacity.value = withSequence(
            ReduceMotion.Never,
            withTiming(1, { duration: 0, reduceMotion: ReduceMotion.Never }),
            withDelay(1200, withTiming(0, { duration: 500, reduceMotion: ReduceMotion.Never }), ReduceMotion.Never),
        );
        // Unmount the overlay once the fade has finished.
        if (timer.current) {
            clearTimeout(timer.current);
        }
        timer.current = setTimeout(() => setActiveKey(null), 1800);
    }

    return { activeKey, style, trigger };
}
