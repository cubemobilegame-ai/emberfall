# Audyt EMBERFALL — 11 października 2026

Analizowana paczka: `projekt.zip`, WERSJA.txt = 12, aplikacja 1.1.5+11. Workflow wybiera ją przed `projekt (1).zip` (wersja 11). Gra: Canvas 2D w Android WebView osadzonym we Flutterze. Kod zawiera 400 poziomów; README opisuje jeszcze 300.

Archiwa i kod produkcyjny nie zostały zmienione. `source-v12/` jest rozpakowaną kopią do analizy. Numery linii poniżej odnoszą się do tej kopii.

## Zakres i ograniczenia pomiarów

Uruchomiono oryginalny JavaScript w Node.js v20.19.1 z zastąpionymi DOM, audio i Canvas. Testy sprawdzają logikę i koszt wykonywania JavaScript. Zastępczy Canvas nie rasteruje obrazu. **Nie zmierzono FPS, GPU, zużycia RAM aplikacji ani temperatury na Androidzie.** Nie uruchomiono kompilacji Fluttera ani fizycznego/emulowanego telefonu. Nie można na tej podstawie obiecać określonego wzrostu FPS.

Powtórzenie: `node analysis/audit.cjs`. Szczegółowy wynik ostatniego uruchomienia: `results.json`. Czas na komputerze zależy od JIT, obciążenia i środowiska.

## Błędy potwierdzone testami logiki

| Priorytet | Problem i dowód | Miejsce | Proponowana poprawka |
|---|---|---|---|
| P1 | Demo menu zwiększa statystyki gracza. Wymuszone lądowanie z saltem i zebranie reliktu w `demo:1, bot:1` zwiększyły `save.totalFlips` i `save.totalRelics` o 1. Późniejszy `persist()` może utrwalić te wartości. | index.html:1602, 1743, 1855 | Oddzielić wyniki demonstracji od zapisu gracza; aktualizować globalne statystyki tylko przy `!g.demo && !g.bot`. Sprawdzić wszystkie operacje na `save` w symulacji. |
| P1 | `appPause(); appResume()` pozostawia `game.paused === true`; kolejna aktualizacja nie przesuwa czasu gry. Flutter wywołuje tę parę przed reklamą i po jej zamknięciu. Podczas automatycznej reklamy po piątym upadku użytkownik musi ręcznie zdjąć pauzę. | index.html:1874, 1875; main.dart:302, 309 | Osobne powody pauzy: ręczna, reklama, tło, odliczanie. Po reklamie usunąć tylko jej powód; nie zdejmować ręcznej pauzy ani pauzy aplikacji w tle. |
| P2 | `respawn()` kopiuje podstawowe pola do starego obiektu. Pozostają `assist`, `fromJump`, `jhT`, `lastJumpLand` i potencjalnie inne pola. Test zachował te cztery wartości. Mogą wpłynąć na następny lot i ochronę po lądowaniu. | index.html:1587 | Jawny reset całego stanu jeźdźca lub zastąpienie obiektu. Przy zastępowaniu poprawić lokalne referencje `r` w aktualizacji, aby nie wykonywać reszty klatki na starym obiekcie. |
| P2 | Renderowanie zmienia stan mimo pauzy. Po jednej klatce `game.t` pozostał 0, ale czas bomby erupcji wzrósł o 1/60 s, a ślad otrzymał nowy punkt. | index.html:1470, 1827, 1837 | Przenieść aktualizację bomb, śladu i cząstek do etapu symulacji; rysowanie powinno tylko odczytywać stan. Określić oddzielnie animacje, które mają działać podczas pauzy. |
| P2 | Skok jest możliwy z klawiatury podczas pauzy. Test `pauseGame(true); jump()` zakończył się przyjętym skokiem i `r.on === null`. Ścieżka Space nie sprawdza pauzy. | index.html:1574, 1916 | Wspólny warunek obsługi sterowania dla dotyku i klawiatury: aktywna gra, bez pauzy, bez końca rozgrywki. Zachować odrębny przypadek kliknięcia samouczka. |

## Pozostałe ryzyka widoczne w kodzie

