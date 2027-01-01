#!/usr/bin/env bash
# Releases the Android app. Two commands:
#
#   ./scripts/release_android.sh update "<message>"
#       Over-the-air (OTA) update: sends the current JS to everyone on the SAME app
#       version as package.json (production channel). No new APK, no reinstall.
#       Only for JS/UI changes; native changes need a new release.
#
#   ./scripts/release_android.sh release <tag>          e.g. v1.1.0-beta.1
#       New APK: bumps package.json to the tag's version (commits + pushes that),
#       builds the production APK on EAS, downloads it, checks it, and creates a
#       DRAFT GitHub release. You read the notes, test the APK on a phone, and press
#       Publish on GitHub yourself. A "-" in the tag makes it a pre-release.
#
# Both first check: on main, clean and pushed; logged in to EAS; lint + types pass;
# and the production server has the routes this app calls (deploy the server first
# with word-bank-server/scripts/deploy_production_server.sh).
#
# Web needs no script: Netlify deploys on push (npm run deploy:web:all).

set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
REPO_SLUG="wordbank-project/word-bank-app"
PACKAGE_ID="com.jensrot.wordbank"
PUBLIC_API="${PUBLIC_API:-https://words.wordbankapp.com/v1}"
DICT_URL="https://dict.wordbankapp.com"
FEED_URL="https://words.wordbankapp.com/v1"
EAS=(npx --yes eas-cli@latest)

say() { printf '\n==> %s\n' "$*"; }
fail() { printf '\nRELEASE STOPPED: %s\n' "$*" >&2; exit 1; }

usage() { sed -n '2,19p' "$0"; exit 1; }

COMMAND="${1:-}"
ARG="${2:-}"
[[ "$COMMAND" == "update" || "$COMMAND" == "release" ]] || usage
[[ -n "$ARG" ]] || usage

cd "$APP_DIR"

# ---- shared checks -------------------------------------------------------------
say "Checking that main is committed and pushed..."
[[ "$(git rev-parse --abbrev-ref HEAD)" == "main" ]] || fail "you're not on main."
if [[ -n "$(git status --porcelain)" ]]; then
  git status --short
  fail "there are uncommitted changes; EAS would ship them."
fi
git fetch --quiet origin main
[[ "$(git rev-parse HEAD)" == "$(git rev-parse origin/main)" ]] || fail "HEAD is not origin/main. Push or pull first."

say "Checking the EAS login..."
"${EAS[@]}" whoami >/dev/null || fail "not logged in to EAS. Run: npx eas-cli@latest login"

say "Lint and type check..."
npm run --silent lint
npx tsc --noEmit

say "Checking that the production server is ready for this app..."
# An empty body is rejected with 400 before any AI call: the route exists. 404 = old server.
for route in /analyze/sentences /analyze/book-notes /analyze/book-review; do
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 -X POST -H 'Content-Type: application/json' -d '{}' "$PUBLIC_API$route" || echo 000)"
  [[ "$code" == "400" ]] || fail "POST $PUBLIC_API$route gave $code (expected 400). Deploy the server first: word-bank-server/scripts/deploy_production_server.sh"
done

answer="$(curl -s --max-time 20 "$PUBLIC_API/words/suggest?lang=en&q=flo" || true)"
[[ "$answer" == '{"words":["'* ]] || fail "GET $PUBLIC_API/words/suggest gave no words. Deploy the server first: word-bank-server/scripts/deploy_production_server.sh"

VERSION_NOW="$(node -p "require('./package.json').version")"

# ---- update ----------------------------------------------------------------------
if [[ "$COMMAND" == "update" ]]; then
  say "Sending an OTA update to everyone on version $VERSION_NOW..."
  # The inline URLs win over .env.local, which is for development.
  APP_VARIANT=production \
  EXPO_PUBLIC_DICT_API_URL="$DICT_URL" \
  EXPO_PUBLIC_WORDS_FEED_API_URL="$FEED_URL" \
    "${EAS[@]}" update --branch production --platform android --environment production \
      --clear-cache --non-interactive --message "$ARG"
  say "Done. Phones on $VERSION_NOW get it after opening the app twice."
  exit 0
fi

# ---- release ---------------------------------------------------------------------
TAG="$ARG"
[[ "$TAG" =~ ^v([0-9]+\.[0-9]+\.[0-9]+)(-[0-9A-Za-z.-]+)?$ ]] || fail "tag must look like v1.1.0 or v1.1.0-beta.1 (got '$TAG')."
VERSION="${BASH_REMATCH[1]}"
# Built as a list that's never empty: macOS ships bash 3.2, where an empty array is
# an "unbound variable" under set -u.
GH_ARGS=(--draft --generate-notes)
TITLE="$TAG: Android"
if [[ -n "${BASH_REMATCH[2]}" ]]; then
  GH_ARGS+=(--prerelease)
  TITLE="$TITLE beta"
fi

