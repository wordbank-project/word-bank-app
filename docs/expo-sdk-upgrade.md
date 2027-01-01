# Upgrade word-bank-app from Expo SDK 55 to 58

_Researched on December 19, 2026. Check the versions again before starting._

## Context

The app is on SDK 55 (React Native 0.83). The latest stable is **SDK 58** (React Native 0.88); SDK 59 is still in beta, so it is not the target. Expo advises upgrading one SDK at a time. There are no automated tests yet, so step 0 adds them first, on SDK 55. Each SDK step then ends with those tests, a short check by hand, and its own commit.

Good starting point: the repo is clean and pushed, `ios/` and `android/` are gitignored and generated, Node 26 and Xcode 27.3 meet the requirements, and AsyncStorage stays on 2.2.0 in every SDK up to 58, so saved books and words should carry over.

## Two main risks

1. **OTA updates can reach the wrong phones.** `runtimeVersion` uses `appVersion`, currently 1.1.0. An update built on the new SDK under that same version would be sent to existing 1.1.0 installs, whose native code doesn't match, and could crash them. So: **bump to 1.2.0 as the first commit**, and send no OTA from the upgrade branch until new builds exist. Urgent fixes for 1.1.0 users come from a branch off the `sdk-55-last` tag.
2. **NativeWind v5 is a pre-release**, with each version tied to an SDK. Pin exact versions:

| SDK | nativewind | react-native-css |
|---|---|---|
| 55, 56 | 5.0.0-preview.4 (now) | 3.0.7 (now) |
| 57 | 5.0.0-rc.1 | 3.1.0-rc.1 |
| 58 | 5.0.0-rc.2 | 4.0.0-rc.1 |

SDK 56 with the current pair is not an officially tested combination, so treat 56 as a short stop.

## Tests (step 0, on SDK 55, its own commits before the upgrade)

Two layers. They must pass on SDK 55 first, otherwise a failure later says nothing about the upgrade.

**A. Maestro flows in `.maestro/` (the main safety net).** They drive the real app, so they catch native, navigation, keyboard and storage breakage. The Maestro CLI is already installed. Run them on a release build (`com.jensrot.wordbank.preview`) on an Android emulator, and on an iOS simulator build.

| Flow | Covers |
|---|---|
| `add-word.yml` | Create a custom book, add a word, type and save a sentence, back ends on the Read List (router, `usePreventRemove`, keyboard) |
| `notes-review.yml` | Save book notes, a review and a star rating; reopen and check them |
| `persistence.yml` | Stop and restart the app: book, word and theme are still there |
| `navigation.yml` | Open every tab plus About, Support, Analyze and Stats, with a screenshot of each in light and dark |
| `memory.yml` | Play a round of flashcards to the summary (Reanimated, gestures) |
| `data-survives-update.yml` | Run only the checks after installing the new APK **over** the old one |

- Needs a few `testID`s: there are none today, and some placeholders type themselves out, so text can't identify those fields.
- Build the test app with `EXPO_PUBLIC_WORDS_FEED_API_URL` pointing at a local server. Otherwise every run posts test words to the live community feed.

**B. Jest unit tests in `__tests__/` (fast, no device).** `npx expo install jest-expo jest @types/jest --dev`, preset `jest-expo`, scripts `test` and `test:e2e`.
- `storage/read-list-storage.ts`: `upsertReadListBook` keeps `addedAt`, and `getReadList` migrates old data.
- `storage/export-format.ts` and `export-import.ts`: export then import gives the same data; merge and broken files.
- `utils/api/*`: with a mocked `fetch`, a timeout, a 429 and bad JSON give the documented fallback.
- `utils/export-import-flow.ts`: the share sheet opens only after the file is written (guards the SDK 58 change).
- Pure helpers: `sanitizeYearInput`, `build-deck`, `streak`, `part-of-speech`.

SDK 58 needs Jest 30: update `jest` and `@types/jest` together with `jest-expo`. No component or snapshot tests: they mock the native side, and the testing library changes major version along the way.

