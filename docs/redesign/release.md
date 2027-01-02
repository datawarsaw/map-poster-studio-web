# Wydanie i cofnięcie zmian

Decyzja o publikacji należy do właściciela produktu. Prace są na gałęzi `feat/cartographication-ux-redesign`. Połączenie z `main` jest operacją wydawniczą. W chwili weryfikacji GitHub Pages korzystało z katalogu głównego gałęzi `main`. Push na gałąź funkcji wywołał workflow `tests`. Przebudowa danych transportu jest uruchamiana osobno, według harmonogramu lub ręcznie. Sprawdź również niezależny sposób publikowania w domenie posters.wds.quest przed wydaniem.

## Przed decyzją

1. Zanotuj docelowy SHA, ostatni dobry commit produkcyjny, wersję zapisaną w `sw.js`, identyfikator wdrożenia Cloudflare i aktualne źródło Pages. Punkt odniesienia dla pomiarów to `94326e8`. Gałąź przyjęła także odświeżenie transportu `ffe67f7` i link do Warsaw Digital Studio `6b3624e`. Do rollbacku wybierz faktyczny poprzedni stan produkcji.
2. Upewnij się, że nie ma kolizji z innymi pracami. Lokalny eksperyment `exp/1000x-journey` i P23 France mają własne procesy. Nie kopiuj z nich plików. Po kolejnym połączeniu z nowszym main wykonaj ponownie testy i sprawdź stamp.
3. W czystym katalogu uruchom polecenia z `.github/workflows/test.yml` z Node 22. Przed każdą zmianą wydania dołącz nowe zasoby do listy FILES i wykonaj `python3 tools/stamp.py .`. Zweryfikuj, że kolejne wywołanie nie zmienia pliku. Zadbaj o zielony workflow dla dokładnie tego SHA.
4. Użyj izolowanej domeny testowej z `?pilot_qa=1`. Zbadaj pierwsze wejście, powrót, zgodność starszego JSON, mockup, projekt zapisany w trzech kartach, działanie po utracie sieci oraz eksport A3. Wypróbuj przejście z poprzedniego service workera, uwzględniając odroczenie aktualizacji w jednej karcie. Sprawdź czytnikiem ekranu, na fizycznym telefonie i na wydruku. Wykonaj kopię przykładowej biblioteki ZIP.
5. Z właścicielem P17.3 ustal moment zmiany. Zmienia się droga dojścia do karty badania, co może wpłynąć na skład próby. Nie zmieniaj przydziału, definicji, progów, konfiguracji ani wyników. Oznacz moment wydania w notatkach badania.

## Dopiero po osobnej zgodzie

Po przeglądzie zmian scal zatwierdzony SHA do main zgodnie z procesem repozytorium. Obserwuj testy i Pages. W istniejącym procesie domeny `warsaw-digital-studio/domains/posters` opublikuj spójny zestaw zasobów statycznych z zatwierdzonego wydania. Nie uruchamiaj migracji D1. Nie zmieniaj API pilotażu, źródeł danych ani kopii awaryjnej transportu. Porównaj `index.html`, `gallery.html`, moduły i stamp z zatwierdzoną wersją. W nowej i w aktualizowanej karcie sprawdź oba produkty z parametrem QA, lokalny zapis i rzeczywiste pobranie PDF. Nie wysyłaj odpowiedzi pilotażu.

## Kiedy i jak wycofać

Utrata danych, brak możliwości otwarcia starszego projektu, pętla aktualizacji, błędy zaciągania zasobów lub niedziałający eksport wymagają zatrzymania wydania. Przywróć poprzednią spójną wersję w systemie wdrożeniowym Cloudflare. W repozytorium przygotuj osobną gałąź cofającą wyłącznie zmianę UX. Dla merge commitu użyj `git revert -m 1 SHA_MERGE`, dla squasha `git revert SHA_SQUASH`. Przejrzyj diff, zachowaj późniejsze aktualizacje danych, ponownie sprawdź stamp i CI. Po zatwierdzeniu opublikuj cofnięcie na tym samym źródle Pages. Nie przepisuj historii main.

Sprawdź, czy poprzedni komplet plików jest dostępny i działa mechanizm „Check for updates”. Nie czyść globalnie cache, IndexedDB, localStorage ani sessionStorage. Zapisz kopię projektów przed wymuszaniem jakiejkolwiek zmiany na urządzeniu. Zweryfikuj projekty sprzed i po aktualizacji, oba formaty eksportu i możliwość powrotu do edytora. Zapisz czas, SHA i wynik w handoverze.
