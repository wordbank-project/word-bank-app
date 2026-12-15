import React from "react";

import { Text, View } from "react-native";

import UprightEmojis from "@/components/UprightEmojis";

// Renders the Markdown the AI replies with as native text, so an analysis shows
// "Accuracy check" in bold instead of "**Accuracy check**". The server's prompts
// ask for only **bold**, *italic* and "- " bullets; the rest here catches what
// slips through anyway. Supported:
//   - inline: ***bold italic***, **bold** / __bold__, *italic* / _italic_,
//     `code` (backticks dropped), [text](url) (just the text)
//   - lines:  "#" headings, "-"/"*"/"+"/"•" bullets and "1." numbered items
//     (indented ones nest), "> " quotes, "---" dividers (hidden)
// Anything else (e.g. tables) is shown as plain text. Paragraphs are separated
// by a blank line in the source.

type FormattedTextProps = {
    text: string;
    // Base text classes (size, line height, color) applied to every line.
    className: string;
};

const HEADING_PATTERN = /^#{1,6}\s+(.*)$/;
const BULLET_PATTERN = /^[-*+•]\s+(.*)$/;
const NUMBERED_PATTERN = /^(\d+)[.)]\s+(.*)$/;
const QUOTE_PATTERN = /^>\s?(.*)$/;
// Three or more of the same "-", "*" or "_", optionally spaced ("---", "* * *").
const DIVIDER_PATTERN = /^([-*_])(\s*\1){2,}$/;
// [text](url) → text. The URL is never shown or made tappable.
const LINK_PATTERN = /\[([^\]]+)\]\([^)\s]*\)/g;

