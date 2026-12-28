#!/usr/bin/env python3
"""App Store Connect API dla EMBERFALL.

  python3 ios/asc.py prep   <AuthKey.p8>   – sprawdza Bundle ID, sprząta stare certyfikaty DEVELOPMENT z CI
  python3 ios/asc.py sklep  <AuthKey.p8>   – wgrywa opisy (PL, EN) i grafiki (iPhone 6.9", iPad 13") z ios/sklep/

Sekrety (jak w Squad): ASC_ISSUER_ID, ASC_KEY_ID, ASC_KEY_P8.
"""
import base64, hashlib, json, os, pathlib, subprocess, sys, time, urllib.error, urllib.request

ISS, KID = os.environ["ASC_ISSUER_ID"].strip(), os.environ["ASC_KEY_ID"].strip()
MODE, P8 = sys.argv[1], sys.argv[2]
INDIVIDUAL = False   # klucz „indywidualny” (Users and Access → Individual Keys) zamiast zespołowego


def fix_key():
    """Naprawia częste problemy z sekretem ASC_KEY_P8 (\\n zamiast nowych linii, spacje, brak nagłówka)."""
    raw = open(P8, encoding="utf-8", errors="ignore").read().strip().replace("\\n", "\n").replace("\r", "")
    body = "".join(l.strip() for l in raw.splitlines() if l.strip() and "-----" not in l)
    body = "".join(body.split())
    pem = "-----BEGIN PRIVATE KEY-----\n" + "\n".join(body[i:i + 64] for i in range(0, len(body), 64)) + "\n-----END PRIVATE KEY-----\n"
    open(P8, "w").write(pem)
    import re
    print("Diagnostyka klucza: ASC_KEY_ID ma", len(KID), "znaków (powinno być 10)",
          "| ASC_ISSUER_ID", "wygląda jak UUID" if re.fullmatch(r"[0-9a-f-]{36}", ISS) else f"NIE wygląda jak UUID ({len(ISS)} znaków)",
          "| klucz .p8:", len(body), "znaków (zwykle 180–200)")
    t = subprocess.run(["openssl", "pkey", "-in", P8, "-noout"], capture_output=True, text=True)
    if t.returncode != 0:
        print("::error::Sekret ASC_KEY_P8 nie jest poprawnym kluczem .p8:", t.stderr.strip()[:200]); sys.exit(1)


fix_key()
BID = os.environ.get("BUNDLE_ID", "com.cubemobilegames.emberfall")
APP_ID = os.environ.get("APP_ID", "6840318797")
HERE = pathlib.Path(__file__).resolve().parent
b64 = lambda b: base64.urlsafe_b64encode(b).rstrip(b"=")


def der_to_raw(sig):
    i = 2 if sig[1] < 0x80 else 2 + (sig[1] & 0x7F)
    out = b""
    for _ in range(2):
        ln = sig[i + 1]; v = sig[i + 2:i + 2 + ln]; i += 2 + ln
        out += v.lstrip(b"\x00").rjust(32, b"\x00")
    return out


def jwt():
    h = b64(json.dumps({"alg": "ES256", "kid": KID, "typ": "JWT"}).encode())
    n = int(time.time())
    claims = {"sub": "user"} if INDIVIDUAL else {"iss": ISS}
    p = b64(json.dumps(dict(claims, iat=n - 30, exp=n + 900, aud="appstoreconnect-v1")).encode())
    sig = subprocess.run(["openssl", "dgst", "-sha256", "-sign", P8], input=h + b"." + p, capture_output=True, check=True).stdout
    return (h + b"." + p + b"." + b64(der_to_raw(sig))).decode()


