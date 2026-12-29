import { useEffect } from "react";
import { ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";

/**
 * Gently pulses the opacity of a loading skeleton.
 *
 * @param active - Whether to show the pulse. Pass `false` to hide it, e.g. once an image has loaded. Defaults to `true`.
 * @returns The animated style to put on the skeleton.
 */
export function usePulse(active: boolean = true) {
    const opacity = useSharedValue(1);

    useEffect(() => {
        // ReduceMotion.Never so skeletons keep pulsing when the device has
        // "Remove animations" / Power saving on — Reanimated otherwise snaps to the
        // end value and every skeleton sits frozen at 0.35 opacity. Same reason
        // SearchButton's loading dots opt out.
        opacity.value = withRepeat(
            withTiming(0.35, { duration: 750, reduceMotion: ReduceMotion.Never }),
            -1,
            true,
            undefined,
            ReduceMotion.Never,
        );
    }, [opacity]);

    return useAnimatedStyle(() => ({
        opacity: active ? opacity.value : 0,
    }));
}
