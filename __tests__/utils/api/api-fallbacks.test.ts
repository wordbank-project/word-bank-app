import { analyzeBookNotes, analyzeBookReview, analyzeSentence } from "@/utils/api/analyze-api";
import { fetchCoverId } from "@/utils/api/book-cover-api";
import { fetchSuggestions } from "@/utils/api/suggestions-api";
import { translateWord } from "@/utils/api/translate-api";
import { fetchDefinition, fetchWordSuggestions } from "@/utils/api/words-api";
import { fetchMostSavedWords, postWordToFeed } from "@/utils/api/words-feed-api";

// What every API client does when the server is slow, busy or broken. SDK 56 replaces the
// global fetch with Expo's own, so aborting and timeouts are worth pinning down here.

const NO_SUGGESTIONS = { words: [], books: [], sentences: [] };

// Longer than every client's own timeout (the slowest, analyze, waits 25 seconds).
const PAST_EVERY_TIMEOUT_MS = 30_000;

const realFetch = global.fetch;
const fetchMock = jest.fn<Promise<Response>, [string, RequestInit?]>();

/**
 * Builds a fake response, with only what the clients use.
 *
 * @param status - The HTTP status.
 * @param json - Gives the parsed body, or throws like a real response with bad JSON.
 * @returns The response.
 */
function response(status: number, json: () => unknown = () => ({})): Response {
    return { status, ok: status >= 200 && status < 300, json: async () => json() } as Response;
}

/** Never answers, and rejects with an AbortError once its signal is aborted, like the real fetch. */
function hangingFetch(_url: string, init?: RequestInit): Promise<Response> {
    return new Promise((_resolve, reject) => {
        const abort = () => reject(Object.assign(new Error("Aborted"), { name: "AbortError" }));
        if (init?.signal?.aborted) {
            abort();
        }
        init?.signal?.addEventListener("abort", abort);
    });
}

beforeEach(() => {
    jest.useFakeTimers();
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
    jest.spyOn(console, "error").mockImplementation(() => {});
    jest.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    global.fetch = realFetch;
});

type Client = {
    name: string;
    call: () => Promise<unknown>;
    fallback: unknown;
    /** What a 429 gives, if that isn't the fallback. */
    rateLimited?: unknown;
};

const CLIENTS: Client[] = [
    {
        name: "analyzeSentence",
        call: () => analyzeSentence("Hello", "en"),
        fallback: null,
        rateLimited: "rate-limited",
    },
    {
        name: "analyzeBookNotes",
        call: () => analyzeBookNotes("Spice", "en", { title: "Dune", author: "Herbert" }),
        fallback: null,
        rateLimited: "rate-limited",
    },
    {
        name: "analyzeBookReview",
        call: () => analyzeBookReview("Loved it", "en", { title: "Dune", author: "Herbert" }),
        fallback: null,
        rateLimited: "rate-limited",
    },
    { name: "fetchSuggestions", call: () => fetchSuggestions("en"), fallback: NO_SUGGESTIONS },
    { name: "fetchMostSavedWords", call: () => fetchMostSavedWords(), fallback: [] },
    { name: "fetchWordSuggestions (English)", call: () => fetchWordSuggestions("flo", "en"), fallback: [] },
    { name: "fetchWordSuggestions (Dutch)", call: () => fetchWordSuggestions("hon", "nl"), fallback: [] },
    { name: "translateWord", call: () => translateWord("dog", "en", "nl"), fallback: null },
    { name: "fetchCoverId", call: () => fetchCoverId("Dune", "Herbert"), fallback: null },
];

describe.each(CLIENTS)("$name", ({ call, fallback, rateLimited }) => {
    it("gives the fallback on a timeout, and aborts the request", async () => {
        fetchMock.mockImplementation(hangingFetch);
        const result = call();
        await jest.advanceTimersByTimeAsync(PAST_EVERY_TIMEOUT_MS);

        expect(await result).toEqual(fallback);
        expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true);
    });

    it("handles a 429", async () => {
        fetchMock.mockResolvedValue(response(429));
        expect(await call()).toEqual(rateLimited ?? fallback);
    });

    it("gives the fallback on bad JSON", async () => {
        fetchMock.mockResolvedValue(response(200, () => JSON.parse("<html>")));
        expect(await call()).toEqual(fallback);
    });

    it("gives the fallback on a network error", async () => {
        fetchMock.mockRejectedValue(new TypeError("Network request failed"));
        expect(await call()).toEqual(fallback);
    });
});