**Still by hand:** colors and styling (compare the screenshots), camera, the share sheet, notifications, iOS headers, and the web build.

**Running them** (added December 20, 2026):

```bash
npm test                          # Jest
npm run build:e2e:android         # release test app → builds/e2e/app-e2e.apk (~4 min)
npm run test:e2e                  # all flows on a running Android emulator (~8 min)
./scripts/e2e.sh run android .maestro/memory.yml   # one flow
npm run test:e2e:update -- builds/e2e/sdk-55.apk builds/e2e/app-e2e.apk
npm run build:e2e:ios && npm run test:e2e:ios       # on a booted simulator
```

- `scripts/e2e-server.mjs` fakes the dictionary and `word-bank-server` on port 4010, and `scripts/e2e.sh` starts it for each run. The test build points both API URLs at it and fails if the live feed ends up in its bundle. It is a preview build: never give it to anyone.
- Each run clears the preview app's data and replaces `builds/e2e/results/<platform>/`, screenshots included. Copy the SDK 55 screenshots and `app-e2e.apk` (as `sdk-55.apk`) somewhere safe first: they are the baseline for every later SDK.
- Status on SDK 55: Jest, all flows on Android and iOS, and the update check pass.
- iOS on Xcode 27.3 needed two changes (December 20, 2026). Some pods target iOS versions Xcode 27 refuses (SDWebImage asks for 9.0), so `plugins/with-pods-deployment-target.js` raises every pod to the app's own target. And expo-router uses an iOS 16 API without a version check, so the app now needs **iOS 16** (`IOS_DEPLOYMENT_TARGET` in `app.config.js`), up from 15.1. At each SDK step, check whether the plugin is still needed.

## Optional: try the iOS app in iDroid

_Checked on December 20, 2026 (iDroid 0.11.0)._

