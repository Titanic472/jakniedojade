# JAKNIE

Wersja webowa do testów tras po Trójmieście i okolicach. Interfejs React / Vinext, serwerowe trasy HTTP na Cloudflare Worker, wyszukiwanie w osobnym Web Workerze. Do działania wymagane jest wsparcie DecompressionStream, współczesna przeglądarka i JavaScript.

## Uruchomienie

Node 22.13+ lub 24, npm ci, npm run dev. Wydanie przygotowuje npm run build. W katalogu public/data są spakowane przetworzone dane. Nie potrzeba kluczy API ani lokalnej bazy PostgreSQL.

## Instalacja na urządzeniu

Otwórz **Pomoc** pod ikoną znaku zapytania. Na dole wybierz **Zainstaluj JAKNIE**. Aplikacja otworzy instalator przeglądarki lub wyświetli instrukcję dla urządzenia. Na iPhonie i iPadzie w Safari wybierz **Udostępnij**, potem **Do ekranu głównego**. Jeśli urządzenie pokazuje opcję **Otwórz jako aplikację www**, włącz ją.

Wydanie produkcyjne korzysta z HTTPS i zakresu od katalogu głównego. Podczas pierwszej wizyty połącz się z siecią. Po zapisaniu pakietu przez przeglądarkę planer może uruchomić się z lokalną mapą regionu i rozkładami w ich okresie obowiązywania. Wyszukiwanie adresów, dokładne trasy drogowe, zewnętrzne kafelki, aktualizacje i dane na żywo wymagają połączenia. Wyczyszczenie danych witryny może usunąć zapisany pakiet.

Wtyczka scripts/vite/planner-pwa.ts buduje dokument offline z tym samym komponentem planera. Wygenerowany sw.js pobiera wyłącznie określone pliki statyczne, omija API, a po udanym odnowieniu pakietu wycofuje poprzednią kopię. Do sprawdzenia gotowej kompilacji służy `node scripts/pwa-check.mjs`. Ikony PNG można ponownie wygenerować z logo poleceniem `node scripts/icons.mjs`.

## Weryfikacja

Uruchom node scripts/check.mjs w katalogu głównym. Regresja dotyczy wersji GTFS z grudnia 2026 i wyjazdów 22 grudnia. Opcjonalny argument wskazuje katalog z oryginalnymi odpowiedziami GTFS-RT o nazwach both, updates.pb, gdynia-tripUpdates. Uruchom node scripts/probe.mjs, aby porównać trasy i czasy wyszukiwania. Po zmianie danych wydania dobierz aktualny dzień i zaktualizuj jawne oczekiwania testów.

Dodatkowe testy uruchamiają polecenia `node scripts/timetable-check.mjs`, `node scripts/stream.mjs` i `node --import tsx scripts/times.jsx`.

## Rozkłady jazdy

Wybierz ikonę kalendarza obok historii. W zakładce Linia wpisz np. 168 lub SKM RE3. Zakładka Przystanek zawiera tablice konkretnych stanowisk. W zakładce Pociąg można też wpisać fragment nazwy lub numeru pociągu. Wybór dnia dotyczy planowego odjazdu z danego miejsca. Odjazd o 24:10 należy do tablicy następnego dnia, a w pełnym kursie ma dopisek +1. Na stacjach spoza obszaru planera widoczne są wyłącznie pociągi obsługujące region.

Moduł public/timetable.js buduje indeksy w Web Workerze. Do otwarcia kursu służą identyfikator źródła, identyfikator kursu i data jego rozpoczęcia. public/engine.js wylicza czasy planowe i aktualne dla całego kursu przed wybraniem odcinka pasażera. Widok kursu i tablice odświeżają się po nowych danych. Na mapie linie bez dostępnej geometrii łączą kolejne znane przystanki. Pojazd bez jednoznacznego powiązania z kursem można obejrzeć w dymku. Kolory objaśnia pomoc.

## Dane i odświeżanie

