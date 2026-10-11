# Test na fizycznym urządzeniu — wykonany 11 października 2026

Testowano wersję 13 / aplikację 1.1.6 na **OPPO CPH2089, Android 12 (API 31), Snapdragon SM7250**. Ekran 2400×1080 w poziomie, gęstość 480 dpi; WebView raportował 800×360 CSS px, DPR urządzenia 3 i używany przez grę DPR 2. WebView: Chrome 153.0.8010.57. APK ARM64 zbudowano w trybie release przy użyciu Flutter 3.47.7.

Wniosek: poprawki logiki przeszły testy normalnej rozgrywki i prawdziwych reklam testowych. Katalog skórek działa szybciej. **Ciężkie poziomy nadal nie osiągają stabilnych 60 FPS na tym telefonie.** Wykryto też problem startu/wznowienia aplikacji rozpoczętej za zabezpieczonym ekranem.

## Testy funkcjonalne

| Test | Wynik |
|---|---|
| Demo menu nie zwiększa statystyk | Zaliczone |
| Ręczna pauza zatrzymuje jeźdźca i blokuje skok | Zaliczone |
| Powód pauzy reklamowej nie usuwa pauzy ręcznej | Zaliczone |
| Dotyk wysłany przez Android uruchamia skok w WebView | Zaliczone |
| Wyjście przyciskiem HOME i powrót do aplikacji | Zaliczone — pauza w tle, rozgrywka wznawia się po powrocie |
| Odrodzenie usuwa przejściowy stan poprzedniego lotu | Zaliczone |
| Odliczanie Bez końca kończy się rozpoczęciem jazdy | Zaliczone |
| Wyjątki JavaScript podczas właściwej sesji testowej | 0 |
| Natywna reklama pełnoekranowa Google | Wyświetlona i zamknięta; callback ukończony, ręczna pauza zachowana |
| Natywna reklama z nagrodą Google | Wyświetlona i zamknięta; nagroda przyznana, jazda wznowiona, brak wiszącego żądania |

Reklamy zamykano przyciskiem rozpoznanym w rzeczywistym drzewie dostępności Androida. Wyników reklam nie symulowano. Testowano identyfikatory reklam testowych Google, więc nie jest to ocena dostępności reklam produkcyjnych/mediacji.

## Płynność w normalnej sesji

Każdy pomiar trwał około 15 s po 1,5 s rozgrzewki; Bez końca 30 s. Poziomy przejeżdżał bot przy zachowaniu zwykłych efektów i ustawień grafiki. Sesja obejmowała rzeczywisty dotyk, który uruchamia audio gry.

| Scena | Średnie FPS wg rAF | p95 odstępu klatek | p99 |
|---|---:|---:|---:|
| Menu po wcześniejszej rozgrywce | 37,6 | 33,2 ms | 33,3 ms |
| Poziom 1 | 52,9 | 33,2 ms | 33,3 ms |
| Poziom 20 | 46,8 | 33,2 ms | 33,3 ms |
| Poziom 200 | 24,1 | 49,8 ms | 49,8 ms |
| Poziom 400 | 26,0 | 49,7 ms | 66,1 ms |
| Katalog skórek | 31,5 | 49,9 ms | 82,6 ms |
| Bez końca — początkowy fragment | 38,7 | 33,2 ms | 33,3 ms |

To pomiar rzeczywistych callbacków `requestAnimationFrame` w WebView telefonu, **nie bezpośredni pomiar prezentacji klatek GPU/SurfaceFlinger**. Wartości zależą od sceny, ruchu kamery i pracy urządzenia. Bez końca objął około 687 m; nie zastępuje to 20–30 minut testu długiej sesji.

## Porównanie wersji 12 i 13

Obie wersje kodu JavaScript uruchomiono kolejno w tej samej instalacji diagnostycznej i tym samym WebView, bez zmiany DPR, rozdzielczości i efektów. Sekwencja: świeże menu, poziom 1, poziom 400, skórki; pomiary po 12 s. W tej próbie nie wykonywano dotyku inicjującego audio; nie należy mieszać jej wyników z pierwszą sesją.

