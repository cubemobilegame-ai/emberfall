#!/bin/bash
# Uruchamia zbudowany APK na wirtualnym telefonie (emulator Androida w GitHub Actions),
# robi zrzuty ekranu i zapisuje dziennik błędów. Wyniki trafiają do folderu wynik/test.
set -euo pipefail
AAPT=$(ls -d "$ANDROID_HOME"/build-tools/* 2>/dev/null | sort -V | tail -1)/aapt2
APK=${APK:-build/app/outputs/flutter-apk/app-release.apk}
OUT=${OUT:-wynik/test}
mkdir -p "$OUT"
PKG=$("$AAPT" dump packagename "$APK" 2>/dev/null | tr -d "\r")
PKG=${PKG:-com.cubemobilegames.emberfall}
echo "Pakiet: $PKG"

echo "== Instalacja APK =="
if ! adb install -r "$APK" 2>&1 | tee "$OUT/instalacja.txt"; then
  echo "::error::Nie udało się zainstalować APK"
  exit 1
fi

echo "== Uruchamiam aplikację =="
adb logcat -c
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1
sleep 6
adb exec-out screencap -p > "$OUT/ekran-po-6s.png"
sleep 14
adb exec-out screencap -p > "$OUT/ekran-po-20s.png"
adb logcat -d > "$OUT/dziennik-pelny.txt"

PID=$(adb shell pidof "$PKG" | tr -d '\r') || PID=""
if grep -q "FATAL EXCEPTION" "$OUT/dziennik-pelny.txt"; then
  echo "::error::APLIKACJA SIĘ WYWRACA. Powód poniżej (wyślij ten fragment):"
  grep -A 40 "FATAL EXCEPTION" "$OUT/dziennik-pelny.txt" | head -60 | tee "$OUT/BLAD.txt"
  echo "::error title=BLAD::$(cut -c1-220 "$OUT/BLAD.txt" | tr -d '\r' | sed ':a;N;$!ba;s/%/%25/g;s/\n/%0A/g')"
  exit 1
elif [ -z "$PID" ]; then
  echo "::error::Aplikacja nie działa po 20 s, ale nie ma typowego błędu. Ostatnie wpisy dziennika:"
  grep -iE "AndroidRuntime|flutter|Ads|crash|died|fatal|exception" "$OUT/dziennik-pelny.txt" | tail -60 | tee "$OUT/BLAD.txt"
  echo "::error title=BLAD::$(cut -c1-220 "$OUT/BLAD.txt" | tr -d '\r' | sed ':a;N;$!ba;s/%/%25/g;s/\n/%0A/g')"
  exit 1
else
  echo "::notice title=OK::$(grep -iE "flutter|chromium|console" "$OUT/dziennik-pelny.txt" | tail -25 | cut -c1-200 | tr -d '\r' | sed ':a;N;$!ba;s/%/%25/g;s/\n/%0A/g')"
  echo "OK: aplikacja działa po 20 sekundach (proces $PID). Zrzuty ekranu są w pliku do pobrania."
  grep -iE "flutter" "$OUT/dziennik-pelny.txt" | tail -20 || true
fi
