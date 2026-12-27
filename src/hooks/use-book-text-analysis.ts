import { useEffect, useRef, useState } from "react";

import { LayoutAnimation } from "react-native";

import type { SentenceAnalysis } from "@/models/sentence-analysis";

import { useRateLimitCountdown } from "@/hooks/use-rate-limit-countdown";

export type BookTextAnalysis = {
    /** True while a request is running. */
    analyzing: boolean;
    /** The error to show under the text, or an empty string. */
    error: string;
    /** Whether the saved result is open. Starts closed, and opens after a new result. */
    expanded: boolean;
    toggleExpanded: () => void;
    /** Clears the error, and stops the countdown if that is what it shows. */
    clearError: () => void;
    /** Stops a running request, so its result is ignored. */
    cancel: () => void;
    /** Runs a request. Gives the AI's text, or `null` when it failed or was cancelled. */
    run: (
        request: (signal: AbortSignal) => Promise<SentenceAnalysis | null | "rate-limited">,
    ) => Promise<string | null>;
};

/**
 * The request state for one AI analysis on the book screen. Used once for the notes and once
 * for the review, so each has its own error and countdown. Leaving the screen cancels a
 * running request.
 *
 * @param failedMessage - The error to show when the request fails.
 * @returns The state, and the functions to start and stop a request.
 */
export function useBookTextAnalysis(failedMessage: string): BookTextAnalysis {
    const [analyzing, setAnalyzing] = useState<boolean>(false);
    const [error, setError] = useState<string>("");
    const [expanded, setExpanded] = useState<boolean>(false);
    const abortRef = useRef<AbortController | null>(null);

    const { startRateLimitCountdown, clearRateLimitCountdown } = useRateLimitCountdown(setError);

    useEffect(() => {
        return () => abortRef.current?.abort();
    }, []);

    function toggleExpanded(): void {
        setExpanded((open) => !open);
    }

    function clearError(): void {
        clearRateLimitCountdown();
        setError("");
    }

    function cancel(): void {
        abortRef.current?.abort();
        setAnalyzing(false);
    }

    async function run(
        request: (signal: AbortSignal) => Promise<SentenceAnalysis | null | "rate-limited">,
    ): Promise<string | null> {
        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;

        clearError();
        setAnalyzing(true);
        const result = await request(controller.signal);
        if (controller.signal.aborted) {
            return null;
        }
        setAnalyzing(false);

        if (result === "rate-limited") {
            startRateLimitCountdown();
            return null;
        }
        if (!result) {
            setError(failedMessage);
            return null;
        }

        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setExpanded(true);
        return result.meaning;
    }

    return { analyzing, error, expanded, toggleExpanded, clearError, cancel, run };
}