// Inline spans, longest markers first so "***x***" isn't read as "*" + "**x**" + "*".
// A lone "*" or "_" (e.g. "5 * 3", "snake_case") isn't matched: italics need a
// non-space right inside both markers, and "_" spans also need a word edge outside
// them (checked in renderInline, since Hermes-safe regexes can't look behind).
const INLINE_PATTERN =
    /\*\*\*([^*]+)\*\*\*|\*\*([^*]+)\*\*|__([^_]+)__|\*([^*\s](?:[^*]*[^*\s])?)\*|_([^_\s](?:[^_]*[^_\s])?)_|`([^`]+)`/g;

// Pixels of left padding per nesting level of a list item (capped at 3 levels).
const INDENT_PER_LEVEL = 14;

/**
 * True when the character is a letter or digit — used to keep `_italic_` from
 * matching inside words like `snake_case_name`.
 *
 * @param {string | undefined} char The character to check (undefined at the string's edges).
 * @returns {boolean} `true` for a letter or digit.
 *
 */
function isWordChar(char: string | undefined): boolean {
    if (char === undefined) {
        return false;
    }
    // A cased letter in any alphabet (Latin, Greek, Cyrillic, …) or a digit —
    // avoids \p{L}, which not every Hermes version supports.
    return char.toLowerCase() !== char.toUpperCase() || /[0-9]/.test(char);
}

/**
 * Renders one line's inline Markdown — bold, italic, bold italic, code, links —
 * as nested styled text. Unmatched markers are left as-is. Every piece goes
 * through `UprightEmojis`, since the piece or the whole line (a quote) can be italic.
 *
 * @param {string} line The line's text, with any list/quote/heading marker already removed.
 * @returns {React.ReactNode[]} The line's plain and styled pieces.
 *
 */
function renderInline(line: string): React.ReactNode[] {
    const text = line.replace(LINK_PATTERN, "$1");
    const pieces: React.ReactNode[] = [];
    let lastIndex = 0;

    for (const match of text.matchAll(INLINE_PATTERN)) {
        const start = match.index ?? 0;
        const end = start + match[0].length;
        const [, boldItalic, bold, underscoreBold, italic, underscoreItalic, code] = match;

        // `_x_` / `__x__` inside a word is just underscores, not formatting.
        const isUnderscoreSpan = underscoreBold !== undefined || underscoreItalic !== undefined;
        if (isUnderscoreSpan && (isWordChar(text[start - 1]) || isWordChar(text[end]))) {
            continue;
        }

        if (start > lastIndex) {
            pieces.push(<UprightEmojis key={pieces.length} text={text.slice(lastIndex, start)} />);
        }
        const key = pieces.length;
        if (boldItalic !== undefined) {
            pieces.push(<Text key={key} className="font-semibold italic"><UprightEmojis text={boldItalic} /></Text>);
        } else if (bold !== undefined || underscoreBold !== undefined) {
            pieces.push(<Text key={key} className="font-semibold"><UprightEmojis text={bold ?? underscoreBold} /></Text>);
        } else if (italic !== undefined || underscoreItalic !== undefined) {
            pieces.push(<Text key={key} className="italic"><UprightEmojis text={italic ?? underscoreItalic} /></Text>);
        } else {
            pieces.push(<UprightEmojis key={key} text={code} />);
        }
        lastIndex = end;
    }

    if (lastIndex < text.length) {
        pieces.push(<UprightEmojis key={pieces.length} text={text.slice(lastIndex)} />);
    }
    return pieces;
}

/**
 * Renders one source line as a heading, a (possibly nested) list item, a quote,
 * nothing (a divider), or a plain line.
 *
 * @param {string} rawLine The line as it appears in the source, leading indent included.
 * @param {string} className Base text classes.
 * @param {number} index The line's position, used as its React key.
 * @returns {React.JSX.Element | null} The rendered line, or `null` for a divider.
 *
 */
function renderLine(rawLine: string, className: string, index: number): React.JSX.Element | null {
    const line = rawLine.trim();
    const indentSpaces = rawLine.length - rawLine.trimStart().length;

    if (DIVIDER_PATTERN.test(line)) {
        return null;
    }

    const heading = HEADING_PATTERN.exec(line);
    if (heading) {
        return (
            <Text key={index} className={`${className} font-semibold`}>
                {renderInline(heading[1])}
            </Text>
        );
    }

    const quote = QUOTE_PATTERN.exec(line);
    if (quote) {
        return (
            <View key={index} className="border-l-2 border-border pl-2.5">
                <Text className={`${className} italic`}>{renderInline(quote[1])}</Text>
            </View>
        );
    }

    const bullet = BULLET_PATTERN.exec(line);
    const numbered = NUMBERED_PATTERN.exec(line);
    if (bullet || numbered) {
        const marker = bullet ? "•" : `${numbered![1]}.`;
        const content = bullet ? bullet[1] : numbered![2];
        // Two spaces of indent per level, the usual Markdown nesting step.
        const level = Math.min(Math.floor(indentSpaces / 2), 3);
        return (
            <View key={index} className="flex-row gap-1.5" style={{ paddingLeft: 4 + level * INDENT_PER_LEVEL }}>
                <Text className={className}>{marker}</Text>
                <Text className={`${className} flex-1`}>{renderInline(content)}</Text>
            </View>
        );
    }

    return (
        <Text key={index} className={className}>
            {renderInline(line)}
        </Text>
    );
}

/**
 * Renders AI reply text with its Markdown formatting applied: paragraphs spaced
 * apart, list lines as (nested) bullets, quotes indented, dividers hidden, and
 * bold/italic/code/link spans styled.
 *
 * @param {FormattedTextProps} props The text to render and its base text classes.
 * @returns {React.JSX.Element} The formatted text.
 *
 */
export default function FormattedText({ text, className }: FormattedTextProps): React.JSX.Element {
    const paragraphs = text
        .split(/\n\s*\n/)
        .map((paragraph) => paragraph.split("\n").filter((line) => line.trim().length > 0))
        .filter((lines) => lines.length > 0);

    return (
        <View className="gap-2.5">
            {paragraphs.map((lines, paragraphIndex) => (
                <View key={paragraphIndex} className="gap-1">
                    {lines.map((line, lineIndex) => renderLine(line, className, lineIndex))}
                </View>
            ))}
        </View>
    );
}
