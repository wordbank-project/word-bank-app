import { Colors } from "@/styles/global";
import { Pressable } from "react-native";
import { useTheme } from "@/context/theme-context";

import IconSymbol from "@/components/ui/IconSymbol";

/** The header button that switches between the light and dark theme. */
export default function ThemeToggle() {
    const { colorScheme, toggleTheme } = useTheme();
    return (
        // The testID holds the theme, so the Maestro tests can check which one is on.
        <Pressable testID={`theme-toggle-${colorScheme}`} onPress={toggleTheme} className="mr-4 p-0.5" hitSlop={10}>
            <IconSymbol
                name={colorScheme === "dark" ? "sun.max.fill" : "moon.fill"}
                size={22}
                color={Colors[colorScheme].icon}
            />
        </Pressable>
    );
}