1. **Równoległe ładowania reklam i nieanulowane ponowienia** — `main.dart:112, 129`. Każde żądanie przy braku gotowej reklamy może uruchomić następne ładowanie; nie ma flagi `loading`, anulowania 30-sekundowych timerów ani identyfikatora generacji po przełączeniu reklam testowych. Późne callbacki mogą nadpisać nowszy obiekt. Dodać blokadę ładowania, anulowalne `Timer`, ochronę przed przestarzałymi callbackami i `Ads.dispose()` wywoływane przy zamknięciu ekranu. Obecnie `GameScreen.dispose()` zwalnia tylko baner. To wniosek z kodu, nie reprodukcja natywnego SDK.
2. **Animacje zależne od odświeżania** — `index.html:1470`. Erupcja używa stałego `dt = 1/60`, a prawdopodobieństwo powstania bomby jest liczone na klatkę. Przy 120 Hz ruch i częstość efektu różnią się od 60 Hz. Podobnie płaszcz ma tłumienie i część wymuszeń na klatkę (`1051`). Ujednolicić aktualizację czasową z zachowaniem wyglądu przy 60 Hz; zweryfikować 30/60/120 Hz.
3. **Utrata czasu przy zacięciach** — `index.html:1897`. `Math.min(.05, raw)` powoduje, że klatka trwająca 100 ms przesuwa symulację tylko o 50 ms. Przy utrzymujących się spadkach poniżej 20 FPS gra zwalnia względem czasu rzeczywistego. Rozważyć akumulator stałego kroku fizyki z ograniczeniem nadrabiania; po powrocie z tła resetować zegar. Nie nadrabiać całej przerwy w tle.
4. **Obecne CI nie ocenia rozgrywki** — `tool/test_emulator.sh:4`. Test robi dwa zrzuty i sprawdza proces/FATAL EXCEPTION po 20 s. Nie uruchamia poziomu, nie ocenia błędów JavaScript ani płynności. `set +e` i potok instalacji bez `pipefail` osłabiają kontrolę wcześniejszych awarii. Dodać jawne sprawdzanie instalacji, test wejścia do gry, reklam/pauzy i logów WebView. Emulator ze SwiftShader nadaje się do kontroli działania, ale nie do oceny wydajności GPU telefonów.

## Wyniki sprawdzenia wydajności

Wygenerowano wszystkie **400 poziomów**. Nie znaleziono niepoprawnych wysokości w zbudowanej części trasy, brakującej mety ani liczby reliktów innej niż 3. To test struktury generatora, nie dowód przejezdności każdego poziomu. Mediana generowania: **1,05 ms**, p95: **1,71 ms**, maksimum: **5,82 ms** na tym komputerze.

W trybie Bez końca trasa nie jest usuwana po przejechaniu:

| Dystans | Próbki wysokości | Punkty kontrolne | Żary | Dekoracje | Rozmiar JSON trasy |
|---|---:|---:|---:|---:|---:|
| 261 m | 1 381 | 51 | 25 | 11 | 32 522 B |
| 2 635 m | 13 255 | 476 | 222 | 104 | 316 258 B |
| 10 055 m | 50 354 | 1 841 | 903 | 432 | 1 205 418 B |
| 25 099 m | 125 574 | 4 527 | 2 327 | 971 | 3 013 780 B |

JSON jest wskaźnikiem ilości zachowanych danych, **nie pomiarem pamięci RAM**. Przy 25 km liczba próbek jest około 91 razy większa niż na początku. `drawGame`, `pickups`, `hazards`, wyszukiwanie wentylacji/łańcuchów i rozbudowa trasy nadal korzystają z rosnących tablic. Widoczność ogranicza rysowanie, ale nie samo przeglądanie obiektów.

Sprawdzono propozycję wyszukiwania widocznych żarów w posortowanej tablicy. W osobnym deterministycznym przypadku trasy około 25 km pełne przeglądanie wykonało **2316 sprawdzeń**. Wyszukiwanie binarne i przejście po widocznym zakresie wykonało **22 sprawdzenia**, wybierając dokładnie te same **10 obiektów i ich oryginalne indeksy**. To około 105 razy mniej sprawdzeń w tej operacji, nie 105 razy więcej FPS. Zachowanie indeksów ma znaczenie dla fazy animacji żarów.

Zapisane czasy klatek ze zastępczym Canvas obejmują wywoływanie funkcji JS i atrapę metod rysowania, przy zatrzymanej fizyce. Nie należy używać ich do prognozowania płynności urządzenia.

## Optymalizacje zachowujące jakość grafiki

