import type { ReactNode } from "react";
import { Platform, Pressable, Switch, Text, View } from "react-native";

import { useColorScheme } from "@/context/theme-context";
import { ACCENT, Colors } from "@/styles/global";

// Web only, where the knob is green by default. Cast because SwitchProps doesn't declare it.
const WEB_SWITCH_PROPS = Platform.OS === "web" ? ({ activeThumbColor: "#fff" } as object) : {};

type SwitchRowProps = {
    label: string;
    /**
     * A line under the label that says what the switch does.
     * Accepts a ReactNode, so it can contain e.g. a `Link`.
     * Stop that link's press event from propagating with `event.stopPropagation()`,
     * or it also moves the switch on web.
     */
    description?: ReactNode;
    value: boolean;
    /** Called with the new value, for a press on the switch or anywhere else on the row. */
    onValueChange: (next: boolean) => void;
    /** Leaves out the line above the row. */
    first?: boolean;
};

/** A settings row with a switch. Pressing anywhere on the row moves it. */
export default function SwitchRow({ label, description, value, onValueChange, first }: SwitchRowProps) {
    const colors = Colors[useColorScheme()];

    return (
        <View className={`flex-row items-center ${!first ? "border-t border-border" : ""}`}>
            {/* Next to the switch, not around it: on web a press on the switch would also reach
                this, and move it straight back. Screen readers and the Tab key skip it, because
                the switch does the same. */}
            <Pressable
                className="flex-1 justify-center gap-0.5 self-stretch p-3.5"
                onPress={() => onValueChange(!value)}
                accessible={false}
                tabIndex={-1}
            >
                <Text className="text-[15px] text-fg">{label}</Text>
                {description ? <Text className="text-[13px] text-muted">{description}</Text> : null}
            </Pressable>
            <View className="pr-3.5">
                <Switch
                    value={value}
                    onValueChange={onValueChange}
                    accessibilityLabel={label}
                    trackColor={{ false: colors.borderInput, true: ACCENT }}
                    thumbColor={Platform.OS === "android" ? colors.background : undefined}
                    {...WEB_SWITCH_PROPS}
                />
            </View>
        </View>
    );
}
