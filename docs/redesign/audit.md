# Audyt, architektura i decyzje

**Punkt odniesienia** · 1 stycznia 2027, [94326e8](https://github.com/datawarsaw/map-poster-studio-web/tree/94326e882f6ee32b7b60e17b60d0950da9828295). Pliki index.html oraz gallery.html z [produkcji QA](https://posters.wds.quest/?pilot_qa=1) i [galerii QA](https://posters.wds.quest/gallery.html?pilot_qa=1) zgadzały się bajt po bajcie z kopią. Zrzuty wykonano w czystych profilach Chromium, w rozdzielczości logicznej, przy DPR 1. Pierwsze pomiary wykonano na serwerze statycznym bez API. Żądanie statusu badania zwracało tam 404 i karta nie była wyświetlana. Na działającym API karta w galerii dodawała ok. 302 px przy szerokości 1440 i 401 px przy 390. Porównanie lokalne korzysta z osobnego serwera testowego ze stanem badania wyłączonym. Żadnych odpowiedzi uczestników ani zmian przełącznika na produkcji.

## Co dzisiaj się dzieje

- Domyślna Warszawa jest gotowa bez wyboru i pozwala zapisać PDF jednym kliknięciem. Nowa osoba nie dowiaduje się z niej, że ma do dyspozycji kolekcje. Pierwszy czerwony przycisk „Transit Poster Studio” rozpoczyna pojedynczy przejazd, a „Transit Gallery” z pełnymi sieciami znajduje się daleko poniżej.
- W galerii historyczne sieci i pociągi, Metro, Tram, My Line, podróże i ilustracje są przed oboma wiodącymi produktami. Przy 390 px nagłówek Transit jest na pozycji 37 027 px, City Maps na 42 994 px. Przy 1440 px odpowiednio 10 912 i 12 805. Liczba kliknięć nie obejmuje szukania wzrokiem ani przewijania.
- Kliknięcia od wejścia na stronę główną do edycji konkretnego wzoru Warszawy z galerii i pobrania PDF sprawdzono w Chromium. City Maps wymagało 3 i 4 aktywacji (galeria, wzór, potwierdzenie, zapis). Transit wymagało 2 i 3 (galeria, wzór, zapis). Bezpośrednie otwarcie domyślnej mapy Ivory to osobny scenariusz 0 i 1. Nie należy deklarować przyśpieszenia każdego wejścia przez dodanie ekranu wyboru.
- Równocześnie dostępne były trzy sposoby edycji tekstów i orientacji, pięć akcji eksportowych, opcje gór, dokumentów kolejowych i rozkładów przy zwykłej mapie. Pole lokalizacji powtarzało wyszukiwanie ulicy i osobny formularz współrzędnych. Osobne sterowanie orientacją i podpisami w My Line powielało wspólne właściwości.
- Miniatury podróży i miast nordyckich były uproszczonymi rysunkami. Do sieci z gotowego pliku nie był dołączony katalog importu, więc „Select routes” pozostawało ukryte. Wybór City Maps zależał od zapisu w sessionStorage. Zablokowany magazyn gubił intencję wejścia. Wielokrotne wejścia i powroty porzucały parametr QA.
- W pierwszym widoku mobilnym pięć działań zapisu zajmowało stałą powierzchnię, a przy przewijaniu do edycji przestawał być widoczny cały plakat. Zależnie od szerokości panel miał ok. 10 tys. px długości. W panelu miasta przy 390 px na starcie dostępne wzrokiem były linki i akcje, żadnego pola do edycji miejsca.
- Przy 1440 × 960 i 390 × 844 na ekranach wejściowych axe nie zwrócił naruszeń w badanym zestawie reguł A i AA. Kontrast wymagał dodatkowego sprawdzenia. Sam wynik automatu nie rozstrzyga o WCAG, kolejności nawigacji, czytelności instrukcji czy poprawności pobranego pliku.

## Inwentarz

[Rejestr decyzji dla kontrolek](controls.csv) zawiera 283 wystąpienia w wyrenderowanym panelu bazowym, łącznie z niewidocznymi w danym stanie, przyciskami, odnośnikami, polami plikowymi oraz nagłówkami rozwijanymi. Dodatkowe 24 wiersze opisują typy operacji zależne od danych, np. jedną pozycję trasy i powtarzalny edytor etykiet. Pojedynczych wartości wyboru z list miast, kursów, stacji i nazw gór nie mnożono przez liczbę rekordów. Wyłączony samodzielny moduł badania zachowuje własne kontrolki, zgodę i wycofanie. Rejestr jest mapą decyzji, a nie liczbą kontrolek wyświetlanych jednocześnie.

| Obszar | Zadanie | Umiejscowienie |
|---|---|---|
| Gallery | wybór między ulicami a całą siecią | dwa równorzędne produkty z rzeczywistymi wydrukami |
| City Maps | wyszukaj miasto, współrzędne albo wybierz wzór | Location, Map style, Title & caption, Paper & layout, Advanced settings |
| Transit Gallery | znajdź sieć i wybierz linie | Network, Transit style, Title & caption, Paper & layout, Advanced settings |
| More collections | pojedyncza linia i kolekcje tematyczne | Metro, Tram, My Line, Railway, koleje historyczne, sieci historyczne, Journey Posters, Nordic Destination, Coach Atlas, Memory Maps, Travel Stories, Terrain 3D, Outdoor, Architecture |
| My Studio | wróć do pracy, zapisuj i przenoś | biblioteka, edycja, ulubione, historia, konflikt, zestawy, plik projektu, archiwum ZIP |
| Export | pobierz wybrany format | PDF, PNG, SVG, druk domowy, ustawienia druku, powrót do edycji |
| Preview on a wall | sprawdź wygląd we wnętrzu | wizualizacja niezależna od pliku plakatu |

**Reguły powrotu.** Wejście do eksportu nie odtwarza mapy z linku. Zmiana papieru oddziałuje na ten sam projekt. Wybór gotowca ma pozostawić drogę powrotu do dotychczasowej pracy. Wczytanie nieprawidłowego projektu, brak sieci albo anulowanie importu nie mogą zastępować mapy innym miastem. Nie kodujemy prywatnych współrzędnych i napisów w URL. Bezpośrednie odnośniki do wzorów zawierają wyłącznie ich publiczne identyfikatory.

## Kolejny krok dla dodatkowych kolekcji

| Kolekcja | Do późniejszego prototypu | Dane, ryzyko i warunek zaliczenia |
|---|---|---|
| Metro | Wyeksponować jedną trasę na tle spokojniejszej sieci. Osobno ocenić kontrast stacji przesiadkowych i nazw. | Oryginalny graf i kolory przewoźnika. Warszawa M2 i Helsinki M1, obie orientacje, brak utraty stacji i atrybucji. |
| Tram | Dwa warianty hierarchii — indeks numerów na marginesie oraz pionowy wykaz przystanków z większym odstępem. | Dane Krakowa, Tampere i Helsinek. Najdłuższe etykiety, wydruk próbny A3, brak kolizji z rysunkiem pojazdu. |
| My Line | Pierwszy ekran z wyborem początek → koniec. Datę, dedykację i ilustrację pokazać po rozpoznaniu odcinka. | Zachować kierunek i konkretny kurs, bez domyślania się przesiadek. Osobne badanie użyteczności po decyzji właściciela, bez mieszania z trwającym pilotażem. Cel 8 z 10 samodzielnych zapisów w trzy minuty. |

Najszybszym sprawdzianem wartości będzie test znalezienia właściwego produktu i ukończenia pierwszego plakatu. Zalecany scenariusz porównuje gotową sieć i własną linię, zapis do My Studio i pobranie pliku. To propozycja przyszłego badania, bez wyników od uczestników.
