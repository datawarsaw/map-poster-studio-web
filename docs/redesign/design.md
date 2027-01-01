# Od galerii do wydruku

Rozwinięcie plansz 07A–G, 08A–G i [09](https://www.figma.com/design/qDZ7nQshMCdYez2jl4izFu/Map-Poster-Studio?node-id=37-585) na [osobnej stronie Figma](https://www.figma.com/design/qDZ7nQshMCdYez2jl4izFu/Map-Poster-Studio?node-id=48-904). Oryginały pozostały na miejscu. W prototypie przechodzi się przez przykłady warszawskie. Działania na danych, samodzielna edycja i pobranie odbywają się w aplikacji.

[Prototyp na komputer](https://www.figma.com/proto/qDZ7nQshMCdYez2jl4izFu/Map-Poster-Studio?page-id=41-585&node-id=46-694) · [tablet](https://www.figma.com/proto/qDZ7nQshMCdYez2jl4izFu/Map-Poster-Studio?page-id=41-585&node-id=46-1038) · [telefon](https://www.figma.com/proto/qDZ7nQshMCdYez2jl4izFu/Map-Poster-Studio?page-id=41-585&node-id=46-1208) · [wariant B](https://www.figma.com/proto/qDZ7nQshMCdYez2jl4izFu/Map-Poster-Studio?page-id=41-585&node-id=46-585)

## Porównanie na tym samym zadaniu

Zadanie polega na odnalezieniu sieci Warszawy, sprawdzeniu jej stylu i przygotowaniu PDF A3. Dane w tabeli opisują geometrię i dostępne przejścia w projekcie 1440 × 960. To ocena projektowa, bez uczestników. Liczbę kliknięć podano dla domyślnych ustawień bez zmiany stylu.

| Kryterium | [A · dwa produkty](https://www.figma.com/design/qDZ7nQshMCdYez2jl4izFu/Map-Poster-Studio?node-id=46-694) | [B · gotowe przykłady](https://www.figma.com/design/qDZ7nQshMCdYez2jl4izFu/Map-Poster-Studio?node-id=46-585) |
|---|---|---|
| Pierwszy wybór | Dwie karty, rodzaj mapy i krótki opis | Cztery przykłady, nad nimi cztery filtry |
| Pierwszy edytowalny przykład Warszawy | 2 kliknięcia | 1 kliknięcie |
| Dotarcie do domyślnego PDF | 4 kliknięcia | 3 kliknięcia |
| Odnalezienie innej sieci | Po wyborze produktu widoczna lista sieci | Najpierw rozpoznanie właściwego filtra lub przykładu |
| Wysokość podglądu pionowego A3 w edycji | 736 px, jeden panel obok | 630 px, dwie belki z narzędziami |
| Widoczność pozostałych ustawień | Cztery podsumowania przy zamkniętych sekcjach | Same nazwy zakładek |
| Eksport i powrót | Plakat pozostaje w miejscu, panel zmienia treść | Mniejszy podgląd w osobnym oknie |
| Przeniesienie na telefon | Wybór sekcji na dolnym panelu i ta sama główna akcja | Dwa obszary sterowania wymagają osobnego przeprojektowania |

**Decyzja.** Wariant A stawia obie rodziny na równych prawach, pokazuje większy wydruk i mieści się w budżecie trzech i pięciu kliknięć. Wariant B jest szybszy dla osoby, której odpowiada jeden z czterech pokazanych przykładów. Zachowujemy tę zaletę dla bezpośrednich linków do wzorów i otwierania projektów. Nie wiemy, który wariant da większy odsetek ukończeń z nowymi użytkownikami.

## Elementy wielokrotnego użytku

- [Podstawy](https://www.figma.com/design/qDZ7nQshMCdYez2jl4izFu/Map-Poster-Studio?node-id=48-929) obejmują 14 barw i 5 wymiarów, ich aliasy, dziewięć stylów tekstu i odstępy. Playfair Display w aplikacji to lokalny podzbiór Carto Display. DM Sans obsługuje interfejs. Fonty plakatu pozostają niezależne.
- [Przyciski](https://www.figma.com/design/qDZ7nQshMCdYez2jl4izFu/Map-Poster-Studio?node-id=42-619) mają cztery role i stany zwykły, pod kursorem, z fokusem i niedostępny. [Sekcje](https://www.figma.com/design/qDZ7nQshMCdYez2jl4izFu/Map-Poster-Studio?node-id=42-638) mają zmienny tytuł, podsumowanie i stan rozwinięcia. Kolorowi towarzyszy zaznaczenie, etykieta lub zmiana znaku.
- [Informacje zwrotne](https://www.figma.com/design/qDZ7nQshMCdYez2jl4izFu/Map-Poster-Studio?node-id=48-982) pokazują ładowanie, pustą bibliotekę, błąd pliku, offline, blokadę, fokus, zapis i odzyskanie. [Historia](https://www.figma.com/design/qDZ7nQshMCdYez2jl4izFu/Map-Poster-Studio?node-id=46-1498) pozwala obejrzeć wersję przed decyzją. [Wnętrze](https://www.figma.com/design/qDZ7nQshMCdYez2jl4izFu/Map-Poster-Studio?node-id=46-1548) oddziela symulację oprawy od pliku wydruku.
- Grafiki to osiem oryginalnych miniatur z `gallery/thumbs` i Sunlit Plaster z [opisem źródła](../../mockups/SOURCES.md). Prototyp ma 58 ekranów i trzy tablice objaśniające. Odczyt API potwierdził 336 połączeń z właściwym celem i brak napisów wykraczających poza ramki w sprawdzonych warstwach tekstowych. Zweryfikowano też zrzuty ekranów obu wariantów i rozmiarów responsywnych.

W kodzie priorytet mają użycie z klawiatury, dostęp do wszystkich dotychczasowych narzędzi, atrybucje, powrót do pracy i możliwość skorzystania z rzeczywistych danych o zmiennej długości. Przykładowe dane w Figmie nie ograniczają długości list i podpisów w aplikacji.
