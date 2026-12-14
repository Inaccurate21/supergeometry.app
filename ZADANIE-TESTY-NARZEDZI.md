# Zadanie: testy WSZYSTKICH narzędzi w partiach po 50

Zaczynamy **po** skończeniu `ZADANIE-DLA-AGENTA-2.md`.
Zasady pracy, środowisko i sposób testowania w prawdziwej przeglądarce są opisane w `ZADANIE-DLA-AGENTA.md` (sekcje 0–2) i w `tests/browser/README.md`. Wszystko obowiązuje także tutaj:
- tylko prawdziwa mysz i klawiatura;
- przed kliknięciem `elementFromPoint`;
- bez `el.click()` i bez wywoływania funkcji programu;
- okno 1600×900.

## Dlaczego partiami

Właściciel chce przetestować wszystkie narzędzia, ale bez zużycia całego limitu w jednej sesji. Dlatego:

- **Jedna partia = 50 narzędzi = jeden commit (+ push).** Po partii sesja może się skończyć. Następna sesja (albo ta sama, jeśli starczy limitu) zaczyna od kolejnej partii.
- Postęp zapisujemy w repozytorium w pliku **`TESTY-NARZEDZI.md`**, więc każda sesja wie, gdzie skończyła poprzednia.
- **Nie zaczynaj partii, której nie zdążysz skończyć.** Jeśli limit się kończy w trakcie, zapisz w `TESTY-NARZEDZI.md`, które narzędzia z partii są już sprawdzone, i zrób commit „partia N – częściowo”.

## Krok 0: spis narzędzi (pierwsza sesja, jeden commit)

Zrób spis wszystkich narzędzi w `TESTY-NARZEDZI.md` jako numerowaną tabelę. Numer to stała kolejność; nie przenumerowuj później.
Spis bierz **z programu**, a nie z pamięci:

1. **Narzędzia 3D (model, szkic, rysunek, złożenia, analiza, produkcja…).** Drzewo narzędzi aplikacji to `allTools()` w `src/app.ts` (mainTools + Widok + Projekt), ścieżki daje `toolPaths()` z `src/ui/radial.ts`. Dodaj też narzędzia szkicu, które są widoczne dopiero w szkicu, narzędzia rysunku (`src/bim/drawing.ts`), pozycje „Więcej” i karty wstążki (`src/ui/ribbon.ts`, `BANDS`).
   - Do samego **spisu** wolno wywołać funkcje programu skryptem, bo to nie jest test.
2. **Polecenia 2D:** `COMMANDS` z `src/draft2d/commands.ts` (dziś 114) + `MORE_COMMANDS` z `src/draft2d/more.ts` (25) + nowe z `ZADANIE-DLA-AGENTA-2.md` (ZOOMFACTOR, DWGIN…). Grupuj według kart wstążki 2D (`RIBBON` w `src/draft2d/layout.ts`).
3. **Okna i ustawienia jako „narzędzia”:**
   - Ustawienia (każda sekcja);
   - Przeglądarka;
   - Historia;
   - Zmienne;
   - Kalkulator;
   - koło skrótów (S);
   - edycja pasków i wstążki;
   - karty projektów;
   - okno projektów;
   - Zapisz / Zapisz jako / Otwórz / Import / Eksport (STEP, STL, 3MF, DXF, DWG, SVG, PDF);
   - wydruk;
   - synchronizacja (tylko otwarcie okna, bez wysyłania);
   - aktualizacje (tylko okno, bez instalowania);
   - O programie.

Kolumny tabeli:

| Nr | Obszar (3D/szkic/2D/rysunek/okno) | Narzędzie (nazwa w programie, PL) | Id / polecenie | Partia | Wynik | Uwagi |

- **Wynik** to `—` (jeszcze nie), `działa`, `poprawione`, `nie działa`, `nie dotyczy`.
- Podziel na partie po 50 według numerów (1–50 = partia 1, 51–100 = partia 2, …). Na górze pliku daj krótką tabelę postępu: partia, zakres, stan, commit.

## Każda partia: co zrobić z każdym narzędziem

Test **realny**, jak użytkownik. Przy każdym narzędziu:

