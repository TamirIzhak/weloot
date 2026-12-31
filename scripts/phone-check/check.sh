#!/usr/bin/env bash
# Opens the app on the connected (virtual) phone, goes to sign-in and presses Facebook (phone-check.yml).
set -euo pipefail
apk=$1 shots=$2 app=com.weloot.app.dev
mkdir -p "$shots"
shot() { adb exec-out screencap -p > "$shots/$1.png"; echo "SHOT $1 $(convert "$shots/$1.png" -resize 360x -quality 50 jpg:- | base64 -w0)"; }
command -v convert >/dev/null || { sudo apt-get update -qq && sudo apt-get install -y -qq imagemagick >/dev/null; }
crashed() { adb logcat -d -b crash | grep -A25 "$app" && { echo "::error::The app crashed"; exit 1; } || true; }

adb install -r "$apk"
adb logcat -c
adb shell monkey -p "$app" -c android.intent.category.LAUNCHER 1 >/dev/null
sleep 40
shot 1-home
crashed
adb shell am start -W -a android.intent.action.VIEW -d weloot://sign-in "$app" >/dev/null
sleep 12
shot 2-sign-in
crashed
adb shell uiautomator dump /sdcard/ui.xml >/dev/null
bounds=$(adb shell cat /sdcard/ui.xml | grep -oE '<node[^>]*Facebook[^>]*>' | grep -oE '\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]' | tail -1)
[ -n "$bounds" ] || { echo '::error::No Facebook button'; exit 1; }
read -r x1 y1 x2 y2 <<< "$(tr -c '0-9\n' ' ' <<< "$bounds")"
adb shell input tap $(((x1 + x2) / 2)) $(((y1 + y2) / 2))
sleep 15
shot 3-facebook
crashed
adb shell dumpsys activity activities | grep -E 'ResumedActivity' || true
adb logcat -d -s ReactNativeJS:* | tail -20
adb shell dumpsys activity activities | grep -qE 'com.facebook.(FacebookActivity|CustomTabMainActivity)|CustomTab' ||
  { echo "::error::Facebook's own sign-in didn't open"; exit 1; }
