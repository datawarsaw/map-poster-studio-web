# Cartographication · przegląd wydania UX

**Stan 2 stycznia 2027.** Gałąź `feat/cartographication-ux-redesign` do decyzji właściciela. Bez publikacji, zmian serwera pilotażu i prac nad P23. [Prototyp](https://www.figma.com/proto/qDZ7nQshMCdYez2jl4izFu/Map-Poster-Studio?page-id=41-585&node-id=46-694) · [badanie 11 produktów](research.md) · [audyt](audit.md) · [rejestr 307 pozycji](controls.csv) · [porównanie wariantów](design.md) · [wdrożenie i rollback](release.md).

## Zadanie i wyniki

Pierwsze wejście bez zapisanego projektu. Każda aktywacja przycisku lub odnośnika liczy się raz. Pomiar kończy się rozpoczęciem pobrania przez przeglądarkę. Nie obejmuje systemowego okna zapisu ani przewijania. Osobno sprawdzono, czy pobrane pliki faktycznie są poprawne.

| Scenariusz | Przed, edycja / PDF | Po, edycja / PDF |
|---|---:|---:|
| Warszawa z galerii City Maps, Vistula | 3 / 4 | 2 / 4 |
| Warszawa Metro & Trams | 2 / 3 | 2 / 4 |
| Inny widoczny gotowy wzór | zależnie od typu | 3 / 5 |
| Start bez wyboru, starsza domyślna mapa Ivory | 0 / 1 | 0 / 2 przez `?edit=1` |

Przejście do eksportu kosztuje Transit jedno dodatkowe kliknięcie. Nowy ekran pozwala sprawdzić format i rozmiar. Główna strona startuje od galerii. Wyszukanie dowolnego adresu, import i edycja mogą wymagać dodatkowych kroków. W aplikacji przyciski przesuwania, przejście do biblioteki i dostęp do importów mają pierwszeństwo przed dokładnym odtworzeniem każdego detalu Figmy. Cofnięcie jest dostępne przy zastąpieniu projektu, wersje w My Studio. Ogólna para Undo/Redo z makiety nie jest wdrożona.

### Jednocześnie widoczne kontrolki panelu

| Okno | City Maps | Transit Gallery | Wysokość panelu po zmianie |
|---|---:|---:|---:|
| 360 × 800 | 8 → 3 | 7 → 3 | 296 |
| 390 × 844 | 8 → 3 | 7 → 3 | 312 |
| 430 × 932 | 10 → 4 | 8 → 3 | 336 |
| 768 × 1024 | 12 → 4 | 10 → 3 | 336 |
| 1024 × 768 | 17 → 7 | 16 → 8 | 702 |
| 1366 × 768 | 17 → 7 | 16 → 8 | 692 |
| 1440 × 960 | 19 → 8 | 19 → 8 | 884 |
| 1920 × 1080 | 21 → 8 | 19 → 8 | 1004 |

Chromium, DPR 1, CSS px, stan początkowy, test środka elementu metodą elementFromPoint. W obu wersjach obszarem liczenia był #panel, bez sterowania na mapie. Nowy pasek nawigacji z akcjami projektu jest poza panelem. Redukcja 50–70% dotyczy panelu. Nie należy jej odnosić do wszystkich elementów całej strony. Poprzednio jego scrollHeight dla 1440 px wynosił 10 153 i 10 368 px. Dzisiaj panel ma stałą wysokość i osobny przewijany obszar. W tym samym oknie zawartość początkowa zajmowała 789 px, z dolnym polem akcji 884 px. Wysokość rośnie wewnątrz po rozwinięciu szczegółów.

### Wydajność

Mediany pięciu prób dla każdej strony w obu wersjach, 30 otwarć łącznie. Chromium, 1440 × 960, nowy kontekst i wyłączony service worker, ten sam lokalny serwer, naprzemienna kolejność. Punkt odniesienia 94326e8. Czas plakatu to pierwsza klatka po ustawieniu rozmiaru canvas z gotowym widocznym plakatem. Pomiar przesunięć i żądań kończył się ok. 1,2 s po gotowości. FCP oznacza pierwsze wyświetlenie treści.

| Widok | FCP, ms | Plakat, ms | CLS | Żądania | Transfer, MB |
|---|---:|---:|---:|---:|---:|
| Edytor City, ?edit=1 | 356 → 332 | 1287 → 1343 | 0,02 → 0,06 | 82 → 84 | 4,51 → 4,41 |
| Transit Warszawa | 460 → 408 | 1734 → 1504 | 0,21 → 0,05 | 86 → 86 | 5,81 → 5,67 |
| gallery.html | 276 → 448 | — | 0,20 → 0,03 | 90 → 55 | 4,57 → 2,05 |

Miasto potrzebowało o 56 ms więcej do gotowej mapy, Transit o 229 ms mniej. W galerii spadł transfer, pierwsza treść pojawiła się o 172 ms później. Nie ma podstaw do wnioskowania o przyśpieszeniu na każdym urządzeniu. Pomiary są laboratoryjne i dotyczą warstwy układu po optymalizacji, przed ostatnią korektą wznowienia projektu i zastępczych fontów w trybie offline. Nie mierzono czasu odpowiedzi publicznego serwera ani drukarni.

## Review i regresje

Poniższe usterki znaleziono w implementacji roboczej. Niezależny przegląd w osobnej sesji w trybie odczytu uzupełniły testy przeglądarkowe, kontrola grafu prototypu oraz ręczne porównanie obrazów z Figmą. Tylko właściciel zmian edytował kod.

| Priorytet | Objaw | Rozwiązanie i kontrola |
|---|---|---|
| P0 | Przeniesienie sekcji poza dokument zatrzymywało inicjalizację | Sekcje zachowują połączenie z DOM. Powtórne otwarcia w trzech silnikach. |
| P0 | Cofnięcie do A mogło zapisać A pod identyfikatorem B | Przywracana jest również tożsamość wersji. Import i reset odłączają poprzedni zapis. |
| P1 | Powrót z galerii tworzył kopie, wznowienie niepotrzebne rewizje | Tożsamość w obrębie karty, odczyt rewizji z IndexedDB. Dwa wznowienia bez edycji utrzymały wersję 1. Edycja dała wersję 2. |
| P1 | Zapis z dwóch kart lub usunięcie projektu w innej karcie | Porównanie wersji i zapis w jednej transakcji. Wyścig dwóch zapisów dał jeden sukces i jeden StudioConflictError. Usunięty projekt nie pojawił się po odświeżeniu. |
| P1 | Po zmianie stylu nie można było przywrócić odznaczonej trasy | W trakcie edycji źródłowa lista jest zachowana. Test 21 z 22 tras po zmianie stylu. Po ponownym wczytaniu pliku dostępna jest zapisana geometria. |
| P1 | Dotyk wymagał przeciągania, błąd pobrania sieci mógł zgubić widok regionalny | Menu Move, przywracanie danych regionalnych i kopia poprzedniego szkicu w obrębie karty. |
| P1 | Podglądy podróży nie miały wymaganych pustych warstw | Uzupełniono strukturę dla istniejącego renderera. 15 podróży i 5 ilustracji przeszło kontrolę rysowania. |
| P2 | Utrata sieci przed załadowaniem próbek krojów powodowała dwa błędy zasobów | Bez kontrolera cache próbki mają lokalny krój zastępczy. Powtórzenie scenariusza offline zakończyło się pobraniem PDF bez błędów konsoli. |

**Przeglądarki.** 8 szerokości × Chromium, Firefox i WebKit × 2 produkty. 48 przejść od wyboru przez edytor do eksportu i powrotu, bez poziomego przewijania w tych widokach. Powtarzalny skrypt [qa/redesign.py](../../qa/redesign.py). W środowisku testowym użyto lokalnych binariów tych samych silników, a pobrania weryfikowano osobno. Wszystkie adresy testowe miały pilot_qa=1. Lokalny endpoint statusu zwracał wyłączoną kartę badania.

**Dostępność.** 14 skanów axe na 390 i 1440 px obejmowało galerię, wybór, edycję i eksport obu typów. Zero zgłoszonych naruszeń w skanowanym zestawie A/AA. Przejście klawiaturą Tab i Enter do wyszukiwania, obsługa Escape, zmiana sekcji, sterowanie mapą oraz zwijanie panelu objęte próbami interakcji. Nie stanowi to certyfikacji WCAG 2.2 AA.

**Dane i dokumenty.** Wyszukano Paryż, Tokio, Kraków, Helsinki i współrzędne Warszawy. Sprawdzono zmianę stylu, koloru, tytułu, orientacji, lokalny zapis i ponowne otwarcie, powrót z galerii, trzy osobne szkice, odmowę przyjęcia uszkodzonego JSON, odczyt trzech plików z wersji bazowej, cache offline i symulowany błąd danych sieci. Dla obu warszawskich wzorów porównanie binarne BEFORE i AFTER potwierdziło identyczne PDF A3, PNG 3508 × 4961 px przy 300 dpi i JSON. Wygenerowano też SVG. Obejrzano wizualnie plakaty i obie strony PDF po rasteryzacji.

**Pozostałe funkcje.** Otwarto przykłady metra w Warszawie, tramwajów w Krakowie i linii w Helsinkach, obie kolekcje historyczne, podróż Helsinki–Tampere, ilustrację Helsinek, Coach Atlas Finlandii, budynki Helsinek i Santa Claus Express. Próby kontrolne obejmowały wybór trybu 3D Relief, otwarcie Memory Maps, Collections i Mockup & Print oraz wejście do Outdoor, Travel Stories, Personal story i My Places. To test dostępu do modułów. Nie potwierdza każdej kombinacji ustawień, zewnętrznych usług ani kompletności modelu wysokości.

## Pozostałe punkty decyzji

- **P2** Sprawdzić czas pierwszej treści galerii na rzeczywistym łączu mobilnym. Obserwować wpływ nowej drogi wejścia na interpretację pilotażu niezależnie od poprawności technicznej licznika.
- **P2** Przed deklaracją zgodności rozszerzyć przegląd o czytnik ekranu, powiększenie, urządzenia fizyczne oraz wszystkie dialogi narzędzi specjalistycznych. Porównać wcześniejszą i nową wersję w aktualizowanych kartach na środowisku przedprodukcyjnym.
- **P3** Ujednolicić nazewnictwo i typografię narzędzi specjalistycznych. Dalsze propozycje dla Metro, Tram i My Line są w audycie.
- Brak badania z udziałem użytkowników i fizycznego wydruku. Dodatkowe propozycje lokalnej gałęzi exp/1000x-journey pozostają oddzielne. Żadna część niniejszego wydania nie zamyka bramek P23.
