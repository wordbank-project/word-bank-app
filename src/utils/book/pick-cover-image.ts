import { saveWebCover } from "@/storage/web-cover-storage";
import { alertDialog } from "@/utils/dialogs/alert-dialog";
import { showActionSheet } from "@/utils/dialogs/show-action-sheet";
import type { ActionSheetButton } from "@/models/action-sheet-button";
import * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";

const PICKER_OPTIONS: ImagePicker.ImagePickerOptions = {
    mediaTypes: ["images"],
    allowsEditing: true,
    aspect: [2, 3],
    quality: 0.8,
};

/**
 * Asks for camera access and lets the user take a photo. Shows an alert when that fails.
 *
 * @returns The photo's URI, or `null` if they cancelled, denied access or something went wrong.
 */
async function takePhoto(): Promise<string | null> {
    try {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
            alertDialog("Camera permission needed", "Enable camera access in Settings to take a photo.");
            return null;
        }
        const result = await ImagePicker.launchCameraAsync(PICKER_OPTIONS);
        return result.canceled ? null : result.assets[0].uri;
    } catch (error) {
        console.error(error);
        alertDialog("Something went wrong", "Could not take a photo. Please try again.");
        return null;
    }
}

/**
 * Lets the user choose an image from their library. Shows an alert when that fails.
 *
 * @returns The image's URI, or `null` if they cancelled or something went wrong.
 */
async function pickFromLibrary(): Promise<string | null> {
    try {
        const result = await ImagePicker.launchImageLibraryAsync(PICKER_OPTIONS);
        if (result.canceled) {
            return null;
        }
        const uri = result.assets[0].uri;
        // On web this is a temporary link, so keep a copy of the image itself.
        return Platform.OS === "web" ? await saveWebCover(uri) : uri;
    } catch (error) {
        console.error(error);
        alertDialog("Something went wrong", "Could not use an image from your photo library. Please try again.");
        return null;
    }
}

/**
 * Lets the user take a photo or choose an existing one for a cover. Web only offers the library.
 *
 * @param hasExisting - Whether the book already has a cover, which changes the title. Defaults to `false`.
 * @returns The image's URI, or `null` if they cancelled, denied camera access or something went wrong.
 */
export function pickCoverImage(hasExisting = false): Promise<string | null> {
    const title = hasExisting ? "Change cover image" : "Add cover image";

    return new Promise((resolve) => {
        const buttons: ActionSheetButton[] = [];
        // Camera capture isn't reliable on web — only offer it on native.
        if (Platform.OS !== "web") {
            buttons.push({ text: "Take Photo", onPress: () => resolve(takePhoto()) });
        }
        buttons.push(
            { text: "Choose from Library", onPress: () => resolve(pickFromLibrary()) },
            { text: "Cancel", style: "cancel", onPress: () => resolve(null) },
        );
        showActionSheet(title, undefined, buttons);
    });
}