- lib/feeds.js zawiera dozwolone adresy źródłowe. Serwer pośredniczy w pobieraniu danych i zapytaniach do Photon oraz OSRM. Aplikacja wysyła do routing.openstreetmap.de współrzędne końców odcinków pieszych oraz wybranych odcinków drogowych. Wyłączenie chodzenia i transportu indywidualnego zatrzymuje te zapytania. Usługa publiczna nadaje się do testów przy niewielkim obciążeniu. Przy większym ruchu skonfiguruj własny serwer OSRM w app/api/road/route.js.
- public/compiler.js czyta ZIP, calendar_dates, trasy, kursy, czasy i geometrie. Obsługuje konkretne cztery źródła z kalendarzem w calendar_dates.txt. Pozycje pociągów ograniczono geograficznie do regionu. Perony i tory są przypisane do postoju. Godziny powyżej 24 są zachowane.
- node scripts/timetable.mjs pobiera pliki i buduje migawkę dla nowych użytkowników. Opcjonalny katalog wejściowy z polish_trains.zip, gtfs.zip, gtfsgoogle.zip i wejherowo.zip umożliwia import offline.
- Przeglądarka po uruchomieniu, wznowieniu karty i w trakcie używania sprawdza aktualność co cztery godziny. Po zmianie ETag lub Last-Modified pobiera archiwum, sprawdza rozmiar i spójność, kompiluje graf i buforuje źródło w IndexedDB. Brak połączenia nie usuwa ostatniego poprawnego pliku. Każdy kurs musi mieć kalendarz na konkretny dzień.
- Tablice PKS Gdańsk 854 i 856 obejmują 111 kursów. W kolumnie PKS6_19 źródło dwukrotnie podaje późniejszy przystanek z wcześniejszą godziną. Ten kurs pominięto. Dla 40 nazw przystanków brak współrzędnych. Mają godziny w rozkładzie, a mapa i planer korzystają z postojów o znanej lokalizacji. Skrypt scripts/kolbudy.py czyta wynik pdftotext -layout dla wydania od 02.11.2026. Przy zmianie wydania lub po 12.01.2027 trzeba zweryfikować nową tabelę i kalendarz. Nie ekstrapolować. Aplikacja sprawdza identyfikatory tabel i w razie wykrytej zmiany wycofuje stare kursy z bieżącej sesji.
- public/realtime.js odrzuca zbyt stare wiadomości. Źródła ZTM i kolejowe są dekodowane z protobuf. Gdynia udostępnia JSON z innymi identyfikatorami, dlatego dopasowanie opiera się na linii, dacie, początku kursu i wspólnym przystanku. Aplikacja odrzuca niejednoznaczne wpisy. Aktualizacje GTFS-RT bez dopasowania nie są prezentowane jako pomiar.
- Mapa poglądowa pochodzi z OpenFreeMap na bazie danych © OpenStreetMap contributors (ODbL) i OpenMapTiles. Skrypt scripts/geography.py wymaga biblioteki mapbox-vector-tile i katalogu z plikami X-Y.pbf na poziomie z12. Dane ZTM Gdańsk i ZKM Gdynia na CC BY. Kolej z PKP PLK w przetworzeniu Mikołaja Kuranowskiego, MZK Wejherowo z mkuran.pl. Linki do operatorów i daty pobrania są dostępne w oknie Rozkłady.

## Filtry i duża liczba przesiadek

Minimum i maksimum są niezależne. Dla dokładnie 20 przesiadek ustaw oba pola na 20. Można to zrobić jednym przyciskiem po wpisaniu liczby. Każda zmiana kursu wymaga możliwości wejścia, wyjścia i dotarcia do kolejnego pojazdu. Zmiana na inny kurs tej samej linii liczy się jako przesiadka. Przejazd tym samym kursem przez punkt pośredni nie zwiększa licznika.

