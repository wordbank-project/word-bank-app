import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { alertDialog } from "@/utils/dialogs/alert-dialog";

import type { RoundSize } from "@/models/round-size";

// Schedules and cancels the Memory tab's one daily practice reminder. Finishing a round
// re-schedules it with that round's result.
//
// expo-notifications can't schedule on web, so every function here does nothing there.
// See docs/notifications.md.

const DAILY_REMINDER_IDENTIFIER = "daily-reminder";
const ANDROID_CHANNEL_ID = "daily-reminder";

// Controls how a notification is presented while the app is foregrounded. Without
// this, a foreground reschedule (see rescheduleDailyReminder, called right when a
// round finishes) could otherwise pop a banner using platform defaults mid-summary.
// Skipped on web — the underlying native module isn't available there.
if (Platform.OS !== "web") {
    Notifications.setNotificationHandler({
        handleNotification: async () => ({
            shouldShowBanner: true,
            shouldShowList: true,
            shouldPlaySound: false,
            shouldSetBadge: false,
        }),
    });
}

/**
 * Creates the Android notification channel the daily reminder posts to. A no-op
 * on iOS/web. Must run before scheduling on Android, or the OS silently drops it.
 *
 * @returns Resolves once the channel exists (or immediately on non-Android).
 */
async function ensureAndroidChannel(): Promise<void> {
    // Not on web and ios version
    if (Platform.OS !== "android") {
        return;
    }
    await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
        name: "Daily practice reminder",
        importance: Notifications.AndroidImportance.DEFAULT,
    });
}

/**
 * Builds the reminder's default text, used until a finished round replaces it with its
 * result (see rescheduleDailyReminder).
 *
 * @param count - The word-count target ("all" for the whole pool).
 * @returns The notification body text.
 */
export function defaultReminderBody(count: RoundSize): string {
    return count === "all" ? "Practice all your words today! 📚" : `Practice ${count} words today! 📚`;
}

/**
 * Requests notification permission if not already granted, showing a plain
 * alert (not a crash) if the user denies it or has previously denied it.
 * Always `false` on web — see the file header.
 *
 * @returns `true` if permission is granted, `false` otherwise.
 */
export async function requestReminderPermission(): Promise<boolean> {
    // Not used on web version
    if (Platform.OS === "web") {
        return false;
    }
    const existing = await Notifications.getPermissionsAsync();
    if (existing.granted) {
        return true;
    }
    const requested = await Notifications.requestPermissionsAsync();
    if (requested.granted) {
        return true;
    }
    alertDialog(
        "Notifications permission needed",
        "Enable notifications in Settings to get a daily practice reminder.",
    );
    return false;
}

/**
 * Schedules (or replaces) the single daily reminder notification with the given
 * body text, firing every day at the given time. Cancels any previous instance
 * first so repeated calls never stack duplicate notifications.
 *
 * @param body - The notification body text to show.
 * @param hour - The hour (0–23, local device time) the reminder fires.
 * @param minute - The minute (0–59) the reminder fires.
 * @returns Resolves once the notification is scheduled, or immediately on web.
 */
export async function scheduleDailyReminder(body: string, hour: number, minute: number): Promise<void> {
    // Not used on web version
    if (Platform.OS === "web") {
        return;
    }
    await ensureAndroidChannel();
    await cancelDailyReminder();
    await Notifications.scheduleNotificationAsync({
        identifier: DAILY_REMINDER_IDENTIFIER,
        content: {
            title: "Word Bank",
            body,
            // Lets NotificationResponseBridge route a tap to the right screen.
            data: { type: "daily-reminder" },
        },
        trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DAILY,
            hour,
            minute,
            channelId: ANDROID_CHANNEL_ID,
        },
    });
}

/**
 * Re-schedules the daily reminder with fresh body text reflecting the
 * just-finished round's result, at the given time. Call this once, right when
 * a flashcard round ends. A no-op if the reminder isn't currently enabled.
 *
 * @param enabled - Whether the daily reminder is currently turned on.
 * @param knewCount - How many words the user marked "Knew it" this round.
 * @param total - How many words were in this round.
 * @param hour - The hour (0–23, local device time) the reminder fires.
 * @param minute - The minute (0–59) the reminder fires.
 * @returns Resolves once the reschedule completes (or immediately if disabled).
 */
export async function rescheduleDailyReminder(
    enabled: boolean,
    knewCount: number,
    total: number,
    hour: number,
    minute: number,
): Promise<void> {
    if (!enabled) {
        return;
    }
    const text: string =
        knewCount === total
            ? "You knew all words in your last practice — keep it up! 📚"
            : `You knew ${knewCount}/${total} words in your last practice — let's practice again! 📚`;
    await scheduleDailyReminder(text, hour, minute);
}

/**
 * Cancels the daily reminder notification.
 *
 * @returns Resolves once cancellation completes, or immediately on web.
 */
export async function cancelDailyReminder(): Promise<void> {
    // Not used on web version
    if (Platform.OS === "web") {
        return;
    }
    await Notifications.cancelScheduledNotificationAsync(DAILY_REMINDER_IDENTIFIER).catch(() => {});
}
