import { Platform } from 'react-native';

/**
 * Base URL of `word-bank-server`, including `/v1`. Callers append only their own path.
 *
 * @remarks
 * Set EXPO_PUBLIC_WORDS_FEED_API_URL to override it; a physical device always needs
 * that. The default is a local dev server, which the Android emulator reaches through
 * 10.0.2.2. See docs/community-server.md.
 */
const DEFAULT_LOCAL_URL = Platform.select({
    android: 'http://10.0.2.2:4000/v1',
    default: 'http://localhost:4000/v1',
});

export const FEED_API_BASE_URL = process.env.EXPO_PUBLIC_WORDS_FEED_API_URL ?? DEFAULT_LOCAL_URL;

/** Abort window for the small JSON endpoints (feed). */
export const FEED_REQUEST_TIMEOUT_MS = 5000;