| Scena | Wersja 12 | Wersja 13 | Interpretacja |
|---|---:|---:|---|
| Menu | 53,4 FPS | 52,9 FPS | Mała różnica, bez dowodu poprawy |
| Poziom 1 | 55,0 FPS | 55,1 FPS | Praktycznie bez zmian |
| Poziom 400 | 27,8 FPS | 27,8 FPS | Ciężki rendering nadal ogranicza płynność |
| Katalog skórek | 23,8 FPS | 31,3 FPS | Około 32% więcej klatek w tej próbie |

W katalogu skórek p95 spadło z 49,8 do 33,3 ms, a liczba odstępów powyżej 34 ms ze 153 do 18. To obserwacja jednego krótkiego porównania, nie gwarancja takiego samego zysku na innych telefonach. Korzyści czyszczenia historii Bez końca zweryfikowane wcześniej na 25 km nie były mierzone w tak długiej fizycznej sesji.

## Pamięć i temperatura

PSS procesu aplikacji: około **272 MiB na początku i 300 MiB na końcu** właściwej sesji. Zmiana obejmuje ładowanie scen, WebView i zasobów natywnych. Dwa odczyty nie pozwalają potwierdzić ani wykluczyć wycieku; nie obejmują kompletnego kosztu wszystkich procesów renderujących. `performance.memory` WebView raportuje zaokrąglone wartości i nie zostało użyte do oceny wycieku.

Temperatura baterii wzrosła od około 24,5°C przed budową/uruchomieniem do 31,3°C po całej serii; telefon był podłączony do USB i ładowany. Nie jest to pomiar temperatury GPU ani dowód throttlingu.

## Wykryty problem startu za blokadą ekranu

Wcześniejsze uruchomienie z wyłączonym/zabezpieczonym ekranem pozostawiło aplikację czarną także po odblokowaniu. Diagnostyka pokazała WebView 0×0, błędy Flutter Impeller `EGL_BAD_ACCESS` / `Could not make the context current` i wyjątek Canvas przy `createLinearGradient` z niefinitywnymi współrzędnymi. Świeży start po odblokowaniu przywrócił obraz. Zwykły test HOME/powrót na odblokowanym telefonie przeszedł.

Wymaga to osobnej poprawki: nie rozpoczynać rysowania/symulacji przy zerowym widoku, ponownie inicjalizować rozmiar i kamerę po uzyskaniu prawidłowego viewportu oraz sprawdzić odzyskiwanie natywnej powierzchni Flutter/WebView. Same logi nie dowodzą, że przyczyną jest wyłącznie Impeller. Porównanie Hybrid Composition z drugim trybem kompozycji i ewentualnym backendem Skia powinno objąć ten przypadek. Oficjalny przełącznik backendu opisuje [dokumentacja Flutter](https://docs.flutter.dev/perf/impeller).

Nie zmieniano produkcyjnego backendu renderowania podczas tych testów. Wzrost FPS ciężkich poziomów wymaga dalszego profilowania rysowania/kompozycji i cache powtarzanych efektów w obecnej rozdzielczości. Obniżanie szczegółów, DPR lub liczby efektów nie jest potrzebne do kolejnego etapu diagnozy.

## Izolacja i pliki

Zainstalowano osobny pakiet `com.cubemobilegames.emberfall.devtest`, nazwany **EMBERFALL TEST**, z testowymi identyfikatorami Google, diagnostyką WebView, utrzymywaniem ekranu i podpisem debug dla kompilacji release. Dodatkowy asset wersji 12 służył wyłącznie porównaniu. Główna gra i jej zapis nie zostały nadpisane ani wyczyszczone. Po pomiarach zatrzymano aplikację testową i usunięto przekierowanie diagnostyczne ADB. APK pozostaje zainstalowany do ręcznych testów.

Kod gry wersji 13 w testowym APK jest identyczny ze źródłami produkcyjnymi. SHA-256: `716CCD654E727BFDE43AE2E2EDE2B6C044076827F73D4692D07235F147E27DFD`.

Lokalne artefakty, ignorowane przez Git: `analysis/device-results/results.json`, `comparison.json`, `ads.json`, `memory-start.txt`, `memory-end.txt`, `app-log.txt` i PNG scen/reklam. Skrypty: `analysis/device-tests.cjs`, `device-compare.cjs`, `device-ads.cjs`; jako pierwszy argument przyjmują numer urządzenia ADB. Pierwsze próby z niewidocznym widokiem odrzucono — nie weszły do przedstawionych wyników.
