# AAB 1.1.9

Przygotowana wersja: 1.1.9+16, archiwum źródeł WERSJA 14. Odczytana wersja zainstalowanej gry: 1.1.8, versionCode 15.

Lokalna kompilacja release AAB zakończona sukcesem. Plik `output/emberfall-1.1.9-16-unsigned.aab` ma 51 849 428 bajtów i jest niepodpisany. Nie nadaje się do przesłania do Google Play bez podpisania dotychczasowym kluczem uploadu. Klucz według użytkownika znajduje się wyłącznie w sekretach GitHub Actions.

SHA256: `0101A063CD204325585F368CB371FBD3118500564402A7A6CA06B92C936021F5`.

Sprawdzenia: integralność ZIP bez błędów; osadzony HTML i konfiguracja reklam identyczne z produkcyjnymi źródłami; architektury arm64-v8a, armeabi-v7a, x86_64; manifest kompilacji zawiera pakiet com.cubemobilegames.emberfall, versionName 1.1.9 i versionCode 16. Jarsigner potwierdza brak podpisu. 14 testów logiki przeszło przed budową. Lokalna kopia Androida używa signingConfig=null; źródłowy skrypt produkcyjny nadal wymaga klucza release.

Workflow buduje numer wersji równy większej wartości z pubspec.yaml i github.run_number. Podpisany wynik powstanie po wypchnięciu nowego projekt.zip oraz workflow na main (automatyczny trigger). Sam commit lokalny nie wystarczy. Dostęp do GitHub w tej sesji jest niezalogowany; nie wykonano commita, push ani uruchomienia Actions.
