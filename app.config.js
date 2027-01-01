const { withGradleProperties } = require("expo/config-plugins");

const { version } = require("./package.json");

const IS_DEV = process.env.APP_VARIANT === "development";
const IS_PREVIEW = process.env.APP_VARIANT === "preview";
// F-Droid build (set FDROID=1 in the recipe's prebuild): omit the EAS Update
// config so the app ships with no proprietary phone-home updater — an F-Droid
// requirement. EAS/Play builds leave FDROID unset and keep OTA. See live.md.
const FDROID = process.env.FDROID === "1";

const appName = IS_DEV ? "Word Bank (Dev)" : IS_PREVIEW ? "Word Bank (Preview)" : "Word Bank";
const packageName = IS_DEV
    ? "com.jensrot.wordbank.dev"
    : IS_PREVIEW
      ? "com.jensrot.wordbank.preview"
      : "com.jensrot.wordbank";

/**
 * Raises how much AsyncStorage can hold on Android. The default is 6 MB for everything together,
 * and saving fails once it's full.
 *
 * @param config - The Expo config.
 * @returns The config with the limit set in gradle.properties.
 */
function withAsyncStorageLimit(config) {
    const key = "AsyncStorage_db_size_in_MB";
    return withGradleProperties(config, (gradle) => {
        gradle.modResults = gradle.modResults.filter((item) => item.key !== key);
        gradle.modResults.push({ type: "property", key, value: "50" });
        return gradle;
    });
}

module.exports = {
    expo: {
        name: appName,
        slug: "word-bank",
        version,
        // EAS Update (OTA) — omitted for the F-Droid build so it doesn't phone home.
        ...(FDROID
            ? {}
            : {
                  runtimeVersion: {
                      policy: "appVersion",
                  },
                  updates: {
                      url: "https://u.expo.dev/f48edafb-5402-4acf-8ffb-b3f5bf6c26df",
                      enabled: true,
                      checkAutomatically: "ON_LOAD",
                  },
              }),
        orientation: "portrait",
        icon: "./assets/icon.png",
        scheme: "wordbank",
        userInterfaceStyle: "automatic",
        ios: {
            icon: "./assets/icon.png",
            bundleIdentifier: packageName,
            infoPlist: {
                ITSAppUsesNonExemptEncryption: false,
                NSPhotoLibraryUsageDescription: "Pick a cover image for your custom book.",
                NSCameraUsageDescription: "Take a photo to use as your book cover.",
            },
        },
        android: {
            adaptiveIcon: {
                backgroundColor: "#208AEF",
                foregroundImage: "./assets/adaptive-icon-foreground.png",
                monochromeImage: "./assets/images/android-icon-monochrome.png",
            },
            predictiveBackGestureEnabled: false,
            package: packageName,
        },
        web: {
            output: "static",
            favicon: "./assets/favicon.png",
        },
        plugins: [
            // `origin` is the hosted web URL: without it, expo-router's <Head> throws
            // on native. Changing it needs a rebuild, not just a Metro reload.
            // TODO: replace with the real custom domain once it's live.
            ["expo-router", { origin: "https://word-bank-web.netlify.app" }],
            [
                "expo-image-picker",
                {
                    photosPermission: "Pick a cover image for your custom book.",
                    cameraPermission: "Take a photo to use as your book cover.",
                },
            ],
            // Android release builds block plain HTTP, and Expo only exempts the debug variant.
            // Allowed for `preview` only, to test against a server on the LAN; `production`
            // always uses HTTPS.
            ...(IS_PREVIEW ? [["expo-build-properties", { android: { usesCleartextTraffic: true } }]] : []),
            [
                "expo-splash-screen",
                {
                    // No `dark` variant on purpose: the splash follows the OS, not the app
                    // theme, so it would look wrong when the two differ.
                    // Mark only, no wordmark: Android 12+ masks the splash to a circle, which
                    // clipped the wordmark. This image is already drawn for a circular mask.
                    image: "./assets/adaptive-icon-foreground.png",
                    imageWidth: 260,
                    resizeMode: "contain",
                    backgroundColor: "#208AEF",
                },
            ],
            // No options needed — the Memory tab's daily reminder is local-only
            // scheduling (src/utils/daily-reminder.ts); the plugin's icon/color/
            // sound options only affect push-notification presentation.
            "expo-notifications",
            // No options needed — the plugin only customizes optional Android
            // picker-dialog theming; default OS styling is fine.
            "@react-native-community/datetimepicker",
            withAsyncStorageLimit,
        ],
        experiments: {
            typedRoutes: true,
            reactCompiler: true,
        },
        extra: {
            router: {},
            // EAS project id — omitted for the F-Droid build (EAS-only metadata).
            ...(FDROID
                ? {}
                : {
                      eas: {
                          projectId: "f48edafb-5402-4acf-8ffb-b3f5bf6c26df",
                      },
                  }),
        },
        owner: "jensrot",
    },
};