Dystans w km obejmuje wszystkie odcinki trasy. Można używać ułamków kilometra. Czas pieszo sumuje dojście, przejścia i dojście do celu. Jeden przejazd oznacza jeden kurs rozkładowy od odjazdu na przystanku wejścia do przyjazdu na przystanek wyjścia wraz z postojami. Limity czasu pojedynczego przejazdu dotyczą każdego takiego kursu. Dodatnie minimum wymaga skorzystania z komunikacji. Wszystkie czasy podaje się w minutach. Silnik sprawdza je w sekundach, przed zaokrągleniem na karcie. Opcjonalne limity działają też w innych trybach. Przy śledzeniu pozostałego fragmentu trasy pomijane są minima dotyczące całej podróży.

Przy minimum od 5 przesiadek w trybie Najgorzej, przy jawnym maksimum od 10 lub w armagedonie bez maksimum silnik zachowuje jednocześnie warianty z wczesnym przyjazdem, warianty z dobrym dojazdem do celu i objazdy. Do oszacowania czasu na ostatnie przejazdy używa wzorców tras przeglądanych od celu. Rozkład, dostępność przystanków, ograniczenia i dane na żywo sprawdza w przód. Przy wymaganym minimum nie kończy przed zebraniem odpowiedniej liczby kursów, o ile istnieją dalsze stany do rozwinięcia. Podczas wyszukiwania przez punkty pośrednie sprawdza też proporcjonalny podział przesiadek pomiędzy etapy.

Próba regresyjna w dołączonym rozkładzie — 28.12.2026, 08:00, Wejherowo → Gdańsk Główny, Dlaczego?, poziom 4, minimum i maksimum 20 przesiadek, czas do 360 minut, 0 minut pieszo, zakaz powtarzania odcinków. Test `node scripts/absurd.mjs` porównuje każdy przejazd z pełnym kursem i sprawdza również 30 przesiadek, punkt pośredni oraz nowe filtry. `node scripts/stream.mjs` weryfikuje strumieniowanie i ponowne przeliczenie.

## Jak punktujemy Najgorzej

Podstawę B stanowi suma poniższych składników.

| Składnik | Punkty |
| --- | ---: |
| Minuta całej podróży, wraz z oczekiwaniem | 0,56 |
| Minuta poza ruchem, w tym oczekiwanie przed pierwszym odjazdem | 0,52 |
| Kilometr ponad dystans w linii prostej | 1,3 |
| Przesiadka | 10 |
| Każde 95 m oddalenia się od celu | 1 |
| Każdy odrębny rodzaj komunikacji publicznej | 6 |
| Przejechany odcinek między kolejnymi przystankami | 0,38 |

Do punktacji służą odległości między przystankami i długości odcinków drogowych. Filtr dystansu sprawdza długość wynikową, uwzględniając geometrię linii, jeśli jest dostępna. Oddalanie liczy wyłącznie dodatnie zmiany odległości od celu podczas kolejnych przejazdów. Czekanie obejmuje też zadany pobyt poza pojazdem. Przy wczytywaniu wcześniejszych połączeń początek liczymy od wyjścia.

| Wariant | Premia dodawana do B |
| --- | --- |
| Dlaczego? | 0,2 × B |
| Dookoła świata | 4 pkt za nadłożony km i 1 pkt za każde 60 m oddalania się od celu |
| Nie zdążysz | 40 pkt za przesiadkę z efektywnym zapasem poniżej 120 sekund |
| Ostatni kurs | 2 pkt za minutę poza ruchem, niezależnie od pory dnia |
| Transportowy chaos | 42 pkt za każdy rodzaj komunikacji, 14 pkt za każdego przewoźnika i 14 pkt za każdą różną parę przewoźnika i linii |

Zapas na przesiadkę pozostaje po odjęciu czasu przejścia i wymaganego bufora. Do oceny ryzyka przy braku aktualizacji można dodatkowo odjąć historyczne opóźnienie poprzedniego kursu, maksymalnie 20 minut. Taka korekta wpływa na premię, ale nie pozwala ominąć warunków przesiadki.

