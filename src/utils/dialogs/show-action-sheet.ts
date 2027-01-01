import { ActionSheetIOS, Alert, Platform } from "react-native";

import type { ActionSheetButton } from "@/models/action-sheet-button";

// The subset of @expo/react-native-action-sheet's showActionSheetWithOptions we use.
type ShowFn = (
    options: {
        options: string[];
        title?: string;
        message?: string;
        cancelButtonIndex?: number;
        destructiveButtonIndex?: number;
    },
    callback: (index?: number) => void,
) => void;

// The root <ActionSheetBridge> registers the library's imperative function here so
// this module can stay a plain function (callable from anywhere, incl. non-components).
let impl: ShowFn | null = null;

/**
 * Registers the function that opens the action sheet. Called once by the root-mounted
 * ActionSheetBridge.
 *
 * @param fn - Opens the sheet.
 * @returns Unregisters `fn` (only if it's still the active one).
 */
export function registerActionSheet(fn: ShowFn): () => void {
    impl = fn;
    return () => {
        if (impl === fn) {
            impl = null;
        }
    };
}

/**
 * Shows an action sheet with any number of options.
 *
 * @param title - The title, if any.
 * @param message - The text under the title, if any.
 * @param buttons - The options, in the same shape as Alert's. Use style 'cancel' to dismiss and
 * 'destructive' for dangerous actions.
 */
export function showActionSheet(
    title: string | undefined,
    message: string | undefined,
    buttons: ActionSheetButton[],
): void {
    const cancelButtonIndex = buttons.findIndex((b) => b.style === "cancel");
    const destructiveButtonIndex = buttons.findIndex((b) => b.style === "destructive");
    const config = {
        title,
        message,
        options: buttons.map((b) => b.text),
        cancelButtonIndex: cancelButtonIndex === -1 ? undefined : cancelButtonIndex,
        destructiveButtonIndex: destructiveButtonIndex === -1 ? undefined : destructiveButtonIndex,
    };
    /**
     * Runs the chosen button's action.
     *
     * @param index - The button's position, or nothing when the sheet was dismissed.
     */
    const onSelect = (index?: number): void => {
        if (index != null) {
            buttons[index]?.onPress?.();
        }
    };

    if (impl) {
        impl(config, onSelect);
        return;
    }

    // Fallback if the bridge isn't mounted yet (Android Alert is still capped at 3 buttons).
    if (Platform.OS === "ios") {
        ActionSheetIOS.showActionSheetWithOptions(config, onSelect);
    } else {
        const cancelButton = buttons.find((b) => b.style === "cancel");
        Alert.alert(title ?? "", message, buttons, {
            cancelable: true,
            onDismiss: cancelButton?.onPress,
        });
    }
}
