/* Utility functions for working with dictionaries and APIs. */

import { isAbortError } from "@/utils/is-abort-error";

/**
 * Fetches a URL, and gives up after 8 seconds.
 *
 * @param url - The URL to fetch.
 * @param init - The usual `fetch` options. Its `signal` is replaced by the timeout's.
 * @returns The response, also when its status is an error.
 * @throws Error if the request times out or can't reach the server, with a message for the user.
 */
export async function timedFetch(url: string, init?: RequestInit): Promise<Response> {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 8000);
    try {
        return await fetch(url, { ...init, signal: abort.signal });
    } catch (e) {
        if (isAbortError(e)) {
            throw new Error("Dictionary request timed out. Try again.");
        }
        throw new Error("Could not reach dictionary. Check your connection.");
    } finally {
        clearTimeout(timer);
    }
}