Przy D równym odległości start–cel w linii prostej w kilometrach progi czasu wynoszą kolejno max(40, 20 + 2D), max(90, 45 + 3D), 200 i 1440 minut. Za każdą minutę ponad próg odejmujemy 3 pkt. Preferowane linie dają dodatkowo 3 pkt za przejazd, do 6 pkt. Poziom wpływa też na sposób przeszukiwania sieci. W zwykłym wyszukiwaniu po zebraniu co najmniej trzech propozycji pierwsze trzy poziomy mogą zakończyć szukanie po 3, 5 i 8 przejazdach, przy zachowaniu wymaganej liczby przesiadek. Długie łańcuchy korzystają z odrębnej metody opisanej wyżej.

Porządek wynika z punktacji w obrębie partii. Prezentowana ocena absurdu od 1 do 100 jest niezależnym skrótem. Do 12 dodajemy czas całkowity w sekundach podzielony przez 360, 6 za przesiadkę, czas oczekiwania w sekundach podzielony przez 270, oddalanie w metrach podzielone przez 470 i 0,45 za każdy nadłożony kilometr. Zaokrąglamy wynik i ograniczamy do skali.

## Zasady wyszukiwania

Graf czasowy jest indeksowany wg odjazdu dla aktywnych dni. Każda runda rozszerza warianty o kolejny pojazd. Osobne funkcje oceniają przyjazd z ryzykiem, absurd i czas w ruchu. Przeszukiwanie wiązkowe zachowuje zróżnicowanie przestrzenne. Nie gwarantuje optimum globalnego. Domyślnie okno wyszukiwania wynosi dobę. Dłuższy podany limit rozszerza okno w granicach rozkładów i może znacznie zwiększyć zużycie pamięci przeglądarki. Unikanie powtórzeń wykorzystuje pary sąsiednich miejsc, na głównej linii kolejowej także odcinki pomijane przez pociągi szybsze.

Wariant ekstremalny uzupełnia listę alternatyw o przeszukiwanie odjazdów do najlepszego znalezionego przyjazdu. Uwzględnia wyprzedzanie kursów, dostępność peronów, odwołania, dojścia i ograniczenia. Kryteriami są kolejno czas przyjazdu, liczba przesiadek i preferencje linii. Unikane linie są wykluczane. Bez terminu w trybie ruchu przy tym samym czasie przyjazdu silnik minimalizuje oczekiwanie po wyjściu, a dalej preferuje późniejsze wyjście. Przedziały z terminem nadal wykorzystują funkcję punktującą czas w ruchu.

Przejścia między przystankami są wyszukiwane do 500 m w linii prostej. Dojścia początkowe i końcowe obejmują przystanki w promieniu 730 m od przystanku lub 1600 m od wskazanego punktu. OSRM sprawdza odcinki znalezionych tras. Po ustaleniu długości silnik przelicza czasy i połączenia. Domyślne prędkości to 5 km/h i 15 km/h. Dwa kolejne błędy lub upływ budżetu 25 s przerywają zlecanie nowych zapytań pieszych. Niepotwierdzone dojścia korzystają z odległości pomnożonej przez 1,25 i są podpisane jako szacunkowe. W obrębie jednej stacji dane peronów zastępują nieznaną geometrię wewnętrzną. Dla tej samej platformy i przystanku domyślny zapas wynosi 0 min w wariancie ekstremalnym lub 1 min w pozostałych, przy nieznanym lub zmienionym peronie 2 min. Dla innych przystanków obowiązuje czas marszu. Indywidualne ustawienie zastępuje globalne, także przy wartości 0.

Wyszukiwanie przez punkty pośrednie rozwija do pięciu dojazdów na etap i uwzględnia czasy pobytu. Limity są sprawdzane dla połączonej podróży. Dla trasy złożonej, ścisłych ograniczeń lub niepełnej geometrii możliwe jest pominięcie lepszego wariantu. Brak zapasu może oznaczać ryzykowną przesiadkę.

Transport indywidualny to oszacowanie na podstawie OSRM, bez zamawiania pojazdu i informacji o jego dostępności. Śledzenie jest związane z otwartą kartą. Ocena terminu i ryzyka jest heurystyczna. Lokalna historia pomiarów obejmuje ostatnich 30 odczytów, do 7 dni. Nie jest pełną statystyką punktualności.

## Wyszukiwarka i kolejne odjazdy

