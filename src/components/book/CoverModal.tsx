import { useEffect, useState } from "react";
import { Image, Modal, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";

import { useCoverSource } from "@/hooks/use-cover-source";
import { largeCoverUri } from "@/utils/book/cover-uri";

const DEFAULT_ASPECT_RATIO = 2 / 3; // width / height, until the real one is known
const MAX_WIDTH = 448;
const SCREEN_PADDING = 24;

type CoverModalProps = {
    uri: string | null;
    visible: boolean;
    onClose: () => void;
};

/**
 * Shows a book cover large and centered on a dark background. Tapping anywhere (or the
 * Android back button) closes it.
 */
export default function CoverModal({ uri: coverUri, visible, onClose }: CoverModalProps) {
    const uri = useCoverSource(coverUri);
    const { width: screenWidth, height: screenHeight } = useWindowDimensions();
    const [aspectRatio, setAspectRatio] = useState<number>(DEFAULT_ASPECT_RATIO);

    // The box takes the cover's own shape, so the rounded corners land on the cover
    // itself rather than on empty space around it.
    useEffect(() => {
        setAspectRatio(DEFAULT_ASPECT_RATIO);
        if (!uri) {
            return;
        }
        let cancelled = false;
        Image.getSize(
            uri,
            (width, height) => {
                if (!cancelled && width > 0 && height > 0) {
                    setAspectRatio(width / height);
                }
            },
            (error) => console.error(error),
        );
        return () => {
            cancelled = true;
        };
    }, [uri]);

    if (!uri) {
        return null;
    }

    const largeUri = largeCoverUri(uri);

    // The largest size that fits the screen in both directions.
    const maxWidth = Math.min(screenWidth - SCREEN_PADDING * 2, MAX_WIDTH);
    const maxHeight = screenHeight * 0.75;
    const width = Math.min(maxWidth, maxHeight * aspectRatio);
    const height = width / aspectRatio;

    return (
        <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
            <Pressable
                className="flex-1 items-center justify-center bg-black/80"
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close cover"
            >
                <View className="overflow-hidden rounded-xl" style={{ width, height }}>
                    <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="contain" />
                    {/* Covers the smaller image once it loads; if it fails, the smaller one stays. */}
                    {largeUri !== uri ? (
                        <Image source={{ uri: largeUri }} style={StyleSheet.absoluteFill} resizeMode="contain" />
                    ) : null}
                </View>
            </Pressable>
        </Modal>
    );
}
