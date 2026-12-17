# Druga kolejka testów

Zadanie: `ZADANIE-TESTY-2.md`. Wynik: `—` (jeszcze nie), `działa`, `poprawione`, `nie działa`, `nie dotyczy`.

## Postęp

| Partia | Zakres | Temat | Stan | Commit |
|---|---|---|---|---|
| 1 | 1–50 | Telefon i dotyk (`tests/browser/touch-01.real.mjs`) | zrobiona: działa 43, poprawione 4, nie działa 3 (do decyzji; zależy od szerokości ekranu) | partia 1 |
| 2 | 51–100 | S Pen (`tests/browser/pen-02.real.mjs`, `ANALIZA-SPEN.md`) | zrobiona: działa 48, poprawione 2; 2 ryzyka do sprawdzenia na telefonie (ANALIZA-SPEN) | (ten commit) |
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

### Partia 2 – S Pen (tablet 1280×800; rysik jako zdarzenia „pen”; przycisk boczny, unoszenie i S Pen z daleka tak jak podaje je aplikacja Android)

Analiza kodu: `ANALIZA-SPEN.md`. Test: `tests/browser/pen-02.real.mjs`.

| Nr | Co sprawdzone | Wynik | Uwagi |
|---|---|---|---|
| 51 | Rysik › dotknięcie przycisków paska (Szkic › XY) | działa | Test: the pen's taps on Szkic and XY: a sketch on XY |
| 52 | Rysik › prostokąt dwoma dotknięciami rysika | działa | Test: Rysuj › Prostokąt, two pen taps: a rectangle ("Brakuje 4 wymiarów lub wiązań") |
| 53 | Rysik › wymiar wpisany rysikiem na klawiaturze ekranowej | działa | Test: ⌫ ×4, 6, 0, ↵ by pen taps: "Brakuje 3 wymiarów lub wiązań" |
| 54 | Rysik › linia: dotknięcie z poślizgiem końcówki (10 px) to wciąż dotknięcie | działa | Test: Linia: a tap slid 10 px, then a tap: a line ("Brakuje 4 wymiarów lub wiązań"), the view still |
| 55 | Rysik › szybkie krótkie pociągnięcie (30 px w 0,2 s) liczy się jako dotknięcie | działa | Test: a 30 px slip of the tip, quick: taken as a tap - the line went on (Brakuje 4 wymiarów lub wiązań → Brakuje 5 wymiarów lub wiązań) |
| 56 | Rysik › Wyjdź, strzałka kształtu pociągnięta rysikiem: bryła | działa | Test: Wyjdź; the arrow's head dragged 100 px up by the pen; ✓: a solid (steps 1 → 2) |
| 57 | Rysik › unoszenie nad ścianą podświetla ją (bez dotknięcia) | działa | Test: the pen hovering over the top face lights it ({"kind":"face","body":"extrude-mxruifjz-ig72","face":5}), nothing picked |
| 58 | Rysik › dotknięcie ściany zaznacza ją, pustego miejsca odznacza | działa | Test: a pen tap on the top face picks it; on nothing: nothing picked |
| 59 | Rysik › przeciągnięcie po pustym miejscu: zaznaczenie ramką (nie obrót) | działa | Test: the pen dragged over nothing: a box (not seen while dragging), 1 picked (body); the view still |
| 60 | Rysik › odrzucanie dłoni: palec przesuwany w czasie pociągnięcia rysikiem nic nie robi | działa | Test: pen down, a palm landing and sliding 120 px meanwhile: the view did not move, the pen's box went on |
| 61 | Rysik › dłoń oparta przed rysikiem: rysik działa, dłoń puszczona | działa | Test: a palm resting, then the pen taps the face: the face picked; the palm sliding and lifting did nothing |
| 62 | Rysik › dłoń oparta, rysik unosi się nad ekranem: dłoń nie obraca widoku | działa | Test: a palm on the screen while the pen hovers: let go of, its sliding turns nothing |
| 63 | Rysik › przytrzymanie rysika na ścianie: jej menu | działa | Test: the pen held still 0.9 s on the face: it is picked, the radial menu opens |
| 64 | Tylko rysik: Wł. – palec nie rysuje w szkicu, przeciągnięcie palcem obraca | poprawione | Błąd: stuknięcie palcem w pusty szkic wyłączało Prostokąt (włączało Zaznaczanie). Poprawione w `src/tools/sketch.ts`. Test: Rysuje tylko rysik: Wł. - two finger taps with Prostokąt on: nothing drawn ("no shape"); a finger's drag turns the view |
| 65 | Tylko rysik: Wł. – rysik nadal rysuje | poprawione | (Przed poprawką rysik po stuknięciu palcem nic nie rysował.) Test: the pen's two taps: a rectangle ("Brakuje 4 wymiarów lub wiązań") |
| 66 | Tylko rysik: przeciągnięcie palcem – Przesuwa widok | działa | Test: a finger's drag moves the view 12.1 mm, not turning it (back to Obraca widok) |
| 67 | Tylko rysik: stuknięcie palcem – Nic | działa | Test: Stuknięcie palcem: Nic - a finger's tap on the face picks nothing; Zaznacza - it picks the face |
| 68 | Tylko rysik: Wył. – palec znów rysuje | działa | Test: Rysuje tylko rysik: Wył. - two finger taps draw a rectangle ("Brakuje 4 wymiarów lub wiązań") |
| 69 | Tylko rysik: Gdy użyjesz rysika – po dotknięciu rysikiem palec przestaje rysować | działa | Test: Gdy użyjesz rysika: the pen touched earlier, so fingers don't draw (nothing drawn) |
| 70 | Lupa: Podczas rysowania – widać ją, gdy rysik dotyka, nie przy unoszeniu | działa | Test: Lupa: Podczas rysowania - shown while the pen draws a rectangle, gone while it hovers and after |
| 71 | Lupa: Też nad ekranem – widać ją przy unoszeniu rysika | działa | Test: Lupa: Też nad ekranem - shown by the hovering pen, above its tip (939,395,128) |
| 72 | Lupa: Wył. – nie ma jej wcale | działa | Test: Lupa: Wył. - none while touching or hovering (back to Podczas rysowania) |
| 73 | Przycisk S Pen › dotknięcie z przyciskiem (domyślnie): menu radialne w miejscu rysika | działa | Test: touch with the button held, at (998, 560): the radial menu centred there |
| 74 | Przycisk S Pen › Menu radialne wyłączone: zamiast niego menu jak prawy klik | działa | Test: S Pen › Menu radialne off: the button's touch opens the right-click menu instead; switched on again |
| 75 | Przycisk S Pen › dotknięcie z przyciskiem: Menu (jak prawy klik) | działa | Test: set by pen taps (kept: {"tap":"context","drag":"orbit","hover":"undo","click1":"undo","click2":"redo","click3":"fit","hold":"escape","wave":"orbit","waveSpeed":1,"smart":{"sketch":"cmd:sketch:Dimension","picked":"cmd:@Extrude","model":"radial","tool":"done"}}); the button's touch: the right-click menu |
| 76 | Przycisk S Pen › dotknięcie z przyciskiem: Cofnij | działa | Test: set by pen taps (kept: {"tap":"undo","drag":"orbit","hover":"undo","click1":"undo","click2":"redo","click3":"fit","hold":"escape","wave":"orbit","waveSpeed":1,"smart":{"sketch":"cmd:sketch:Dimension","picked":"cmd:@Extrude","model":"radial","tool":"done"}}); the button's touch: Undo (steps 3 → 2) |
| 77 | Przycisk S Pen › dotknięcie z przyciskiem: Ponów | działa | Test: set by pen taps (kept: {"tap":"redo","drag":"orbit","hover":"undo","click1":"undo","click2":"redo","click3":"fit","hold":"escape","wave":"orbit","waveSpeed":1,"smart":{"sketch":"cmd:sketch:Dimension","picked":"cmd:@Extrude","model":"radial","tool":"done"}}); the button's touch: Redo (steps 2 → 3) |
| 78 | Przycisk S Pen › dotknięcie z przyciskiem: Dopasuj widok | działa | Test: set by pen taps (kept: {"tap":"fit","drag":"orbit","hover":"undo","click1":"undo","click2":"redo","click3":"fit","hold":"escape","wave":"orbit","waveSpeed":1,"smart":{"sketch":"cmd:sketch:Dimension","picked":"cmd:@Extrude","model":"radial","tool":"done"}}); the button's touch: Fit (61 → 104 mm away) |
| 79 | Przycisk S Pen › dotknięcie z przyciskiem: Nic | działa | Test: set by pen taps (kept: {"tap":"none","drag":"orbit","hover":"undo","click1":"undo","click2":"redo","click3":"fit","hold":"escape","wave":"orbit","waveSpeed":1,"smart":{"sketch":"cmd:sketch:Dimension","picked":"cmd:@Extrude","model":"radial","tool":"done"}}); the button's touch: nothing at all |
| 80 | Przycisk S Pen › dotknięcie z przyciskiem: Krok wstecz (Esc) zamyka narzędzie | działa | Test: in a sketch with Prostokąt on, the button's touch = Esc: the rectangle tool put away (the line says "") |
| 81 | Przycisk S Pen › dotknięcie z przyciskiem: Gotowe (Enter) kończy rysowaną linię | działa | Enter w szkicu kończy rysowany kształt (szkic zamyka Wyjdź). Test: a line being drawn (2 point held), the button's touch = Enter: the line ended, the sketch still open |
| 82 | Przycisk S Pen › Zależnie od miejsca: nic nie zaznaczone – menu radialne | działa | Test: Depends on where, nothing picked: the radial menu |
| 83 | Przycisk S Pen › Zależnie od miejsca: ściana zaznaczona – Wyciągnij | działa | Test: the top face picked, the button's touch: extrude |
| 84 | Przycisk S Pen › Zależnie od miejsca: w szkicu – Wymiar | działa | Test: in a sketch, the button's touch: the Dimension tool on (dimension) |
| 85 | Przycisk S Pen › Zależnie od miejsca: otwarte narzędzie – Gotowe | działa | Test: Przesuń open (moveFace), the button's touch: Done - back to picking (steps 3 → 3) |
| 86 | Przycisk S Pen › przeciąganie z przyciskiem: Obracaj widok (domyślnie) | działa | Test: dragged with the button: the view turned (azimuth -90° → -53°), no menu after |
| 87 | Przycisk S Pen › przeciąganie z przyciskiem: Przesuwaj widok | działa | Test: dragged with the button: the view moved 14.5 mm, not turned |
| 88 | Przycisk S Pen › przeciąganie z przyciskiem: Nic | działa | Test: dragged with the button set to Nic: the view still (the radial menu opened at its end, as a touch) |
| 89 | Przycisk S Pen › naciśnięcie nad ekranem (domyślnie Cofnij) | działa | Test: pressed while hovering: Undo (steps 3 → 2); set to Ponów: Redo (→ 3) |
| 90 | Przycisk S Pen › współrzędne aplikacji w pikselach ekranu (gęstość 2×) trafiają w miejsce rysika | działa | Gęstość ekranu 2×: aplikacja podaje piksele ekranu. Test: (1997, 1120) of a 2560 px wide view: the wheel at the pen (998, 560) |
| 91 | S Pen z daleka › jedno naciśnięcie (Cofnij), dwa (Ponów) | działa | Test: one press: Undo (3 → 2); two: Redo (→ 3) |
| 92 | S Pen z daleka › trzy naciśnięcia: Dopasuj widok | działa | Test: three presses: Fit (42 → 134 mm) |
| 93 | S Pen z daleka › przytrzymanie: Krok wstecz (Esc) zamyka narzędzie | działa | Test: Przesuń open, the button held from afar: Esc - the tool put away, nothing made |
| 94 | S Pen z daleka › przytrzymaj i machnij: obraca widok; szybkość 2× obraca dwa razy dalej | działa | Szybkość ustawiona stuknięciem rysikiem w suwak; przeciąganie suwaka rysikiem nie działa w narzędziu testowym (Chromium nie przesuwa suwaka zdarzeniami „pen” także na pustej stronie) - do sprawdzenia na telefonie. Test: a wave turns the view 30.9°; Szybkość machnięcia set by a pen tap on its track to 2.0×: the same wave 61.9° |
| 95 | S Pen z daleka › machnięcie ustawione na Przesuwaj widok, potem Nic | działa | Test: Przesuwaj widok: moved 27.2 mm; Nic: still |
| 96 | S Pen z daleka › jedno naciśnięcie ustawione na Menu radialne: koło na środku | działa | Test: one press from afar set to the radial menu: the wheel opens in the middle of the view |
| 97 | Unoszenie przekazane przez aplikację (sgNativeHover) podświetla ścianę | działa | Unoszenie podane tak jak przez aplikację Android. Test: the app's hover at the top face (in screen pixels, 2×): the face lit ({"kind":"face","body":"extrude-mxruifjz-ig72","fac) |
| 98 | Ustawienia S Pen › strony mieszczą się i mają opis po polsku | działa | Test: S Pen: "‹ Sterowanie S Pen Przy ekranie Menu radialne (narzędzia wokół rysika) › Z daleka (Air act…"; Przy ekranie and Z daleka open, all in Polish |
| 99 | Przeglądarka bez aplikacji: przycisk boczny niedostępny, strona S Pen to mówi | działa | Zwykła przeglądarka, bez aplikacji Android. Test: no sgPenButton / sgPenRemote / sgNativeHover; the page says: "‹ Sterowanie S Pen Przycisk boczny działa w aplikacji Android (Więcej → Aktualizuj → Aplikacja Android): przeglądarka go nie przekazuje." |
| 100 | Przeglądarka bez aplikacji: rysik rysuje i zaznacza tak samo | działa | Zwykła przeglądarka, bez aplikacji Android. Test: in a plain browser: two pen taps draw a rectangle ("Brakuje 4 wymiarów lub wiązań"); a finger's drag turns the view |