Formularz zaczyna z pustymi polami i bieżącą godziną w Polsce. Do ręcznego wyboru czasu godzina aktualizuje się co minutę. Podpowiedzi pochodzą z maksymalnie 20 wyszukiwań w bieżącej przeglądarce. Wybranie mapy z pola przypisuje wskazany punkt bezpośrednio do tego pola. Dotknięcie mapy poza tym trybem otwiera wybór początku lub celu. W promieniu 18 m od przystanku używany jest najbliższy przystanek.

Można otworzyć każdą gotową trasę podczas wyszukiwania. Worker przekazuje partie po 1–3 propozycje, gdy potwierdzi dojścia. Ostateczne uporządkowanie wyników zachowuje otwartą trasę. Gdy wynik jest pusty, przycisk późniejszych połączeń przesuwa początek wyszukiwania o 5 minut. W tle planer dopełnia listę do około 30 propozycji, jeśli pozwalają na to rozkłady i filtry. Wcześniejsze i późniejsze odjazdy wczytuje się przyciskami na obu końcach listy. Każde kliknięcie wstecz sprawdza poprzednie 5 minut. Granica przesuwa się również po pustym wyniku. Przedziały łączą się bez przerw i zachowują dzień kursowania przy przejściu przez północ. W trybie najszybszym liczy się rzeczywisty moment wyjścia, z uwzględnieniem dojścia do pojazdu. Późniejsze kursy tej samej linii mają odrębne identyfikatory. Połączenia z tej samej minuty mogą rozszerzyć partię. W pozostałych trybach każda partia zachowuje własną punktację. Następna zaczyna się po najpóźniejszym wyjściu widocznym w poprzedniej. Testy poleceniem node scripts/planner-flow.mjs obejmują historię punktów, odjazdy SKM, brak powtórzeń, odświeżanie i przejście przez północ.

## Pozycja i śledzenie

Po udzieleniu zgody niebieski punkt i okrąg pokazują ostatni odczyt i jego dokładność. Aktualizacja pozycji nie przesuwa mapy. Przy widocznej karcie pomiary z ostatnich dwóch minut są przechowywane w pamięci. Śledzenie nie zapisuje ich w historii. Ręczne wyszukanie podróży z bieżącej pozycji nadal zapisuje wybrany punkt w historii. Przy wyznaczaniu dojścia z lokalizacji urządzenia stosujemy tę samą usługę wyznaczania drogi co dla innych punktów.

Śledzenie uwzględnia rozkład, dostępne prognozy oraz dokładność i ruch urządzenia. Pomiar starszy niż minuta lub o dokładności gorszej niż 100 m nie służy do rozpoznawania przejazdu. Odcinki między przystankami uzupełniają geometrię GTFS. W trakcie prawdopodobnej jazdy sprawdzamy alternatywy od zaplanowanego miejsca wysiadania. Dopiero powtarzające się precyzyjne odczyty z dala od trasy uzasadniają przeliczenie z GPS podczas planowego przejazdu. To ocena przybliżona. Alternatywę wybiera użytkownik.

Testy `node scripts/journey.mjs` i `node scripts/stream.mjs` obejmują m.in. niepoprawne geometrie, opóźnienie, utratę przesiadki, puste wyniki, aktualizowanie częściowych list i trasy przez punkt pośredni.

## Godziny i mapa na żywo

Kolory linii pochodzą z pól route_color i route_text_color. Gdy ich brak, działają kolory domyślne. Gwiazdki przy liniach i przystankach są zapisywane lokalnie i przenoszą ulubione na początek listy. Na mapie kolory pojazdów mają osobną skalę opóźnienia. Do 60 sekund etykieta pozostaje zielona, dalej przechodzi płynnie przez żółty, pomarańczowy i czerwony do bordowego.