def api(method, path, body=None):
    url = path if path.startswith("http") else "https://api.appstoreconnect.apple.com" + path
    r = urllib.request.Request(url, method=method, data=json.dumps(body).encode() if body is not None else None,
                               headers={"Authorization": "Bearer " + jwt(), "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(r) as f:
            t = f.read(); return json.loads(t) if t else {}
    except urllib.error.HTTPError as e:
        return {"_err": e.code, "_body": e.read().decode()[:900]}


def ok(r): return "_err" not in r
def show(label, r): print(label, "->", "ok" if ok(r) else (r["_err"], r["_body"][:400]))


# ======================================================================= prep
def prep():
    r = api("GET", f"/v1/bundleIds?filter[identifier]={BID}&filter[platform]=IOS")
    if not ok(r): print("bundleIds:", r); sys.exit(1)
    if not [x for x in r["data"] if x["attributes"]["identifier"] == BID]:
        r = api("POST", "/v1/bundleIds", {"data": {"type": "bundleIds", "attributes": {"identifier": BID, "name": "Emberfall", "platform": "IOS"}}})
        show("utworzenie Bundle ID", r)
    else:
        print("Bundle ID istnieje:", BID)
    # certyfikaty DEVELOPMENT utworzone wcześniej przez CI są bez klucza – blokują limit, usuwamy je
    r = api("GET", "/v1/certificates?limit=200")
    if ok(r):
        for c in r["data"]:
            at = c["attributes"]
            if at.get("certificateType") == "DEVELOPMENT" and (at.get("displayName") or "") == "Created via API":
                show("odwołano certyfikat DEVELOPMENT " + c["id"], api("DELETE", "/v1/certificates/" + c["id"]))


# ======================================================================= sklep
def upsert_loc(kind, parent_rel, parent_id, list_path, locale, attrs):
    r = api("GET", list_path)
    if not ok(r): show(f"{kind} lista", r); return None
    cur = [x for x in r["data"] if x["attributes"]["locale"] == locale]
    if cur:
        rid = cur[0]["id"]
        r = api("PATCH", f"/v1/{kind}/{rid}", {"data": {"type": kind, "id": rid, "attributes": attrs}})
        show(f"{kind} {locale} (aktualizacja)", r)
        return rid
    r = api("POST", f"/v1/{kind}", {"data": {"type": kind, "attributes": dict(attrs, locale=locale),
                                             "relationships": {parent_rel: {"data": {"type": parent_rel + "s", "id": parent_id}}}}})
    show(f"{kind} {locale} (nowa)", r)
    return r["data"]["id"] if ok(r) else None


def upload_shot(set_id, path):
    data = path.read_bytes()
    r = api("POST", "/v1/appScreenshots", {"data": {"type": "appScreenshots",
            "attributes": {"fileName": path.name, "fileSize": len(data)},
            "relationships": {"appScreenshotSet": {"data": {"type": "appScreenshotSets", "id": set_id}}}}})
    if not ok(r): show("rezerwacja " + path.name, r); return False
    sid = r["data"]["id"]
    for op in r["data"]["attributes"]["uploadOperations"]:
        chunk = data[op["offset"]:op["offset"] + op["length"]]
        req = urllib.request.Request(op["url"], method=op["method"], data=chunk,
                                     headers={h["name"]: h["value"] for h in op["requestHeaders"]})
        urllib.request.urlopen(req).read()
    r = api("PATCH", f"/v1/appScreenshots/{sid}", {"data": {"type": "appScreenshots", "id": sid,
            "attributes": {"uploaded": True, "sourceFileChecksum": hashlib.md5(data).hexdigest()}}})
    if not ok(r): show("zatwierdzenie " + path.name, r); return False
    for _ in range(30):                      # czekamy, aż Apple przetworzy plik
        time.sleep(3)
        s = api("GET", f"/v1/appScreenshots/{sid}")
        st = (s.get("data", {}).get("attributes", {}).get("assetDeliveryState") or {}).get("state")
        if st == "COMPLETE": print("  wgrano", path.name); return True
        if st == "FAILED":
            print("  ODRZUCONO", path.name, s["data"]["attributes"]["assetDeliveryState"].get("errors"))
            api("DELETE", f"/v1/appScreenshots/{sid}"); return False
    print("  (nadal przetwarzane)", path.name); return True


def shots(loc_id, locale, folder=None):
    folder = folder or (HERE / "sklep" / "screenshots" / locale)
    force = os.environ.get("FORCE_SHOTS") == "1"
    r = api("GET", f"/v1/appStoreVersionLocalizations/{loc_id}/appScreenshotSets")
    sets = {x["attributes"]["screenshotDisplayType"]: x["id"] for x in r.get("data", [])}
    for disp, prefix, n in [("APP_IPHONE_67", "iphone", 5), ("APP_IPAD_PRO_3GEN_129", "ipad13", 3)]:
        sid = sets.get(disp)
        if sid:
            old = api("GET", f"/v1/appScreenshotSets/{sid}/appScreenshots")
            if len(old.get("data", [])) >= n and not force:
                print(f"{locale} {disp}: grafiki już są – pomijam"); continue
            for o in old.get("data", []): api("DELETE", f"/v1/appScreenshots/{o['id']}")   # podmieniamy cały zestaw
        else:
            r = api("POST", "/v1/appScreenshotSets", {"data": {"type": "appScreenshotSets", "attributes": {"screenshotDisplayType": disp},
                    "relationships": {"appStoreVersionLocalization": {"data": {"type": "appStoreVersionLocalizations", "id": loc_id}}}}})
            if not ok(r): show(f"zestaw {disp} {locale}", r); continue
            sid = r["data"]["id"]
        print(f"{locale} {disp}:")
        for i in range(1, n + 1):
            if not upload_shot(sid, folder / f"{prefix}_{i}.jpg"):
                upload_shot(sid, folder / f"{prefix}_{i}_alt.jpg")   # rozmiar zapasowy (2796x1290 / 2732x2048)


def sklep():
    T = json.loads((HERE / "sklep" / "teksty.json").read_text(encoding="utf-8"))
    global LOCALES
    LOCALES = [k for k, v in T.items() if not k.startswith("_") and isinstance(v, dict)]
    print("Języki opisów:", len(LOCALES), ", ".join(LOCALES))
    app = api("GET", f"/v1/apps/{APP_ID}")
    if not ok(app): show("aplikacja", app); sys.exit(1)
    primary = app["data"]["attributes"].get("primaryLocale")
    print("Aplikacja:", app["data"]["attributes"]["name"], "| język główny:", primary)

    # --- informacje o aplikacji (podtytuł, polityka prywatności, kategoria) ---
    infos = api("GET", f"/v1/apps/{APP_ID}/appInfos")
    info = next((x for x in infos.get("data", []) if x["attributes"].get("appStoreState") not in ("READY_FOR_SALE", "REPLACED_WITH_NEW_INFO")), None) \
        or (infos.get("data") or [None])[0]
    if info:
        iid = info["id"]
        show("kategoria Gry / Akcja + Zręcznościowe", api("PATCH", f"/v1/appInfos/{iid}", {"data": {"type": "appInfos", "id": iid, "relationships": {
            "primaryCategory": {"data": {"type": "appCategories", "id": "GAMES"}},
            "primarySubcategoryOne": {"data": {"type": "appCategories", "id": "GAMES_ACTION"}},
            "primarySubcategoryTwo": {"data": {"type": "appCategories", "id": "GAMES_ARCADE"}}}}}))
        for locale in LOCALES:
            upsert_loc("appInfoLocalizations", "appInfo", iid, f"/v1/appInfos/{iid}/appInfoLocalizations?limit=50", locale,
                       {"subtitle": T[locale]["subtitle"], "privacyPolicyUrl": T["privacy_url"]})

    # --- wersja do wydania ---
    vs = api("GET", f"/v1/apps/{APP_ID}/appStoreVersions?filter[platform]=IOS&limit=10")
    ver = next((v for v in vs.get("data", []) if v["attributes"]["appStoreState"] in
                ("PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED", "REJECTED", "METADATA_REJECTED", "INVALID_BINARY")), None)
    if not ver:
        r = api("POST", "/v1/appStoreVersions", {"data": {"type": "appStoreVersions", "attributes": {"platform": "IOS", "versionString": "1.0"},
                "relationships": {"app": {"data": {"type": "apps", "id": APP_ID}}}}})
        show("nowa wersja 1.0", r)
        if not ok(r): sys.exit(1)
        ver = r["data"]
    vid = ver["id"]
    print("Wersja:", ver["attributes"]["versionString"], ver["attributes"]["appStoreState"])
    show("copyright", api("PATCH", f"/v1/appStoreVersions/{vid}", {"data": {"type": "appStoreVersions", "id": vid,
                                                                             "attributes": {"copyright": T["copyright"]}}}))

    for locale in LOCALES:
        L = T[locale]
        lid = upsert_loc("appStoreVersionLocalizations", "appStoreVersion", vid, f"/v1/appStoreVersions/{vid}/appStoreVersionLocalizations?limit=50",
                         locale, {"description": L["description"], "keywords": L["keywords"], "promotionalText": L["promo"],
                                  "supportUrl": T["support_url"], "marketingUrl": T["support_url"]})
        if not lid: continue
        own = HERE / "sklep" / "screenshots" / locale
        if own.is_dir(): shots(lid, locale)
        elif primary != "en-US": shots(lid, locale, HERE / "sklep" / "screenshots" / "en-US")   # angielskie grafiki
        else: print(locale, "– grafiki z języka głównego (en-US)")

    # --- najnowszy przetworzony build przypinamy do wersji ---
    wait = int(os.environ.get("WAIT_BUILD_MIN", "0"))
    t0 = time.time()
    while True:
        bs = api("GET", f"/v1/builds?filter[app]={APP_ID}&sort=-uploadedDate&limit=5")
        b = next((x for x in bs.get("data", []) if x["attributes"].get("processingState") == "VALID"), None)
        if b or time.time() - t0 > wait * 60: break
        print("czekam, aż Apple przetworzy build…"); time.sleep(60)
    if b:
        show("build " + b["attributes"]["version"] + " przypięty do wersji",
             api("PATCH", f"/v1/appStoreVersions/{vid}/relationships/build", {"data": {"type": "builds", "id": b["id"]}}))
    else:
        print("Build jeszcze nie jest przetworzony przez Apple – przypnij go później (albo uruchom ten workflow ponownie).")


# test połączenia: najpierw klucz zespołowy, potem indywidualny
t = api("GET", "/v1/apps?limit=1")
if t.get("_err") == 401:
    INDIVIDUAL = True
    t = api("GET", "/v1/apps?limit=1")
    if t.get("_err") == 401:
        print("::error::Apple odrzuca klucz API (401). Sprawdź sekrety ASC_ISSUER_ID, ASC_KEY_ID i ASC_KEY_P8 – "
              "muszą być z tego samego klucza w App Store Connect → Users and Access → Integrations → App Store Connect API.")
        sys.exit(1)
    print("Klucz indywidualny – OK")
else:
    print("Klucz zespołowy – OK" if ok(t) else t)

{"prep": prep, "sklep": sklep}[MODE]()
