import { useActionSheet } from "@expo/react-native-action-sheet";
import { useEffect } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColorScheme } from "@/context/theme-context";
import { Colors } from "@/styles/global";
import { registerActionSheet } from "@/utils/dialogs/show-action-sheet";

/**
 * Connects the imperative showActionSheet() util to `@expo/react-native-action-sheet`.
 * Mounted once at the app root.
 *
 * @remarks
 * Also themes the Android sheet for light and dark. iOS uses the native sheet and ignores
 * these styles.
 */
export default function ActionSheetBridge() {
    const { showActionSheetWithOptions } = useActionSheet();
    const scheme = useColorScheme();
    const insets = useSafeAreaInsets();

    useEffect(() => {
        return registerActionSheet((options, cb) =>
            showActionSheetWithOptions(
                {
                    ...options,
                    // paddingBottom keeps the Android sheet (incl. the last/Cancel row)
                    // above the system navigation/gesture bar.
                    containerStyle: { backgroundColor: Colors[scheme].background, paddingBottom: insets.bottom },
                    textStyle: { color: Colors[scheme].text },
                    titleTextStyle: { color: Colors[scheme].textMuted },
                    messageTextStyle: { color: Colors[scheme].textMuted },
                },
                cb,
            ),
        );
    }, [showActionSheetWithOptions, scheme, insets.bottom]);

    return null;
}
