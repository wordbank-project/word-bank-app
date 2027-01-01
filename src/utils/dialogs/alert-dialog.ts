import { Alert, Platform } from "react-native";

import { dismissAlert, isAlertDismissed } from "@/storage/settings/dismissed-alerts-storage";
import type { DontShowAgainOptions } from "@/models/dont-show-again";

// Alert that works the same on every platform. Native alerts render through
// AlertDialogBridge, because Alert.alert has no tap-outside to dismiss on iOS and no
// room for a checkbox. Web uses `window.confirm`, which has a Cancel button, unless the
// buttons have their own labels: the browser can't change those, so the bridge is used.

type AlertDialogOptions = {
    /** Adds the checkbox. Once checked, later calls with the same `id` skip the dialog. */
    dontShowAgain?: DontShowAgainOptions;
    /** Replaces "OK", for a question where OK says too little. */
    confirmLabel?: string;
    /** Replaces "Cancel". */
    cancelLabel?: string;
    /** Only the buttons close the dialog, for a question that needs a real answer. */
    mustChoose?: boolean;
    /** Fires when OK is tapped, and also when the dialog was skipped. */
    onAcknowledge?: () => void;
    /** Fires when Cancel, the backdrop, or the Android back button closes it. */
    onCancel?: () => void;
};

// The subset of AlertDialogBridge's opener this module calls into.
type ShowDialogFn = (options: {
    title: string;
    message?: string;
    checkboxLabel?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    mustChoose?: boolean;
    onDismiss: (result: { confirmed: boolean; checked: boolean }) => void;
}) => void;

// The root <AlertDialogBridge> registers its opener here so this module can stay
// a plain function, callable from anywhere, incl. non-component code.
let showDialog: ShowDialogFn | null = null;

/**
 * Registers the component-backed opener. Called once by the root-mounted
 * AlertDialogBridge.
 *
 * @param fn - Opens the dialog for a single alert.
 * @returns Unregisters `fn` (only if it's still the active one).
 */
export function registerAlertDialog(fn: ShowDialogFn): () => void {
    showDialog = fn;
    return () => {
        if (showDialog === fn) {
            showDialog = null;
        }
    };
}

/**
 * Shows a Cancel + OK dialog on every platform, optionally with a "don't show again"
 * checkbox.
 *
 * @remarks
 * Web has no room for the checkbox in `window.confirm`, so OK counts as checking it there. Put follow-up
 * actions in `onAcknowledge` or `onCancel`, not after this call.
 *
 * @param title - The alert's title.
 * @param message - The alert's body text.
 * @param options - The checkbox, the button labels and the OK/Cancel callbacks.
 * @returns Resolves once the alert has been shown (or skipped) and, on web, dismissed.
 */
export async function alertDialog(title: string, message?: string, options?: AlertDialogOptions): Promise<void> {
    if (options?.dontShowAgain && (await isAlertDismissed(options.dontShowAgain.id))) {
        options.onAcknowledge?.();
        return;
    }
    const hasCustomLabels: boolean = Boolean(options?.confirmLabel || options?.cancelLabel);
    if (Platform.OS === "web" && !(hasCustomLabels && showDialog)) {
        const confirmedDialog: boolean = window.confirm(message ? `${title}\n\n${message}` : title);
        if (confirmedDialog) {
            // web has no room for a "don't show again" checkbox: treat OK as checking it,
            // so users aren't repeatedly warned about the same thing
            if (options?.dontShowAgain) {
                dismissAlert(options.dontShowAgain.id).catch((error) => console.error(error));
            }
            options?.onAcknowledge?.();
        } else {
            options?.onCancel?.();
        }
        return;
    }
    if (showDialog) {
        showDialog({
            title,
            message,
            checkboxLabel: options?.dontShowAgain?.checkboxLabel,
            confirmLabel: options?.confirmLabel,
            cancelLabel: options?.cancelLabel,
            mustChoose: options?.mustChoose,
            onDismiss: ({ confirmed, checked }) => {
                if (checked && options?.dontShowAgain) {
                    dismissAlert(options.dontShowAgain.id).catch((error) => console.error(error));
                }
                if (confirmed) {
                    options?.onAcknowledge?.();
                } else {
                    options?.onCancel?.();
                }
            },
        });
        return;
    }
    // Fallback if the bridge isn't mounted yet — no tap-outside-to-dismiss here
    // (a real limitation of Alert.alert on iOS), but Cancel/OK still both work.
    Alert.alert(title, message, [
        { text: options?.cancelLabel ?? "Cancel", style: "cancel", onPress: options?.onCancel },
        { text: options?.confirmLabel ?? "OK", onPress: options?.onAcknowledge },
    ]);
}
