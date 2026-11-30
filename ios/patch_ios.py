"""Dostosowuje wygenerowany folder ios/ (flutter create) do gry EMBERFALL na iPhone'a i iPada.

Uruchamiany automatycznie przez workflow "iOS – TestFlight" w katalogu rozpakowanego projekt.zip:
    python3 <repo>/ios/patch_ios.py <repo>/ios .
Ustawia: tylko poziomo, pełny ekran, AdMob (identyfikatory iOS), Info.plist, ikonę, odtwarzanie intro
bez dotknięcia ekranu w WKWebView i link do oceny w App Store. Android się nie zmienia.
"""
import json
import pathlib
import plistlib
import re
import shutil
import sys

SRC = pathlib.Path(sys.argv[1]).resolve()      # <repo>/ios
ROOT = pathlib.Path(sys.argv[2]).resolve()     # rozpakowany projekt Flutter
APP_STORE_ID = "6840318797"


def fail(msg):
    print("BŁĄD PRZY DOSTOSOWANIU iOS: " + msg)
    sys.exit(1)


def sub1(pattern, repl, text, what, flags=0):
    new, n = re.subn(pattern, repl, text, count=1, flags=flags)
    if n != 1:
        fail("nie znaleziono: " + what)
    return new


# ---------- identyfikatory reklam iOS ----------
ads = json.loads((SRC / "reklamy.json").read_text(encoding="utf-8"))
shutil.copy(SRC / "reklamy.json", ROOT / "config" / "reklamy.json")

# ---------- main.dart: WKWebView + ocena w App Store ----------
md = ROOT / "lib" / "main.dart"
t = md.read_text(encoding="utf-8")
if "webview_flutter_wkwebview" not in t:
    t = sub1(r"(import 'package:webview_flutter_android/webview_flutter_android.dart';\n)",
             r"\1import 'package:webview_flutter_wkwebview/webview_flutter_wkwebview.dart';\n", t, "import webview_flutter_android")
# intro CUBE MOBILE GAMES (wideo) ma ruszyć samo, w miejscu, bez pełnoekranowego odtwarzacza
t = sub1(r"_web = WebViewController\(\)",
         "_web = WebViewController.fromPlatformCreationParams(\n"
         "      WebKitWebViewControllerCreationParams(\n"
         "        allowsInlineMediaPlayback: true,\n"
         "        mediaTypesRequiringUserAction: const <PlaybackMediaTypes>{},\n"
         "      ),\n"
         "    )", t, "tworzenie WebViewController")
t = sub1(r"InAppReview\.instance\.openStoreListing\(\);",
         "InAppReview.instance.openStoreListing(appStoreId: '" + APP_STORE_ID + "');", t, "openStoreListing")
md.write_text(t, encoding="utf-8")

# ---------- pubspec: zależność WKWebView + ikona iOS ----------
ps = ROOT / "pubspec.yaml"
p = ps.read_text(encoding="utf-8")
if "webview_flutter_wkwebview" not in p:
    p = sub1(r"(  webview_flutter_android: [^\n]+\n)", r"\1  webview_flutter_wkwebview: ^3.22.0\n", p, "webview_flutter_android w pubspec")
p = sub1(r"(flutter_launcher_icons:\n(?:  [^\n]*\n)*?)  ios: false\n", r"\1  ios: true\n  remove_alpha_ios: true\n", p, "ios: false w flutter_launcher_icons")
p = sub1(r"(flutter_launcher_icons:\n)  android: true\n", r"\1  android: false\n", p, "android: true w flutter_launcher_icons")  # przy budowie iOS nie ma folderu android/
ps.write_text(p, encoding="utf-8")

# ---------- Info.plist ----------
pl = ROOT / "ios" / "Runner" / "Info.plist"
d = plistlib.loads(pl.read_bytes())
land = ["UIInterfaceOrientationLandscapeLeft", "UIInterfaceOrientationLandscapeRight"]
d["CFBundleDisplayName"] = "EMBERFALL"
d["CFBundleName"] = "EMBERFALL"
d["UISupportedInterfaceOrientations"] = land
d["UISupportedInterfaceOrientations~ipad"] = land
d["UIRequiresFullScreen"] = True                 # iPad: bez Split View, tylko poziomo
d["UIStatusBarHidden"] = True
d["UIViewControllerBasedStatusBarAppearance"] = False
d["ITSAppUsesNonExemptEncryption"] = False
d["GADApplicationIdentifier"] = ads["admob_app_id"]
d["NSUserTrackingUsageDescription"] = ("Your data will be used to show you more relevant ads. "
                                       "EMBERFALL stays free thanks to ads.")
