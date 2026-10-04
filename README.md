# EMBERFALL (Cube Mobile Games)

Zjazd na nartach przez 10 krain lawy. 300 poziomów, tryb Bez końca, skórki, rekordy. PL/EN, poziomo.

- Pakiet: `com.cubemobilegames.emberfall`
- `projekt.zip` – cała aplikacja Flutter (gra w `assets/web/index.html`, reklamy w `config/reklamy.json`).
- Po każdej zmianie `projekt.zip` GitHub Actions sam buduje AAB (do Sklepu Play) i APK (do testów).
  Wyniki: zakładka **Actions** → ostatnie uruchomienie → **Artifacts**.

Wymagane sekrety (Settings → Secrets and variables → Actions):
`KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD` (plik SEKRETY_EMBERFALL.txt).
