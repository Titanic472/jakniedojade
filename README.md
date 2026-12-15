# JAKNIE

Prywatna wersja webowa do testów tras po Trójmieście i okolicach. Interfejs React / Vinext, serwerowe trasy HTTP na Cloudflare Worker, wyszukiwanie w osobnym Web Workerze. Do działania wymagane jest wsparcie DecompressionStream, współczesna przeglądarka i JavaScript.

## Uruchomienie

Node 22.13+ lub 24, npm ci, npm run dev. Wydanie przygotowuje npm run build. W katalogu public/data są spakowane przetworzone dane. Nie potrzeba kluczy API ani lokalnej bazy PostgreSQL.

## Weryfikacja

Uruchom node scripts/check.mjs w katalogu głównym. Regresja dotyczy wersji GTFS z grudnia 2026 i wyjazdów 15 grudnia. Opcjonalny argument wskazuje katalog z oryginalnymi odpowiedziami GTFS-RT o nazwach both, updates.pb, gdynia-tripUpdates. Uruchom node scripts/probe.mjs, aby porównać trasy i czasy wyszukiwania. Po zmianie danych wydania dobierz aktualny dzień i zaktualizuj jawne oczekiwania testów.

## Dane i odświeżanie

- lib/feeds.js zawiera dozwolone adresy źródłowe. Serwer pośredniczy w pobieraniu danych i zapytaniach do Photon oraz OSRM. Współrzędne są wysyłane do OSRM tylko dla opcjonalnych odcinków drogowych.
- public/compiler.js czyta ZIP, calendar_dates, trasy, kursy, czasy i geometrie. Obsługuje konkretne cztery źródła z kalendarzem w calendar_dates.txt. Pozycje pociągów ograniczono geograficznie do regionu. Perony i tory są przypisane do postoju. Godziny powyżej 24 są zachowane.
- node scripts/timetable.mjs pobiera pliki i buduje migawkę dla nowych użytkowników. Opcjonalny katalog wejściowy z polish_trains.zip, gtfs.zip, gtfsgoogle.zip i wejherowo.zip umożliwia import offline.
- Przeglądarka po uruchomieniu, wznowieniu karty i w trakcie używania sprawdza aktualność co cztery godziny. Po zmianie ETag lub Last-Modified pobiera archiwum, sprawdza rozmiar i spójność, kompiluje graf i buforuje źródło w IndexedDB. Brak połączenia nie usuwa ostatniego poprawnego pliku. Każdy kurs musi mieć kalendarz na konkretny dzień.
- Dodatkowo uwzględniono wybrane postoje linii PKS Gdańsk 854 i 856 w relacji Gdańsk – Kolbudy. Skrypt scripts/kolbudy.py czyta wynik pdftotext -layout dla wydania od 02.11.2026. Przy zmianie wydania lub po 12.01.2027 trzeba zweryfikować nową tabelę i kalendarz. Nie ekstrapolować. Aplikacja sprawdza identyfikatory tabel i w razie wykrytej zmiany wycofuje stare kursy z bieżącej sesji.
- public/realtime.js odrzuca zbyt stare wiadomości. Źródła ZTM i kolejowe są dekodowane z protobuf. Gdynia udostępnia JSON z innymi identyfikatorami, dlatego dopasowanie opiera się na linii, dacie, początku kursu i wspólnym przystanku. Aplikacja odrzuca niejednoznaczne wpisy. Aktualizacje GTFS-RT bez dopasowania nie są prezentowane jako pomiar.
- Mapa poglądowa pochodzi z OpenFreeMap na bazie danych © OpenStreetMap contributors (ODbL) i OpenMapTiles. Skrypt scripts/geography.py wymaga biblioteki mapbox-vector-tile i katalogu z plikami X-Y.pbf na poziomie z12. Dane ZTM Gdańsk i ZKM Gdynia na CC BY. Kolej z PKP PLK w przetworzeniu Mikołaja Kuranowskiego, MZK Wejherowo z mkuran.pl. Linki do operatorów i daty pobrania są dostępne w oknie Rozkłady.

## Zasady wyszukiwania

Graf czasowy jest indeksowany wg odjazdu dla aktywnych dni. Każda runda rozszerza warianty o kolejny pojazd. Osobne funkcje oceniają przyjazd z ryzykiem, absurd i czas w ruchu. Przeszukiwanie wiązkowe zachowuje zróżnicowanie przestrzenne. Nie gwarantuje optimum globalnego. Horyzont jednego zapytania wynosi dobę. Unikanie powtórzeń wykorzystuje pary sąsiednich miejsc, na głównej linii kolejowej także odcinki pomijane przez pociągi szybsze.

Przejścia są szacowane z odległości, mnożnika 1,35, prędkości 1,18 m/s i buforów na zmianę peronu lub pojazdu. Nie gwarantują dostępności przejścia w terenie. Transport indywidualny to oszacowanie na podstawie OSRM, bez zamawiania pojazdu i informacji o jego dostępności. Śledzenie jest związane z otwartą kartą. Ocena terminu i ryzyka jest heurystyczna. Lokalna historia pomiarów obejmuje ostatnich 30 odczytów, do 7 dni. Nie jest pełną statystyką punktualności.

## Wyszukiwarka i kolejne odjazdy

Formularz zaczyna z pustymi polami. Podpowiedzi pochodzą z maksymalnie 20 wyszukiwań w bieżącej przeglądarce. Wybranie mapy z pola przypisuje wskazany punkt bezpośrednio do tego pola. Dotknięcie mapy poza tym trybem otwiera wybór początku lub celu. W promieniu 18 m od przystanku używany jest najbliższy przystanek.

Wyniki są ładowane partiami po 12, jeśli rozkład na to pozwala. W trybie najszybszym liczy się rzeczywisty moment wyjścia, z uwzględnieniem dojścia do pojazdu. Późniejsze kursy tej samej linii mają odrębne identyfikatory. Połączenia z tej samej minuty mogą rozszerzyć partię. W pozostałych trybach każda partia zachowuje własną punktację. Następna zaczyna się po najpóźniejszym wyjściu widocznym w poprzedniej. Testy poleceniem node scripts/planner-flow.mjs obejmują historię punktów, odjazdy SKM, brak powtórzeń, odświeżanie i przejście przez północ.