Rozkład i aktualizacja dotyczą osobno każdego odjazdu i przyjazdu. Przekreślona godzina to plan, a poniżej znajduje się pomiar lub prognoza przewoźnika. Zieleń wymaga informacji o punktualności. Niepotwierdzone godziny zgodne z rozkładem w kolejowych prognozach pozostają neutralne. Dla SKM wyświetlamy oznaczenie linii z rozkładu, np. SKM S1 albo SKM R31. Poszczególne linie można preferować lub wykluczyć przez wpisanie ich oznaczeń w filtrach.

W selektorze na mapie można wybrać wszystkie pojazdy, tylko te z trasy lub wyłączyć warstwę. Wybór pozostaje w przeglądarce. Odświeżanie pojazdów i czasów nie zmienia widoku mapy. W trybie trasy dopasowanie wymaga źródła, dnia kursowania i identyfikatora kursu. Dla Gdyni powiązanie ze statycznym kursem wymaga jednoznacznego dopasowania linii, odjazdu, daty i dostępnych informacji o przystanku. Pojazd ze świeżą pozycją GPS bez jednoznacznego powiązania z kursem pojawia się wyłącznie w widoku wszystkich pojazdów. Pomiar GPS wygasa po 4 minutach.

[PolishTrainsGTFS](https://mkuran.pl/gtfs/) publikuje czasy przejazdu z PKP PLK w formacie GTFS-Realtime. Korzystamy z bezwzględnych czasów zdarzeń i uwzględniamy zmianę dnia w strefie Europe/Warsaw. Źródło nie dostarcza GPS pociągów. Znacznik z przerywaną ramką pokazuje ostatnią potwierdzoną stację i czas zdarzenia. Ze względu na zwłokę publikacji uwzględniamy pomiary sprzed maksymalnie 12 minut przy świeżości samego pliku do 4 minut. Między stacjami nie wyliczamy fikcyjnej pozycji.

## Porównanie z Jakdojade

Poniższe wyniki JAKNIE pochodzą z dołączonej migawki GTFS i testu `node scripts/arrival.mjs`. Do odtworzenia wybierz 22 grudnia 2026, czas Warszawy, profil ekstremalny, 5 przesiadek, 30 min pieszo, wszystkie linie i przewoźników, bez pojazdów indywidualnych. Porównuj te same stacje kolejowe oraz kategorie pociągów, także dalekobieżne. Test działa bez bieżących prognoz. W trakcie testów aplikacji zapisz też daty rozkładów i ewentualne opóźnienia. Kolumna Jakdojade jest przeznaczona do ręcznego uzupełnienia.

| Początek | Cel | Szukaj od | Przyjazd JAKNIE | Linie | Jakdojade |
| --- | --- | --- | --- | --- | --- |
| Wejherowo | Gdańsk Główny | 08:00 | 09:06:30 | S1, EIP | — |
| Gdańsk Główny | Gdynia Główna | 08:00 | 08:33 | TLK | — |
| Reda | Gdańsk Port Lotniczy | 07:25 | 08:50 | S1, IC, S2 | — |
| Gdańsk Port Lotniczy | Wejherowo | 08:45 | 10:00 | S2, IC | — |

Pozostałe testy uruchom w katalogu projektu po instalacji zależności.

```sh
node scripts/settings.mjs
node scripts/preferences.mjs
node scripts/planner-flow.mjs
node scripts/check.mjs
node scripts/live-check.mjs
node scripts/paging.mjs
node scripts/realtime.mjs
node scripts/stream.mjs
node --import tsx scripts/times.jsx
```

Dane syntetyczne w scripts/toy.mjs służą wyłącznie testom regresji. Testy celowo sprawdzają też późniejszy kurs tej samej linii, odwołanie, utraconą przesiadkę przy dłuższej drodze OSM i zachowanie w razie braku geometrii. Przeglądarka przywraca ostatni tryb i zatwierdzone filtry z localStorage. Przewoźnicy, linie, prędkości i zapasy na przesiadki są wspólne. Limity, wariant i wybrana godzina przyjazdu są zapamiętywane osobno dla każdego trybu. Nowe wyszukiwanie zaczyna się z pustymi punktami oraz aktualnym domyślnym terminem wyjazdu. Motyw zmienisz ikoną ekranu, słońca lub księżyca w górnym pasku.
