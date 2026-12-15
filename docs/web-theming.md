# Web theming: colors and the static export

`npm run export:web` renders every page to HTML at build time. There is no visitor then, so the build can't know whether someone uses light or dark mode: it always renders the light theme. This page explains why that matters and which rule follows from it.

## The rule

**On web, take themed colors from CSS (a `className`) wherever that works, not from a JS value such as `Colors[scheme]`.**

A JS color ends up as an inline style in the exported HTML. When React takes over the page (hydration), it keeps that inline style. The app already knows the right theme on its first render in the browser, so no later render changes the value, and the wrong color stays. A `className` has no such problem: `global.css` picks the color through `[data-theme]`, so it is right from the first frame.

Native has no build-time render, so it can keep using JS colors.

## Where the app applies it

| Place | What it does on web |
|---|---|
| `src/app/(tabs)/_layout.tsx`, header and tab bar | Transparent, so the `bg-background` view behind them shows through. Native keeps `C.background`: transparent would reveal whatever is behind the tab bar. |
| `src/app/(tabs)/_layout.tsx`, header title | `text-fg` on a `<Text>` instead of `headerTitleStyle`. |
| `src/app/(tabs)/_layout.tsx`, tab icons | `color="currentColor"`, with the real color on the wrapping `View`. With React Navigation's own color, an icon stayed wrong until you switched tabs. |
| `src/app/_layout.tsx`, navigation theme | Transparent background, with `bg-background` on the wrapping `View`. |

## The right theme on the first paint

`src/app/+html.tsx` adds a small inline script that runs before the app's JavaScript. It does two things:

1. **Sets `<html data-theme>`** from the saved theme, or else from the OS setting.
2. **Sets the page background as an inline style.** The stylesheet is a separate download, and until it arrives no `[data-theme]` rule exists, so the browser would paint its blank default. The two hex values are copies of `--color-background` in `global.css`: update both together.

`getInitialColorScheme` in `src/context/theme-context.tsx` then reads `data-theme` for its first render. Correcting the theme after that first render is not an option: it collides with React Navigation's header title transition and shows overlapping titles.
