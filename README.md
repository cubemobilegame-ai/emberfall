# EMBERFALL (Cube Mobile Games)

Zjazd na nartach przez 10 krain lawy. 400 poziomów, tryb Bez końca, skórki, rekordy. PL/EN, poziomo.

- Pakiet: `com.cubemobilegames.emberfall`
- `projekt.zip` – cała aplikacja Flutter (gra w `assets/web/index.html`, reklamy w `config/reklamy.json`).
- Po wypchnięciu zmiany `projekt.zip` lub `.github/workflows/build.yml` na `main` GitHub Actions sam buduje podpisany AAB (do Sklepu Play) i APK (do testów).
  Wyniki: zakładka **Actions** → ostatnie uruchomienie → **Artifacts**.

Wymagane sekrety (Settings → Secrets and variables → Actions):
`KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD` (plik SEKRETY_EMBERFALL.txt).

Edytowalne źródła aktualnej wersji znajdują się w `project/`. Po zmianach uruchom:

```sh
node project/tool/test_game.cjs
cd project
flutter pub get
flutter analyze lib --no-pub
python tool/package_project.py
```

Ostatnie polecenie aktualizuje główny `projekt.zip`. GitHub Actions buduje archiwum z najwyższą liczbą w `WERSJA.txt`; przy kolejnej aktualizacji zwiększ tę liczbę oraz wersję w `pubspec.yaml`. Testy logiki wykonują się również przed budową APK/AAB. Nie mierzą wydajności GPU telefonu.