1. **Wyszukiwanie widocznego/aktywnego zakresu obiektów.** Zacząć od posortowanych `C.embers`: wyszukiwanie binarne dolnej granicy i zakończenie po górnej. Dla przeszkód i przedziałów zastosować indeks przestrzenny lub uporządkowane zakresy. Uwzględnić promień poświaty, fizykę lotu oraz obiekty przecinające granice. To ogranicza pracę przy tych samych rysowanych obiektach.
2. **Ograniczenie przechowywanej trasy Bez końca.** Zachowywać bezpieczne okno obejmujące kamerę, przewidywanie lądowania, interpolację terenu i ostatni punkt odrodzenia. Poza nim usuwać obiekty i próbki w większych blokach. Zaktualizować `base`, `first`, indeksy próbek i zachować co najmniej sąsiednie punkty Catmulla-Roma. Globalne współrzędne i seed muszą pozostać stabilne, aby nie zmienić układu trasy ani dekoracji. Nie stosować tego samego usuwania do normalnych poziomów bez analizy checkpointów.
3. **Cache stałych elementów w podglądach skórek.** `renderSkinPreviews()` odrysowuje wszystkie 11 masek lub 10 sanek przy każdej klatce, również poza widoczną częścią przewijanej listy (`2040`). Cache tła karty w jej obecnej rozdzielczości, aktualizacja tylko widocznych kart i pełne odrysowanie po powrocie karty na ekran zachowują widoczny efekt. Nie ograniczać FPS widocznych animacji.
4. **Cache kolorów i stałych kształtów.** `hex2rgb` stale tworzy nowe tablice; palety regionów są niezmienne. Przeliczyć je raz, ponownie używać geometrii i niezmiennych gradientów w tym samym układzie współrzędnych. W `drawVent` ten sam gradient jest tworzony sześć razy na jedno wywołanie (`990`); można tworzyć go raz. Dla rasterowego cache poświat zachować skalę, DPR, kolor i sposób mieszania; porównać obrazy, bo skalowanie bitmap może zmienić antyaliasing. [MDN: optymalizacja Canvas](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas).
5. **Zatrzymanie pracy niewidocznej aplikacji.** Obsługa `appPause` zatrzymuje fizykę gracza, ale pętla renderowania pozostaje aktywna, a demo nie jest zatrzymywane. Przekazywać natywny stan widoczności i zatrzymywać pętle, gdy aplikacja jest w tle lub zasłonięta reklamą. Po wznowieniu resetować czas. Nie zmieniać animacji widocznego menu ani widocznej pauzy.
6. **Mniej alokacji cząstek.** Rozważyć pulę obiektów i stabilną kompaktację zamiast wielu `splice()` w `drawParts`, jeśli profil pokaże koszt GC. Zachować kolejność mieszania, liczbę, czas życia i parametry cząstek; usuwanie przez zamianę z ostatnim obiektem może zmienić obraz.
7. **Pomiar obu trybów kompozycji WebView.** `main.dart:275` wymusza Hybrid Composition. Nie ma podstaw, aby uznać go za najszybszy na każdym urządzeniu. Porównać z Texture Layer Hybrid Composition na docelowych telefonach, przy tym samym obrazie i ustawieniach. Oficjalna dokumentacja opisuje zależne od trybu kompromisy wydajnościowe. [Flutter: Android Platform Views](https://docs.flutter.dev/platform-integration/android/platform-views).

Najpierw wdrożyć poprawki statystyk, pauzy i odrodzenia, następnie indeksowanie żarów oraz ograniczenie historii Bez końca. Cache graficzny i zmiana kompozycji powinny następować po pomiarze rzeczywistych kosztów. Propozycje nie wymagają obniżania DPR, rozdzielczości, liczby cząstek, złożoności krajobrazu, efektów światła ani FPS widocznych animacji.

## Warunki akceptacji na urządzeniu

- APK release na słabszym i średnim telefonie; te same sceny i ustawienia przed/po zmianie.
- Pomiar odstępów klatek, p50/p95/p99 oraz liczby klatek ponad 16,7 ms przy 60 Hz; osobno czas aktualizacji JS i renderowania, przyrost pamięci oraz zachowanie po rozgrzaniu.
- Poziomy 1, 20, 200, 400, przejście między krajobrazami, katalog skórek, odliczanie i co najmniej 20–30 minut Bez końca.
- Piąty upadek z gotową reklamą i bez reklamy, odmowa nagrody, powrót z tła podczas reklamy i odliczania, ręczna pauza, wielokrotne odrodzenie.
- Porównanie obrazu przy stałym seedzie, czasie i kamerze. Cache nie może rozmywać elementów ani zmieniać poświat, warstw, kolorów czy fazy animacji.

Istniejący licznik FPS (`1888`) może pomóc w porównaniu, ale jego odświeżanie co 0,5 s i pojedynczy najgorszy czas nie zastępują rozkładu czasów klatek. Warto oddzielić diagnostykę wydajności od przełącznika reklam testowych, aby pomiar nie zmieniał zachowania reklam.