describe("analyzeBookNotes and analyzeBookReview", () => {
    it.each([
        { call: analyzeBookNotes, path: "/analyze/book-notes?lang=nl", field: "notes" },
        { call: analyzeBookReview, path: "/analyze/book-review?lang=nl", field: "review" },
    ])("sends the $field to its own endpoint", async ({ call, path, field }) => {
        fetchMock.mockResolvedValue(response(200, () => ({ meaning: "Others agree" })));

        expect(await call(" My  text ", "nl", { title: "Dune", author: "Herbert" })).toEqual({
            meaning: "Others agree",
        });
        const [url, init] = fetchMock.mock.calls[0];
        expect(url.endsWith(path)).toBe(true);
        expect(JSON.parse(init?.body as string)).toEqual({ [field]: "My text", title: "Dune", author: "Herbert" });
    });
});

describe("fetchDefinition", () => {
    it("builds the entry from the dictionary's reply", async () => {
        fetchMock.mockImplementation(async (url) =>
            url.includes("/pronunciations")
                ? response(200, () => ({ pronunciations: [{ sounds: [{}, { ipa: "/hɔnt/" }] }] }))
                : response(200, () => ({
                      definitions: [{ pos: "Noun", senses: [{ glosses: ["A dog"] }, { glosses: ["A dog"] }, {}] }],
                  })),
        );

        expect(await fetchDefinition("hond", "nl")).toMatchObject({
            word: "hond",
            phonetic: "/hɔnt/",
            partOfSpeech: "noun",
            definition: "A dog",
            definitions: [{ partOfSpeech: "noun", definition: "A dog" }], // the duplicate is gone
            selectedDefinition: 0,
        });
    });

    it("throws a readable error on a timeout", async () => {
        fetchMock.mockImplementation(hangingFetch);
        const result = expect(fetchDefinition("dog")).rejects.toThrow("Dictionary request timed out. Try again.");
        await jest.advanceTimersByTimeAsync(PAST_EVERY_TIMEOUT_MS);
        await result;
    });

    it("throws a readable error without a connection", async () => {
        fetchMock.mockRejectedValue(new TypeError("Network request failed"));
        await expect(fetchDefinition("dog")).rejects.toThrow("Could not reach dictionary.");
    });

    it.each([404, 429])("throws 'No definition found' on a %i", async (status) => {
        fetchMock.mockResolvedValue(response(status));
        await expect(fetchDefinition("dog")).rejects.toThrow("No definition found for: dog");
    });

    it("throws on bad JSON", async () => {
        fetchMock.mockResolvedValue(response(200, () => JSON.parse("<html>")));
        await expect(fetchDefinition("dog")).rejects.toThrow();
    });
});

describe("postWordToFeed", () => {
    it("sends only the word and its dictionary values", () => {
        fetchMock.mockResolvedValue(response(201));
        postWordToFeed(" Spice ", { definition: "A seasoning", partOfSpeech: "noun" });

        expect(JSON.parse(fetchMock.mock.calls[0][1]?.body as string)).toEqual({
            word: "spice",
            definition: "A seasoning",
            partOfSpeech: "noun",
        });
    });

    it("never throws", async () => {
        fetchMock.mockRejectedValueOnce(new TypeError("Network request failed"));
        expect(() => postWordToFeed("spice")).not.toThrow();
        fetchMock.mockImplementationOnce(() => {
            throw new Error("sync failure");
        });
        expect(() => postWordToFeed("spice")).not.toThrow();
        await jest.advanceTimersByTimeAsync(0);
    });
});

// Last: a good reply is cached per language for the rest of the session.
describe("fetchSuggestions with a good reply", () => {
    it("cleans the reply and asks only once per language", async () => {
        fetchMock.mockResolvedValue(
            response(200, () => ({
                words: [" hond ", "", 5],
                books: [{ title: "Max Havelaar", author: "Multatuli", year: 1860 }, { title: "No author" }],
                sentences: "not a list",
            })),
        );
        const expected = {
            words: ["hond"],
            books: [{ title: "Max Havelaar", author: "Multatuli", year: "1860" }],
            sentences: [],
        };

        expect(await fetchSuggestions("nl")).toEqual(expected);
        expect(await fetchSuggestions("nl")).toEqual(expected);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });
});
