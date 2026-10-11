"""Dostosowuje wygenerowany folder android/ do gry EMBERFALL.

Uruchamiany automatycznie przez GitHub Actions po `flutter create`.
Ustawia: podpis aplikacji, minimalny Android, uprawnienie do internetu,
identyfikator AdMob, nazwę aplikacji i czarne tło przy starcie.
"""
import json
import pathlib
import re
import sys

root = pathlib.Path(__file__).resolve().parent.parent
app = root / "android" / "app"


def fail(msg):
    print("BŁĄD PRZY DOSTOSOWANIU ANDROIDA: " + msg)
    sys.exit(1)


def replace_once(text, old, new, what):
    if old not in text:
        fail("nie znaleziono: " + what)
    return text.replace(old, new, 1)


# ---------- build.gradle.kts ----------
gradle = app / "build.gradle.kts"
if not gradle.exists():
    fail("brak android/app/build.gradle.kts (nieoczekiwana wersja Fluttera)")
g = gradle.read_text(encoding="utf-8")

pakiet = json.loads((root / "config" / "aplikacja.json").read_text(encoding="utf-8"))["pakiet"].strip()
g, n = re.subn(r'applicationId\s*=\s*"[^"]+"', 'applicationId = "' + pakiet + '"', g)
if n != 1:
    fail("nazwa pakietu (applicationId)")

g, n = re.subn(r"minSdk\s*=\s*flutter\.minSdkVersion", "minSdk = maxOf(23, flutter.minSdkVersion)", g)
if n != 1:
    fail("ustawienie minSdk")

signing = '''    signingConfigs {
        create("release") {
            storeFile = file("upload-keystore.jks")
            storePassword = System.getenv("KEYSTORE_PASSWORD")
            keyAlias = System.getenv("KEY_ALIAS")
            keyPassword = System.getenv("KEY_PASSWORD")
        }
    }

'''
g, n = re.subn(r"(\n)(\s*buildTypes\s*\{)", lambda m: m.group(1) + signing + m.group(2), g, count=1)
if n != 1:
    fail("blok buildTypes")

g, n = re.subn(r'signingConfig\s*=\s*signingConfigs\.getByName\("debug"\)',
               'signingConfig = signingConfigs.getByName("release")', g)
if n != 1:
    fail("podpis wersji release")

# Wyłącz „odchudzanie” kodu (R8). Wycina ono bazę WorkManagera używaną przez reklamy Google
# i aplikacja zamyka się zaraz po starcie (Failed to create an instance of WorkDatabase).
g = g.replace('signingConfig = signingConfigs.getByName("release")',
              'signingConfig = signingConfigs.getByName("release")\n            isMinifyEnabled = false\n            isShrinkResources = false', 1)
gradle.write_text(g, encoding="utf-8")

# ---------- AndroidManifest.xml ----------
cfg = json.loads((root / "config" / "reklamy.json").read_text(encoding="utf-8"))
app_id = cfg["admob_app_id"].strip()
if "~" not in app_id:
    fail("admob_app_id w config/reklamy.json musi wyglądać jak ca-app-pub-XXXX~YYYY (z tyldą ~)")

manifest = app / "src" / "main" / "AndroidManifest.xml"
m = manifest.read_text(encoding="utf-8")
m, n = re.subn(r"(<manifest[^>]*>)",
               r'\1\n    <uses-permission android:name="android.permission.INTERNET"/>\n    <uses-permission android:name="android.permission.VIBRATE"/>', m, count=1)
if n != 1:
    fail("znacznik <manifest>")
m, n = re.subn(r'android:label="[^"]*"', 'android:label="Emberfall"', m, count=1)
if n != 1:
    fail("nazwa aplikacji (android:label)")
m = replace_once(
    m, "</application>",
    '        <meta-data\n'
    '            android:name="com.google.android.gms.ads.APPLICATION_ID"\n'
    '            android:value="' + app_id + '"/>\n'
    '    </application>',
    "znacznik </application>")
manifest.write_text(m, encoding="utf-8")

# ---------- czarne tło przy uruchamianiu (potem intro CUBE MOBILE GAMES) ----------
splash = '''<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item><color android:color="#FF000000"/></item>
</layer-list>
'''
for folder in ("drawable", "drawable-v21"):
    f = app / "src" / "main" / "res" / folder / "launch_background.xml"
    if f.exists():
        f.write_text(splash, encoding="utf-8")

# Android 12+: systemowy ekran startowy (ikona aplikacji) też na czarnym tle
styles_v31 = '''<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="LaunchTheme" parent="@android:style/Theme.Black.NoTitleBar">
        <item name="android:windowBackground">@drawable/launch_background</item>
        <item name="android:windowSplashScreenBackground">#FF000000</item>
        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>
    </style>
    <style name="NormalTheme" parent="@android:style/Theme.Black.NoTitleBar">
        <item name="android:windowBackground">@android:color/black</item>
        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>
    </style>
</resources>
'''
for folder in ("values-v31", "values-night-v31"):
    d = app / "src" / "main" / "res" / folder
    d.mkdir(parents=True, exist_ok=True)
    (d / "styles.xml").write_text(styles_v31, encoding="utf-8")

# Android 9-11: gra także pod wycięciem aparatu (bez czarnych pasów u góry i u dołu)
styles_v28 = styles_v31.replace('        <item name="android:windowSplashScreenBackground">#FF000000</item>\n', '')
for folder in ("values-v28", "values-night-v28"):
    d = app / "src" / "main" / "res" / folder
    d.mkdir(parents=True, exist_ok=True)
    (d / "styles.xml").write_text(styles_v28, encoding="utf-8")

print("Android dostosowany. Pakiet: " + pakiet + ", AdMob App ID: " + app_id)
