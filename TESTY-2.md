# Druga kolejka testów

Zadanie: `ZADANIE-TESTY-2.md`. Wynik: `—` (jeszcze nie), `działa`, `poprawione`, `nie działa`, `nie dotyczy`.

## Postęp

| Partia | Zakres | Temat | Stan | Commit |
|---|---|---|---|---|
| 1 | 1–50 | Telefon i dotyk (`tests/browser/touch-01.real.mjs`) | zrobiona: działa 43, poprawione 4, nie działa 3 (do decyzji) | (ten commit) |
| 2 | 51– | S Pen (+ `ANALIZA-SPEN.md`) | — | |
| 3 | | Ustawienia aplikacji (spis: `tests/browser/settings-inventory.mjs`) | — | |
| 4… | | Opcje narzędzi, dogłębnie (spis robiony na początku partii 4) | — | |

## Spis

### Partia 1 – telefon (390×844 pionowo i bokiem) i tablet (1280×800, 800×1280), sam palec

| Nr | Urządzenie | Co sprawdzone | Wynik | Uwagi |
|---|---|---|---|---|
| 1 | Telefon | start aplikacji, okno startowe mieści się | działa | Test: the start window fits the screen and closes by a tap |
| 2 | Telefon | górny pasek: wszystkie przyciski na ekranie | nie działa | nie działa przy 390 px szerokości strony (u właściciela, ok. 550 px, mieści się; z Roboto mieści się od 540 px): Historia i Więcej poza ekranem - menu Więcej nieosiągalne; do decyzji (DO-ZROBIENIA). |
| 3 | Telefon | dolny pasek: podpisy całe | nie działa | nie działa przy 390 px (z Roboto całe od 412 px; u właściciela w porządku): podpisy ucięte; do decyzji (DO-ZROBIENIA). |
| 4 | Telefon | menu dolnego paska otwierają się dotknięciem i mieszczą się | działa | Test: each opened by a tap, its list on the screen (scrolls inside): Swobodna forma (7: Prostopadłościan…), Przekształć (7: Przesuń/obróć…), Konstrukcja (3: Płaszczyzna ▾…), Modyfikuj (11: Zaokrąglenie…), Połącz (4: Odejmij…), Utwórz (44: Wyciągnij…), Więcej (10: Sprawdź ▾…) |
| 5 | Telefon | szkic: prostokąt dwoma dotknięciami | działa | Test: Szkic › XY › Rysuj › Prostokąt, two taps: a rectangle (the sketch says "Brakuje 4 wymiarów lub wiązań") |
| 6 | Telefon | klawiatura numeryczna na ekranie: wymiar dotknięciami | działa | Test: ⌫ ×4, 4, 0 on the pad: the box reads 40; ↵ sets it (the sketch says "Brakuje 3 wymiarów lub wiązań") |
| 7 | Telefon | szkic: Wyjdź – krok szkicu w Historii | działa | Test: Wyjdź: the sketch is a step in History, the sketch closed |
| 8 | Telefon | bryła: strzałka kształtu pociągnięta palcem | działa | Test: the shape picked as the sketch closed; its arrow's head dragged 90 px up by a finger: Extrude 50 mm, ✓ tapped: a solid, a step |
| 9 | Telefon | jeden palec po pustym miejscu obraca widok | działa | Test: a finger dragged over nothing: the view turned (azimuth -60° → -84°, elevation 30° → 18°) |
| 10 | Telefon | dwa palce przesuwają widok | działa | Test: two fingers moved together: the view moved 34.2 mm |
| 11 | Telefon | rozsunięcie i zsunięcie palców przybliża i oddala | działa | Test: spread: 589 → 254 mm away; pinched: → 652 mm |
| 12 | Telefon | obrót dwoma palcami obraca widok | działa | Test: two fingers turned 40°: the view turned (azimuth -84° → -84°, roll 0° → 16°) |
| 13 | Telefon | dotknięcie ściany bryły zaznacza ją, dotknięcie pustego miejsca odznacza | działa | Test: a tap on the top face: that face picked (its tools beside it); a tap on nothing: nothing picked |
| 14 | Telefon | przytrzymanie palca na pustym miejscu otwiera menu radialne | działa | Test: held still 0.9 s on nothing: the radial menu, 12 buttons; a tap beside it closes it |
| 15 | Telefon | przytrzymanie palca na ścianie: jej narzędzia | działa | Test: held on the top face: it is picked and the radial menu shows its tools (Edytuj szkic, Szkic, Laser / rozkrój, Adnotacja 3D ›, Przesuń/obróć ścianę, Skaluj ścianę, Otwór, Wręg) |
| 16 | Telefon | dotknięcie dwoma palcami cofa, trzema ponawia | działa | Test: two fingers' tap: Undo (steps 2 → 1); three fingers': Redo (→ 2) |
| 17 | Telefon | podwójne dotknięcie i przeciągnięcie przesuwa widok | działa | Test: double tap, the second held and dragged: the view moved 40.8 mm, not turned |
| 18 | Telefon | przyciski Cofnij i Ponów dotknięciem | działa | Test: Cofnij: steps 2 → 1; Ponów: → 2 |
| 19 | Telefon | zaokrąglenie: dotknięcie krawędzi i pociągnięcie kropki palcem | działa | Test: a tap on the top's front edge: it is picked, with its dot; the dot dragged by a finger: Fillet; ✓: a step |
| 20 | Telefon | Przeglądarka: otwiera i zamyka się dotknięciem, mieści się | działa | Test: Przeglądarka opens (▾ Bryły (1), ▾ Szkice (1)) and closes by a tap; it fits the screen (it is open as the app starts on a phone: covers the top half) |
| 21 | Telefon | menu Plik: wszystkie pozycje na ekranie | działa | Test: Plik: 14 rows, each on the screen; a tap beside it closes it |
| 22 | Telefon | zmiana nazwy projektu: dotknięcie nazwy i klawiatura | działa | Test: the name tapped, typed with the keyboard, Enter: the project is called Uchwyt |
| 23 | Telefon | karty projektów (▤): nowa karta i powrót | działa | Test: ▤ › Nowy projekt w nowej karcie: an empty project; ▤ lists 2; × on the new one closes it - back in Uchwyt (steps 3) |
| 24 | Telefon | Kalkulator z lewego paska: dotknięcia klawiszy | działa | Test: Kalkulator: C 1 2 + 3 0 = by taps gives 42; it fits; × closes it |
| 25 | Telefon | Pomiar z lewego paska: dotknięcie krawędzi | działa | Test: Pomiar, a tap on an edge of the solid: "Pokaż punkty przyciągania Uwzględnij różnice X, Y, Z Pokaż przypięte pomiary ▾ Wybór 1 Śro…" |
| 26 | Telefon | Dopasuj (prawy pasek) | działa | Test: zoomed in to 51 mm, Dopasuj: 162 mm, the solid in view |
| 27 | Telefon | Cieniowanie (prawy pasek): wybór dotknięciem | działa | Test: Cieniowanie opens: Siatka drutowa, Rentgen, Cieniowanie, Pokaż krawędzie, Pokaż ukryte krawędzie, Zmiana rozmiaru okien za krawędzie i rogi…; fits the screen; Rentgen, then Cieniowanie by taps (each lit); its button again closes it |
| 28 | Telefon | ustawienia rysunku (koło zębate): mieszczą się, strony się otwierają | działa | Test: the gear's settings, then its first page by a tap: "‹ Ustawienia Jednostki Milimetr Centymetr Metr Cal Stopa Siatka Zablokuj rozmiar"; its button again closes it |
| 29 | Telefon | Przekrój: uchwyt przeciągnięty palcem | poprawione | poprawione: palec na grocie strzałki brał łukową strzałkę obrotu (`section.ts`). Test: Przekrój: a tap on the top face, the cut moved by a finger on its arrow; Opcje › Usuń przekrój takes it off |
| 30 | Telefon | szybkie przyciski przy zaznaczonej ścianie mieszczą się | działa | Test: the top face tapped: 7 quick buttons (Razem ▾, ƒx, 📌, Szkic, Przesuń, Więcej…), each on the screen, readable |
| 31 | Telefon | szybki przycisk uruchamia narzędzie, Anuluj je zamyka bez kroku | działa | Test: "Przesuń" tapped: moveFace; Anuluj: back to picking, no step made |
| 32 | Telefon | długa lista (Utwórz) przewija się palcem | działa | Test: Utwórz's list, a finger swiped up in it: scrolled 149 px, nothing started |
| 33 | Telefon | Historia: otwiera się dotknięciem, kroki widać, zamyka się | działa | Test: Historia: "Historia Zaznacz ▸ Szkic 01 Wyciągnij 01 Zaokrąglenie 01…", on the screen; a second tap closes it |
| 34 | Telefon | dolne Więcej: wszystkie narzędzia, lista mieści się | działa | Test: Więcej at the bottom: 8 buttons (sn-sheet sn-kids), on the screen |
| 35 | Telefon bokiem | okno startowe mieści się i zamyka | działa | Test: it fits the screen; × closes it |
| 36 | Telefon bokiem | górny pasek: wszystkie przyciski na ekranie | działa | Test: Plik, Przeglądarka, Historia, Więcej - each on the screen |
| 37 | Telefon bokiem | dolny pasek i paski boczne na ekranie, podpisy całe | działa | Test: the bottom line and the side rails on the screen, every label whole |
| 38 | Telefon bokiem | szkic: prostokąt, klawiatura nie zasłania pola | poprawione | poprawione: klawiatura stawała na polu wymiaru, teraz obok (`numpad.ts`). Test: a rectangle by taps; the pad (391,86,577,290) and its box (319,176,383,201) both on the screen, apart |
| 39 | Telefon bokiem | Ustawienia aplikacji dotknięciem: mieszczą się | działa | Test: More › Ustawienia aplikacji: the window, its 4 tabs (each tapped) and × on the screen |
| 40 | Tablet | paski na ekranie, podpisy całe | działa | Test: the top bar, the bottom line and the side rails on the screen, every label whole |
| 41 | Tablet | Ustawienia aplikacji: zakładki dotknięciem | działa | Test: each tab by a tap: Ekran (7), Sterowanie (9), Projekt (7), Aplikacja (2) rows |
| 42 | Tablet | Rozmiar interfejsu przyciskami + i − palcem | działa | Test: Rozmiar interfejsu: 100% → + 110% (the page: 1280 px wide, 1× → 1164 px wide, 1.1×) → − 100% |
| 43 | Tablet | okno przesunięte palcem za pasek tytułu, zapamiętane | poprawione | poprawione: okno nie dawało się chwycić za napis tytułu (`winMove.ts`). Test: its title bar dragged by a finger: moved -150, +90 px; closed and opened again - in the same place |
| 44 | Tablet | okno powiększone palcem za dolny róg | poprawione | poprawione: przeglądarka przejmowała dotyk, okno rosło o ~10 px (`winResize.ts`). Test: the lower right corner dragged by a finger: 620x386 → 710x456 |
| 45 | Tablet | Historia otwiera się dotknięciem i mieści się | działa | Test: Historia opens and closes by taps, on the screen |
| 46 | Tablet | tryb 2D: linia dwoma dotknięciami | działa | Test: 2D › Linia, two taps on the drawing: a line (objects 0 → 1); the question said "Następny punkt" |
| 47 | Tablet | tryb 2D: palce przybliżają i przesuwają rysunek | działa | Test: spread: scale ×3.00; two fingers: moved 100, 50 px; nothing drawn; back to 3D |
| 48 | Tablet pionowo | paski na ekranie, podpisy całe | nie działa | nie działa: Więcej poza ekranem przy 800 px (z Roboto o 1 px); do decyzji (DO-ZROBIENIA). |
| 49 | Tablet pionowo | szkic: klawiatura numeryczna nie zasłania pola | działa | Test: the pad (203,590,444,818) and its box (292,557,356,582) both on the screen, apart |
| 50 | Tablet pionowo | wymiar wpisany, Wyjdź, bryła strzałką | działa | Test: 30 on the pad: "Brakuje 3 wymiarów lub wiązań"; Wyjdź; the arrow dragged by a finger, ✓: a solid (steps 1 → 2) |
