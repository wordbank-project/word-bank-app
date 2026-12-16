import { useImperativeHandle, useRef, type Ref } from "react";

import { Keyboard, Platform, Pressable, Text, TextInput, View, type TextInputProps } from "react-native";

import { SELECTION_PROPS } from "@/styles/global";

type ClearableTextInputProps = TextInputProps & {
    // Layout classes for the wrapper (e.g. flex/width/margin). The input's own
    // look is passed via `className`, like a normal TextInput.
    containerClassName?: string;
    // Points at the inner TextInput (not the wrapper View), so callers can
    // focus() it or measure it. React 19: a plain prop, no forwardRef needed.
    ref?: Ref<TextInput>;
};

// A TextInput with a clear (✕) button that shows only while there's text.
//
// The ✕ stays mounted and the padding never changes; the button is only hidden. On
// Android, adding it while the field was getting focus kept the keyboard from opening.
export default function ClearableTextInput({
    containerClassName,
    className,
    value,
    onChangeText,
    ref,
    ...props
}: ClearableTextInputProps) {
    const showClear = !!value && value.length > 0;

    // handleClear needs the input too, so keep our own ref and pass the same input on.
    const inputRef = useRef<TextInput>(null);
    useImperativeHandle(ref, () => inputRef.current!, []);

    /** Clears the text and puts the cursor back in the field, with the keyboard open. */
    function handleClear(): void {
        onChangeText?.("");
        const input = inputRef.current;
        // Android's back button hides the keyboard but keeps the focus, and focus() does
        // nothing on a focused field. Blur first so the keyboard opens again.
        if (Platform.OS === "android" && input?.isFocused() && !Keyboard.isVisible()) {
            input.blur();
        }
        input?.focus();
    }

    return (
        <View className={`relative justify-center ${containerClassName ?? ""}`}>
            <TextInput
                {...SELECTION_PROPS}
                {...props}
                ref={inputRef}
                value={value}
                onChangeText={onChangeText}
                // pr-9 leaves room for the clear button so text doesn't run under it —
                // applied always (not just with text) so the padding never changes on focus.
                className={`${className ?? ""} pr-9`}
            />
            <Pressable
                className={`absolute bottom-0 right-1.5 top-0 justify-center px-1.5 ${showClear ? "" : "pointer-events-none opacity-0"}`}
                hitSlop={8}
                onPress={handleClear}
                disabled={!showClear}
                focusable={false}
                accessibilityRole="button"
                accessibilityLabel="Clear text"
                accessibilityElementsHidden={!showClear}
                importantForAccessibility={showClear ? "auto" : "no-hide-descendants"}
            >
                <Text className="text-[15px] font-semibold text-muted">✕</Text>
            </Pressable>
        </View>
    );
}
