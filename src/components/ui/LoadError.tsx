import { Text, View } from "react-native";

/**
 * Shown instead of a screen's content when the saved data can't be read, so it never looks
 * like there is none.
 */
export default function LoadError() {
    return (
        <View className="flex-1 bg-background px-8 pt-12">
            <Text className="text-center text-lg font-semibold text-fg">Couldn&apos;t load your data</Text>
            <Text className="mt-2.5 text-center text-sm text-muted">
                It&apos;s still saved on this device, but it can&apos;t be read right now. Try restarting the app.
            </Text>
        </View>
    );
}
