# Wdrożone poprawki — wersja 13 / 1.1.6

Zaktualizowano główny `projekt.zip`; jego wszystkie 17 plików odpowiadają źródłom w `project/`. GitHub Actions wybierze wersję 13 przed pozostawionym archiwum wersji 11. Nie wykonywano commita, publikacji ani wysyłania do sklepu.

Wprowadzono:

- Ochronę statystyk przed demonstracją menu i botem.
- Osobne powody pauzy: ręczna, reklama, natywny stan aplikacji, widoczność strony i odliczanie. Zamknięcie reklamy nie pozostawia automatycznej pauzy ani nie usuwa pauzy ręcznej/tła.
- Blokadę skoku podczas pauzy i pełny reset przejściowego stanu jeźdźca przy odrodzeniu, z zachowaniem referencji używanych przez aktualizację.
- Zatrzymanie głównej pętli w niewidocznej aplikacji/reklamie oraz reset zegara po powrocie. Odliczanie nie zużywa czasu podczas przerwy.
- Aktualizację bomb erupcji, śladu i cząstek poza funkcjami rysującymi. Podczas pauzy zatrzymują się również kamera, płaszcz, pogoda i automatyczne wzbijanie ptaków. Ruch i szansa tworzenia bomb erupcji korzystają z czasu klatki.
- Podział dłuższej klatki na kroki aktualizacji najwyżej 1/60 s. Limit nadrabiania wynosi 250 ms, aby nie nadrabiać nieograniczonych przerw.
- Wyszukiwanie binarne zakresu żarów do zbierania i rysowania, z zachowaniem indeksów fazy animacji.
- Czyszczenie starych fragmentów trasy Bez końca, punktów kontrolnych, obiektów i historii segmentów. Zachowywany jest obszar kamery, przewidywania lądowania i ostatni checkpoint.
- Cache palet kolorów, współdzielenie identycznego gradientu wentylacji, cache tła karty skórki i rysowanie podglądów tylko w widocznej części listy. Widoczne podglądy zachowują dotychczasowe FPS i rozdzielczość.
- Stabilną kompaktację wygasłych cząstek zamiast wielokrotnego przesuwania tablicy przez `splice`, z zachowaniem kolejności rysowania.
- Blokady równoległego ładowania/pokazywania reklam, odrzucanie starych callbacków po przełączeniu trybu testowego, anulowane timery ponowień, zwalnianie reklam przy zamknięciu ekranu i oczekiwanie na pauzę JavaScript przed pokazaniem reklamy natywnej.
- Testy logiki i analizę Flutter w CI, kontrolę błędu instalacji APK w skrypcie emulatora, plik blokady wersji zależności i narzędzie ponownego pakowania źródeł.

## Weryfikacja

`node project/tool/test_game.cjs analysis/source-v12/assets/web/index.html` — **15 testów zaliczonych**. W CI, bez opcjonalnej starej wersji, uruchamiane jest 14 testów.

- Struktura wszystkich 400 poziomów jest prawidłowa, a kompletny wynik ich generowania jest dokładnie taki sam jak w wersji 12 (porównanie SHA-256 serializacji tras).
- Dla trzech seedów przetestowano rozbudowę i czyszczenie trasy do około 25 km. Zachowane wysokości i flagi szczelin są identyczne; porównano również żary, przeszkody i dekoracje oraz zachowanie checkpointów i faz animacji.
- Na końcu przechowywano 3643–4381 próbek terenu wobec 125351–125981 bez czyszczenia. Maksimum podczas całego testu: 5291–6310 próbek. To liczba danych, nie pomiar całkowitego RAM ani wzrostu FPS.
- `flutter analyze lib --no-pub` — brak problemów.
- Testy obrazów wykonano w prawdziwym Chrome, przy 1280×720, DPR 2, stałym czasie i kontrolowanej losowości. PNG dla scen z poziomów 1, 20, 200 i 400 oraz widocznych kart katalogu były identyczne. Przewinięto i porównano każdą z 11 masek i 10 sanek; podglądy również były identyczne. To sprawdzenie wybranych stanów, nie wszystkich klatek animacji.
- Sprawdzono integralność ZIP i zgodność wszystkich jego plików ze źródłami. `git diff --check` przeszedł.

Test obrazów: `node analysis/visual-check.cjs` (używa lokalnego Chrome i Playwright z runtime Codex). Wyniki i PNG są w lokalnym, ignorowanym katalogu `analysis/visual/`.

Nie zmieniano DPR, liczby efektów/cząstek, rozdzielczości ani szczegółowości krajobrazu. Tryb kompozycji WebView pozostaje obecny; jego wybór i dalsze zmiany renderera wymagają pomiarów na Androidzie. Nie budowano lokalnie APK/AAB ani nie testowano natywnego SDK reklam na urządzeniu; analizator i testy JavaScript nie zastępują tych kontroli.

## Dalsza edycja

Źródła: `project/`. Testy: `project/tool/test_game.cjs`. Po zmianie wersji uruchomić `python project/tool/package_project.py`, aby uaktualnić `projekt.zip` budowany przez CI.
