import { useEffect } from "react";
import { Platform } from "react-native";

import { router } from "expo-router";
import * as Notifications from "expo-notifications";

// Root-mounted bridge with no UI: opens the screen a tapped notification points at,
// whether the app was running or got launched by the tap. Native-only, because
// expo-notifications has no web version of these APIs.

/**
 * Opens the screen for a tapped notification, based on the `type` set when it was
 * scheduled (see scheduleDailyReminder). Unknown or missing types are ignored.
 *
 * @param response - The tapped notification's response.
 */
function handleResponse(response: Notifications.NotificationResponse): void {
    const type = response.notification.request.content.data?.type;
    if (type === "daily-reminder") {
        router.push("/memory-words");
    }
}

/**
 * Wires up notification-tap navigation for the whole app. Renders nothing.
 *
 * @returns Always — this component has no UI, only side effects.
 */
export default function NotificationResponseBridge() {
    useEffect(() => {
        // Not on web
        if (Platform.OS === "web") {
            return;
        }

        // Cold start: the app was launched by tapping a notification.
        const lastResponse = Notifications.getLastNotificationResponse();
        if (lastResponse) {
            handleResponse(lastResponse);
            Notifications.clearLastNotificationResponse();
        }

        // Taps while the app is already foregrounded or backgrounded.
        const subscription = Notifications.addNotificationResponseReceivedListener(handleResponse);
        return () => subscription.remove();
    }, []);

    return null;
}
