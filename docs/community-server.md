# Community word feed + AI endpoints (word-bank-server)

The app's **outbound** data. A small Express + SQLite service (`word-bank-server`, a sibling
repo) collects words people save, so the marketing site can show a live "word wall". It also
fronts the AI features — sentence analysis and word/book-title placeholder suggestions
(`GET /v1/suggestions`, integrated) — so the LLM API key stays server-side instead of shipping
in the app bundle. Unlike `/analyze`, `/v1/suggestions` is **not** rate-limited or cached
server-side — every call is a live, parallel pair of LLM completions — which is why the app
caches successful results in memory per `lang` (see `suggestions-api.ts` in [AGENTS.md](../AGENTS.md)'s Utils section).

- **Touch points:** [`words-feed-api.ts`](../src/utils/api/words-feed-api.ts) `postWordToFeed()`
  contributes a word on add; [`analyze-api.ts`](../src/utils/api/analyze-api.ts) `analyzeSentence()`
  powers the Analyze screen and `analyzeBookNotes()` the book screen's "Analyze notes" button; [`suggestions-api.ts`](../src/utils/api/suggestions-api.ts)
  `fetchSuggestions()` powers the AI-generated word/book/sentence placeholder on `book.tsx`
  (words), `SearchBar.tsx`/`custom-book.tsx` (book titles, author/year), and `analyze.tsx`
  (example sentences). All resolve the host through [`feed-api-base.ts`](../src/utils/api/feed-api-base.ts).
- **Privacy — the feed:** only the bare word and its **public** dictionary values (definition,
  part of speech, phonetic) are ever sent — never your sentence, notes, book, language, or any
  identity.
- **Privacy — `POST /analyze/sentences` is the deliberate exception.** A sentence you type *is* your own
  text, and analyzing it means sending it to the server and on to an LLM (Groq). It only ever
  happens when you submit a sentence on the Analyze screen, which says so on screen. The server
  is deliberately simple: no cache, no TTL — every request calls the model live and the
  response is just `{ meaning: string | null }`, nothing else (no tone, no figurative-device
  detection, no word list — those were considered and dropped; see `SentenceAnalysis` in
  `src/models/sentence-analysis.ts`). The server never logs or stores the sentence itself.
  Nothing identifying is sent either way. See the privacy stance in `word-bank-server/AGENTS.md`.
  The local history of your analyses stays on the device (`sentence_analyses`) and is wiped by
  More → "Delete all data".
- **Privacy — `POST /analyze/book-notes` is the second exception.** Tapping "Analyze notes" on a
  book sends that book's notes (up to 2000 chars) plus its title and author, so the model can
  explain them and point out mistakes without spoiling later chapters. It only happens on that
  tap, after a one-time heads-up dialog saying exactly what is sent. The server caches the reply
  in memory per `(language, title, author, notes)` and never stores it on disk. The result is
  saved on the device with the book (`bookNotesAnalysis` on the read-list entry), included in
  backups, and wiped by More → "Delete all data".
- **Privacy — `POST /analyze/book-review` is the third exception.** Tapping "Compare with other
  readers" sends that book's review (up to 2000 chars) plus its title and author, not the star
  rating. The rest works as for book notes: its own heads-up, an in-memory cache on the server, and
  the result saved on the device (`bookReviewAnalysis`). The comparison comes from what the AI
  model learned, not from a lookup of real reviews.
- **Only after a yes:** the feed gets a saved word only if the user agreed. [`share-word.ts`](../src/utils/word/share-word.ts)
  asks once, at the first saved word, and remembers the answer (`share_saved_words`). A switch under More → "Your data"
  changes it. Words shared before stay on the word wall.
- **Offline-safe:** the server is set at build time with `EXPO_PUBLIC_WORDS_FEED_API_URL`, its URL
  including `/v1`. Unset, it falls back to a local dev server: `http://localhost:4000/v1` on the
  iOS simulator and web, `http://10.0.2.2:4000/v1` on the Android emulator. A physical device
  always needs the variable (`http://<your-LAN-IP>:4000/v1`). Every call is fire-and-forget / `[]`-or-`null`-on-failure, so a missing or
  unreachable server never affects the UI — the Analyze screen shows a "couldn't analyze" state.
  The AI endpoints additionally need `GROQ_API_KEY` **on the server**; without it `/analyze`
  returns `null` and `/v1/suggestions` returns `{ words: [], books: [] }` (200, not an error), and
  the app degrades to its static fallback lists either way.
- **Deploy:** the server ships its own `Dockerfile`/`docker-compose.yml` and can share the
  Oracle VM that runs the dictionary API — see `word-bank-server/README.md` and the step-by-step
  in [api.md](../api.md).

