import "../../global.css";

import ActionSheetBridge from "@/components/bridges/ActionSheetBridge";
import AlertDialogBridge from "@/components/bridges/AlertDialogBridge";
import NotificationResponseBridge from "@/components/bridges/NotificationResponseBridge";
import { AppLanguageProvider } from "@/context/language-context";
import { AppThemeProvider, useTheme } from "@/context/theme-context";
import { ReadListFilterProvider } from "@/context/read-list-filter-context";
import { ActionSheetProvider } from "@expo/react-native-action-sheet";
import { DarkTheme, DefaultTheme, ThemeProvider } from "@react-navigation/native";
import { Stack } from "expo-router";
import Head from "expo-router/head";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { enableScreens } from "react-native-screens";
import { SafeAreaProvider } from "react-native-safe-area-context";

// react-native-screens is off by default on web, where every visited tab then stays
// visible behind the active one, header included. Turning it on hides inactive tabs.
// At module level so it runs once, before anything renders.
enableScreens(true);

// Transparent, so the bg-background View below provides the color: on web, the static
// export would bake in the light theme's background. See docs/web-theming.md.
const TRANSPARENT_LIGHT_NAV_THEME = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: "transparent" } };
const TRANSPARENT_DARK_NAV_THEME = { ...DarkTheme, colors: { ...DarkTheme.colors, background: "transparent" } };

// Puts the tabs under a screen opened straight from its URL (a reload or a link to /book on
// web). Without it the book screen is alone in the stack and its header has no back arrow.
export const unstable_settings = {
    anchor: "(tabs)",
};

/** The root navigator in the current light or dark theme, with the matching status bar. */
function ThemedStack() {
    const { colorScheme } = useTheme();
    return (
        <ThemeProvider value={colorScheme === "dark" ? TRANSPARENT_DARK_NAV_THEME : TRANSPARENT_LIGHT_NAV_THEME}>
            {/* Web only (no-op on native) — sets the browser tab title, which the
                static export otherwise leaves empty (React Navigation's own
                document-title sync isn't wired up for this tab navigator). */}
            <Head>
                <title>Word Bank Web - Your personal words vault</title>
            </Head>
            <View style={{ flex: 1 }} className="bg-background">
                <Stack screenOptions={{ headerShown: false }}>
                    <Stack.Screen name="(tabs)" />
                </Stack>
            </View>
            <StatusBar style={colorScheme === "dark" ? "light" : "dark"} />
        </ThemeProvider>
    );
}

/**
 * The app's root: wraps every screen in the shared providers, and mounts the bridges behind
 * action sheets, alerts and notification taps.
 */
export default function RootLayout() {
    return (
        <SafeAreaProvider>
            <ActionSheetProvider>
                <KeyboardProvider>
                    <AppThemeProvider>
                        <AppLanguageProvider>
                            <ReadListFilterProvider>
                                <ActionSheetBridge />
                                <AlertDialogBridge />
                                <ThemedStack />
                                <NotificationResponseBridge />
                            </ReadListFilterProvider>
                        </AppLanguageProvider>
                    </AppThemeProvider>
                </KeyboardProvider>
            </ActionSheetProvider>
        </SafeAreaProvider>
    );
}
