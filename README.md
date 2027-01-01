# Word Bank — app

**Turn the books you read into vocabulary you keep.**

The Word Bank mobile app: track what you read and save every new word with its definition, your own sentence, and your notes — all on your device, offline, no account.

_Part of the [Word Bank](https://github.com/wordbank-project/word-bank) project._

[![Download for Android (beta)](https://img.shields.io/badge/Download-Android%20(beta)-208AEF?logo=android&logoColor=white)](https://github.com/wordbank-project/word-bank-app/releases/latest)
[![Open the web app](https://img.shields.io/badge/Open-Web%20app-208AEF?logo=googlechrome&logoColor=white)](https://app.wordbankapp.com)

_[iOS](https://www.apple.com/app-store/) — coming soon · [F-Droid](https://f-droid.org/) — planned_

<p align="center">
  <img src="demo/demo.gif" width="300" alt="Searching for Dracula, saving the word precipice with a sentence, having AI explain a note about the book, rating the book 4.5 stars, and opening the library in dark mode">
</p>

## What it is

- **Track every book you read** — search millions of titles via Open Library (or add a custom book with a cover photo) and sort them into _Want to read_, _Currently reading_, or _Have read_.
- **A word bank per book** — each book keeps its own vocabulary, with a running word count.
- **Instant, precise definitions** — every meaning at once, with part of speech and IPA; search and pick the one that fits, colour-coded by part of speech.
- **Make words stick** — save each word with the sentence you found it in and your own notes; rate each book with stars and add a review and notes per book.
- **Translate on demand** — tap-to-reveal translation of a word into your own language; never called automatically.
- **All your words in one place** — the Words List gathers every word from every book; search, filter by part of speech, and sort A–Z, by book, or by recently added.
- **Keep the habit** — a streak strip counts consecutive days you've added a word and tracks today's progress toward your daily goal, computed entirely from your own saved words. It stays hidden until you have words, so day one shows no guilt UI.
- **Word of the day** — a face-down card on the Words List reveals one word each day, drawn from what the community saves most (with an offline fallback list). It resets at midnight, local time, and is never added to your word bank automatically.
- **Read in your language** — definitions come from Wiktionary data via [wiktapi.dev](https://github.com/wordbank-project/wiktapi.dev). The picker offers 58 languages; the hosted instance currently serves **English, Dutch, French, and Greek**, and self-hosting unlocks the rest (see below).
- **Private & offline** · **Dark mode** included.
- **Analyze a sentence with AI** — paste any sentence and get a plain-language explanation of what it means; only runs when you ask for it.
- **AI-generated suggestions** — placeholder book titles, words, and example sentences you can accept with one tap, so search and add fields never start blank.
- **Practice with flashcards, track your progress** — flip-to-reveal Memory cards over every saved word, self-rated "Still learning" / "Knew it", plus a Stats screen showing your knew-it rate and which words still need work. An optional daily reminder nudges you to practice.
- **Back up and restore your data** — export everything to a file and bring it back later or on another device, merging with what's already there or replacing it entirely.

## Tech

Expo SDK 55 (`expo ~55.0.24`) · React Native 0.83 · React 19 · TypeScript · Expo Router · NativeWind v5 (Tailwind v4) · AsyncStorage.

External services:

- **Definitions & IPA** — [wiktapi.dev](https://github.com/TheAlexLichter/wiktapi.dev), for every language including English. Defaults to our own instance at `dict.wordbankapp.com`; override with `EXPO_PUBLIC_DICT_API_URL`.
- **Book search & covers** — [Open Library](https://openlibrary.org).
- **As-you-type word suggestions** — most common words first, from [our own word lists](https://github.com/wordbank-project/word-bank-server/tree/main/word-lists) on word-bank-server (English, Dutch, French, Greek), and wiktapi's `/search` for other languages.
- **Translation** — the unofficial, keyless `translate.googleapis.com` endpoint, on tap only.
- **AI + community feed** — a [word-bank-server](https://github.com/wordbank-project/word-bank-server) instance, via `EXPO_PUBLIC_WORDS_FEED_API_URL`.

## Run it

> The app uses native modules (e.g. `react-native-keyboard-controller`), so it needs a **custom dev client** — it does **not** run in Expo Go.

```bash
npm install
npm run dev            # start Metro + open the dev client (both platforms)
# after adding a native package or changing app.config.js:
npm run android        # or: npm run ios   (rebuild + install the dev client)
npm run web            # browser, no dev client needed
npm run lint
```

Optional `.env.local` (gitignored) for pointing at your own backends:

```bash
EXPO_PUBLIC_DICT_API_URL=http://192.168.x.x:3000           # dictionary API (wiktapi.dev)
EXPO_PUBLIC_WORDS_FEED_API_URL=http://192.168.x.x:4000/v1  # word bank API — mind the /v1
```

These are inlined into the bundle at build time, not read live, so restart Metro with
`--clear` after editing (`npm run dev` already does). A release APK blocks cleartext HTTP,
so `http://` values only work in a dev/debug build; EAS preview and production builds read
`eas.json`'s `env` block instead.

Running your own wiktapi instance is also how you get the languages the hosted one doesn't
serve — see [`docs/dictionary-api.md`](docs/dictionary-api.md).

The full build matrix — dev client vs standalone APK, local Gradle builds, EAS cloud builds, OTA updates, and the per-profile app variants — lives in [`AGENTS.md`](./AGENTS.md).

## Project layout

```
src/
  app/            # expo-router routes (file = route); book.tsx is the book detail
    (tabs)/       # Search · Words · Read · Memory · More  (+ custom-book, about, support, analyze, stats)
  components/     # presentational + small stateful UI
    book/         # book rows, covers, search field
    word/         # word rows, flash card, definitions
    ai/           # AI answers
    controls/     # buttons, inputs, chips, switches
    star/         # star rating
    skeletons/    # pulsing loading placeholders
    bridges/      # mounted once in _layout.tsx (dialogs, notifications)
    ui/           # small display parts (icons, text helpers)
  hooks/          # reusable hooks (search, scroll, placeholder typewriter…)
  context/        # theme, language, and scroll providers
  storage/        # AsyncStorage data layer (read list, words, stats)
    settings/     # theme, language, reminders and other choices
    backup/       # export/import file format
  models/         # TypeScript types + constant data
  utils/          # pure helpers
    api/          # API clients (dictionary, translate, feed, analyze, suggestions)
    book/         # opening books, covers, ratings
    word/         # practice deck, streak, reminder, sharing
    dialogs/      # alerts and action sheets
    data/         # export, import and test data
```

More detail lives in [`docs/`](docs/): [dictionary API](docs/dictionary-api.md),
[community server](docs/community-server.md), [build & deploy](docs/build-and-deploy.md),
[notifications](docs/notifications.md), [export/import](docs/export-import.md),
[keyboard handling](docs/keyboard-handling.md), [cover images](docs/cover-images.md).

See [`AGENTS.md`](./AGENTS.md) for the full architecture, data model, and dev/build flow.

## Privacy

No account, no cloud, no tracking — your reading list, words, sentences, notes, and reviews are stored on your device and work offline. The three AI features below that send text you wrote only run when you tap their button.

The app talks to the network only for the features you use, and sends only what the feature needs:

| Feature | Service | What is sent |
|---|---|---|
| Book search & covers | openlibrary.org · covers.openlibrary.org | your search text, or the title and author of a suggested book |
| Definitions & IPA | dict.wordbankapp.com (wiktapi.dev) | the word you look up |
| As-you-type suggestions | your word-bank-server instance (English, Dutch, French, Greek) · wiktapi search | the typed prefix |
| Translate (tap-to-reveal) | translate.googleapis.com (unofficial, keyless) | the word + two language codes — only when you tap |
| Word of the day | your [word-bank-server](https://github.com/wordbank-project/word-bank-server) instance | nothing — it only reads the most-saved word list |
| Analyze a sentence (AI) | your word-bank-server instance | the sentence you type — only when you tap "Analyze" |
| Analyze book notes (AI) | your word-bank-server instance | your notes on that book + its title and author — only when you tap "Analyze notes" |
| Compare a review (AI) | your word-bank-server instance | your review of that book + its title and author — only when you tap "Compare with other readers" |
| AI suggestions (titles/words/example sentences) | your word-bank-server instance | nothing personal — just your dictionary language, to fetch placeholder suggestions |
| Community word feed | your word-bank-server instance | only if you agree: each word you save + its public dictionary data, added to the public word wall (the app asks once; change it under More) — never your sentences, notes, books, or identity |

The streak, daily goal, and practice stats are computed and stored entirely on-device — they involve no network call at all.

The community feed and AI features (word of the day, analysis, suggestions) all talk to the same word-bank-server instance, resolved via `EXPO_PUBLIC_WORDS_FEED_API_URL` at build time — without it configured, those features degrade gracefully (a "couldn't analyze" state, or built-in suggestions and word-of-the-day words) rather than break. There are no analytics, crash reporters, or ad SDKs in the app.

## Try it in your browser

The same codebase as the native app, running on the web — no install, no account:

**[app.wordbankapp.com](https://app.wordbankapp.com/)**

There's also a build of the `test` branch at
**[test.app.wordbankapp.com](https://test.app.wordbankapp.com/)**. Its **More** tab has a
**Seed test data** button that fills the app with example books and words, so you can explore a
populated library straight away rather than starting from an empty one. That button is web-only
and appears only on the test deploy.

Netlify serves the identical build at
[`test--word-bank-web.netlify.app`](https://test--word-bank-web.netlify.app/) as well — both
stay live, and neither redirects to the other.

## Contributing

Issues and pull requests are welcome. Run `npm run lint` before submitting, and use [Conventional Commits](https://www.conventionalcommits.org) (`feat:`, `fix:`, `docs:` …) for commit messages — see [`AGENTS.md`](./AGENTS.md) for the architecture and dev/build flow.

## Support

Word Bank is free, open source, and ad-free. If it's useful to you, you can support development via [Liberapay](https://liberapay.com/jensrot) or [Ko-fi](https://ko-fi.com/jensrot)

## License

[MIT](./LICENSE)
