#!/usr/bin/env bash
# Builds and runs the Maestro tests in .maestro/. Start an emulator or simulator first.
#
#   ./scripts/e2e.sh build <android|ios>
#       Release build of the preview app that talks to the local test server
#       (scripts/e2e-server.mjs). Goes to builds/e2e/. Never give this build to anyone.
#
#   ./scripts/e2e.sh run <android|ios> [flow.yml ...]
#       Installs that build and runs all flows, or only the given ones.
#
#   ./scripts/e2e.sh update <old.apk> <new.apk>
#       Saves data in the old build, installs the new one over it, and checks the data.
#       Both must come from `build android`.
#
# Every run clears the preview app's data on the device. Results and screenshots go to
# builds/e2e/results/.

set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
PACKAGE_ID="com.jensrot.wordbank.preview"
PORT=4010
OUT_DIR="builds/e2e"
APK="$OUT_DIR/app-e2e.apk"
IOS_APP="$OUT_DIR/WordBankE2E.app"

say() { printf '\n==> %s\n' "$*"; }
fail() { printf '\nE2E STOPPED: %s\n' "$*" >&2; exit 1; }
usage() { sed -n '2,17p' "$0"; exit 1; }

cd "$APP_DIR"

# ---- build ---------------------------------------------------------------------

# Puts the dev variant of a native folder back, like the build:apk:local scripts do.
restore_dev() {
  say "Restoring the dev variant of $1/..."
  APP_VARIANT=development npx expo prebuild --platform "$1" --clean --no-install
}

# Expo puts the API URLs in the JS bundle. Checks that this one has the test server in it
# and not the live feed.
check_bundle() {
  grep -aq "$2" "$1" || fail "the bundle doesn't use the test server ($2)."
  if grep -aq "words.wordbankapp.com" "$1"; then
    fail "the bundle contains the live words feed."
  fi
}

build() {
  local platform="$1" host
  case "$platform" in
    android) host="10.0.2.2" ;; # the Mac, seen from the emulator
    ios) host="localhost" ;;
    *) usage ;;
  esac
  # These win over .env.local.
  export EXPO_PUBLIC_DICT_API_URL="http://$host:$PORT"
  export EXPO_PUBLIC_WORDS_FEED_API_URL="http://$host:$PORT/v1"
  mkdir -p "$OUT_DIR"
  # Metro caches files with the API URL already in them, in the temp folder. With its own
  # folder, this build can't pick up another URL, nor leave the test URL for a real build.
  BUILD_TMP="$(mktemp -d)"
  export TMPDIR="$BUILD_TMP"
  trap "rm -rf '$BUILD_TMP'; restore_dev $platform" EXIT

  say "Building the $platform test app..."
  APP_VARIANT=preview npx expo prebuild --platform "$platform" --clean
  if [[ "$platform" == "android" ]]; then
    (cd android && APP_VARIANT=preview ./gradlew assembleRelease)
    cp android/app/build/outputs/apk/release/app-release.apk "$APK"
    unzip -p "$APK" assets/index.android.bundle > "$OUT_DIR/bundle.tmp"
    check_bundle "$OUT_DIR/bundle.tmp" "$host:$PORT"
    rm "$OUT_DIR/bundle.tmp"
    say "Done: $APK"
    return
  fi

  local workspace scheme
  workspace="$(ls -d ios/*.xcworkspace)"
  scheme="$(basename "$workspace" .xcworkspace)"
  APP_VARIANT=preview xcodebuild -workspace "$workspace" -scheme "$scheme" -configuration Release \
    -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' ARCHS=arm64 \
    -derivedDataPath ios/build -quiet build
  rm -rf "$IOS_APP"
  cp -R "ios/build/Build/Products/Release-iphonesimulator/$scheme.app" "$IOS_APP"
  check_bundle "$IOS_APP/main.jsbundle" "$host:$PORT"
  say "Done: $IOS_APP"
}

# ---- run -----------------------------------------------------------------------

start_server() {
  mkdir -p "$OUT_DIR"
  E2E_PORT="$PORT" node scripts/e2e-server.mjs > "$OUT_DIR/server.log" 2>&1 &
  SERVER_PID=$!
  trap 'kill "$SERVER_PID" 2>/dev/null || true' EXIT
  for _ in {1..20}; do
    kill -0 "$SERVER_PID" 2>/dev/null || fail "the test server didn't start, see $OUT_DIR/server.log."
    if curl -s "http://localhost:$PORT/health" | grep -q word-bank-e2e; then
      return
    fi
    sleep 0.25
  done
  fail "the test server doesn't answer on port $PORT."
}

# The emulator only: a phone can't reach 10.0.2.2, and these tests clear the app's data.
find_android() {
  DEVICE="$(adb devices | awk '/^emulator-.*device$/ { print $1; exit }')"
  [[ -n "$DEVICE" ]] || fail "no Android emulator is running."
}

find_ios() {
  DEVICE="$(xcrun simctl list devices booted | grep -oE '[0-9A-F]{8}(-[0-9A-F]{4}){3}-[0-9A-F]{12}' | head -1 || true)"
  [[ -n "$DEVICE" ]] || fail "no iOS simulator is running."
}

run_maestro() {
  local results="$OUT_DIR/results/$1"
  shift
  rm -rf "$results"
  mkdir -p "$results"
  maestro --device "$DEVICE" test --config .maestro/config.yaml --test-output-dir "$results" "$@"
}

run() {
  local platform="$1"
  shift
  local flows=(.maestro)
  if [[ $# -gt 0 ]]; then
    flows=("$@")
  fi
  case "$platform" in
    android)
      [[ -f "$APK" ]] || fail "no test app yet. Run: npm run build:e2e:android"
      find_android
      adb -s "$DEVICE" install -r "$APK"
      ;;
    ios)
      [[ -d "$IOS_APP" ]] || fail "no test app yet. Run: npm run build:e2e:ios"
      find_ios
      xcrun simctl install "$DEVICE" "$IOS_APP"
      ;;
    *) usage ;;
  esac
  start_server
  run_maestro "$platform" "${flows[@]}"
}

update() {
  local old="$1" new="$2"
  [[ -f "$old" ]] || fail "$old doesn't exist."
  [[ -f "$new" ]] || fail "$new doesn't exist."
  find_android
  start_server
  say "Saving data in the old build..."
  adb -s "$DEVICE" uninstall "$PACKAGE_ID" >/dev/null 2>&1 || true # fine if it isn't installed
  adb -s "$DEVICE" install "$old"
  run_maestro update-before .maestro/persistence.yml
  say "Installing the new build over it..."
  adb -s "$DEVICE" install -r "$new"
  run_maestro update-after .maestro/data-survives-update.yml
}

COMMAND="${1:-}"
[[ $# -gt 0 ]] && shift
case "$COMMAND" in
  build) [[ $# -eq 1 ]] || usage; build "$1" ;;
  run) [[ $# -ge 1 ]] || usage; run "$@" ;;
  update) [[ $# -eq 2 ]] || usage; update "$1" "$2" ;;
  *) usage ;;
esac
