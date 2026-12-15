import React from "react";

import { Text } from "react-native";

// Keeps emojis upright inside italic text: the `italic` class slants every
// character, emojis included. Render it inside an already styled <Text>, which
// keeps its own size, color and italics for the words around the emojis.

type UprightEmojisProps = {
    text: string;
};

// One or more emojis in a row. Either a keycap ("1️⃣"), or an emoji character
// followed by whatever belongs to it: a variation selector, a joiner (👩‍💻) or
// flag tag characters. Skin tones and the letter pairs behind flags (🇧🇪) sit in
// the main range, so they stay in the same run. Explicit ranges rather than
// \p{Extended_Pictographic}, which not every Hermes version supports.
const EMOJI_PATTERN =
    /(?:[0-9#*]️?⃣|[\u{1F000}-\u{1FAFF}⌀-⏿☀-➿⬀-⯿](?:️|‍|[\u{E0020}-\u{E007F}])*)+/gu;

/**
 * Renders text with its emojis upright, for use inside an italic `<Text>`.
 *
 * @param {UprightEmojisProps} props The text to render.
 * @returns {React.JSX.Element} The text, with each run of emojis in its own non-italic `<Text>`.
 *
 */
export default function UprightEmojis({ text }: UprightEmojisProps): React.JSX.Element {
    const pieces: React.ReactNode[] = [];
    let lastIndex = 0;

    for (const match of text.matchAll(EMOJI_PATTERN)) {
        const start = match.index ?? 0;
        if (start > lastIndex) {
            pieces.push(text.slice(lastIndex, start));
        }
        pieces.push(<Text key={start} className="not-italic">{match[0]}</Text>);
        lastIndex = start + match[0].length;
    }

    if (lastIndex < text.length) {
        pieces.push(text.slice(lastIndex));
    }
    return <>{pieces}</>;
}
