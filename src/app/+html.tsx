import { ScrollViewStyleReset } from 'expo-router/html';
import { type PropsWithChildren } from 'react';

// Root HTML shell for web. This file only runs in Node, but the inline script below
// runs in the browser before the app's JS, so the first paint has the right theme.
// See docs/web-theming.md.
//
// The two hex values are copies of global.css's --color-background: update both together.
const THEME_INIT_SCRIPT = `
(function () {
  try {
    var saved = window.localStorage.getItem('app_theme');
    var theme = (saved === 'light' || saved === 'dark')
      ? saved
      : (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.backgroundColor = theme === 'dark' ? '#151718' : '#ffffff';
  } catch (e) {
    // localStorage/matchMedia unavailable (e.g. privacy mode) — leave
    // data-theme unset, so the plain @media (prefers-color-scheme) CSS rule
    // in global.css still applies correctly on its own (just not the inline
    // style above, which needs this same script to have run).
  }
})();
`;

/**
 * The HTML page around every web route. Runs the theme script before the app's own
 * JavaScript, so the first paint has the right colors.
 */
export default function Root({ children }: PropsWithChildren) {
    return (
        <html lang="en">
            <head>
                <meta charSet="utf-8" />
                <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
                <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
                {/* Expo's default root HTML includes this; a custom +html.tsx must add it
                    itself, or full-screen ScrollView layouts collapse. */}
                <ScrollViewStyleReset />
                {/* Must run before the app bundle — see THEME_INIT_SCRIPT's comment above. */}
                <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
            </head>
            <body>{children}</body>
        </html>
    );
}
