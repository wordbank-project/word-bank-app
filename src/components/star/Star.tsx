import { View } from "react-native";

import { useColorScheme } from "@/context/theme-context";
import { Colors } from "@/styles/global";

import IconSymbol from "@/components/ui/IconSymbol";

/** The positions of the stars in a rating, left to right. */
export const STAR_POSITIONS: number[] = [1, 2, 3, 4, 5];

/** One star: an outline with a filled star on top, cut off at `fill` (0–1). */
export default function Star({ fill, size }: { fill: number; size: number }) {
    const colors = Colors[useColorScheme()];

    return (
        <View style={{ width: size, height: size }}>
            {/* Not completely full, so the outline shows behind the gold part. */}
            {fill < 1 ? <IconSymbol name="star" size={size} color={colors.textFaded} /> : null}
            {fill > 0 ? (
                // A window as wide as the filled part. It hides the rest of the gold star.
                <View className="absolute left-0 top-0 overflow-hidden" style={{ width: size * fill, height: size }}>
                    {/* Keeps the icon at full width, so it's cut off instead of squeezed. */}
                    <View style={{ width: size, height: size }}>
                        <IconSymbol name="star.fill" size={size} color={colors.star} />
                    </View>
                </View>
            ) : null}
        </View>
    );
}
