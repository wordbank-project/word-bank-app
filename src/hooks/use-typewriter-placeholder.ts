import { useEffect, useState } from "react";

type TypewriterOptions = {
    typeMs?: number; // delay between each character
};

export type TypewriterPlaceholder = {
    text: string; // the progressively-typed string, for use as a placeholder
    word: string; // the full target word (known up front), for "accept on empty submit"
};

/**
 * Types out one random word, a character at a time, then stops. Picks a new word whenever
 * `active` turns true again, e.g. after the field is emptied.
 *
 * @param words - The words to pick from.
 * @param active - Whether to type. Pass `false` to stop and clear. Defaults to `true`.
 * @param options - `typeMs` is the delay between characters. Defaults to 50.
 * @returns `text`, the part typed so far, and `word`, the full word. The word is known right
 * away, so it can be accepted on Enter.
 */
export function useTypewriterPlaceholder(
    words: string[],
    active: boolean = true,
    { typeMs = 50 }: TypewriterOptions = {},
): TypewriterPlaceholder {
    const [text, setText] = useState<string>("");
    const [word, setWord] = useState<string>("");

    useEffect(() => {
        if (!active || words.length === 0) {
            setText("");
            setWord("");
            return;
        }

        const target = words[Math.floor(Math.random() * words.length)];
        setWord(target);

        let timer: ReturnType<typeof setTimeout>;
        let i = 1; // start at 1 so the first character shows immediately (no blank frame)

        /** Shows one more character, and plans the next one until the word is complete. */
        function tick(): void {
            setText(target.slice(0, i));
            if (i < target.length) {
                i += 1;
                timer = setTimeout(tick, typeMs);
            }
            // once fully typed we simply stop — the word stays shown
        }

        tick();
        return () => clearTimeout(timer);
    }, [active, words, typeMs]);

    return { text, word };
}
