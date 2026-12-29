import { useEffect, useRef } from "react";

/** How long the user is asked to wait after the AI service refused a request. */
const RATE_LIMIT_WAIT_SECONDS = 20;

export type RateLimitCountdown = {
    startRateLimitCountdown: () => void;
    clearRateLimitCountdown: () => void;
};

/**
 * A live "please wait" message for when the AI service is rate limited. The timer stops
 * by itself when the screen closes.
 *
 * @param setError - Sets the screen's error text. Gets an empty string once the wait is over.
 * @returns `startRateLimitCountdown`, and `clearRateLimitCountdown` to stop the timer.
 * Clear it before setting another error, or the countdown overwrites that a second later.
 */
export function useRateLimitCountdown(setError: (message: string) => void): RateLimitCountdown {
    const countdownTimer = useRef<ReturnType<typeof setInterval> | null>(null);

    useEffect(() => {
        return () => {
            if (countdownTimer.current) {
                clearInterval(countdownTimer.current);
            }
        };
    }, []);

    /** Stops the in-progress countdown, if one is running. Leaves the error text as it is. */
    function clearRateLimitCountdown(): void {
        if (countdownTimer.current) {
            clearInterval(countdownTimer.current);
            countdownTimer.current = null;
        }
    }

    /**
     * Shows how many seconds are left and updates that every second. At zero the error is
     * cleared, so the user can try again.
     */
    function startRateLimitCountdown(): void {
        clearRateLimitCountdown();
        let secondsLeft = RATE_LIMIT_WAIT_SECONDS;

        /** Shows the message with the seconds that are left. */
        function showSecondsLeft(): void {
            setError(`The AI service is currently unavailable.\nPlease wait ${secondsLeft}s and try again.`);
        }

        showSecondsLeft();
        countdownTimer.current = setInterval(() => {
            secondsLeft--;
            if (secondsLeft <= 0) {
                clearRateLimitCountdown();
                setError("");
                return;
            }
            showSecondsLeft();
        }, 1000);
    }

    return { startRateLimitCountdown, clearRateLimitCountdown };
}
