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

// Registers the PWA service worker (dist/sw.js, see workbox-config.js). Waits for
// `load`, so it never competes with the app's own first load.
const SERVICE_WORKER_SCRIPT = `
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/sw.js').catch(function (error) {
      console.error(error);
    });
  });
}
`;

// True for `expo export`, false for `expo start --web`: a worker that caches the dev
// server's bundles would serve stale code.
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

/** The root HTML shell every web route is rendered into. */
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
                {/* PWA tags. The apple-* ones are for iOS Safari, which ignores most of
                    the manifest on "Add to Home Screen". */}
                <link rel="manifest" href="/manifest.json" />
                <meta name="theme-color" content="#208AEF" />
                <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
                <meta name="apple-mobile-web-app-capable" content="yes" />
                <meta name="mobile-web-app-capable" content="yes" />
                <meta name="apple-mobile-web-app-title" content="Word Bank" />
                {IS_PRODUCTION && <script dangerouslySetInnerHTML={{ __html: SERVICE_WORKER_SCRIPT }} />}
            </head>
            <body>{children}</body>
        </html>
    );
}