[iDroid](https://github.com/tiann/iDroid) runs the real iOS 27.2 inside an app on an Android phone, and installs unsigned `.ipa` files. So the build meant for real iPhones can be tried without an iPhone or an Apple Developer account. It is an extra: the iOS simulator with Maestro stays the main iOS test.

| | iOS simulator + Maestro | iDroid |
|---|---|---|
| Automatic tests | Yes | No support found |
| Runs the build for real iPhones | No | Yes |
| Reliable | Yes | Not yet: first published in December 2026, many open bugs |

**Phone:** arm64, Android 11+, a supported GPU, 50 GB free, 8 GB RAM recommended. iDroid checks this during setup. Use a spare phone, and don't sign in with a personal Apple ID.

**1. Test in the simulator first** (`npm run ios`). A failure in iDroid only means something if the app works there.

**2. Build an unsigned release `.ipa`** (not tried yet):
```bash
APP_VARIANT=preview npx expo prebuild --platform ios --clean
ls -d ios/*.xcworkspace               # shows the <name> to use below

EXPO_PUBLIC_DICT_API_URL=https://dict.wordbankapp.com \
EXPO_PUBLIC_WORDS_FEED_API_URL=http://localhost:4000/v1 \
xcodebuild -workspace ios/<name>.xcworkspace -scheme <name> \
  -configuration Release -sdk iphoneos -derivedDataPath ios/build CODE_SIGNING_ALLOWED=NO

mkdir -p builds/ios/Payload
cp -R ios/build/Build/Products/Release-iphoneos/*.app builds/ios/Payload/
(cd builds/ios && zip -qry word-bank-preview.ipa Payload && rm -rf Payload)

APP_VARIANT=development npx expo prebuild --platform ios --clean   # restore the dev project
```
A release build has the JavaScript inside, so it needs no Metro. The feed URL points at localhost on purpose: otherwise test words reach the live community feed. `ios/` and `builds/` are gitignored.

**3. Install it:** set up iDroid from its GitHub releases, share the `.ipa` to it and choose "Install in iOS".

**4. Check by hand** with the checklist below. Repeat anything that fails in the simulator before treating it as an app bug: an [Expo app that crashed at launch](https://github.com/tiann/iDroid/issues/461) turned out to be a bug in iDroid, reported as fixed in v0.6.

**Limits**
- The camera, notifications, speed and store signing still need a real iPhone or TestFlight.
- The Docker version for Mac needs about 40 GB of free space.
- Apple licenses iOS for its own devices; iDroid leaves complying with that to the user.

## Steps

**0. Prepare**
- Add the tests above and get them passing on SDK 55.
- Tag the last SDK 55 commit (`git tag sdk-55-last`), as the base for urgent 1.1.0 fixes.
- Branch `chore/expo-sdk-58` from `main`. Bump the version to 1.2.0.
- Pin `nativewind` and `react-native-css` to exact versions. `^5.0.0-preview.4` also allows rc.2, which is made for SDK 58.
- In the current app, use More → Export Data to make a backup, and take screenshots of the main screens in light and dark mode to compare against.
- Update SDK 55 to its latest patches first: `npx expo install --fix` (expo-doctor lists 16 outdated packages). Check and commit.

**For every SDK (56, 57, 58)**
```bash
npx expo install expo@^56.0.0 --fix   # then ^57.0.0, ^58.0.0
npx expo-doctor@latest
npx tsc --noEmit && npm run lint
rm -rf ios android                    # generated; clears the old SDK's native code
npm run ios                           # new dev client; keeps running, stop with Ctrl+C
npm run android                       # same for Android
npm run export:web
npm test                              # Jest
npm run test:e2e                      # Maestro, on a release build
```
Set `eslint-config-expo` to the matching SDK version, run the checklist below, commit.

**1. SDK 56**
- `npx expo-codemod sdk-56-expo-router-react-navigation-replace src`. Affects `_layout.tsx`, `book.tsx`, `custom-book.tsx` and `SearchBar.tsx`. Then remove the three `@react-navigation/*` packages.
- Add `@expo/vector-icons` to `package.json`: 4 files import it, but it currently only comes along with `expo`.
- TypeScript goes to 6.0. `fetch` becomes Expo's own version: test aborting and timeouts in `src/utils/api/`.

**2. SDK 57**
- NativeWind rc.1 pair. Compare styling with the screenshots, especially dark mode (`global.css`).
- Node 20 is no longer supported: set 22 in `netlify.toml` and `.github/workflows/preview.yml`.

**3. SDK 58**
- NativeWind rc.2 pair. Its release notes list changed behavior for gradients, shadows, `leading-*`, transforms and `px-*`/`py-*` on Android inputs.
- `src/utils/data/export-import-flow.ts:75`: `file.write(json)` becomes async. Add `await`, otherwise the share sheet can open before the backup is written.
- `book.tsx:274`: `usePreventRemove` is imported from `expo-router`, and callbacks that replace the blocked action need changes. Ours does (it goes to the Read List).
- `_layout.tsx`: `<Head>` no longer ends up in the static HTML; move the page title to `generateMetadata()`.
- Headers are transparent by default on iOS 26+. Check the tab header and the book screen.
- Release builds now shrink code with R8: test a real release APK, not only the dev client.

**4. Finish**
- Update the SDK version in `AGENTS.md` (including the versioned docs link), `README.md` and `docs/build-and-deploy.md`. Review the AGENTS.md warning about `px-*`/`py-*`, which rc.2 may have made outdated.
- Read the migration guides in full when reaching each step: https://docs.expo.dev/router/migrate/sdk-55-to-56/ and https://docs.expo.dev/router/migrate/sdk-57-to-58/

## Checklist per SDK (iOS, Android, web)

1. Search a book, open it, add a word, edit its sentence, save; the keyboard never covers the input, and the glow shows.
2. Back after adding a word goes to the Read List (button, swipe, Android back).
3. Switch theme, restart; icons, tab bar and header have the right colors. On web also after a reload.
4. Export and import a backup. Pick a cover by camera and library.
5. Memory round with card flips; daily reminder fires and opens the Memory tab.
6. Analyze a sentence, word suggestions, translate.

## Release, in stages

1. Merge to `test`, check https://test.app.wordbankapp.com/.
2. `npm run build:apk:local:preview`, then install it **over** the existing preview app on a phone (`adb install -r`): books and words must still be there.
3. `npm run build:apk` for testers. Use it for a few days.
4. Merge to `main`, then `./scripts/release_android.sh release v1.2.0-beta.1`.

**Way back:** every SDK is its own commit, and `main` stays on SDK 55 until stage 4. If NativeWind blocks SDK 58, stop at 57 and release that.

## Known unknowns

- Building SDK 55/56 with Xcode 27 may give iOS problems: iOS 27 support arrives in 57 (opt-in) and 58. If iOS fails on 56, check Android and web there and continue to 57. SDK 55 needed the two fixes in "Running them" above.
- The Mac has 23 GB free. Native builds need a lot of space, so clear some first.

## Versions per SDK

| | 55 (now) | 56 | 57 | 58 | 59 beta |
|---|---|---|---|---|---|
| Released | | May 21, 2026 | June 30, 2026 | Oct 15, 2026 | stable planned for early January |
| React Native | 0.83 | 0.85 | 0.86 | 0.88 | 0.89 |
| React | 19.2.0 | 19.2.3 | 19.2.3 | 19.3.0 | |
| Minimum Node | | 20.19 | 22.13 | 22.13 | |
| Minimum Xcode | | 26.4 | 26.4 | 26.4 | |
| Reanimated | 4.2.1 | 4.3.1 | 4.5.1 | 4.7.1 | 4.8 |
| Worklets | 0.7.4 | 0.8.3 | 0.10.1 | 0.13.3 | 0.14 |
| Keyboard controller | 1.20.7 | 1.21.6 | 1.21.9 | 1.22.7 | |
| Gesture handler | 2.30 | 2.31 | 2.32 | 3.3 | 3.5 |
| Screens | 4.23 | 4.26 | 4.26 | 4.31 | |
| Date/time picker | 8.6.0 | 9.1.0 | 9.1.0 | 9.2.1 | |
| AsyncStorage | 2.2.0 | 2.2.0 | 2.2.0 | 2.2.0 | |

`npx expo install --fix` picks these versions. Don't install `latest` by hand: for AsyncStorage that is 3.x, which no SDK up to 58 uses.

## Other changes to know about

- **56:** Hermes v1 is the default engine. With Reanimated it can use much more memory; fixed in `expo@57.0.9`, another reason not to release on 56.
- **57:** `expo prebuild` clears `ios/` and `android/` by default. `expo@57.0.23` adds opt-in iOS 27 scene support (`ios.enableSceneSupport`).
- **58:** notifications show while the app is open unless the handler says otherwise; check the daily reminder. Importing from `react-native/Libraries/*` is a type error (the app doesn't do this). `useNavigation` throws outside a navigator.
- **59, for later:** `expo-file-system/legacy` is deprecated, `StyleSheet.absoluteFillObject` is gone on web (the app uses neither), and Android targets SDK 37.

## Sources

- Upgrade steps: https://docs.expo.dev/workflow/upgrading-expo-sdk-walkthrough/
- Release notes: https://expo.dev/changelog/sdk-56, https://expo.dev/changelog/sdk-57, https://expo.dev/changelog/sdk-58, https://expo.dev/changelog/sdk-59-beta
- Router migration: https://docs.expo.dev/router/migrate/sdk-55-to-56/, https://docs.expo.dev/router/migrate/sdk-57-to-58/
- Runtime versions and OTA: https://docs.expo.dev/eas-update/runtime-versions/
- NativeWind releases: https://github.com/nativewind/nativewind/releases, https://github.com/nativewind/react-native-css/releases
- Testing: https://docs.expo.dev/develop/unit-testing/, https://docs.expo.dev/eas/workflows/examples/e2e-tests/
- iDroid: https://github.com/tiann/iDroid, https://github.com/tiann/iDroid/blob/main/KNOWN-ISSUES.md
