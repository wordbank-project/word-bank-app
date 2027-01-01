import { useScrollContext } from "@/context/scroll-context";
import { useFocusEffect } from "expo-router";
import { useCallback, useRef } from "react";
import { FlatList, NativeScrollEvent, NativeSyntheticEvent, ScrollView } from "react-native";

/**
 * Registers a scroll-to-top callback while the screen is focused, and reports the scroll
 * position to the shared scroll context (used by the FAB).
 *
 * @param scrollToTop - Scrolls this type of list back to the top. Must be the same function on every render.
 * @returns The props to spread onto the list: `ref`, `onScroll` and `scrollEventThrottle`.
 */
function useScrollRegistration<R extends FlatList<any> | ScrollView>(scrollToTop: (instance: R) => void) {
    const ref = useRef<R>(null);
    const { setScrollY, setScrollToTop } = useScrollContext();

    useFocusEffect(
        useCallback(() => {
            setScrollToTop(() => {
                if (ref.current) {
                    scrollToTop(ref.current);
                }
            });
            return () => {
                setScrollToTop(null);
                setScrollY(0);
            };
        }, [setScrollToTop, setScrollY, scrollToTop]),
    );

    /**
     * Reports the new scroll position.
     *
     * @param e - The list's scroll event.
     */
    function onScroll(e: NativeSyntheticEvent<NativeScrollEvent>): void {
        setScrollY(e.nativeEvent.contentOffset.y);
    }

    return { ref, onScroll, scrollEventThrottle: 16 };
}

/**
 * Scrolls a `FlatList` to the top. At module level, like `scrollViewToTop`, so it stays the
 * same function across renders (safe in the effect deps above).
 *
 * @param list - The list to scroll.
 */
const flatListToTop = (list: FlatList<any>): void => list.scrollToOffset({ offset: 0, animated: true });
/**
 * Scrolls a `ScrollView` to the top.
 *
 * @param view - The scroll view to scroll.
 */
const scrollViewToTop = (view: ScrollView): void => view.scrollTo({ y: 0, animated: true });

/**
 * Connects a `FlatList` to the scroll-to-top button.
 *
 * @returns The props to spread onto the list: `ref`, `onScroll` and `scrollEventThrottle`.
 */
export function useFlatListScroll<T = any>() {
    return useScrollRegistration<FlatList<T>>(flatListToTop);
}

/**
 * Connects a `ScrollView` to the scroll-to-top button.
 *
 * @remarks
 * Generic, so a scroll view with extra methods (e.g. `KeyboardAwareScrollViewRef`) can type its
 * own ref. Only `.scrollTo` is used, which every `ScrollView` has.
 *
 * @returns The props to spread onto the scroll view: `ref`, `onScroll` and `scrollEventThrottle`.
 */
export function useScrollViewScroll<R extends ScrollView = ScrollView>() {
    return useScrollRegistration<R>(scrollViewToTop);
}