command -v gh >/dev/null || fail "the GitHub CLI (gh) is not installed."
if gh release view "$TAG" -R "$REPO_SLUG" >/dev/null 2>&1; then
  fail "release $TAG already exists on GitHub."
fi

SDK="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
TOOLS="$(ls -d "$SDK"/build-tools/* 2>/dev/null | sort -V | tail -1)"
[[ -x "$TOOLS/aapt2" && -x "$TOOLS/apksigner" ]] || fail "Android build-tools (aapt2, apksigner) not found under $SDK/build-tools."

if [[ "$VERSION_NOW" != "$VERSION" ]]; then
  say "Bumping package.json $VERSION_NOW -> $VERSION (commit + push on main)..."
  npm version "$VERSION" --no-git-tag-version >/dev/null
  git add package.json package-lock.json
  git commit --quiet -m "chore(release): bump version to $VERSION"
  git push --quiet origin main
fi
COMMIT="$(git rev-parse HEAD)"

say "Building the production APK on EAS (about 25-30 minutes)..."
BUILD_JSON="$("${EAS[@]}" build --platform android --profile production --non-interactive --wait --json)"
APK_URL="$(printf '%s' "$BUILD_JSON" | node -e '
  let s = ""; process.stdin.on("data", d => s += d).on("end", () => {
    const b = [].concat(JSON.parse(s))[0] || {};
    const a = b.artifacts || {};
    process.stdout.write(a.buildUrl || a.applicationArchiveUrl || "");
  });')"
[[ -n "$APK_URL" ]] || fail "couldn't find the APK link in EAS's answer."

OUT="$APP_DIR/builds/release"
mkdir -p "$OUT"
APK="$OUT/word-bank-$TAG.apk"
say "Downloading the APK..."
curl -fsSL -o "$APK" "$APK_URL"

say "Checking the APK..."
BADGING="$("$TOOLS/aapt2" dump badging "$APK")"
PKG="$(printf '%s\n' "$BADGING" | sed -n "s/^package: name='\([^']*\)'.*/\1/p")"
VNAME="$(printf '%s\n' "$BADGING" | sed -n "s/^package:.* versionName='\([^']*\)'.*/\1/p")"
[[ "$PKG" == "$PACKAGE_ID" ]] || fail "package is '$PKG', expected $PACKAGE_ID (a preview build?). APK: $APK"
[[ "$VNAME" == "$VERSION" ]] || fail "versionName is '$VNAME', expected $VERSION. APK: $APK"
echo "    package $PKG, version $VNAME"

cert_of() { "$TOOLS/apksigner" verify --print-certs "$1" | sed -n 's/.*SHA-256 digest: //p' | head -1; }
NEW_CERT="$(cert_of "$APK")"
[[ -n "$NEW_CERT" ]] || fail "the APK isn't signed. APK: $APK"
PREV_TAG="$(gh release list -R "$REPO_SLUG" --json tagName,isDraft --jq '[.[] | select(.isDraft | not)][0].tagName // ""')"
if [[ -n "$PREV_TAG" ]]; then
  PREV_DIR="$OUT/previous-$PREV_TAG"
  gh release download "$PREV_TAG" -R "$REPO_SLUG" -p '*.apk' -D "$PREV_DIR" --clobber
  PREV_CERT="$(cert_of "$(ls "$PREV_DIR"/*.apk | head -1)")"
  [[ "$NEW_CERT" == "$PREV_CERT" ]] || fail "signed with a DIFFERENT key than $PREV_TAG: users couldn't update. APK: $APK"
  echo "    same signing key as $PREV_TAG"
else
  echo "    no earlier release to compare the signing key with (first release)"
fi

# The JS bundle is Hermes bytecode: search the raw bytes (macOS `strings` finds nothing).
BUNDLE="$OUT/.bundle-$TAG.hbc"
unzip -p "$APK" assets/index.android.bundle > "$BUNDLE"
for host in dict.wordbankapp.com words.wordbankapp.com; do
  LC_ALL=C grep -aq "$host" "$BUNDLE" || { rm -f "$BUNDLE"; fail "the app doesn't contain $host. APK: $APK"; }
done
if LC_ALL=C grep -aqE 'localhost:4000|10\.0\.2\.2|example\.com' "$BUNDLE"; then
  rm -f "$BUNDLE"
  fail "the app contains a development or placeholder address. APK: $APK"
fi
rm -f "$BUNDLE"
echo "    talks to dict.wordbankapp.com and words.wordbankapp.com"

say "Creating a DRAFT GitHub release $TAG..."
RELEASE_URL="$(gh release create "$TAG" "$APK" -R "$REPO_SLUG" --title "$TITLE" --target "$COMMIT" "${GH_ARGS[@]}")"

say "Done. Nothing is public yet."
echo "    1. Install and try it on a phone that has the previous version:  adb install -r \"$APK\""
echo "    2. Review the notes and press Publish:  $RELEASE_URL"
