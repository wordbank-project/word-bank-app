import { useEffect, useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";

import IconSymbol from "@/components/ui/IconSymbol";
import { useColorScheme } from "@/context/theme-context";
import { Colors } from "@/styles/global";
import { registerAlertDialog } from "@/utils/dialogs/alert-dialog";

// Renders every native alertDialog() call as a centered Modal, and on web the ones with
// their own button labels. Alert.alert can't offer
// tap-outside to dismiss on iOS, or a "don't show again" checkbox. Mounted once at the
// app root, like ActionSheetBridge.

type PendingAlert = {
    title: string;
    message?: string;
    /** Leave out for no checkbox row. */
    checkboxLabel?: string;
    /** Defaults to "OK". */
    confirmLabel?: string;
    /** Defaults to "Cancel". */
    cancelLabel?: string;
    /** Ignores the backdrop, the Android back button and Escape. */
    mustChoose?: boolean;
    onDismiss: (result: { confirmed: boolean; checked: boolean }) => void;
};

/** Root-mounted bridge rendering alertDialog()'s own dialog. Shows nothing while no alert is pending. */
export default function AlertDialogBridge() {
    const colors = Colors[useColorScheme()];
    const [pending, setPending] = useState<PendingAlert | null>(null);
    const [checked, setChecked] = useState(false);

    useEffect(() => {
        return registerAlertDialog((options) => {
            setChecked(false);
            setPending(options);
        });
    }, []);

    /**
     * Dismisses the pending alert, reporting whether OK (confirmed) or
     * Cancel/the backdrop/the Android back button (not confirmed) closed it,
     * plus the checkbox's final state.
     *
     * @param confirmed - Whether OK was tapped, as opposed to Cancel/the backdrop/the back button.
     */
    function close(confirmed: boolean): void {
        pending?.onDismiss({ confirmed, checked });
        setPending(null);
    }

    /** Closes the dialog as Cancel, unless it has to be answered with a button. */
    function closeWithoutButton(): void {
        if (pending?.mustChoose) {
            return;
        }
        close(false);
    }

    if (!pending) {
        return null;
    }

    return (
        <Modal transparent animationType="fade" visible onRequestClose={closeWithoutButton}>
            <Pressable className="flex-1 items-center justify-center bg-black/40 p-6" onPress={closeWithoutButton}>
                {/* No onPress here — an interactive child absorbing the touch is what keeps
                    taps inside the card from bubbling up to the backdrop's onPress above
                    (same trick LanguageModal.tsx's bottom sheet uses). */}
                <Pressable className="w-full max-w-sm gap-4 rounded-2xl bg-card p-5">
                    <View className="gap-1.5">
                        <Text className="text-center text-[17px] font-semibold text-fg">{pending.title}</Text>
                        {pending.message ? (
                            <Text className="text-center text-[13px] text-body">{pending.message}</Text>
                        ) : null}
                    </View>
                    {pending.checkboxLabel ? (
                        <Pressable
                            className="flex-row items-center gap-2 self-start"
                            onPress={() => setChecked((c) => !c)}
                            hitSlop={8}
                        >
                            <IconSymbol
                                name={checked ? "checkmark.square.fill" : "square"}
                                size={20}
                                color={checked ? colors.tint : colors.icon}
                            />
                            <Text className="flex-1 text-[13px] text-body">{pending.checkboxLabel}</Text>
                        </Pressable>
                    ) : null}
                    <View className="flex-row justify-end gap-2">
                        <Pressable className="px-3 py-1.5" onPress={() => close(false)} hitSlop={8}>
                            <Text className="text-[15px] text-muted">{pending.cancelLabel ?? "Cancel"}</Text>
                        </Pressable>
                        <Pressable className="px-3 py-1.5" onPress={() => close(true)} hitSlop={8}>
                            <Text className="text-[15px] font-semibold text-accent">
                                {pending.confirmLabel ?? "OK"}
                            </Text>
                        </Pressable>
                    </View>
                </Pressable>
            </Pressable>
        </Modal>
    );
}
