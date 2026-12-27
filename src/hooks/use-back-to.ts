import { router, useFocusEffect, type Href } from "expo-router";
import { useCallback } from "react";
import { BackHandler } from "react-native";

/**
 * Sends the Android back press to a specific route while this screen is focused.
 * Does nothing on iOS and web, which have no hardware back button.
 *
 * @param href - The route to navigate to when the back button is pressed.
 */
export function useBackTo(href: Href): void {
    useFocusEffect(
        useCallback(() => {
            const sub = BackHandler.addEventListener("hardwareBackPress", () => {
                router.navigate(href);
                return true; // handled — don't let the navigator/system also act
            });
            return () => sub.remove();
        }, [href]),
    );
}