d["SKAdNetworkItems"] = [{"SKAdNetworkIdentifier": x} for x in [
    "cstr6suwn9.skadnetwork", "4fzdc2evr5.skadnetwork", "2fnua5tdw4.skadnetwork", "ydx93a7ass.skadnetwork",
    "p78axxw29g.skadnetwork", "v72qych5uu.skadnetwork", "ludvb6z3bs.skadnetwork", "cp8zw746q7.skadnetwork",
    "3sh42y64q3.skadnetwork", "c6k4g5qg8m.skadnetwork", "s39g8k73mm.skadnetwork", "3qy4746246.skadnetwork",
    "hs6bdukanm.skadnetwork", "mlmmfzh3r3.skadnetwork", "v4nxqhlyqp.skadnetwork", "wzmmz9fp6w.skadnetwork",
    "su67r6k2v3.skadnetwork", "yclnxrl5pm.skadnetwork", "7ug5zh24hu.skadnetwork", "gta9lk7p23.skadnetwork",
    "vutu7akeur.skadnetwork", "y5ghdn5j9k.skadnetwork", "v9wttpbfk9.skadnetwork", "n38lu8286q.skadnetwork",
    "47vhws6wlr.skadnetwork", "kbd757ywx3.skadnetwork", "9t245vhmpl.skadnetwork", "a2p9lx4jpn.skadnetwork",
    "22mmun2rn5.skadnetwork", "4468km3ulz.skadnetwork", "2u9pt9hc89.skadnetwork", "8s468mfl3y.skadnetwork",
    "ppxm28t8ap.skadnetwork", "uw77j35x4d.skadnetwork", "pwa73g5rt2.skadnetwork", "578prtvx9j.skadnetwork",
    "4dzt52r2t5.skadnetwork", "tl55sbb4fm.skadnetwork", "e5fvkxwrpn.skadnetwork", "8c4e2ghe7u.skadnetwork",
    "3rd42ekr43.skadnetwork", "3qcr597p9d.skadnetwork"]]
d["CFBundleLocalizations"] = ["en", "pl"]
pl.write_bytes(plistlib.dumps(d))

# ---------- projekt Xcode: iPhone + iPad, iOS 13 ----------
px = ROOT / "ios" / "Runner.xcodeproj" / "project.pbxproj"
x = px.read_text(encoding="utf-8")
x = re.sub(r"IPHONEOS_DEPLOYMENT_TARGET = [0-9.]+;", "IPHONEOS_DEPLOYMENT_TARGET = 13.0;", x)
x = re.sub(r'TARGETED_DEVICE_FAMILY = "?[0-9,]+"?;', 'TARGETED_DEVICE_FAMILY = "1,2";', x)
px.write_text(x, encoding="utf-8")

pf = ROOT / "ios" / "Podfile"
if pf.exists():
    f = pf.read_text(encoding="utf-8")
    f = re.sub(r"^#?\s*platform :ios, '[0-9.]+'", "platform :ios, '13.0'", f, flags=re.M)
    pf.write_text(f, encoding="utf-8")

# ---------- ekran startowy: czarny (jak tło gry) ----------
ls = ROOT / "ios" / "Runner" / "Base.lproj" / "LaunchScreen.storyboard"
if ls.exists():
    s = ls.read_text(encoding="utf-8")
    s = re.sub(r'<color key="backgroundColor"[^/]*/>',
               '<color key="backgroundColor" red="0.0196" green="0.0078" blue="0.0196" alpha="1" colorSpace="custom" customColorSpace="sRGB"/>', s)
    s = re.sub(r'<imageView[^>]*image="LaunchImage"[^>]*>.*?</imageView>', '', s, flags=re.S)
    ls.write_text(s, encoding="utf-8")

print("iOS OK:", d["GADApplicationIdentifier"], "| pełnoekranowa", ads["pelnoekranowa"], "| nagroda", ads["nagroda"])
