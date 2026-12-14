// Workbox config for the PWA service worker. `npm run export:web` runs it after
// `expo export` and writes dist/sw.js (registered in src/app/+html.tsx).
//
// Precached: the app shell, so the app opens offline. Cached on use: see runtimeCaching.
// Everything else (book search, AI, words feed, translation) stays network-only,
// because a stale answer there would be wrong.

const DICT_API_BASE_URL = process.env.EXPO_PUBLIC_DICT_API_URL ?? 'https://dict.wordbankapp.com';

/**
 * Escapes a string so it matches literally inside a RegExp.
 *
 * @param {string} text - The text to escape.
 * @returns {string} `text` with every RegExp special character escaped.
 */
function escapeRegExp(text) {
    return text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

const DAY_IN_SECONDS = 24 * 60 * 60;

module.exports = {
    globDirectory: 'dist',
    globPatterns: ['**/*.{html,js,css,png,ico,json}'],
    // `(tabs)/*.html` duplicate the top-level route pages, and the sitemap is
    // Expo's dev-only route index.
    globIgnores: ['(tabs)/**', '_sitemap.html', 'sw.js', 'workbox-*.js'],
    // The single JS bundle is ~2.6 MB, over Workbox's 2 MB default.
    maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
    swDest: 'dist/sw.js',
    // Every route page is static; its params (e.g. /book?key=…) are read
    // client-side, so /book?key=… is served the precached /book.html.
    ignoreURLParametersMatching: [/.*/],
    // Each deploy's worker takes over on the next load.
    skipWaiting: true,
    clientsClaim: true,
    cleanupOutdatedCaches: true,
    runtimeCaching: [
        {
            // Not precached: the export ships every @expo/vector-icons font (~3.9 MB),
            // but the app loads only a few.
            urlPattern: /\/assets\/.*\.ttf$/,
            handler: 'CacheFirst',
            options: {
                cacheName: 'icon-fonts',
                expiration: { maxEntries: 30 },
            },
        },
        {
            // Words looked up before can be looked up again offline.
            urlPattern: new RegExp(`^${escapeRegExp(DICT_API_BASE_URL)}/v1/[^/]+/word/[^/]+/definitions`),
            handler: 'NetworkFirst',
            options: {
                cacheName: 'dictionary-definitions',
                networkTimeoutSeconds: 8,
                expiration: { maxEntries: 500, maxAgeSeconds: 30 * DAY_IN_SECONDS },
                cacheableResponse: { statuses: [200] },
            },
        },
        {
            urlPattern: /^https:\/\/covers\.openlibrary\.org\//,
            handler: 'CacheFirst',
            options: {
                cacheName: 'book-covers',
                // Covers load as cross-origin <img>s, so responses are opaque
                // (status 0). Chrome counts each opaque response as ~7 MB of
                // quota, hence the low cap and purging under quota pressure.
                expiration: { maxEntries: 100, maxAgeSeconds: 90 * DAY_IN_SECONDS, purgeOnQuotaError: true },
                cacheableResponse: { statuses: [0, 200] },
            },
        },
    ],
};