1. **Uruchomienie** tak, jak robi to człowiek: przycisk na wstążce lub pasku, a dodatkowo skrót klawiszowy albo wpisanie polecenia (2D), jeśli istnieje.
2. **Typowe użycie** na prostym przykładzie. Przykład budujesz też klikając (np. szkic z prostokątem, wyciągnięcie, potem badane narzędzie).
   - Sprawdź **skutek na ekranie**: zrzut oraz stan rysunku, drzewa i panelu.
   - W 3D porównaj zrzut przed i po albo odczytaj z interfejsu (Przeglądarka, właściwości, pomiar).
3. **Wpisanie wartości** w polu panelu lub pytania: liczba, Enter, Tab. Wartość ma się zastosować bez dodatkowego klikania (punkt 35 z `DO-ZROBIENIA.md`).
4. **Anulowanie** (Esc) nie zostawia śladów. **Cofnij/Ponów** (Ctrl+Z / Ctrl+Y) działa na wyniku.
5. **Konsola:** zero `pageerror` i `console.error`.
6. **Polski:** brak angielskich tekstów w interfejsie narzędzia (brakujące tłumaczenia dopisz do `pl.json`).

Nie musisz testować każdej opcji każdego narzędzia. Typowe użycie + najważniejsza opcja wystarczą. Opcje skomplikowane zapisz w Uwagach jako „do sprawdzenia głębiej”.

## Gdy coś nie działa

- **Mała, oczywista poprawka** (do ~30 linii, jedno miejsce): popraw od razu w tej partii, dopisz test (tsx albo realny) i wpisz wynik `poprawione` z krótkim opisem.
- **Większy problem albo zmiana zachowania:** NIE poprawiaj w ramach testów. Wpisz `nie działa` z opisem, jak odtworzyć, i dopisz nowy punkt do `DO-ZROBIENIA.md` (czeka na zgodę właściciela).
- Nie zmieniaj wyglądu ani układu interfejsu „przy okazji”.

## Zapis partii (commit)

- **Skrypt partii:** `tests/browser/tools-NN.real.mjs` (NN = numer partii). Ma być do powtórzenia: `node tests/browser/tools-NN.real.mjs`. Wspólne rzeczy weź z `tests/browser/lib.mjs`.
- **Zrzuty** trafiają do `test-shots/` (poza gitem). Do repozytorium nic z nich nie dodawaj.
- **Przed commitem:**
  - `npx tsc --noEmit -p .`;
  - testy tsx dotknięte poprawkami (pełny zestaw dopiero po ostatniej partii).
- **Commit:** „Testy narzędzi: partia N (narzędzia X–Y) – działa A, poprawione B, nie działa C”. Stopka jak w `ZADANIE-DLA-AGENTA-2.md`, **bez nazw modeli**. Push na `claude/happy-davinci-qorzf6`.
- **Po pushu** w `TESTY-NARZEDZI.md` w tabeli postępu wpisz skrót commita. Może to iść w następnym commicie.

## Na koniec wszystkich partii

1. Pełny zestaw testów tsx i `tsc`.
2. Podsumowanie na górze `TESTY-NARZEDZI.md`:
   - ile narzędzi działa, ile poprawiono, ile nie działa;
   - lista „nie działa” z numerami punktów dopisanych do `DO-ZROBIENIA.md`.
3. Raport po polsku dla właściciela: krótko liczby, najważniejsze poprawki i rzeczy czekające na zgodę.
4. **NIE wydawaj** nowej wersji. Zapytaj, czy wydać (poprawki z testów + punkty z `ZADANIE-DLA-AGENTA-2.md`).

## Czego nie robić

- Nie wysyłaj nic na zewnątrz: synchronizacja, aktualizacja, publikacja, Netlify (zablokowany do około 24.12).
- Nie scalaj zmian autora oryginału. Tym zajmuje się codzienne sprawdzanie o 19:00.
- Nie usuwaj ani nie przepisuj istniejących testów, żeby „przeszły”. Test, który pada przez zmianę zachowania zgłoszoną przez właściciela, popraw i opisz w commicie.
