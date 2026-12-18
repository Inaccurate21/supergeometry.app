# Druga kolejka testów

Zadanie: `ZADANIE-TESTY-2.md`. Wynik: `—` (jeszcze nie), `działa`, `poprawione`, `nie działa`, `nie dotyczy`.

## Postęp

| Partia | Zakres | Temat | Stan | Commit |
|---|---|---|---|---|
| 1 | 1–50 | Telefon i dotyk (`tests/browser/touch-01.real.mjs`) | zrobiona: działa 43, poprawione 4, nie działa 3 (do decyzji; zależy od szerokości ekranu) | partia 1 |
| 2 | 51–100 | S Pen (`tests/browser/pen-02.real.mjs`, `ANALIZA-SPEN.md`) | zrobiona: działa 48, poprawione 2; 2 ryzyka do sprawdzenia na telefonie (ANALIZA-SPEN) | (ten commit) |
| 3 | 101–150 | Ustawienia aplikacji – Więcej › Ustawienia aplikacji (`tests/browser/settings-03.real.mjs`) | zrobiona: działa 44, poprawione 4, nie działa 2 (do decyzji) | dfe4cea3 |
| 3b | 151–168 | Ustawienia rysunku pod kołem zębatym (`tests/browser/settings-03b.real.mjs`) | zrobiona: działa 15, poprawione 2, nie działa 1 (do decyzji) | dfe4cea3 |
| 4 | 169–218 | Opcje narzędzi 1: Utwórz – od Wyciągnij do Słupka (`tests/browser/options-04.real.mjs`, spis: `tool-options-inventory.mjs`) | zrobiona: działa 49, poprawione 1 | 3d6179a8 |
| 5 | 219–268 | Opcje narzędzi 2: Utwórz – od Zatrzasku do Zawiasu giętkiego, Modyfikuj › Skorupa i Odsuń ścianę | zrobiona: działa 46, poprawione 2 (251 – przy partii 8), nie działa 2 (do decyzji) | 3d6179a8 |
| 6 | 269–326 | Opcje narzędzi 3: Modyfikuj, Połącz, Przekształć, Konstrukcja, Swobodna forma, Rysunki | zrobiona: działa 58 | b00dddff |
| 7 | 327–378 | Szkic 1: każdy wariant narzędzi rysowania i wartości ich kart, Tekst, Spirala, Punkty z listy, Projekt, wymiary (`tests/browser/sketch-07.real.mjs`, spis: `sketch-options-inventory.mjs`) | zrobiona: działa 44, poprawione 8 | b00dddff |
| 8 | 379–425 | Szkic 2: narzędzia edycji (Odsuń krawędź, Wypełnij wzorem, Zaokrąglenie, Lustro, Przytnij…, Przesuń/obróć, Skaluj, szyki) i karty zaznaczenia (`tests/browser/sketch-08.real.mjs`) | zrobiona: działa 46, poprawione 1 | f493f660 |
| 9 | 426–446 | Szkic 3: tryby przyciągania OSNAP (każdy z 11 osobno, Wszystkie wł./wył.) i Widok szkicu (`tests/browser/sketch-09.real.mjs`) | zrobiona: działa 21 | dd4ed2e9 |
| 10 | 447–487 | Tryb 2D 1: polecenia rysowania i ich opcje z linii poleceń (okrąg, łuk, prostokąt, wielokąt, splajn, linia konstrukcyjna, chmurka, tekst, kreskowanie, blok/wstaw, pierścień, rowki, spirala, równanie, stożkowa, lista punktów, linia, polilinia, wymiar rzędnych) (`tests/browser/2d-10.real.mjs`) | zrobiona: działa 39, poprawione 2 | 60570b4e |
| 11 | 488–518 | Tryb 2D 2: polecenia zmian i zapytań i ich opcje (przesuń, kopiuj, obróć, skaluj, lustro, odsuń, zaokrąglenie, fazowanie, szyk, przerwij, wydłuż, wyrównaj, rozciągnij, dopasuj właściwości, grupy, pole, warstwa obiektu, powiększenie, kolejność rysowania, duplikaty, rozbij/połącz) (`tests/browser/2d-11.real.mjs`) | zrobiona: działa 29, poprawione 2 | 6bcfc2dc |
| 12 | 519–539 | Tryb 2D 3: pomoce i okna (przełączniki paska stanu i ich klawisze, menu ⚙, warstwy i polecenia warstw, właściwości obiektu i rysunku, okno Drukuj) (`tests/browser/2d-12.real.mjs`) | zrobiona: działa 19, poprawione 2 | (ten commit) |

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

### Partia 3 – Ustawienia aplikacji (Więcej › Ustawienia aplikacji: Ekran, Sterowanie, Projekt, Aplikacja)

Każda opcja: (a) zmiana działa – skutek widać w programie (widok, paski, okna, plik, schowek; stan programu tylko czytany), (b) zostaje po ponownym uruchomieniu (przeładowanie strony), (c) teksty po polsku. Komputer 1600×900 (mysz i klawiatura); wiersze dotyku i rysika oraz rozmiar interfejsu – tablet 1280×800 palcem i rysikiem. Zapytania do innych serwerów zatrzymywane (nic nie wychodzi; raport diagnostyczny idzie do własnego serwera programu – tu lokalnego, bez takiej funkcji). Spis: `tests/browser/settings-inventory.mjs` (63 wiersze okna + podstrony). Test: `tests/browser/settings-03.real.mjs` – pełny przebieg 18.12: 48/50 (niezaliczone tylko 101 i 109).

| Nr | Co sprawdzone | Wynik | Uwagi |
|---|---|---|---|
| 101 | Ekran › Rozmiar interfejsu: − i + zmieniają skalę, 100% wraca; zostaje po ponownym uruchomieniu; pasek górny przy powiększeniu | nie działa | Rozmiar zmienia się (− 90%, 80%; + 110%) i zostaje po ponownym uruchomieniu; wartość dotknięta wraca do 100%. Ale przy 110% na tablecie 1280 px strona ma 1164 px szerokości i pasek górny wychodzi poza ekran: Historia i Więcej niedostępne - nie da się palcem wrócić do tego ustawienia, żeby je cofnąć (ta sama sprawa co szerokość paska, poz. 2 i 48). Do decyzji (DO-ZROBIENIA). |
| 102 | Ekran › Motyw › Jasny: jasny wygląd po ponownym starcie, zostaje | działa | Test: the app started again in it: data-theme light, the view's background #eef0f3 (was a dark page, rgb(43, 45, 49)); kept after another reload, lit in the list |
| 103 | Ekran › Motyw › Czarny (AMOLED) i powrót do Ciemny | działa | Test: Czarny: data-theme amoled, the view's background #000000, kept after a reload; Ciemny again: #2b2d31 |
| 104 | Ekran › Motyw › Kolor akcentu: od razu, bez przeładowania; zostaje | działa | Test: 7 colours (Niebieski, Morski, Zielony, Pomarańczowy, Czerwony, Fioletowy, Bursztynowy); Zielony: --accent #27b46e at once, the lit tab's text rgb(39, 180, 110); kept after a reload; Niebieski: back as the app came |
| 105 | Ekran › Język › English: aplikacja po angielsku, zostaje; powrót do Polski | działa | Test: English: the app started again in it (top bar: File Browser History More Select), kept after a reload; Polski: Plik Przeglądarka Historia Więcej Zaznacz. The page says: ‹ Ekran Język (Language) Polski English |
| 106 | Ekran › Klawiatura numeryczna na ekranie: włączona otwiera się przy polu wartości, wyłączona nie; zostaje | działa | Test: on as the app comes (also on a computer, as set in version 6 of the settings): the pad by Extrude's value box (7 8 9 ⌫ 4 5 6 − 1 2 3 ↵ ƒx 0 . + × / abc…); off, after a reload still off: no pad, the system keyboard; on again |
| 107 | Ekran › Szybkie przyciski: wyłączone – przy zaznaczonej ścianie ich nie ma; zostaje | działa | Test: on: 4 quick buttons by the picked face; off, after a reload: the face picked, no quick buttons; on again: 4 |
| 108 | Ekran › Animowany start: wyłączony – przy starcie bez animacji; zostaje | działa | Test: on: the animated start shows as the page loads; off: none (and the switch still off after it); on again |
| 109 | Ekran › Pokaż zmienne: znaczniki zmiennych na modelu; czy zostaje po ponownym uruchomieniu | nie działa | Przełącznik włącza znaczniki zmiennych, ale po ponownym uruchomieniu jest znowu wyłączony - to stan sesji, nie zapamiętane ustawienie (i bez zmiennych w projekcie nic nie pokazuje). Do decyzji (DO-ZROBIENIA). |
| 110 | Sterowanie › Mysz › Mysz jak w: siedem układów, każdy zaznaczony i opisany po polsku; wybrany zostaje | poprawione | Błąd: wybrany układ myszy nie podświetlał się w oknie Ustawień aplikacji (zapisywał się, ale wciąż świecił poprzedni i jego opis) - lista odświeżała tylko okienko koła zębatego. `src/ui/panels.ts`. Test: each lit and kept as picked, its note Polish; Rhino after a reload (the row says "Mysz Rhino ›"). superGeometry: Przeciąganie prawym obraca widok. Przeciąganie śro; Fusion: Shift + przeciąganie środkowym obraca widok. Przec; SolidWorks: Przeciąganie środkowym obraca widok. Ctrl + przeci; Creo: Przeciąganie środkowym obraca widok. Shift + przec; NX: Przeciąganie środkowym obraca widok. Środkowy + pr; CATIA: Przeciąganie środkowym przesuwa widok. Przytrzymaj; Rhino: Przeciąganie prawym obraca widok. Shift + przeciąg |
| 111 | Mysz jak w superGeometry, Onshape, Tinkercad: prawy obraca, środkowy przesuwa, Shift/Ctrl + prawy przesuwa | działa | Test: prawy: obraca, środkowy: przesuwa, Shift + prawy: przesuwa, Ctrl + prawy: przesuwa |
| 112 | Mysz jak w Fusion…: Shift + środkowy obraca, środkowy przesuwa, Ctrl + Shift + środkowy przybliża | działa | Test: Shift + środkowy: obraca, środkowy: przesuwa, Ctrl + Shift + środkowy: przybliża |
| 113 | Mysz jak w SolidWorks: środkowy obraca, Ctrl + środkowy przesuwa, Shift + środkowy przybliża | działa | Test: środkowy: obraca, Ctrl + środkowy: przesuwa, Shift + środkowy: przybliża |
| 114 | Mysz jak w Creo…: środkowy obraca, Shift + środkowy przesuwa, Ctrl + środkowy przybliża | działa | Test: środkowy: obraca, Shift + środkowy: przesuwa, Ctrl + środkowy: przybliża |
| 115 | Mysz jak w NX: środkowy obraca, Shift + środkowy przesuwa, Ctrl + środkowy przybliża | działa | Test: środkowy: obraca, Shift + środkowy: przesuwa, Ctrl + środkowy: przybliża |
| 116 | Mysz jak w CATIA, FreeCAD: środkowy przesuwa, Ctrl + środkowy przybliża | działa | Test: środkowy: przesuwa, Ctrl + środkowy: przybliża |
| 117 | Mysz jak w Rhino: prawy obraca, Shift + prawy przesuwa, Ctrl + prawy przybliża; potem z powrotem superGeometry | działa | Test: prawy: obraca, Shift + prawy: przesuwa, Ctrl + prawy: przybliża, środkowy: przesuwa |
| 118 | Sterowanie › Mysz › Kółko do przodu oddala: odwraca kierunek kółka; zostaje | działa | Test: forward: off - nearer (distance ×0.86); on, after a reload - farther (×1.16); off again ×0.86 |
| 119 | Sterowanie › Mysz › Powiększenie na skok kółka: mały i duży skok; zostaje | działa | Test: slider at 10: one notch ×0.97; at 95 (shows 95): ×0.75; after a reload the same (×0.75), the slider at 95; back to 50 |
| 120 | Sterowanie › Skróty klawiszowe: okno ze skrótami, po polsku, zamyka się | poprawione | Błąd: w liście skrótów „Ctrl (or Alt) + 1” i „… + 2 … 7” zostawało po angielsku (tekst klawiszy w `<kbd>` nie jest tłumaczony). Teraz słowa przy klawiszach są po polsku: „Ctrl (lub Alt) + 1”. `src/ui/commands.ts`. Test: the window: "Skróty klawiszowe Kliknij klawisz, by go zmienić, potem naciśnij nowy (Backspace: bez klawisza, Esc: zostaw). …" (keys with words: Ctrl (lub Alt) + 1 / Ctrl (lub Alt) + 2 … 7); Esc closes it |
| 121 | Sterowanie › Mysz › Skróty klawiszowe › Własny: własny klawisz polecenia działa i zostaje; z powrotem domyślny | poprawione | Błędy: (1) w oknie własnych skrótów miejsca poleceń były po angielsku („Create › Press Pull”); (2) wyszukiwanie szukało tylko po angielskich nazwach - wpisanie „Skrypt” nic nie znajdowało; (3) wiersz w Mysz pokazywał „1 changed”. Poprawione: `src/ui/keysWindow.ts`, tłumaczenie „{0} changed” w `pl.json`. Test: the row read "Własny Wszystkie domyślne ›", then "Własny 1 zmieniony ›"; Skrypty (found by typing "Skrypt") given Alt+K ("Skrypty: Alt+K."): Alt+K opens the Scripts window, after a reload too; ↺: back to "Brak". The window: "Własne skróty Skrypty: Alt+K. OGÓLNE Skrypty Alt+K WIĘCEJ Skrypty Więcej › Skryp…" |
| 122 | Sterowanie › S Pen › Menu radialne: wyłączone zostaje po ponownym uruchomieniu; strona po polsku | działa | Test: off, kept after a reload; on again (what it does: batch 2, item 74). The page: "‹ Sterowanie S Pen Przycisk boczny działa w aplikacji Android (Więcej → Aktualizuj → Aplikacja Android): przeglądarka go…" |
| 123 | Sterowanie › S Pen › Przy ekranie: każdy gest ustawiony inaczej zostaje po ponownym uruchomieniu; po polsku | działa | Test: set and kept after a reload - Dotknięcie z wciśniętym przyciskiem: Cofnij; Przeciąganie z wciśniętym przyciskiem: Przesuwaj widok; Naciśnięcie przycisku nad ekranem: Ponów; set back (Menu radialne (narzędzia wokół rysika), Obracaj widok, Cofnij). What each does: batch 2, items 73-89 |
| 124 | Sterowanie › S Pen › Przy ekranie › Zależnie od miejsca: wybór i polecenie z wyszukiwarki zostają | działa | Test: Nic nie zaznaczone: "Skrypty" picked from the search - the row reads "Skrypty", kept after a reload; set back to Menu radialne (narzędzia wokół rysika) (what it does: batch 2, items 82-85). The page: "‹ Sterowanie ‹ Przy ekranie Zależnie od miejsca W szkicu Wymiar › Coś zaznaczone (bryła, ściana, kra…" |
| 125 | Sterowanie › S Pen › Z daleka (Air actions): gesty i szybkość machnięcia zostają; po polsku | działa | Test: set and kept after a reload - Jedno naciśnięcie: Dopasuj widok; Dwa naciśnięcia: Menu radialne (narzędzia wokół rysika); Trzy naciśnięcia: Nic; Przytrzymanie: Cofnij; Przytrzymaj i machnij: Przesuwaj widok; the wave's speed 2.5×, kept; set back. What each does: batch 2, items 91-96 |
| 126 | Sterowanie › Menu radialne › S otwiera menu radialne przy kursorze: wyłączone – S go nie otwiera; zostaje | działa | Test: on: S opens the wheel round the pointer; off, after a reload still off: S opens nothing; on again |
| 127 | Sterowanie › Menu radialne › Najpierw narzędzia zaznaczonego: wł. – narzędzia ściany, wył. – grupy; zostaje | działa | Test: on, the top face picked: Edytuj szkic, Szkic, Laser / rozkrój, Adnotacja 3D, Przesuń/obróć ścianę, Skaluj ścianę…; off (kept after a reload): the groups - Szkic, Utwórz, Modyfikuj, Połącz, Przekształć, Konstrukcja…; on again |
| 128 | Sterowanie › Menu radialne › Edytuj moje narzędzia na kole…: własne narzędzie na kole, zostaje | działa | Test: the row "Edytuj moje narzędzia na kole… (grupy)" opens the wheel to edit ("Przeciągnij narzędzie na inne, by zamienić je miejscami"); + › the list ("Gotowe PODSTAWOWE Szkic ✓ Cofnij ✓ Dopasuj ✓ Szukaj ✓ UTWÓRZ…") › Wyciągnij ✓, Gotowe, ✓: 12 tools of my own (the 11 it starts with - the groups, Cofnij, Dopasuj, Szukaj - and Wyciągnij); after a reload the row reads "Edytuj moje narzędzia na kole… (12)" and S shows Wyciągnij on the wheel |
| 129 | Sterowanie › Menu radialne › Wróć do grup: własne narzędzia zdjęte, przycisk wyłączony; zostaje | poprawione | Błąd: przycisk „Edytuj moje narzędzia na kole… (groups)” - słowo „groups” po angielsku. Dodane tłumaczenie (`pl.json`): „(grupy)”. Test: on while there is a tool of my own; tapped: none kept, the button greyed, "Edytuj moje narzędzia na kole… (grupy)"; after a reload S shows the groups (Szkic, Utwórz, Modyfikuj, Połącz…) |
| 130 | Sterowanie › Prawy przycisk myszy › Nad pustym miejscem: Powtórz ostatnie polecenie; Menu; zostaje | działa | Test: Menu: the right button over nothing opens the menu; Powtórz ostatnie polecenie (kept after a reload): after Box, the right button over nothing opens Box again ("Prostopadłościan"); Menu again |
| 131 | Sterowanie › Dotyk › Przytrzymanie palca: Menu i wyszukiwanie zamiast menu radialnego; zostaje | działa | Test: Menu radialne: a finger held on nothing opens the wheel; Menu i wyszukiwanie, kept after a reload: the menu with its search box, no wheel; back to Menu radialne |
| 132 | Sterowanie › Dotyk › Podwójne dotknięcie i przeciągnięcie: Powiększanie, Wył.; zostaje | działa | Test: double tap and drag: Przesuń - the view moves; Powiększanie (kept after a reload) - it zooms; Wył. - the drag only turns the view, as any drag of one finger; back to Przesuń |
| 133 | Sterowanie › Dotyk › Dotknięcie dwoma palcami: Koło, Szukaj, Wył., Cofnij; zostaje | działa | Test: two fingers' tap: Koło - the wheel; Szukaj (kept after a reload) - the command search; Wył. - nothing; Cofnij - the box taken back (2 steps: its sketch and the solid) |
| 134 | Sterowanie › Dotyk › Dotknięcie trzema palcami: Koło, Szukaj, Wył., Ponów; zostaje | działa | Test: three fingers' tap: Koło - the wheel; Szukaj (kept after a reload) - the command search; Wył. - nothing; Ponów - the step taken back by two fingers made again |
| 135 | Sterowanie › Rysik i palec › Rysuje tylko rysik: Wł. i Wył. zostają po ponownym uruchomieniu; po polsku | działa | Test: Wł.: kept (on); Wył.: kept (off); Gdy użyjesz rysika: kept (auto). What each does: batch 2, items 64-69 |
| 136 | Sterowanie › Rysik i palec › Przeciągnięcie palcem i Stuknięcie palcem (tylko rysik): zostają | działa | Test: Przesuwa widok and Nic kept after a reload (pan, none); set back. What they do: batch 2, items 66-67 |
| 137 | Sterowanie › Rysik i palec › Lupa: Też nad ekranem i Wył. zostają | działa | Test: each kept after a reload: Też nad ekranem (always), Wył. (off), Podczas rysowania (drag). What each does: batch 2, items 70-72 |
| 138 | Sterowanie › Rysik i palec › Powiększenie lupy: lupa powiększa bardziej; zostaje | działa | Test: the pen over the origin: the X axis in the loupe 81 px of red at 1.5×, 352 px at 6× (shows 6×); after a reload the same (352 px, the slider at 6); back to 3× |
| 139 | Sterowanie › Kliknięcie zaznacza jeden element, Shift dodaje: wł. – drugi klik zastępuje, wył. – dodaje; zostaje | działa | Test: on: the top face clicked, then the front - only the front picked; with Shift - both; off, after a reload still off: both picked by plain clicks; on again |
| 140 | Sterowanie › Prostokąty i wielokąty jako linie: wł. – cztery linie, wył. – jeden prostokąt; zostaje | działa | Test: on: a rectangle drawn is 4 curves (line, line, line, line); off, after a reload still off: one rect; on again |
| 141 | Projekt › Autozapis: Przy wyjściu z aplikacji – bez kopii na liście; Co minutę – kopia co minutę; zostaje | działa | Test: Przy wyjściu z aplikacji (kept after a reload): the project changed, no copy in File › Open's list for 40 s; Co minutę: a copy within 30 s, and the change made after it copied 75 s after that one; kept after a reload; back to Co 2 minuty. The page: "Projekt Autozapis Każda zmiana jest od razu zapisywana na tym urządzeniu (✓ przy…" |
| 142 | Projekt › Kopia ustawień › Zapisz ustawienia do pliku: plik ze wszystkimi ustawieniami | działa | Test: downloaded "supergeometry-settings.json" (5535 bytes, JSON: supergeometry.settings.v1, sg.tutorialAsked, sg.ribbonTab, sg.rectCentre, sg.tabs…), the settings in it |
| 143 | Projekt › Kopia ustawień › Wczytaj ustawienia z pliku…: ustawienia z pliku po ponownym starcie | działa | Test: a file with the wheel the other way: the app started again with it - Kółko do przodu oddala on (switched off again after); a file of something else: "Ten plik nie zawiera ustawień tej aplikacji" |
| 144 | Aplikacja › Aktualizacje: wersja, przycisk otwiera okno aktualizacji; po polsku | działa | Test: the row: "Aktualizacje v1.10.42.0 ›"; the page: "‹ Aplikacja Aktualizacje Wersja 1.10.42.0. Własna paczka aktualizacji, aplikacja Android i to, co przynosi nowa wersja, …"; Otwórz okno aktualizacji: "Aktualizuj Nie udało się zapytać GitHuba (brak połączenia albo nic jeszcze nie opublikowan…" |
| 145 | Aplikacja › Diagnostyka: opis dziennika, pole na opis; po polsku | działa | Test: "‹ Aplikacja Diagnostyka Log przechowuje ostatnie 400 wpisów: błędy, pokazane komunikaty i to, co otwierano (teraz 13, błędy: 0). Raport dodaje wersję, urządzeni…"; the box: "Co się stało? (opcjonalnie)" |
| 146 | Aplikacja › Diagnostyka › Wyślij raport do analizy: bez sieci mówi, że się nie udało (nic nie wyszło) | działa | Test: the report goes to the app's own server (./.netlify/functions/diag); here that is the test's local server, which has no such function: "Nie udało się wysłać raportu (HTTP 404): skopiuj go lub zapisz" - nothing left the machine (requests to other hosts stopped: none) |
| 147 | Aplikacja › Diagnostyka › Kopiuj raport: raport w schowku z wersją i opisem | działa | Test: "Raport skopiowany"; the clipboard: 5350 characters, the version and the note in it ("superGeometry.app diagnostic report What happened (from the user): Tes…") |
| 148 | Aplikacja › Diagnostyka › Zapisz raport (.txt): plik z raportem | działa | Test: "supergeometry-report-2026-12-18-08-47-12.txt", 5349 characters, the note in it |
| 149 | Aplikacja › Diagnostyka › Udostępnij raport: w aplikacji Android przekazany do udostępnienia; w przeglądarce bez tego – komunikat | działa | Test: as the Android app: the report (4405 characters, the version in it) handed to its share; in this browser (navigator.share undefined): "Udostępnianie nie jest tu dostępne: skopiuj lub zapisz raport" |
| 150 | Aplikacja › Diagnostyka › Wyczyść log: dziennik pusty; okno ustawień: zakładki po polsku, Esc i × zamykają | działa | Test: the log: 16 lines → 0; tabs in Polish: Ekran (7 rows), Sterowanie (19 rows), Projekt (7 rows), Aplikacja (2 rows); Esc and × close the window |

### Partia 3b – Ustawienia rysunku (koło zębate po prawej: Jednostki i siatka, Przyciąganie, Wygląd)

Jak partia 3: zmiana działa (siatka, szkic, plik STL, widok – stan tylko czytany), zostaje po ponownym uruchomieniu, po polsku. Komputer 1600×900. Test: `tests/browser/settings-03b.real.mjs` – pełny przebieg 18.12: 17/18 (niezaliczone tylko 158).

| Nr | Co sprawdzone | Wynik | Uwagi |
|---|---|---|---|
| 151 | Koło zębate › Jednostki i siatka › Jednostki: pięć jednostek, przycisk i opis siatki w wybranej; zostaje | poprawione | Błąd: opis pod „STL: zachowane trójkąty” był po angielsku („Fewer triangles where the surface is flat…”). Dodane tłumaczenie (`pl.json`). Test: each lit, the gear's button and the grid's note in it (Centymetr: "cm", Metr: "m", Cal: "in", Stopa: "ft", Milimetr: "mm"); Cal kept after a reload (with the project); back to mm. The page: "‹ Ustawienia Jednostki Milimetr Centymetr Metr Cal Stopa Siatka Zablokuj rozmiar siatki (t…" |
| 152 | Koło zębate › Jednostki i siatka › Zablokuj rozmiar siatki: siatka nie zmienia się przy przybliżaniu; zostaje | działa | Test: unlocked the squares follow the zoom (5 → 1 mm); locked ("Zablokuj rozmiar siatki (1 mm)"): 1 mm whatever the zoom, after a reload too; unlocked again: 5 mm |
| 153 | Koło zębate › Jednostki i siatka › Rozmiar zablokowany (mm): wpisany rozmiar; zła wartość odrzucona; zostaje | działa | Test: 5 typed: the squares 5 mm ("Zablokuj rozmiar siatki (5 mm)"); "1e999" refused, still 5; after a reload 5; unlocked again |
| 154 | Koło zębate › Jednostki i siatka › Siatka szkicu: izometryczna w szkicu; zostaje | działa | Test: squares: a sketch's grid of squares, a line's ends snap to it (15, 10, 35, 25); isometric, kept after a reload: the sketch's grid is isometric and the ends snap to its lattice (17.321, 10, 38.971, 27.5), not to squares; squares again |
| 155 | Koło zębate › Jednostki i siatka › Drukarka 3D: luz między częściami; nowa śruba bierze ten luz; zła wartość odrzucona; zostaje | działa | Test: 0,3 (a comma taken) and 0.5 kept, 7 refused; after a reload the boxes read 0.3 and 0.5; a new Bolt & Nut starts with play 0.3; back to 0.2 and 0.4 |
| 156 | Koło zębate › Jednostki i siatka › STL: zachowane trójkąty – plik STL ma mniej trójkątów; zostaje | działa | Test: a ball written as STL: 32202 triangles with Wszystkie; 25%, kept after a reload: 8050 triangles (25% of the file); back to Wszystkie |
| 157 | Koło zębate › Jednostki i siatka › STL: punkt przesunięty najwyżej – wartość; zła odrzucona; zostaje | działa | Test: 0.2 kept, 20 (more than 10 mm) refused; after a reload the box reads 0.2; back to 0.05 |
| 158 | Koło zębate › Jednostki i siatka › Format stopni: minuty (27° 15′) – kąty tak pokazane; zostaje | nie działa | Wybór „Minuty (27° 15′)” zapisuje się i zostaje po ponownym uruchomieniu, ale nigdzie nie zmienia pokazywanych kątów - ustawienia nie czyta żadne miejsce programu (np. Analiza pochylenia: „Najmniejsze pochylenie: 1.5°” przy obu wyborach). Do decyzji (DO-ZROBIENIA). |
| 159 | Koło zębate › Przyciąganie › Siatka: wyłączona – punkty nie trafiają w siatkę; zostaje | działa | Test: on: a line clicked off the grid's lines ends on them (15, 10, 35, 25, squares of 5 mm); off, kept after a reload: where clicked (16.65, 11.55, 36.85, 26.45); on again. The page: "‹ Ustawienia Przyciągaj do Siatka Linie prowadzące szkicu Punkty prowadzące szki…" |
| 160 | Koło zębate › Przyciąganie › Linie i punkty pomocnicze szkicu, punkty 3D, odległe krawędzie: zostają; licznik na pierwszej stronie | działa | Test: Linie prowadzące szkicu: wł. → wył. kept (the first page said "4 z 5 wł."); Punkty prowadzące szkicu: wł. → wył. kept (the first page said "4 z 5 wł."); Punkty prowadzące 3D: wł. → wył. kept (the first page said "4 z 5 wł."); Odległe krawędzie: wył. → wł. kept (the first page said "4 z 5 wł.") |
| 161 | Koło zębate › Przyciąganie › OSNAP na bryłach: cztery wybory; zostaje | działa | Test: Inteligentny, Wszystko, Jak w szkicu, Wył.: each lit as picked; the last (Wył.) kept after a reload; back to Inteligentny |
| 162 | Koło zębate › Przyciąganie › Przyciągaj punkty przy wybieraniu; Przezroczystość przy wybieraniu: zostają | działa | Test: each switched off and kept after a reload (false, false); on again |
| 163 | Koło zębate › Przyciąganie › Pokaż: punkty pomocnicze, podpowiedzi przyciągania: zostają | działa | Test: each switched off and kept after a reload (false, false); on again |
| 164 | Koło zębate › Przyciąganie › Test pióra: okienko ze zdarzeniami; zostaje | działa | Test: on: a box at the top left shows the pointer's events; kept after a reload; off: gone |
| 165 | Koło zębate › Wygląd › Animuj kamerę: wyłączona – widok od razu na miejscu; zostaje | działa | Test: on: 60 ms after Dopasuj the camera is 9% of the way there (it moves); off, kept after a reload: 100% - there at once; on again |
| 166 | Koło zębate › Wygląd › Ortogonalny: wyłączony – perspektywa; zostaje; pierwsza strona to mówi | działa | Test: on: the view orthographic ("Ortogonalny"); off: perspective, kept after a reload ("Perspektywiczny"); on again |
| 167 | Koło zębate › Wygląd › Pokaż siatkę i Pokaż osie: wyłączone – nie ma ich w widoku; zostają | poprawione | Błąd: pierwsza strona koła zębatego pisała przy Wyglądzie „Orthographic · no grid” po angielsku, gdy siatka wyłączona. Teraz „Ortogonalny · bez siatki”. `src/ui/panels.ts`, `pl.json`. Test: off: no grid and no axes in the view, kept after a reload (the first page: "Ortogonalny · bez siatki"); on again: both back |
| 168 | Koło zębate: pierwsza strona – wiersze z bieżącymi wartościami, po polsku; otwiera i zamyka się | działa | Test: "Ustawienia rysunku Jednostki i siatka mm › Przyciąganie 4 z 5 wł. › Wygląd Ortogonalny ›"; each page opens, has ‹ Ustawienia, is Polish; the gear's button again closes it |

### Partie 4–6 – opcje narzędzi, dogłębnie

Spis: `node tests/browser/tool-options-inventory.mjs` → `test-shots/tool-options-inventory.json` (każde z 120 narzędzi menu 3D otwarte na prostopadłościanie 20 mm; 70 ma opcje) → lista pozycji `tests/browser/option-items.json` (158 pozycji: każdy wybór z jego wszystkimi wariantami, każdy przełącznik, wartości narzędzia, okna brył podstawowych). Test: `tests/browser/options-04.real.mjs` (`SG_FROM`/`SG_TO` wybiera partię).

Jak sprawdzane: narzędzie otwierane prawdziwymi kliknięciami (górna ściana kostki zaznaczona, menu dolnego paska, dotknięcie, gdy narzędzie czeka), dla narzędzi, które tego potrzebują, przygotowana część tak, jak zrobiłby to człowiek (druga bryła z okna Walca/Prostopadłościanu, skorupa, szkic linii na ścianie, płyty, kieszeń do frezowania). Każdy wariant wyboru wybierany na karcie narzędzia, potem ✓ – musi powstać krok, bez błędu, a każda bryła poprawna (kontrola silnika); przełącznik – z i bez; wartości – każda zmieniona osobno (×1,5, licznik +1, 0→1, 100%→50%). Zapisywane objętość i liczba ścian każdego wyniku, żeby było widać, że warianty się różnią. Teksty karty sprawdzane pod kątem angielskich słów. Gdy program słusznie odmawia (np. oś przecinająca kształt, otwór szerszy niż ściana), odmowa musi być po polsku – wtedy wariant liczy się jako działający. Narzędzia, które robią plik zamiast kroku (Frezowanie 2.5D, Laser / rozkrój), sprawdzane zapisanym plikiem G-code.

#### Partia 4 (169–218)

Pełny przebieg 18.12: 49/50 (niezaliczone 218 – kliknięcie testu trafiło w tło okna; osobno przechodzi).

| Nr | Co sprawdzone | Wynik | Uwagi |
|---|---|---|---|
| 169 | Utwórz › Wyciągnij – wartości: Odległość | działa | Test: Odległość 5 mm → 7.5 mm: 11000 mm³, 12 faces; Początek 0 mm → 1 mm: 10000 mm³, 12 faces; Kąt pochylenia 0° → 1°: 9982.6 mm³, 12 faces; Zbieżność końca % 100 → 50: 9166.67 mm³, 12 faces; Cienka ścianka 0 mm → 1 mm: 8380 mm³, 16 faces (as it comes 10000 mm³, 12 faces) |
| 170 | Utwórz › Obrót – wybór | działa | Test: X: refused, rightly - "Kształt przecina oś - musi zostać po jednej jej stronie (dotykanie jest w porządku)"; Y: refused, rightly - "Kształt przecina oś - musi zostać po jednej jej stronie (dotykanie jest w porządku)"; Z: refused, rightly - "Oś jest prostopadła do płaszczyzny kształtu, więc obrót wokół niej niczego nie tworzy - wybierz oś leżącą w płaszczyźnie kształtu" (1 different) |
| 171 | Utwórz › Obrót – wybór: Operacja | działa | Test: Auto: Dodaj: 26849.56 mm³, 5 faces; Nowa bryła: 33132.74 mm³, 9 faces; Dodaj: 26849.56 mm³, 5 faces; Wytnij: 1716.81 mm³, 5 faces; Część wspólna: 6283.19 mm³, 5 faces (4 different) |
| 172 | Utwórz › Obrót – wartości: Kąt / Przesuw / Cienka ścianka | działa | Test: Kąt 360° → 180°: 20566.37 mm³, 7 faces; Przesuw 0 mm → 30 mm: refused, rightly - "Ta edycja uszkodziłaby bryłę (ściany się nie schodzą) - spróbuj innej wartości"; Cienka ścianka 0 mm → 1 mm: 11581.42 mm³, 11 faces (as it comes 26849.56 mm³, 5 faces) |
| 173 | Utwórz › Rura – przełącznik: Pusta w środku | działa | Test: wył.: 8392.7 mm³, 9 faces; wł.: 8141.37 mm³, 10 faces |
| 174 | Utwórz › Rura – wybór: Operacja | działa | Test: Nowa bryła: 8392.7 mm³, 9 faces; Dodaj: 8294.52 mm³, 7 faces; Wytnij: 7901.83 mm³, 7 faces (3 different) |
| 175 | Utwórz › Rura – wartości: Średnica | działa | Test: Średnica 5 mm → 7.5 mm: 8883.57 mm³, 9 faces (as it comes 8392.7 mm³, 9 faces) |
| 176 | Utwórz › Przejście – przełącznik: Proste boki | działa | Test: wył.: 13992.13 mm³, 16 faces; wł.: 13992.13 mm³, 16 faces |
| 177 | Utwórz › Przejście – wybór: Początek | działa | Test: Swobodne: 13992.13 mm³, 16 faces; Styczne (G1): 16064.1 mm³, 16 faces; Gładkie (G2): 16873.92 mm³, 16 faces (3 different) |
| 178 | Utwórz › Przejście – wybór: Koniec | działa | Test: Swobodne: 13992.13 mm³, 16 faces; Styczne (G1): 12176.32 mm³, 16 faces; Gładkie (G2): 11493.42 mm³, 16 faces (3 different) |
| 179 | Utwórz › Przejście – wybór: Operacja | działa | Test: Auto: Nowa bryła: 13992.13 mm³, 16 faces; Nowa bryła: 13992.13 mm³, 16 faces; Dodaj: 13992.13 mm³, 14 faces; Wytnij: 9130.97 mm³, 9 faces; Część wspólna: refused, rightly - "Nie nachodzi na żadną bryłę - Część wspólna zostawia tylko to, co jest w obu" (3 different) |
| 180 | Utwórz › Otwór – wybór: Otwór pod | działa | Test: Przelotowy pod śrubę: 7818.42 mm³, 7 faces; Gwintowany: 7607.3 mm³, 7 faces; Kołek ustalający: 7607.3 mm³, 7 faces (2 different) |
| 181 | Utwórz › Otwór – wybór: Śruba | działa | Test: M2: 7909.52 mm³, 7 faces; M2.5: 7867.9 mm³, 7 faces; M3: 7818.42 mm³, 7 faces; M4: 7681.91 mm³, 7 faces; M5: 7524.83 mm³, 7 faces; M6: 7315.76 mm³, 7 faces; M8: 6727.65 mm³, 7 faces; M10: 6099.34 mm³, 7 faces; M12: 5137.22 mm³, 7 faces; M14: 4226.16 mm³, 7 faces; M16: 3189.44 mm³, 7 faces; M18: 1716.81 mm³, 20 faces; M20: 890.78 mm³, 20 faces; M22: 392.71 mm³, 20 faces; M24: 107.64 mm³, 20 faces; M27: refused, rightly - "Otwór jest tak szeroki jak ściana, w której jest wiercony – użyj mniejszego otworu"; M30: refused, rightly - "Otwór jest tak szeroki jak ściana, w której jest wiercony – użyj mniejszego otworu"; M33: refused, rightly - "Otwór jest tak szeroki jak ściana, w której jest wiercony – użyj mniejszego otworu"; M36: refused, rightly - "Otwór jest tak szeroki jak ściana, w której jest wiercony – użyj mniejszego otworu"; Inny: refused, rightly - "Otwór jest tak szeroki jak ściana, w której jest wiercony – użyj mniejszego otworu" (16 different) |
| 182 | Utwórz › Otwór – wybór: Łeb | działa | Test: Brak: 7818.42 mm³, 7 faces; Pogłębienie walcowe: 7736.46 mm³, 9 faces; Pogłębienie stożkowe: 7801.69 mm³, 8 faces (3 different) |
| 183 | Utwórz › Otwór – przełącznik: Na wylot | działa | Test: wł.: 7818.42 mm³, 7 faces; wył.: 7909.21 mm³, 8 faces |
| 184 | Utwórz › Otwór – wartości: Średnica / Fazowanie wejścia | działa | Test: Średnica 3.4 mm → 5.1 mm: 7795.72 mm³, 8 faces; Fazowanie wejścia 0 mm → 1 mm: 7786.66 mm³, 9 faces; Głębokość 10 mm → 15 mm: 7684.52 mm³, 9 faces (as it comes 7909.21 mm³, 8 faces) |
| 185 | Utwórz › Bryły podstawowe › Prostopadłościan – okno: Prostopadłościan | działa | Test: Płaszczyzna: Zaznaczona ściana: 16000 mm³; Płaszczyzna: XY (podłoże): 16000 mm³; Płaszczyzna: XZ (przód): 16000 mm³; Płaszczyzna: YZ (bok): 16000 mm³; Operacja: Nowa bryła: 16000 mm³; Operacja: Połącz (z tym, czego dotyka): 16000 mm³; Operacja: Wytnij (z tego, w co wchodzi): 8000 mm³; sizes 20→30, 20→30, 20→30: 35000 mm³ |
| 186 | Utwórz › Bryły podstawowe › Walec – okno: Walec | działa | Test: Płaszczyzna: Zaznaczona ściana: 14283.19 mm³; Płaszczyzna: XY (podłoże): 14283.19 mm³; Płaszczyzna: XZ (przód): 14283.19 mm³; Płaszczyzna: YZ (bok): 14283.19 mm³; Operacja: Nowa bryła: 14283.19 mm³; Operacja: Połącz (z tym, czego dotyka): 14283.19 mm³; Operacja: Wytnij (z tego, w co wchodzi): 8000 mm³; sizes 20→30, 20→30: 29205.75 mm³ |
| 187 | Utwórz › Bryły podstawowe › Stożek – okno: Stożek | działa | Test: Płaszczyzna: Zaznaczona ściana: 10094.4 mm³; Płaszczyzna: XY (podłoże): 10094.4 mm³; Płaszczyzna: XZ (przód): 10094.4 mm³; Płaszczyzna: YZ (bok): 10094.4 mm³; Operacja: Nowa bryła: 10094.4 mm³; Operacja: Połącz (z tym, czego dotyka): 10094.4 mm³; Operacja: Wytnij (z tego, w co wchodzi): 8000 mm³; sizes 20→30, 20→30: 15068.58 mm³ |
| 188 | Utwórz › Bryły podstawowe › Kula – okno: Kula | działa | Test: Płaszczyzna: Zaznaczona ściana: 12188.79 mm³; Płaszczyzna: XY (podłoże): 12188.79 mm³; Płaszczyzna: XZ (przód): 12188.79 mm³; Płaszczyzna: YZ (bok): 12188.79 mm³; Operacja: Nowa bryła: 12188.79 mm³; Operacja: Połącz (z tym, czego dotyka): 10094.4 mm³; Operacja: Wytnij (z tego, w co wchodzi): 5905.6 mm³; sizes 20→30: 22137.17 mm³ |
| 189 | Utwórz › Bryły podstawowe › Torus – okno: Torus | działa | Test: Płaszczyzna: Zaznaczona ściana: 10664.79 mm³; Płaszczyzna: XY (podłoże): 10664.79 mm³; Płaszczyzna: XZ (przód): 10664.79 mm³; Płaszczyzna: YZ (bok): 10664.79 mm³; Operacja: Nowa bryła: 10664.79 mm³; Operacja: Połącz (z tym, czego dotyka): 10630.64 mm³; Operacja: Wytnij (z tego, w co wchodzi): 7965.84 mm³; sizes 30→45, 6→7: 13440.62 mm³ |
| 190 | Utwórz › Bryły podstawowe › Zwój – okno: Zwój | działa | Test: Płaszczyzna: Zaznaczona ściana: 8986.96 mm³; Płaszczyzna: XY (podłoże): 8986.96 mm³; Płaszczyzna: XZ (przód): 8986.96 mm³; Płaszczyzna: YZ (bok): 8986.96 mm³; Operacja: Nowa bryła: 8986.96 mm³; Operacja: Połącz (z tym, czego dotyka): 8986.96 mm³; Operacja: Wytnij (z tego, w co wchodzi): 8000 mm³; sizes 20→30, 2→3, 4→5, 5→6: 11997.2 mm³ |
| 191 | Utwórz › Bryły podstawowe › Tuleja – okno: Tuleja | działa | Test: Płaszczyzna: Zaznaczona ściana: 12806.64 mm³; Płaszczyzna: XY (podłoże): 12806.64 mm³; Płaszczyzna: XZ (przód): 12806.64 mm³; Płaszczyzna: YZ (bok): 12806.64 mm³; Operacja: Nowa bryła: 12806.64 mm³; Operacja: Połącz (z tym, czego dotyka): 12806.64 mm³; Operacja: Wytnij (z tego, w co wchodzi): 8000 mm³; sizes 20→30, 14→15, 30→45: 31856.47 mm³ |
| 192 | Utwórz › Bryły podstawowe › Graniastosłup – okno: Graniastosłup | działa | Test: Płaszczyzna: Zaznaczona ściana: 13196.15 mm³; Płaszczyzna: XY (podłoże): 13196.15 mm³; Płaszczyzna: XZ (przód): 13196.15 mm³; Płaszczyzna: YZ (bok): 13196.15 mm³; Operacja: Nowa bryła: 13196.15 mm³; Operacja: Połącz (z tym, czego dotyka): 13196.15 mm³; Operacja: Wytnij (z tego, w co wchodzi): 8000 mm³; sizes 6→7, 20→30, 20→30: 26470.77 mm³ |
| 193 | Utwórz › Bryły podstawowe › Ostrosłup – okno: Ostrosłup | działa | Test: Płaszczyzna: Zaznaczona ściana: 10613.33 mm³; Płaszczyzna: XY (podłoże): 10613.33 mm³; Płaszczyzna: XZ (przód): 10613.33 mm³; Płaszczyzna: YZ (bok): 10613.33 mm³; Operacja: Nowa bryła: 10613.33 mm³; Operacja: Połącz (z tym, czego dotyka): 10613.33 mm³; Operacja: Wytnij (z tego, w co wchodzi): 8000 mm³; sizes 4→5, 28→42, 20→30: 18485.4 mm³ |
| 194 | Utwórz › Bryły podstawowe › Klin – okno: Klin | działa | Test: Płaszczyzna: Zaznaczona ściana: 12500 mm³; Płaszczyzna: XY (podłoże): 12500 mm³; Płaszczyzna: XZ (przód): 12500 mm³; Płaszczyzna: YZ (bok): 12500 mm³; Operacja: Nowa bryła: 12500 mm³; Operacja: Połącz (z tym, czego dotyka): 12500 mm³; Operacja: Wytnij (z tego, w co wchodzi): 8000 mm³; sizes 30→45, 20→30, 15→16: 18800 mm³ |
| 195 | Utwórz › Bryły podstawowe › Kapsuła – okno: Kapsuła | działa | Test: Płaszczyzna: Zaznaczona ściana: 12071.5 mm³; Płaszczyzna: XY (podłoże): 12071.5 mm³; Płaszczyzna: XZ (przód): 12071.5 mm³; Płaszczyzna: YZ (bok): 12071.5 mm³; Operacja: Nowa bryła: 12071.5 mm³; Operacja: Połącz (z tym, czego dotyka): 12071.5 mm³; Operacja: Wytnij (z tego, w co wchodzi): 8000 mm³; sizes 12→13, 40→60: 15388.76 mm³ |
| 196 | Utwórz › Bryły podstawowe › Elipsoida – okno: Elipsoida | działa | Test: Płaszczyzna: Zaznaczona ściana: 16482.3 mm³; Płaszczyzna: XY (podłoże): 16482.3 mm³; Płaszczyzna: XZ (przód): 16482.3 mm³; Płaszczyzna: YZ (bok): 16482.3 mm³; Operacja: Nowa bryła: 16482.3 mm³; Operacja: Połącz (z tym, czego dotyka): 16482.3 mm³; Operacja: Wytnij (z tego, w co wchodzi): 8000 mm³; sizes 30→45, 18→19: 28145.46 mm³ |
| 197 | Utwórz › Pchnij/ciągnij – wartości: Odległość | działa | Test: Odległość 5 mm → 7.5 mm: 11000 mm³, 6 faces (as it comes 10000 mm³, 6 faces) |
| 198 | Utwórz › Połącz – wybór: Operacja | działa | Test: Połącz: 10157.54 mm³, 10 faces; Wytnij: 7015.94 mm³, 8 faces; Część wspólna: 984.06 mm³, 4 faces (3 different) |
| 199 | Utwórz › Połącz – przełącznik: Nowa bryła (docelowa zostaje bez zmian) | działa | Test: wył.: 10157.54 mm³, 10 faces; wł.: 18157.54 mm³, 16 faces |
| 200 | Utwórz › Połącz – przełącznik: Zachowaj narzędzia | działa | Test: wył.: 10157.54 mm³, 10 faces; wł.: 13299.13 mm³, 13 faces |
| 201 | Utwórz › Podziel bryłę – wybór | działa | Test: XY: refused, rightly - "Nic z tego, czym się dzieli, nie przecina bryły"; XZ: 8000 mm³, 12 faces; YZ: 8000 mm³, 12 faces (2 different) |
| 202 | Utwórz › Podziel bryłę – wybór: Podziel przez | działa | Test: Cokolwiek: 8000 mm³, 12 faces; Płaszczyzny: 8000 mm³, 12 faces; Ściany: 8000 mm³, 12 faces; Linie szkicu: 8000 mm³, 12 faces; Bryły: 8000 mm³, 12 faces (1 different) |
| 203 | Utwórz › Podziel bryłę – przełącznik: Przedłuż narzędzie podziału | działa | Test: wł.: 8000 mm³, 12 faces; wył.: 8000 mm³, 12 faces |
| 204 | Utwórz › Skorupa – wartości: Grubość | działa | Test: Grubość 1 mm → 1.5 mm: 2653.5 mm³, 11 faces (as it comes 1844 mm³, 11 faces) |
| 205 | Utwórz › Zaokrąglenie – wybór: Rodzaj | poprawione | Błąd: przy rodzaju „Zmienny” pole drugiego promienia pokazywało się jako „Koniec radius” (pół po angielsku). Dodane tłumaczenia: Promień końcowy, Szerokość początkowa / końcowa (`pl.json`). Test: Stały: 7982.83 mm³, 7 faces; Zmienny: 7989.9 mm³, 7 faces (2 different) |
| 206 | Utwórz › Zaokrąglenie – wybór: Przejście | działa | Test: Zaokrąglij: 7982.83 mm³, 7 faces; Gładkie (G2): 7985.86 mm³, 7 faces; Pełne zaokrąglenie: 7141.76 mm³, 8 faces (3 different) |
| 207 | Utwórz › Zaokrąglenie – wybór: Rozmiar | działa | Test: Promień: 7982.83 mm³, 7 faces; Szerokość cięciwy: 7991.42 mm³, 7 faces (2 different) |
| 208 | Utwórz › Zaokrąglenie – wybór: Stuknięcie w ścianę | działa | Test: Najbliższa krawędź: 7982.83 mm³, 7 faces; Wszystkie krawędzie: 7982.83 mm³, 7 faces (1 different) |
| 209 | Utwórz › Zaokrąglenie – wartości: Promień | działa | Test: Promień 2 mm → 3 mm: 7961.37 mm³, 7 faces (as it comes 7982.83 mm³, 7 faces) |
| 210 | Utwórz › Fazowanie – wybór: Rodzaj | działa | Test: Równe odległości: 7960 mm³, 7 faces; Dwie odległości: 7960 mm³, 7 faces; Odległość i kąt: 7976.91 mm³, 7 faces (2 different) |
| 211 | Utwórz › Fazowanie – wybór: Stuknięcie w ścianę | działa | Test: Najbliższa krawędź: 7960 mm³, 7 faces; Wszystkie krawędzie: 7960 mm³, 7 faces (1 different) |
| 212 | Utwórz › Fazowanie – wartości: Odległość | działa | Test: Odległość 2 mm → 3 mm: 7910 mm³, 7 faces (as it comes 7960 mm³, 7 faces) |
| 213 | Utwórz › Wręg – wybór: Utwórz | działa | Test: Wręg: 1881 mm³, 16 faces; Rowek: 1781.17 mm³, 16 faces (2 different) |
| 214 | Utwórz › Wręg – wybór: Bok | działa | Test: Wewnątrz: 1781.17 mm³, 16 faces; Na zewnątrz: 1883 mm³, 16 faces (2 different) |
| 215 | Utwórz › Wręg – wartości: Szerokość / Wysokość | działa | Test: Szerokość 0.5 mm → 0.75 mm: 1757.59 mm³, 16 faces; Wysokość 1 mm → 1.5 mm: 1899.5 mm³, 16 faces (as it comes 1881 mm³, 16 faces) |
| 216 | Utwórz › Słupek – wybór: Śruba | działa | Test: M2: 8180.26 mm³, 10 faces; M2.5: 8209.87 mm³, 10 faces; M3: 8243.47 mm³, 10 faces; M4: 8434.23 mm³, 10 faces; M5: 8674.56 mm³, 10 faces; M6: 8973.89 mm³, 10 faces; M8: 9720.08 mm³, 10 faces; Inny: 9720.08 mm³, 10 faces (7 different) |
| 217 | Utwórz › Słupek – wybór: Pod | działa | Test: Śruba: 8243.47 mm³, 10 faces; Wkładka wtapiana: 8341.26 mm³, 10 faces (2 different) |
| 218 | Utwórz › Słupek – wartości: Wysokość / Średnica / Otwór / Głębokość otworu / Żebra | działa | W pełnym przebiegu jedno kliknięcie trafiło w tło okna, które akurat się otworzyło (test, nie program); osobny przebieg na świeżej stronie: Test: Wysokość 10 mm → 15 mm: 8384.85 mm³, 10 faces; Średnica 6 mm → 9 mm: 8914.99 mm³; Otwór 2.5 mm → 3.75 mm: 8865.9 mm³; Głębokość otworu 8 mm → 12 mm: 8821.72 mm³; Żebra 0 → 1: 8845.56 mm³, 14 faces (as it comes 8243.47 mm³) |

#### Partia 5 (219–268)

Pełny przebieg 18.12: 46/50 (niezaliczone: 236 i 266 – błędy testu, osobno przechodzą; 244 i 252 – usterki programu).

| Nr | Co sprawdzone | Wynik | Uwagi |
|---|---|---|---|
| 219 | Utwórz › Zatrzask – wybór: Utwórz | działa | Test: Haczyk: 8084.5 mm³, 14 faces; Szczelina: 7981.86 mm³, 11 faces (2 different) |
| 220 | Utwórz › Zatrzask – wartości: Długość / Grubość / Szerokość / Wysokość haczyka / Wysięg / Obróć | działa | Test: Długość 8 mm → 12 mm: 8116.5 mm³, 14 faces; Grubość 1.6 mm → 2.4 mm: 8171 mm³, 14 faces; Szerokość 5 mm → 7.5 mm: 8256.5 mm³, 14 faces; Wysokość haczyka 2 mm → 3 mm: 8276.75 mm³, 14 faces; Wysięg 1.2 mm → 1.8 mm: 8285.19 mm³, 14 faces; Obróć 0° → 1°: 8285.19 mm³, 14 faces (as it comes 8084.5 mm³, 14 faces) |
| 221 | Utwórz › Żebro – przełącznik: Dociągnij do ścianek | działa | Test: wł.: 8179.2 mm³, 11 faces; wył.: 8179.2 mm³, 11 faces |
| 222 | Utwórz › Żebro – wartości: Grubość / Wysokość | działa | Test: Grubość 1.6 mm → 2.4 mm: 8268.8 mm³, 11 faces; Wysokość 8 mm → 12 mm: 8403.2 mm³, 11 faces (as it comes 8179.2 mm³, 11 faces) |
| 223 | Utwórz › Ramka – wybór: Profil | poprawione | Błędy: (1) krawędź bryły stuknięta w polu „Linie” była po cichu pomijana, choć podpowiedź mówi „krzywe lub krawędzie” – teraz komunikat, że ramka powstaje z linii szkicu (`src/tools/sheetOps.ts`); (2) profil „I-beam” bez tłumaczenia – teraz „Dwuteownik” (`pl.json`). Zostaje do decyzji: „Angle” tłumaczy się „Kąt” zamiast „Kątownik”. Test: Profil kwadratowy: 10016 mm³, 16 faces; Profil prostokątny: 10016 mm³, 16 faces; Rura okrągła: 9583.36 mm³, 10 faces; Płaskownik: 13600 mm³, 12 faces; Kąt: 9064 mm³, 14 faces; Ceownik: 9568 mm³, 16 faces; Dwuteownik: 9568 mm³, 20 faces (5 different) |
| 224 | Utwórz › Ramka – wybór: Narożniki | działa | Test: Na ucios: 10016 mm³, 16 faces; Na styk: 10016 mm³, 16 faces; Brak: 10016 mm³, 16 faces (1 different) |
| 225 | Utwórz › Ramka – wartości: Szerokość / Ścianka (0: pełny) | działa | Test: Szerokość 20 mm → 30 mm: 11136 mm³, 16 faces; Ścianka (0 2 mm → 3 mm: 12536 mm³, 16 faces (as it comes 10016 mm³, 16 faces) |
| 226 | Utwórz › Część znormalizowana – wybór: Część | działa | Test: Śruba z łbem sześciokątnym: 10283.66 mm³, 16 faces; Śruba z łbem walcowym (imbus): 10445.12 mm³, 18 faces; Nakrętka sześciokątna: 8653.43 mm³, 15 faces; Podkładka: 8233.03 mm³, 10 faces; Łożysko kulkowe: 11445.4 mm³, 18 faces; Kołek ustalający: 8589.05 mm³, 9 faces (6 different) |
| 227 | Utwórz › Część znormalizowana – wybór: Rozmiar | działa | Test: M3: 8264.45 mm³, 16 faces; M4: 8495.81 mm³, 16 faces; M5: 8783.04 mm³, 16 faces; M6: 9194.64 mm³, 16 faces; M8: 10283.66 mm³, 16 faces; M10: 11775.09 mm³, 16 faces; M12: 13497.36 mm³, 16 faces; M16: 19020.16 mm³, 16 faces; M20: 27167.56 mm³, 16 faces; M24: 38407.21 mm³, 16 faces (10 different) |
| 228 | Utwórz › Część znormalizowana – wartości: Długość | działa | Test: Długość 30 mm → 45 mm: 11037.65 mm³, 16 faces (as it comes 10283.66 mm³, 16 faces) |
| 229 | Utwórz › Śruba i nakrętka – wybór: Gwint | działa | Test: Metryczny zwykły (M): 10884.49 mm³, 26 faces; Metryczny drobnozwojny (M×skok): 9463.19 mm³, 26 faces; Calowy zwykły (UNC): 9577.44 mm³, 26 faces; Calowy drobnozwojny (UNF): 9579.94 mm³, 26 faces (4 different) |
| 230 | Utwórz › Śruba i nakrętka – wybór: Rozmiar | działa | Test: M1.6 · 0.35: 8063.43 mm³, 26 faces; M2 · 0.4: 8105.08 mm³, 26 faces; M2.5 · 0.45: 8174.73 mm³, 26 faces; M3 · 0.5: 8294.93 mm³, 26 faces; M3.5 · 0.6: 8381.74 mm³, 26 faces; M4 · 0.7: 8569.74 mm³, 26 faces; M5 · 0.8: 8922.54 mm³, 26 faces; M6 · 1: 9461.86 mm³, 26 faces; M7 · 1: 10004.46 mm³, 26 faces; M8 · 1.25: 10884.49 mm³, 26 faces; M10 · 1.5: 12905.68 mm³, 26 faces; M12 · 1.75: 15210.16 mm³, 26 faces; M14 · 2: 19595.05 mm³, 26 faces; M16 · 2: 23280.51 mm³, 26 faces; M18 · 2.5: 30532.62 mm³, 26 faces; M20 · 2.5: 35324.81 mm³, 26 faces; M22 · 2.5: 46705.36 mm³, 26 faces; M24 · 3: 52502.16 mm³, 26 faces; M27 · 3: 75815.37 mm³, 26 faces; M30 · 3.5: 98585.83 mm³, 26 faces; M33 · 3.5: 126215.44 mm³, 26 faces; M36 · 4: 158563.02 mm³, 26 faces (22 different) |
| 231 | Utwórz › Śruba i nakrętka – wybór: Łeb | działa | Test: Łeb sześciokątny: 9461.86 mm³, 26 faces; Łeb walcowy z gniazdem (imbus): 9521.73 mm³, 28 faces; Łeb grzybkowy: 9256.82 mm³, 27 faces; Łeb stożkowy (wpuszczany): 9199.46 mm³, 27 faces; Sześciokątny z kołnierzem: 9626.07 mm³, 28 faces; Wkręt dociskowy (bez łba): 9092.06 mm³, 26 faces; Pręt gwintowany: 9115.45 mm³, 19 faces (7 different) |
| 232 | Utwórz › Śruba i nakrętka – przełącznik: Gwint modelowany (wolniej; bez: gładki trzpień) | działa | Test: wył.: 9461.86 mm³, 26 faces; wł.: 9321.05 mm³, 80 faces |
| 233 | Utwórz › Śruba i nakrętka – przełącznik: Gwint lewy | działa | Test: wył.: 9321.05 mm³, 80 faces; wł.: 9321.05 mm³, 78 faces |
| 234 | Utwórz › Śruba i nakrętka – wybór: Nakrętka | działa | Test: Brak: 9001.64 mm³, 60 faces; Nakrętka sześciokątna: 9321.05 mm³, 78 faces; Nakrętka niska (kontrująca): 9183.48 mm³, 76 faces; Nakrętka samohamowna (z kołnierzem): 9419.35 mm³, 85 faces; Nakrętka kwadratowa: 9390.71 mm³, 76 faces (5 different) |
| 235 | Utwórz › Śruba i nakrętka – przełącznik: Podkładki | działa | Test: wył.: 9321.05 mm³, 78 faces; wł.: 9580.02 mm³, 86 faces |
| 236 | Utwórz › Śruba i nakrętka – wybór: Otwory w częściach | działa | W pełnym przebiegu test nie podał grubości łączonych części, a opcja „Gwint w ostatniej części” jej wymaga (✓ jest wtedy wyszarzony i mówi czego brak) – to błąd testu. Osobny przebieg z grubością 10 mm: Test: Bez otworów: 10884.49 mm³, 26 faces; Pasowanie ciasne: 9749.59 mm³; Pasowanie normalne: 9583.72 mm³; Pasowanie luźne: 9282.12 mm³; Gwint w ostatniej części (bez nakrętki): 9220.74 mm³, 20 faces (5 different) |
| 237 | Utwórz › Śruba i nakrętka – przełącznik: W każdym takim otworze (z szyku) | działa | Test: wył.: 9580.02 mm³, 86 faces; wł.: 9580.02 mm³, 86 faces |
| 238 | Utwórz › Śruba i nakrętka – wartości: Długość (pod łbem) / Gwintowana część (0: całość) / Zacisk (grubość łączonych części) / Luz do druku (na średnicy) | działa | Test: Długość (pod łbem) 30 mm → 45 mm: 9908.42 mm³, 107 faces; Gwintowana część (0 0 mm → 1 mm: 10154.08 mm³, 43 faces; Zacisk (grubość łączonych części) 0 mm → 1 mm: 10154.08 mm³, 43 faces; Luz do druku (na średnicy) 0.2 mm → 0.3 mm: 10131.01 mm³, 43 faces (as it comes 9580.02 mm³, 86 faces) |
| 239 | Utwórz › Koło zębate – wybór: Rodzaj | działa | Test: Zęby zewnętrzne: 19662.69 mm³, 509 faces; Wieniec (zęby wewnątrz): 28476.72 mm³, 1113 faces; Listwa (prosta): 34338.83 mm³, 607 faces; Stożkowa (wały pod 90°): 31803.62 mm³, 1516 faces; Ślimak i ślimacznica: 87988.79 mm³, 1123 faces (5 different) |
| 240 | Utwórz › Koło zębate – wartości: Moduł / Zęby / Kąt przyporu / Szerokość / Kąt pochylenia linii zęba (0: proste) / Otwór (0: brak) / Luz międzyzębny / Obróć / Zęby koła współpracującego (0: brak) | działa | Test: Moduł 2 mm → 3 mm: 185790.43 mm³, 1516 faces; Zęby 48 → 49: 192624.09 mm³, 1539 faces; Kąt przyporu 20° → 30°: 193579.64 mm³, 1539 faces; Szerokość 10 mm → 15 mm: 286369.47 mm³, 1539 faces; Kąt pochylenia linii zęba (0 0° → 1°: 286369.47 mm³, 1539 faces; Otwór (0 8 mm → 12 mm: 284484.51 mm³, 1539 faces; Luz międzyzębny 0.1 mm → 0.15 mm: 284158.02 mm³, 1539 faces; Obróć 0° → 1°: 284158.02 mm³, 1539 faces; Zęby koła współpracującego (0 16 → 17: 287641.44 mm³, 1564 faces (as it comes 86364.34 mm³, 1516 faces) |
| 241 | Utwórz › Kształtka rurowa – wybór: Rodzaj | działa | Test: Kolano: 35986.22 mm³, 14 faces; Trójnik: 20254.57 mm³, 13 faces; Redukcja: 18620.59 mm³, 14 faces (3 different) |
| 242 | Utwórz › Kształtka rurowa – przełącznik: Kielichy (rura wchodzi do środka) | działa | Test: wył.: 35986.22 mm³, 14 faces; wł.: 60715.91 mm³, 18 faces |
| 243 | Utwórz › Kształtka rurowa – wartości: Ø zewnętrzna rury / Ścianka / Kąt / Promień gięcia (do osi) / Odcinek prosty za łukiem | działa | Test: Ø zewnętrzna rury 32 mm → 48 mm: 86481.55 mm³, 18 faces; Ścianka 2.4 mm → 3.6 mm: 125086.9 mm³, 18 faces; Kąt 90° → 135°: 167330.39 mm³, 18 faces; Promień gięcia (do osi) 48 mm → 72 mm: 230695.62 mm³, 18 faces; Odcinek prosty za łukiem 25 mm → 37.5 mm: 258709.2 mm³, 18 faces; Głębokość kielicha 22 mm → 33 mm: 246995.58 mm³, 18 faces; Luz wokół rury 0.2 mm → 0.3 mm: 250270.94 mm³, 18 faces (as it comes 60715.91 mm³, 18 faces) |
| 244 | Utwórz › Sprężyna – wybór: Rodzaj | nie działa | Sprężyna naciągowa (z zaczepami) daje bryłę, którą kontrola silnika uznaje za niepoprawną (2 otwarte krawędzie) – także wprost w silniku, bez przeglądarki (test jednostkowy `springgen` sprawdza tylko wymiary). Ściskana i skrętna są poprawne. Do decyzji (DO-ZROBIENIA). |
| 245 | Utwórz › Sprężyna – wybór: Końce | działa | Test: Końce otwarte: 8401.96 mm³, 9 faces; Końce zamknięte: 8534.49 mm³, 11 faces; Zamknięte i szlifowane: 8520.89 mm³, 13 faces (3 different) |
| 246 | Utwórz › Sprężyna – wartości: Ø zwoju (do środka drutu) / Ø drutu / Zwoje czynne / Skok (wznios jednego zwoju) | działa | Test: Ø zwoju (do środka drutu) 12 mm → 18 mm: 8780.07 mm³, 13 faces; Ø drutu 1.5 mm → 2.25 mm: 9756.04 mm³, 13 faces; Zwoje czynne 6 → 7: 9981.34 mm³, 13 faces; Skok (wznios jednego zwoju) 4 mm → 6 mm: 9983.64 mm³, 13 faces (as it comes 8520.89 mm³, 13 faces) |
| 247 | Utwórz › Koło łańcuchowe i łańcuch – wybór: Łańcuch | działa | Test: 04B (6 mm): 13917.59 mm³, 266 faces; 05B (8 mm): 20555.51 mm³, 266 faces; 06B (9.525 mm): 28675.92 mm³, 266 faces; 08B (12.7 mm): 42442.39 mm³, 266 faces; 10B (15.875 mm): 65922.62 mm³, 266 faces; 12B (19.05 mm): 101612.47 mm³, 266 faces; 16B (25.4 mm): 235896.66 mm³, 266 faces; ANSI 25 (6.35 mm): 15785.35 mm³, 266 faces; ANSI 35 (9.525 mm): 27867.14 mm³, 266 faces; ANSI 40 (12.7 mm): 43509.18 mm³, 266 faces; ANSI 50 (15.875 mm): 64704.72 mm³, 266 faces; ANSI 60 (19.05 mm): 108434.12 mm³, 266 faces (12 different) |
| 248 | Utwórz › Koło łańcuchowe i łańcuch – wartości: Zęby / Ø piasty / Długość piasty (0: brak) / Otwór (0: brak) / Drugie koło: zęby (0: brak) | działa | Test: Zęby 17 → 18: 45453.96 mm³, 281 faces; Ø piasty 40 mm → 60 mm: 61161.93 mm³, 281 faces; Długość piasty (0 10 mm → 15 mm: 74733.61 mm³, 281 faces; Otwór (0 12 mm → 18 mm: 71608.23 mm³, 281 faces; Drugie koło 0 → 1: 71608.23 mm³, 281 faces (as it comes 42442.39 mm³, 266 faces) |
| 249 | Utwórz › Koła pasowe i pasek – przełącznik: Kołnierze | działa | Test: wł.: 10010.4 mm³, 335 faces; wył.: 9686.36 mm³, 331 faces |
| 250 | Utwórz › Koła pasowe i pasek – wartości: Zęby / Szerokość paska + luz / Ø piasty / Długość piasty (0: brak) / Otwór (0: brak) / Drugie koło: zęby (0: brak) | działa | Test: Zęby 20 → 21: 9769.38 mm³, 347 faces; Szerokość paska + luz 7 mm → 10.5 mm: 10109.36 mm³, 347 faces; Ø piasty 16 mm → 24 mm: 11619.84 mm³, 347 faces; Długość piasty (0 6 mm → 9 mm: 12918.1 mm³, 347 faces; Otwór (0 5 mm → 7.5 mm: 12439.5 mm³, 347 faces; Drugie koło 0 → 1: 12439.5 mm³, 347 faces (as it comes 9686.36 mm³, 331 faces) |
| 251 | Utwórz › Radełkowanie – wybór: Szyk | poprawione | Błąd znaleziony przy partii 8: wybór nazywał się „Szyk” (jak szyk kopii) – teraz „Wzór”; powtórzone 18.12: Krzyżowe 11969.94 mm³, Prosto 12049.93 mm³. Test: Krzyżowe: 11969.94 mm³, 1881 faces; Prosto: 12049.93 mm³, 113 faces (2 different) |
| 252 | Utwórz › Radełkowanie – wartości: Średnica / Długość / Skok / Głębokość / Otwór (0: brak) | nie działa | Radełkowanie krzyżowe Ø 30 przy skoku 1,2 mm wywraca silnik geometrii (BindingError w jądrze) – odtworzone poza przeglądarką, tak samo na oryginalnym jądrze z npm (to nie skutek własnego builda); program uruchamia silnik od nowa i mówi „zmień wartości”. Przy okazji znalezione i poprawione: przy skoku 2,25 i 2,5 mm (Ø 20) radełkowanie krzyżowe wychodziło bryłą o zerowej objętości bez słowa – teraz robi się proste z uwagą, jak przy innych nieudanych rozmiarach (`src/kernel/engine.ts`, test w `tests/generators.test.ts`). Do decyzji (DO-ZROBIENIA). |
| 253 | Utwórz › Zawias drukowany w całości – wartości: Długość / Szerokość skrzydła / Grubość / Ogniwa (nieparzyście) / Ø sworznia / Luz | działa | Test: Długość 40 mm → 60 mm: 12907.19 mm³, 54 faces; Szerokość skrzydła 15 mm → 22.5 mm: 15067.19 mm³, 54 faces; Grubość 2.4 mm → 3.6 mm: 17896.88 mm³, 54 faces; Ogniwa (nieparzyście) 5 → 6: 17882.08 mm³, 72 faces; Ø sworznia 3 mm → 4.5 mm: 18475.03 mm³, 72 faces; Luz 0.4 mm → 0.6 mm: 18524.5 mm³, 72 faces (as it comes 11265.82 mm³, 54 faces) |
| 254 | Utwórz › Podpory do druku – wartości: Nawis od / Osobno / Ø słupka / Ø końcówki | działa | Test: Nawis od 45° → 67.5°: 11427.72 mm³, 105 faces; Osobno 4 mm → 6 mm: 11405.97 mm³, 45 faces; Ø słupka 1.6 mm → 2.4 mm: 11421.13 mm³, 45 faces; Ø końcówki 0.6 mm → 0.9 mm: 11422.28 mm³, 45 faces (as it comes 11427.72 mm³, 105 faces) |
| 255 | Utwórz › Forma – wartości: Ścianka wokół części / Skurcz % / Wlew (0: brak) / Kołki (0: brak) | działa | Test: Ścianka wokół części 10 mm → 15 mm: 125000 mm³, 28 faces; Skurcz % 0 → 1: 64722.4 mm³, 28 faces; Wlew (0 0 mm → 1 mm: 63992.15 mm³, 29 faces; Kołki (0 0 mm → 1 mm: 63998.12 mm³, 36 faces (as it comes 64000 mm³, 28 faces) |
| 256 | Utwórz › Podział do druku – przełącznik: Utwórz kołki | działa | Test: wł.: 7962.58 mm³, 19 faces; wył.: 7660.21 mm³, 16 faces |
| 257 | Utwórz › Podział do druku – wartości: Kołki (0: brak) / Średnica kołka / Głębokość kołka (z każdej strony) / Luz | działa | Test: Kołki (0 2 → 3: 7962.58 mm³, 19 faces; Średnica kołka 5 mm → 7.5 mm: 7935.29 mm³, 19 faces; Głębokość kołka (z każdej strony) 8 mm → 12 mm: 8034.71 mm³, 17 faces; Luz 0.2 mm → 0.3 mm: 7949.39 mm³, 19 faces (as it comes 7962.58 mm³, 19 faces) |
| 258 | Utwórz › Frezowanie 2.5D – przełącznik: Wytnij obrys | działa | Uwaga: podsumowanie frezowania (kieszenie, przejścia, długość cięcia, czas) program trzyma w tekście podpowiedzi, którego domyślnie nie pokazuje – na ekranie go nie widać (DO-ZROBIENIA). Test: wł.: mill.gcode 14813 B ("1 pocket floor · 20 mm of stock · 53 passes / Cut 2.32 m · about 3 min"); wył.: mill.gcode 12720 B ("1 pocket floor · 20 mm of stock · 32 passes / Cut 0.14 m · about 1 min") |
| 259 | Utwórz › Frezowanie 2.5D – wartości: Ø narzędzia / Krok w dół / Krok boczny % / Posuw (mm/min) / Wgłębianie (mm/min) / Wrzeciono (obr/min) / Wysokość bezpieczna | działa | Uwaga jak wyżej: podsumowanie niewidoczne na ekranie. Test: Ø narzędzia 6 mm → 9 mm: mill.gcode 12488 B ("1 pocket floor · 20 mm of stock · 24 passes / Cut 0.03 m · about 1 min"); Krok w dół 1 mm → 1.5 mm: mill.gcode 9420 B ("1 pocket floor · 20 mm of stock · 18 passes / Cut 0.02 m · about 1 min"); Krok boczny % 45 → 68: mill.gcode 9420 B ("1 pocket floor · 20 mm of stock · 18 passes / Cut 0.02 m · about 1 min"); Posuw (mm/min) 800 → 801: mill.gcode 9420 B ("1 pocket floor · 20 mm of stock · 18 passes / Cut 0.02 m · about 1 min"); Wgłębianie (mm/min) 200 → 201: mill.gcode 9420 B ("1 pocket floor · 20 mm of stock · 18 passes / Cut 0.02 m · about 1 min"); Wrzeciono (obr/min) 12000 → 12001: mill.gcode 9420 B ("1 pocket floor · 20 mm of stock · 18 passes / Cut 0.02 m · about 1 min"); Wysokość bezpieczna 5 mm → 7.5 mm: mill.gcode 9448 B ("1 pocket floor · 20 mm of stock · 18 passes / Cut 0.02 m · about 1 min") (as it comes mill.gcode 12720 B ("1 pocket floor · 20 mm of stock · 32 passes / Cut 0.14 m · about 1 min")) |
| 260 | Utwórz › Laser / rozkrój – wybór: Maszyna | działa | Uwaga: podsumowanie rozkroju (ile części, na ilu arkuszach, czas) też jest tylko w niewidocznej podpowiedzi. Test: Laser: cut-1.gcode 218 B ("1 part on 1 sheet · 1% of the material used / Cut 0.14 m · about 1 min a sheet"); Ploter / nóż: cut-1.gcode 230 B ("1 part on 1 sheet · 1% of the material used / Cut 0.14 m · about 1 min a sheet") (2 different) |
| 261 | Utwórz › Laser / rozkrój – wartości: Kopii każdej / Szerokość arkusza / Wysokość arkusza / Odstęp między częściami / Szczelina cięcia (kerf) / Moc (S) / Posuw (mm/min) / Przejścia | działa | Test: Kopii każdej 1 → 2: cut-1.gcode 346 B ("2 parts on 1 sheet · 1% of the material used / Cut 0.28 m · about 1 min a sheet"); Szerokość arkusza 600 mm → 900 mm: cut-1.gcode 218 B ("1 part on 1 sheet · 0% of the material used / Cut 0.14 m · about 1 min a sheet"); Wysokość arkusza 400 mm → 600 mm: cut-1.gcode 218 B ("1 part on 1 sheet · 0% of the material used / Cut 0.14 m · about 1 min a sheet"); Odstęp między częściami 3 mm → 4.5 mm: cut-1.gcode 218 B ("1 part on 1 sheet · 0% of the material used / Cut 0.14 m · about 1 min a sheet"); Szczelina cięcia (kerf) 0.15 mm → 0.22 mm: cut-1.gcode 208 B ("1 part on 1 sheet · 0% of the material used / Cut 0.14 m · about 1 min a sheet"); Moc (S) 1000 → 1001: cut-1.gcode 208 B ("1 part on 1 sheet · 0% of the material used / Cut 0.14 m · about 1 min a sheet"); Posuw (mm/min) 1200 → 1201: cut-1.gcode 208 B ("1 part on 1 sheet · 0% of the material used / Cut 0.14 m · about 1 min a sheet"); Przejścia 1 → 2: cut-1.gcode 308 B ("1 part on 1 sheet · 0% of the material used / Cut 0.14 m · about 1 min a sheet") (as it comes cut-1.gcode 218 B ("1 part on 1 sheet · 1% of the material used / Cut 0.14 m · about 1 min a sheet")) |
| 262 | Utwórz › Połączenie na wczepy / jaskółczy ogon – wybór: Rodzaj | działa | Test: Wczepy proste (połączenie palcowe): 14073.6 mm³, 34 faces; Jaskółcze ogony: 14073.6 mm³, 34 faces (1 different) |
| 263 | Utwórz › Połączenie na wczepy / jaskółczy ogon – wartości: Wczepy / Luz | działa | Test: Wczepy 5 → 6: 14072 mm³, 38 faces; Luz 0.1 mm → 0.15 mm: 14070.4 mm³, 34 faces (as it comes 14073.6 mm³, 34 faces) |
| 264 | Utwórz › Zawias giętki – wartości: Szerokość pasa / Długość nacięcia / Most / Odstęp rzędów / Szerokość cięcia / Długość pasa | działa | Test: Szerokość pasa 20 mm → 30 mm: 12590 mm³, 220 faces; Długość nacięcia 15 mm → 22.5 mm: 12842 mm³, 112 faces; Most 3 mm → 4.5 mm: 12968 mm³, 112 faces; Odstęp rzędów 2 mm → 3 mm: 13022 mm³, 108 faces; Szerokość cięcia 0.4 mm → 0.6 mm: 12590 mm³, 152 faces; Długość pasa 60 mm → 90 mm: 12806 mm³, 192 faces (as it comes 12860 mm³, 152 faces) |
| 265 | Modyfikuj › Skorupa – wartości: Grubość | działa | Test: Grubość 1 mm → 1.5 mm: 2653.5 mm³, 11 faces (as it comes 1844 mm³, 11 faces) |
| 266 | Modyfikuj › Odsuń ścianę – wartości: Odległość | działa | W pełnym przebiegu test szukał słowa menu bez litery skrótu („Odsuń ścianę E”) – błąd testu; osobny przebieg: Test: Odległość 5 mm → 7.5 mm: 11000 mm³ (as it comes 10000 mm³) |
| 267 | Modyfikuj › Pochylenie – wybór | działa | Test: XY: refused, rightly - "Ściany nie da się pochylić względem tej płaszczyzny: musi ją przecinać albo jej dotykać (nie leżeć na niej ani nie biec prostopadle do kierunku wyciągania)"; XZ: 8000 mm³, 6 faces; YZ: 8000 mm³, 6 faces (2 different) |
| 268 | Modyfikuj › Pochylenie – przełącznik: Odwróć | działa | Test: wył.: 8000 mm³, 6 faces; wł.: 8000 mm³, 6 faces |

#### Partia 6 (269–326)

Pełny przebieg 18.12: 55/58 (niezaliczone 310 i 323 – narzędzie nie otworzyło się po poprzedniej pozycji, 325 – test wpisywał „50” w pole, które przyjmuje 0,5; wszystkie trzy przechodzą w osobnym przebiegu na świeżej stronie). Przygotowanie jak człowiek: Odejmij i Część wspólna – najpierw stuknięta kostka, potem walec; Odsuń krawędź – krawędź, słowo „Na ścianie”, ściana; Swobodna ściana – zaznaczone wszystkie punkty i podniesione niebieską strzałką; Rysunki – każda opcja okna na świeżej stronie (okno ustawień pojawia się przy pierwszym rysunku projektu).

| Nr | Co sprawdzone | Wynik | Uwagi |
|---|---|---|---|
| 269 | Modyfikuj › Pochylenie – wartości: Kąt | działa | Test: Kąt 3° → 4.5°: 8000 mm³, 6 faces (as it comes 8000 mm³, 6 faces) |
| 270 | Modyfikuj › Pogrub – przełącznik: Nowa bryła | działa | Test: wył.: 8400 mm³, 6 faces; wł.: 8400 mm³, 12 faces |
| 271 | Modyfikuj › Pogrub – wartości: Grubość | działa | Test: Grubość 1 mm → 1.5 mm: 8600 mm³, 6 faces (as it comes 8400 mm³, 6 faces) |
| 272 | Modyfikuj › Odsuń krawędź – wybór | działa | Test: Pojedyncza: 8000 mm³, 6 faces; Łańcuch: 8000 mm³, 6 faces (1 different) |
| 273 | Modyfikuj › Odsuń krawędź – wartości: Odległość | działa | Test: Odległość 2 mm → 3 mm: 8000 mm³, 6 faces (as it comes 8000 mm³, 6 faces) |
| 274 | Modyfikuj › Napraw › Wypełnij do płaszczyzny – wybór | działa | Test: XY: refused, rightly - "Wypełnij do płaszczyzny wypełnia otwartą powierzchnię - ta bryła jest już pełna"; XZ: refused, rightly - "Wypełnij do płaszczyzny wypełnia otwartą powierzchnię - ta bryła jest już pełna"; YZ: refused, rightly - "Wypełnij do płaszczyzny wypełnia otwartą powierzchnię - ta bryła jest już pełna" (1 different) |
| 275 | Modyfikuj › Zastąp ścianę – wybór | działa | Test: XY: refused, rightly - "Ściana minęłaby drugą stronę bryły – użyj mniejszej odległości albo usuń bryłę"; XZ: refused, rightly - "Tej zmiany nie da się tu czysto wykonać (sąsiednie ściany jej nie zamykają)"; YZ: refused, rightly - "Tej zmiany nie da się tu czysto wykonać (sąsiednie ściany jej nie zamykają)" (1 different) |
| 276 | Połącz › Odejmij – wybór: Wytnij z | działa | Test: Bryła 1: 7015.94 mm³, 8 faces; Bryła 2: 10157.54 mm³, 12 faces; Obie: 10157.54 mm³, 11 faces (2 different) |
| 277 | Połącz › Odejmij – przełącznik: Zachowaj zmienioną bryłę | działa | Test: wył.: 7015.94 mm³, 8 faces; wł.: 15015.94 mm³, 14 faces |
| 278 | Połącz › Odejmij – przełącznik: Zachowaj odejmowane bryły | działa | Test: wył.: 7015.94 mm³, 8 faces; wł.: 10157.54 mm³, 11 faces |
| 279 | Połącz › Odejmij – wartości: Luz | działa | Test: Luz 0 mm → 1 mm: 6630.14 mm³, 8 faces (as it comes 7015.94 mm³, 8 faces) |
| 280 | Połącz › Część wspólna – przełącznik: Zachowaj zmienioną bryłę | działa | Test: wył.: 984.06 mm³, 4 faces; wł.: 8984.06 mm³, 10 faces |
| 281 | Połącz › Część wspólna – przełącznik: Zachowaj przecinające bryły | działa | Test: wył.: 984.06 mm³, 4 faces; wł.: 4125.65 mm³, 7 faces |
| 282 | Połącz › Podziel bryłę – wybór | działa | Test: XY: refused, rightly - "Nic z tego, czym się dzieli, nie przecina bryły"; XZ: 8000 mm³, 12 faces; YZ: 8000 mm³, 12 faces (2 different) |
| 283 | Połącz › Podziel bryłę – wybór: Podziel przez | działa | Test: Cokolwiek: 8000 mm³, 12 faces; Płaszczyzny: 8000 mm³, 12 faces; Ściany: 8000 mm³, 12 faces; Linie szkicu: 8000 mm³, 12 faces; Bryły: 8000 mm³, 12 faces (1 different) |
| 284 | Połącz › Podziel bryłę – przełącznik: Przedłuż narzędzie podziału | działa | Test: wł.: 8000 mm³, 12 faces; wył.: 8000 mm³, 12 faces |
| 285 | Przekształć › Przesuń › Przesuń/obróć – przełącznik: Kopiuj | działa | Test: wył.: 8000 mm³, 6 faces; wł.: 16000 mm³, 12 faces |
| 286 | Przekształć › Przesuń › Przesuń/obróć – wartości: Obrót Z | działa | Test: Obrót Z 30° → 45°: 16000 mm³, 12 faces (as it comes 16000 mm³, 12 faces) |
| 287 | Przekształć › Przesuń › Przesuń o wektor – przełącznik: Kopiuj | działa | Test: wył.: 8000 mm³, 6 faces; wł.: 16000 mm³, 12 faces |
| 288 | Przekształć › Przesuń › Obróć wokół osi – wybór | działa | Test: X: 8000 mm³, 6 faces; Y: 8000 mm³, 6 faces; Z: 8000 mm³, 6 faces (1 different) |
| 289 | Przekształć › Przesuń › Obróć wokół osi – przełącznik: Kopiuj | działa | Test: wył.: 8000 mm³, 6 faces; wł.: 16000 mm³, 12 faces |
| 290 | Przekształć › Przesuń › Obróć wokół osi – wartości: Kąt | działa | Test: Kąt 0° → 1°: 8000 mm³, 6 faces; Punkt chwytu X 0 mm → 1 mm: 8000 mm³, 6 faces; Punkt chwytu Y 0 mm → 1 mm: 8000 mm³, 6 faces; Punkt obrotu Z 0 mm → 1 mm: 8000 mm³, 6 faces (as it comes 8000 mm³, 6 faces) |
| 291 | Przekształć › Skaluj – wybór: Skaluj | działa | Test: Równomiernie: 27000 mm³, 6 faces; X / Y / Z: 12000 mm³, 6 faces; Według odniesienia: refused, rightly - "nothing made, and it says so: "Najpierw dokończ wybieranie: Pierwszy punkt (zostaje na miejscu)"" (3 different) |
| 292 | Przekształć › Skaluj – przełącznik: Kopiuj | działa | Test: wył.: 27000 mm³, 6 faces; wł.: 35000 mm³, 12 faces |
| 293 | Przekształć › Skaluj – wartości: Współczynnik | działa | Test: Współczynnik 1.5 → 2.25: 91125 mm³, 6 faces (as it comes 27000 mm³, 6 faces) |
| 294 | Przekształć › Lustro – wybór | działa | Test: XY: 16000 mm³, 12 faces; XZ: 16000 mm³, 12 faces; YZ: 16000 mm³, 12 faces (1 different) |
| 295 | Przekształć › Lustro – przełącznik: Kopiuj | działa | Test: wł.: 16000 mm³, 12 faces; wył.: 8000 mm³, 6 faces |
| 296 | Przekształć › Lustro – przełącznik: Powiąż | działa | Test: wył.: 16000 mm³, 12 faces; wł.: 16000 mm³, 12 faces |
| 297 | Przekształć › Szyk › Liniowy – wybór | działa | Test: X: 24000 mm³, 18 faces; Y: 24000 mm³, 18 faces; Z: 24000 mm³, 18 faces (1 different) |
| 298 | Przekształć › Szyk › Liniowy – przełącznik: Powiąż | działa | Test: wł.: 24000 mm³, 18 faces; wył.: 24000 mm³, 18 faces |
| 299 | Przekształć › Szyk › Liniowy – wartości: Liczba / Odstęp / Razem | działa | Test: Liczba 3 → 4: 32000 mm³, 24 faces; Odstęp 24 mm → 36 mm: 24000 mm³, 18 faces; Razem 48 mm → 72 mm: 24000 mm³, 18 faces (as it comes 24000 mm³, 18 faces) |
| 300 | Przekształć › Szyk › Kołowy – wybór | działa | Test: X: 48000 mm³, 36 faces; Y: 48000 mm³, 36 faces; Z: 48000 mm³, 36 faces (1 different) |
| 301 | Przekształć › Szyk › Kołowy – przełącznik: Powiąż | działa | Test: wył.: 48000 mm³, 36 faces; wł.: 48000 mm³, 36 faces |
| 302 | Przekształć › Szyk › Kołowy – wartości: Liczba / Kąt | działa | Test: Liczba 6 → 7: 56000 mm³, 42 faces; Kąt 360° → 540°: 48000 mm³, 36 faces (as it comes 48000 mm³, 36 faces) |
| 303 | Konstrukcja › Płaszczyzna › Płaszczyzna odsunięta – wybór | działa | Test: XY: 8000 mm³, 6 faces; XZ: 8000 mm³, 6 faces; YZ: 8000 mm³, 6 faces (1 different) |
| 304 | Konstrukcja › Płaszczyzna › Płaszczyzna odsunięta – wartości: Odsunięcie | działa | Test: Odsunięcie 5 mm → 7.5 mm: 8000 mm³, 6 faces (as it comes 8000 mm³, 6 faces) |
| 305 | Konstrukcja › Płaszczyzna › Płaszczyzna środkowa – wybór | działa | Test: XY: 8000 mm³, 6 faces; XZ: refused, rightly - "nothing made, and it says so: "Te dwie płaszczyzny muszą być równoległe""; YZ: refused, rightly - "nothing made, and it says so: "Te dwie płaszczyzny muszą być równoległe"" (2 different) |
| 306 | Konstrukcja › Płaszczyzna › Przez krawędź pod kątem – wartości: Kąt | działa | Test: Kąt 45° → 67.5°: 8000 mm³, 6 faces (as it comes 8000 mm³, 6 faces) |
| 307 | Konstrukcja › Płaszczyzna › Równoległa do ściany w punkcie – wybór | działa | Test: XY: 8000 mm³, 6 faces; XZ: 8000 mm³, 6 faces; YZ: 8000 mm³, 6 faces (1 different) |
| 308 | Konstrukcja › Oś › Prostopadła do ściany – wartości: X / Y / Z | działa | Test: X 0 mm → 1 mm: 8000 mm³, 6 faces; Y 0 mm → 1 mm: 8000 mm³, 6 faces; Z 20 mm → 30 mm: 8000 mm³, 6 faces (as it comes 8000 mm³, 6 faces) |
| 309 | Konstrukcja › Oś › Przecięcie 2 płaszczyzn – wybór | działa | Test: XY: 8000 mm³, 6 faces; XZ: refused, rightly - "nothing made, and it says so: "Najpierw dokończ wybieranie: Przez punkt""; YZ: 8000 mm³, 6 faces (2 different) |
| 310 | Konstrukcja › Punkt – wartości: X / Y / Z | działa | W pełnym przebiegu narzędzie nie otworzyło się po poprzedniej pozycji (test, nie program); osobny przebieg na świeżej stronie: Test: X -10 mm → -15 mm: 8000 mm³, 6 faces; Y -10 mm → -15 mm: 8000 mm³, 6 faces; Z 20 mm → 30 mm: 8000 mm³, 6 faces (as it comes 8000 mm³, 6 faces) |
| 311 | Swobodna forma › Prostopadłościan – wybór | działa | Wybory Przesuń / Obróć / Skaluj i Punkty / Krawędzie / Ściany ustawiają uchwyt i to, co się zaznacza – bez ruchu kształt ten sam. Test: Przesuń: 58358.78 mm³, 30 faces; Obróć: 58358.78 mm³, 30 faces; Skaluj: jednolicie: 58358.78 mm³, 30 faces; Skaluj: X Y Z: 58358.78 mm³, 30 faces (1 different) |
| 312 | Swobodna forma › Prostopadłościan – wybór | działa | Wybory Przesuń / Obróć / Skaluj i Punkty / Krawędzie / Ściany ustawiają uchwyt i to, co się zaznacza – bez ruchu kształt ten sam. Test: Punkty: 58358.78 mm³, 30 faces; Krawędzie: 58358.78 mm³, 30 faces; Ściany: 58358.78 mm³, 30 faces; Wszystko: 58358.78 mm³, 30 faces (1 different) |
| 313 | Swobodna forma › Prostopadłościan – wartości: Szerokość / Głębokość / Wysokość / Ściany | działa | Test: Szerokość 40 mm → 60 mm: 83538.17 mm³, 30 faces; Głębokość 40 mm → 60 mm: 83538.17 mm³, 30 faces; Wysokość 40 mm → 60 mm: 83538.17 mm³, 30 faces; Ściany 2 → 3: 65587.79 mm³, 60 faces (as it comes 58358.78 mm³, 30 faces) |
| 314 | Swobodna forma › Kula – wybór | działa | Wybory Przesuń / Obróć / Skaluj i Punkty / Krawędzie / Ściany ustawiają uchwyt i to, co się zaznacza – bez ruchu kształt ten sam. Test: Przesuń: 43278.84 mm³, 30 faces; Obróć: 43278.84 mm³, 30 faces; Skaluj: jednolicie: 43278.84 mm³, 30 faces; Skaluj: X Y Z: 43278.84 mm³, 30 faces (1 different) |
| 315 | Swobodna forma › Kula – wybór | działa | Wybory Przesuń / Obróć / Skaluj i Punkty / Krawędzie / Ściany ustawiają uchwyt i to, co się zaznacza – bez ruchu kształt ten sam. Test: Punkty: 43278.84 mm³, 30 faces; Krawędzie: 43278.84 mm³, 30 faces; Ściany: 43278.84 mm³, 30 faces; Wszystko: 43278.84 mm³, 30 faces (1 different) |
| 316 | Swobodna forma › Kula – wartości: Średnica | działa | Test: Średnica 40 mm → 60 mm: 127066.1 mm³, 30 faces (as it comes 43278.84 mm³, 30 faces) |
| 317 | Swobodna forma › Walec – wybór | działa | Wybory Przesuń / Obróć / Skaluj i Punkty / Krawędzie / Ściany ustawiają uchwyt i to, co się zaznacza – bez ruchu kształt ten sam. Test: Przesuń: 51720.03 mm³, 30 faces; Obróć: 51720.03 mm³, 30 faces; Skaluj: jednolicie: 51720.03 mm³, 30 faces; Skaluj: X Y Z: 51720.03 mm³, 30 faces (1 different) |
| 318 | Swobodna forma › Walec – wybór | działa | Wybory Przesuń / Obróć / Skaluj i Punkty / Krawędzie / Ściany ustawiają uchwyt i to, co się zaznacza – bez ruchu kształt ten sam. Test: Punkty: 51720.03 mm³, 30 faces; Krawędzie: 51720.03 mm³, 30 faces; Ściany: 51720.03 mm³, 30 faces; Wszystko: 51720.03 mm³, 30 faces (1 different) |
| 319 | Swobodna forma › Walec – wartości: Średnica / Wysokość / Rzędy | działa | Test: Średnica 40 mm → 60 mm: 106370.07 mm³, 30 faces; Wysokość 40 mm → 60 mm: 73580.05 mm³, 30 faces; Rzędy 2 → 3: 53881.39 mm³, 38 faces (as it comes 51720.03 mm³, 30 faces) |
| 320 | Swobodna forma › Torus – wybór | działa | Wybory Przesuń / Obróć / Skaluj i Punkty / Krawędzie / Ściany ustawiają uchwyt i to, co się zaznacza – bez ruchu kształt ten sam. Test: Przesuń: 17069.13 mm³, 38 faces; Obróć: 17069.13 mm³, 38 faces; Skaluj: jednolicie: 17069.13 mm³, 38 faces; Skaluj: X Y Z: 17069.13 mm³, 38 faces (1 different) |
| 321 | Swobodna forma › Torus – wybór | działa | Wybory Przesuń / Obróć / Skaluj i Punkty / Krawędzie / Ściany ustawiają uchwyt i to, co się zaznacza – bez ruchu kształt ten sam. Test: Punkty: 17069.13 mm³, 38 faces; Krawędzie: 17069.13 mm³, 38 faces; Ściany: 17069.13 mm³, 38 faces; Wszystko: 17069.13 mm³, 38 faces (1 different) |
| 322 | Swobodna forma › Torus – wartości: Średnica / Grubość / Rzędy | działa | Test: Średnica 40 mm → 60 mm: 23286.92 mm³, 38 faces; Grubość 12 mm → 18 mm: 24618.3 mm³, 38 faces; Rzędy 2 → 3: 17363.28 mm³, 54 faces (as it comes 17069.13 mm³, 38 faces) |
| 323 | Swobodna forma › Swobodna ściana – wybór: Komórek w poprzek | działa | Swobodna ściana bez nadania kształtu słusznie nic nie zmienia: test zaznacza wszystkie punkty i podnosi je niebieską strzałką. W pełnym przebiegu narzędzie nie otworzyło się (test); osobny przebieg: Test: 3 (16 points, lifted): 8418.27 mm³, 14 faces; 5 (36 points, lifted): 8658.31 mm³, 30 faces; 7 (64 points, lifted): 8777.78 mm³, 54 faces; 9 (100 points, lifted): 8848.45 mm³, 86 faces (4 different) |
| 324 | Swobodna forma › Połącz – wybór: Operacja | działa | Test: Auto: 19229.24 mm³, 12 faces; Nowa bryła: 19229.24 mm³, 16 faces; Dodaj: 19229.24 mm³, 12 faces; Wytnij: 8055.38 mm³, 9 faces (2 different) |
| 325 | Swobodna forma › Połącz – wartości: Wygięcie / Rozmiar | działa | Uwaga: „Rozmiar” pokazuje się jako „100%”, a jego pole przyjmuje samą liczbę (0,5 = połowa) – wpisane 50 nic nie zmienia (DO-ZROBIENIA). Test wpisuje 0,5: Test: Wygięcie 1.00 → 2.00: 20016.7 mm³, 12 faces; Rozmiar 100% → 50%: 11649.05 mm³, 14 faces (as it comes 19229.24 mm³, 12 faces) |
| 326 | Więcej › BIM › Rysunki – okno: Ustawienia rysunku | działa | Każda opcja okna (2 orientacje, 10 arkuszy, 30 skal, 4 widoki) na świeżej stronie; Właściwości arkusza zgodne z wybranym. Test: Orientacja (2), Rozmiar arkusza (10), Skala widoku do arkusza (30) and the four views' box: each opens the drawing sheet, the sheet's Properties as picked (43 tries; e.g. Orientacja: Poziomo → ISO A3 (420 × 297 mm), Auto (5:1); Orientacja: Pionowo → ISO A3 (420 × 297 mm), Auto (5:1); Rozmiar arkusza: ISO A4 (297 × 210 mm) → ISO A4 (297 × 210 mm), Auto (3:1)) |

### Partie 7–8 – szkic, dogłębnie

Spis: `node tests/browser/sketch-options-inventory.mjs` → `test-shots/sketch-options-inventory.json` (83 narzędzia szkicu; opcje z karty przy otwarciu), uzupełniony o to, co karta pokazuje dopiero przy rysowaniu (z kodu karty szkicu, `src/tools/sketch.ts`, `updatePanel`).

Jak sprawdzane: każda pozycja na świeżej stronie, szkic na XY, kliknięcia w punkty szkicu (położenie punktu na ekranie wyliczone z kamery; siatka przyciąga co 5 mm), wartości wpisywane tak, jak robi to człowiek: na karcie dolnego paska (słowo, liczba, Enter) albo z klawiatury przy kursorze (liczba, Tab, liczba, Enter), gdy kierunek kształtu bierze się z położenia kursora. Wynik odczytany ze szkicu (rodzaj krzywej, wymiary, środek) i porównany z tym, co narysowano lub wpisano; słowa kart i okien sprawdzane na angielski.

#### Partia 7 (327–378)

Pełny przebieg 18.12 (po poprawkach): 52/52.

| Nr | Co sprawdzone | Wynik | Uwagi |
|---|---|---|---|
| 327 | Szkic › Linia – dwa kliknięcia | działa | Test: a line from (0, 0) to (20, 10) where clicked (1 line) |
| 328 | Szkic › Linia – długość wpisana | działa | Test: 35 typed with the pointer to the right: a line 35 mm long along X ([35,0]) |
| 329 | Szkic › Linia – łańcuch | działa | Test: three clicks: two lines, the second from where the first ends |
| 330 | Szkic › Konstrukcyjne – przełącznik | działa | Test: on: the line drawn is a construction line (dashed, no shape); off again: an ordinary one |
| 331 | Szkic › Łuk › 3 punkty | działa | Test: ends at the first two clicks, through the third: radius 12.5 mm |
| 332 | Szkic › Łuk › 3 punkty – promień wpisany | działa | Test: Promień 15 typed after its ends: radius 15 mm |
| 333 | Szkic › Łuk › Środek | działa | Test: centre (0, 0), from (10, 0) round to (0, 10): radius 10 mm |
| 334 | Szkic › Łuk › Środek – promień i kąty wpisane | działa | Test: Promień 12, Kąt początkowy 0°, Kąt końcowy 90°: from (12, 0) to (0, 12) round (0, 0) |
| 335 | Szkic › Łuk › Krzywa stożkowa – Rho | poprawione | Błąd: trzeci wariant Łuku na dolnym pasku nazywał się „początek, koniec, potem narożnik, do którego zmierzają” (opis wstawiony w miejsce krótkiej nazwy) – teraz „Krzywa stożkowa”. `src/tools/sketch.ts`. Test: ends (0, 0)-(20, 0), corner 10 mm up: its middle Rho 0.2 → 2 mm, Rho 0.5 → 5 mm, Rho 0.8 → 8 mm |
| 336 | Szkic › Splajn › Punkty przejścia | działa | Test: four clicks, Enter: a spline through the four points (fit) |
| 337 | Szkic › Splajn › Punkty kontrolne | działa | Test: four clicks, Enter: a spline drawn by its control points (control) |
| 338 | Szkic › Splajn › Rysuj (odręcznie) | działa | Test: a stroke dragged along a wave 30 mm long: a spline of 8 points, 30 × 11.82 mm at (15, 0.03) |
| 339 | Szkic › Splajn › Krzywa z równania – okno | poprawione | Błąd: wzór, którego nie da się odczytać, dawał komunikat po angielsku („t to can't be read”, „… at 5: …”) – teraz „Krzywa z równania: t do: nie da się tego odczytać” i „…, znak 5: …”. `sketch.ts`, `equation.ts`, `pl.json`. Test: "2*pi+" refused ("Krzywa z równania: t do: nie da się tego odczytać", asked again); x = 10 cos t, y = 5 sin t, t 0..2π, 24 points: a curve of 23 points, 19.91 × 9.98 mm at (0.05, 0) |
| 340 | Szkic › Prostokąt › Środek – szerokość i wysokość | działa | Test: Szerokość 40, Wysokość 20, Enter: 40 × 20 mm at (0, 0) (4 line) |
| 341 | Szkic › Prostokąt › Przekątna – szerokość i wysokość | działa | Uwaga: wpisane na karcie dolnego paska Szerokość i Wysokość rysują prostokąt w stronę karty (kierunek bierze się z ostatniego położenia kursora na widoku, a w drodze do karty kursor przechodzi pod punkt) – DO-ZROBIENIA. Wpisane z klawiatury przy kursorze (Tab) – w stronę kursora: Test: corner at the click, 30 Tab 12 Enter typed with the pointer up and right of it: 30 × 12 mm at (15, 6), that way |
| 342 | Szkic › Prostokąt › 3 punkty – szerokość, kąt, wysokość | poprawione | Błąd: Kąt 30 wpisany na karcie dolnego paska dawał −30°, gdy wartość przed wpisaniem pokazywała kąt ujemny (np. −131° tam, gdzie był kursor) – pole paska zostawiało minus. Teraz tak jak pole w oknie narzędzia: wpisana liczba. `src/ui/sentence.ts`. Test: Szerokość 30 at Kąt 30°, Enter, Wysokość 10: sides 10, 10, 30, 30 mm, the first at 30° |
| 343 | Szkic › Okrąg › Środek – średnica | działa | Test: centre (5, 5), Średnica 24: radius 12 mm |
| 344 | Szkic › Okrąg › 2 punkty – długość i kąt | działa | Test: from (0, 0), the pointer straight up, 20 typed (Średnica): radius 10 round (0, 10) |
| 345 | Szkic › Okrąg › 3 punkty | działa | Test: through (0, 0), (20, 0), (10, 10): radius 10 round (10, 0) |
| 346 | Szkic › Elipsa › Środek – długość i szerokość | działa | Długość i Szerokość elipsy to całe wymiary (30 → półoś 15). Test: centre (0, 0), Długość 30, a tap along X, Szerokość 10: half axes 15 and 5 mm, along X |
| 347 | Szkic › Elipsa › Końce osi | poprawione | Błąd: elipsa przez końce osi zaczęta w początku układu przeskakiwała środkiem do początku układu (pierwszy punkt przypięty jak środek). `src/tools/sketch.ts`. Test: axis from (0, 0) - the origin - to (30, 0), width to (15, 5): half axes 15 and 5 round (15, 0) |
| 348 | Szkic › Elipsa › W prostokącie (2 narożniki) | poprawione | Błąd jak wyżej: elipsa w prostokącie zaczęta narożnikiem w początku układu miała środek w (0, 0) zamiast w środku prostokąta. Test: corners (0, 0) - the origin - and (30, 10): half axes 15 and 5 round (15, 5) |
| 349 | Szkic › Szczelina › Środek do środka | działa | Test: round ends' centres (0, 0) and (30, 0), half its width 5: 40 × 10 mm at (15, 0) (3 line, 2 arc) |
| 350 | Szkic › Szczelina › Całkowita (od końca do końca) | działa | Test: ends at (0, 0) and (40, 0), width 10: 40 × 10 mm at (20, 0) |
| 351 | Szkic › Szczelina › Środek | działa | Test: middle (0, 0), a round end's centre (15, 0), width 10: 40 × 10 mm at (0, 0) |
| 352 | Szkic › Punkt | działa | Test: a point at (10, 5) where clicked |
| 353 | Szkic › Wielokąt › Trójkąt – promień | działa | Test: Promień 10: 3 corners, all 10 mm from the centre (3 line) |
| 354 | Szkic › Wielokąt › Kwadrat – promień | działa | Test: Promień 10: 4 corners, all 10 mm from the centre (4 line) |
| 355 | Szkic › Wielokąt › Pięciokąt – promień | działa | Test: Promień 10: 5 corners, all 10 mm from the centre (5 line) |
| 356 | Szkic › Wielokąt › Sześciokąt – promień | działa | Test: Promień 10: 6 corners, all 10 mm from the centre (6 line) |
| 357 | Szkic › Wielokąt › Ośmiokąt – promień | działa | Test: Promień 10: 8 corners, all 10 mm from the centre (8 line) |
| 358 | Szkic › Wielokąt › Wpisany – boki i promień | działa | Test: Boki 7, Promień 10: 7 corners on a circle of radius 10 |
| 359 | Szkic › Wielokąt › Opisany – boki i odległość do boku | działa | Test: Boki 6, Do boku 10: corners 11.55 mm out (10 / cos 30°), sides 10 mm from the centre |
| 360 | Szkic › Wielokąt › Krawędź – boki i długość boku | działa | Test: Boki 5, Bok 10: each side 10 mm |
| 361 | Szkic › Wielokąt – boki poza zakresem | działa | Test: Boki 2 → 3 sides, 80 → 64 (kept between 3 and 64) |
| 362 | Szkic › Tekst – Wyrównaj (Lewo, Środek, Prawo) | działa | Test: "AB" at x = 0: Lewo from 0.1 to 8.57; Środek -4.24..4.24; Prawo -8.47..0 mm |
| 363 | Szkic › Tekst – Rozmiar | działa | Test: Rozmiar 5: 8.47 × 5 mm; Rozmiar 10: 16.94 × 10 mm (twice) |
| 364 | Szkic › Tekst – Czcionka (każda) | działa | Test: "Ag" in each: Bezszeryfowa 7.96 mm wide (17 curves); Szeryfowa 8.81 mm wide (18 curves); Stała szerokość 7.56 mm wide (16 curves); Wąska 5.72 mm wide (15 curves); Pogrubione wersaliki 5.34 mm wide (16 curves); Odręczna 7.83 mm wide (10 curves) |
| 365 | Szkic › Tekst – Odstęp liter | działa | Test: "ABC": 13.13 mm wide; Odstęp liter 2: 17.13 mm (two gaps, 4 mm more) |
| 366 | Szkic › Tekst – Wzdłuż krzywej (Na krzywej, Pod krzywą, odstęp, przesunięcie, Znów prosto) | poprawione | Błąd: wybór strony nazywał się „Bok” (jak bok wielokąta) – teraz „Strona krzywej”. Uwaga: okno Tekstu z wierszami krzywej rośnie i zasłania słowa dolnego paska (Odstęp od krzywej, Przesunięcie) – DO-ZROBIENIA; test wpisuje je wtedy w oknie. Test: "ABCD" on an arc of radius 20 (centre 0, 0): Na krzywej 22.47 mm out at 149.93°; Pod krzywą 17.48 mm out at 147.58°; Odstęp od krzywej 3: 25.47 mm out at 149.94°; Przesunięcie wzdłuż 8 (3 mm off): 25.47 mm out at 127.11°; Znów prosto: 17.65 × 5.08 mm at (-1.08, 42.49) |
| 367 | Szkic › Tekst – Importuj czcionkę… | działa | Test: asks for a font file (.ttf/.otf/.woff); Arial given: "arial" in the list, "Ag" made in it (14 curves, 8.08 mm wide) |
| 368 | Szkic › Spirala – środek, promień, odstęp, zwoje, kąt | działa | Test: as it comes (5 mm, 3 mm a turn, 4 turns): 5 → 17 mm from (0, 0), 32.5 × 31 mm at (0.75, -0.75); centre (10, -5), 2 mm, 4 mm a turn, 2 turns, 90°: 2 → 10 mm from (10, -5), starting at (10, -3) |
| 369 | Szkic › Spirala – zgodnie z ruchem wskazówek, poszerzająca się | działa | Test: anticlockwise as it comes, Zgodnie z ruchem the other way; Rozszerzająca się (factor 2, 2 turns from 5 mm): 10 mm out after one turn, 20 mm at its end |
| 370 | Szkic › Spirala – złe wartości | działa | Test: 0 turns: nothing, "Zwoje: więcej niż 0, najwyżej 200"; start radius "abc": nothing, "Promień początkowy: nie da się tego odczytać" |
| 371 | Szkic › Punkty z listy – krzywa, linie, punkty, zamknięta (z pliku) | działa | Uwaga: pole „Jako” to zwykłe pole tekstowe z angielskim „curve” na start (przyjmuje curve/lines/points, a także „linie”, „punkty”) – lepszy byłby wybór z listy (DO-ZROBIENIA). Test: a CSV of 4 points (X;Y, a heading line): "curve" → 1 spline; "curve" zamknięta → 1 spline; "lines" → 1 polyline; "linie" zamknięta → 1 polyline; "points" → 4 point; "punkty" → 4 point |
| 372 | Szkic › Punkty z listy – ze schowka | działa | Test: 3 points copied (0,0 / 5,10 / 10,0), Ze schowka: a curve through them |
| 373 | Szkic › Projekt › Rzutuj krawędzie | poprawione | Błąd: warianty Projektu na dolnym pasku pokazywały opisy („krawędzie i krzywe, które dotkniesz”…) zamiast nazw – teraz „Rzutuj krawędzie”, „Sylwetka”. Test: the box's edges at y = 10 and x = 10 tapped: 2 line, 20 × 20 mm at (0, 0) |
| 374 | Szkic › Projekt › Sylwetka | poprawione | Jak wyżej (nazwy wariantów Projektu). Test: the box tapped: its outline seen from above, 4 line, 20 × 20 mm at (0, 0) |
| 375 | Szkic › Wymiar – linia (długość wpisana) | działa | Test: a 20 mm line tapped, the size placed, 25 typed: the line 25 mm long, held by its size |
| 376 | Szkic › Wymiar – okrąg (średnica wpisana) | działa | Test: a circle tapped, the size placed, 30 typed: radius 15 mm (the diameter is what is typed) |
| 377 | Szkic › Wymiaruj automatycznie › Zwymiaruj wszystko | działa | Test: a rectangle: sizes 0 → 4 |
| 378 | Szkic › Wymiaruj automatycznie › Pokaż wymiary | działa | Test: a 30 × 20 rectangle: grey sizes 0 → 4 (30 mm, 20 mm, 30 mm, 20 mm) → 0 again; the setting kept |

#### Partia 8 (379–425)

Pełny przebieg 18.12: 47/47. Każda pozycja na świeżej stronie; to, co narzędzie zmienia, odczytane ze szkicu (końce linii, promienie, kąty, wypełnienia).

| Nr | Co sprawdzone | Wynik | Uwagi |
|---|---|---|---|
| 379 | Szkic › Odsuń krawędź – Krawędź, odległość, Zastosuj | działa | Test: the rectangle's bottom side tapped, Odległość 3, Zastosuj: one line (0, 3)-(30, 3), 3 mm off it |
| 380 | Szkic › Odsuń krawędź – Łańcuch | działa | Test: one side tapped, Łańcuch, Odległość 3: the whole outline offset - 4 line, 36 × 26 mm at (15, 10) |
| 381 | Szkic › Odsuń krawędź – Odwróć | działa | Test: Odległość 3: at y = 3; with Odwróć: y = -3 (the other side) |
| 382 | Szkic › Wypełnij wzorem – wzór (każdy) | poprawione | Błąd: wybór wzoru nazywał się „Szyk” (jak szyk kopii) – teraz „Wzór” (to samo przy Radełkowaniu, poz. 251). `src/tools/sketch.ts`, `generatorOps.ts`, `pl.json`. Test: the choice is "Wzór"; inside a 30 × 20 rectangle: Linie (lines) 29 curves; Linie skrzyżowane (cross) 58 curves; Zygzak (zigzag) 276 curves; Fale (waves) 280 curves; Kropki (dots) 59 curves; Plaster miodu (hex) 57 curves; Kwadraty (squares) 45 curves; Romby (diamonds) 117 curves |
| 383 | Szkic › Wypełnij wzorem – Odstęp % | działa | Test: Linie: Odstęp % 5 → 10: 29 → 15 lines |
| 384 | Szkic › Wypełnij wzorem – Rozmiar % (Kropki) | działa | Test: Kropki: Rozmiar % → 16: each dot 0.98 → 1.96 mm across its radius (19 dots) |
| 385 | Szkic › Wypełnij wzorem – Kąt | działa | Test: Linie at 45° → Kąt 0: all 17 lines run along X |
| 386 | Szkic › Wypełnij wzorem – Usuń wzór | działa | Test: a fill of 29 lines, Usuń wzór: no fill, the rectangle's 4 sides left |
| 387 | Szkic › Zaokrąglenie › Zaokrąglenie (okrągłe) – promień | działa | Test: the corner at (0, 0) tapped, 3 typed: a round of radius 3 from (3, 0)-(0, 3) |
| 388 | Szkic › Zaokrąglenie › Fazowanie (proste) – odległość | działa | Test: the corner at (0, 0), 3 typed: a straight cut from (3, 0) to (0, 3) |
| 389 | Szkic › Zaokrąglenie – promień na karcie | działa | Test: the corner at (30, 20), Promień 5 on the card: a round of radius 5 |
| 390 | Szkic › Lustro – linia lustra, Kopia | działa | Test: a line picked, Lustro, the line x = 20 tapped as its mirror, Kopia on: a copy (40, 5)-(30, 15), the line kept |
| 391 | Szkic › Lustro – bez kopii | działa | Test: Kopia off: the line itself flipped over x = 20 (no copy) |
| 392 | Szkic › Lustro – Rysuj linię lustra | działa | Test: no line to mirror over: Rysuj linię lustra, two taps on x = 20: the copy at (40, 5)-(30, 15), no line left for the mirror |
| 393 | Szkic › Przytnij › Wytnij | działa | Test: two crossing lines, the left end tapped: cut back to the crossing - (0, 0)-(20, 0) left |
| 394 | Szkic › Przytnij › Połącz linie | działa | Test: two lines end to end, one tapped: one line (-20, 0)-(20, 0) |
| 395 | Szkic › Wyrównaj | działa | Test: the line at y = 10, then the one at y = -10: the first moved in line with it - (-20, -10)-(-5, -10) |
| 396 | Szkic › Przedłuż | działa | Test: a line's end near (-5, 0), then the line x = 10: it reaches it - (-20, 0)-(10, 0) |
| 397 | Szkic › Podziel › Podziel (w połowie) | działa | Test: a 40 mm line tapped: two halves meeting at (0, 0) |
| 398 | Szkic › Podziel › Przerwij w punkcie | działa | Test: tapped at (-10, 0): two lines meeting there |
| 399 | Szkic › Przerwij | działa | Test: two crossing lines, the flat one tapped: broken where they cross, (-20, 0)-(0, 0) and (0, 0)-(20, 0) |
| 400 | Szkic › Połącz | działa | Test: two lines end to end, one tapped: one curve (1 line) |
| 401 | Szkic › Zamknij szczeliny | działa | Test: two lines whose ends miss by 7.1 mm, gaps up to 8 mm: joined ((-20, 0)-(0, 0), (0, 0)-(20, 10)); "Zamknięto 1 szczelinę (najszerszą 7.071 mm); 2 otwarte końce zostało" |
| 402 | Szkic › Odsuń boki | działa | Uwaga: tuż po narysowaniu przy kształcie zostaje pole jego wymiaru i pierwsze stuknięcie tylko je zamyka (dopiero drugie zaznacza bok) – tak działa włączona klawiatura numeryczna. Test: the rectangle picked, each side as it comes, OK: 4 line, 34 × 24 mm at (15, 10) |
| 403 | Szkic › Przesuń/obróć – ΔX, ΔY | działa | Test: a line (0, 0)-(10, 0), ΔX 10, ΔY 5, Zastosuj: (10, 5)-(20, 5) |
| 404 | Szkic › Przesuń/obróć – Obrót | działa | Test: Obrót 90°: the line upright, (5, -5)-(5, 5) |
| 405 | Szkic › Przesuń/obróć – Kopia | działa | Test: ΔX 15 with Kopia: the line stays, a copy at (15, 0)-(25, 0) |
| 406 | Szkic › Przesuń/obróć – Z punktu, Do punktu | działa | Uwaga: po „Z punktu” narzędzie nie przechodzi samo do „Do punktu”, gdy okno Przesuń / kopiuj jest w trybie „Swobodnie” (pierwszy punkt jest wtedy punktem chwytu) – trzeba stuknąć „Do punktu” (DO-ZROBIENIA). Test: Z punktu: its end (0, 0); Do punktu: (5, 10): (5, 10)-(15, 10) |
| 407 | Szkic › Obróć wokół – punkt i kąt | działa | Test: turned about (0, 0) by 90°: (0, 0)-(0, 10) |
| 408 | Szkic › Obróć wokół – Kopia | działa | Test: 90° with Kopia: the line stays, a turned copy (0, 0)-(0, 10) |
| 409 | Szkic › Skaluj – Współczynnik | działa | Test: Współczynnik 2: the line 20 mm long, (-5, 0)-(15, 0) |
| 410 | Szkic › Skaluj – Kopia | działa | Test: Współczynnik 0.5 with Kopia: the line stays, a copy half as long |
| 411 | Szkic › Skaluj – według odniesienia | działa | Test: reference (0, 0) staying put and (10, 0), Odległość 25: (0, 0)-(25, 0) |
| 412 | Szkic › Szyk › Liniowy – liczba, odstęp, kierunek | działa | Test: Liczba 4, Odstęp 12, Kierunek 90°: lines at y = 0, 12, 24, 36 |
| 413 | Szkic › Szyk › Liniowy – razem | działa | Test: Liczba 3, Razem 30 along 90°: lines at y = 0, 15, 30 |
| 414 | Szkic › Szyk › Kołowy – środek, liczba, kąt | działa | Test: round (0, 0), Liczba 4, Kąt 360°: lines pointing to -90°, 0°, 90°, 180° |
| 415 | Szkic › Szyk › Kołowy – część obrotu | działa | Test: Liczba 3 over Kąt 90°: lines pointing to 0°, 45°, 90° |
| 416 | Szkic › Szyk wzdłuż ścieżki | działa | Najpierw zaznaczone krzywe do skopiowania, na końcu ścieżka (Shift), potem narzędzie – tak mówi jego komunikat. Test: a circle picked, then the line below as its path (Shift): 4 copies along it, at x = -15, 0, 15, 30 (its window: OK as it comes) |
| 417 | Szkic › Usuń | działa | Test: one of two lines picked, Usuń: the other left |
| 418 | Szkic › Zaznaczony punkt – X, Y | działa | Test: a point picked, X 12, Y -3: it is at (12, -3) |
| 419 | Szkic › Dwie zaznaczone linie – kąt | działa | Test: two lines picked, Kąt 60: 60° between them |
| 420 | Szkic › Zaznaczona linia – długość | działa | Test: a line picked, Długość 25: (0, 0)-(25, 0) |
| 421 | Szkic › Zaznaczony okrąg – średnica | działa | Test: a circle picked, Średnica 30: radius 15 |
| 422 | Szkic › Zaznaczona elipsa – kąt | działa | Test: an ellipse picked, Kąt 30: turned 30° |
| 423 | Szkic › Punkt splajnu – Wysokość | działa | Test: the spline's end point picked, Wysokość 6: heights [0,0,6]; 0 again: flat |
| 424 | Szkic › Zaznaczenie – Wiązania (poziomo) | działa | Test: a slanting line picked, Wiązania › Poziomo: it lies flat ((0, 0)-(20, 0)); the list: 🔓 Odblokuj, Pokaż wszystkie (1), H Pozioma, Wiązania ▾, Rysuj ▾, Modyfikuj ▾, Przekształć ▾, Widok ▾ |
| 425 | Szkic › Zaznaczenie – Konstrukcyjne | działa | Test: a line picked, Konstrukcyjne: a construction line; again: an ordinary one |

#### Partia 9 (426–446)

Pełny przebieg 18.12: 21/21. Przyciąganie odczytane z narzędzia szkicu (punkt i nazwa) przy kursorze kilka pikseli obok punktu; punkty poza siatką 5 mm (linia 7,3 mm wpisana z klawiatury, okrąg przez trzy punkty), więc przy wyłączonym trybie kursor trafia w węzeł siatki. Ustawienia odczytane z `localStorage`.

| Nr | Co sprawdzone | Wynik | Uwagi |
|---|---|---|---|
| 426 | Szkic › OSNAP – Wszystkie wył., Wszystkie wł. | działa | Test: the list: □ Punkt końcowy, △ Punkt środkowy, ○ Środek, ◇ Kwadrant, ✕ Przecięcie, ⧖ Najbliższy (na krzywej), ⋯ Przedłużenie, ⟂ Prostopadle, ∥ Równolegle, ◯ Stycznie, ┼ Śledzenie (w linii z punktami), Wszystkie wł., Wszystkie wył.; Wszystkie wył.: all 11 off (unlit); Wszystkie wł.: all 11 on (lit) |
| 427 | Szkic › OSNAP › □ – Punkt końcowy | działa | Test: only it on: (7.3, 0) "Punkt końcowy"; its word again (off): (10, 0) |
| 428 | Szkic › OSNAP › △ – Punkt środkowy | działa | Test: only it on: (3.65, 0) "Punkt środkowy"; its word again (off): (5, 0) |
| 429 | Szkic › OSNAP › ○ – Środek | działa | Test: only it on: (7.5, -2.5) "Środek"; its word again (off): (10, 0) |
| 430 | Szkic › OSNAP › ◇ – Kwadrant | działa | Test: only it on: (7.5, 5.41) "Kwadrant"; its word again (off): (10, 5) |
| 431 | Szkic › OSNAP › ✕ – Przecięcie | działa | Test: only it on: (7.5, 2.5) "Przecięcie"; its word again (off): (10, 5) |
| 432 | Szkic › OSNAP › ⧖ – Najbliższy (na krzywej) | działa | Test: only it on: (6.44, 2.15) "Na linii"; its word again (off): (5, 0) |
| 433 | Szkic › OSNAP › ⋯ – Przedłużenie | działa | Test: only it on: (21.44, 7.15) "Przedłużenie"; its word again (off): (20, 5) |
| 434 | Szkic › OSNAP › ⟂ – Prostopadle | działa | Test: only it on: (7.5, 2.5) "Prostopadle do linii"; its word again (off): (10, 5) |
| 435 | Szkic › OSNAP › ∥ – Równolegle | działa | Test: only it on: (12.44, 14.15) "Równoległe"; its word again (off): (15, 5) |
| 436 | Szkic › OSNAP › ◯ – Stycznie | działa | Test: only it on: (0.86, -6.79) "Stycznie"; its word again (off): (0, -5) |
| 437 | Szkic › OSNAP › ┼ – Śledzenie (w linii z punktami) | działa | Śledzenie prowadzi linie na wprost od punktów, które łapią inne tryby – samo (bez Punktu końcowego itp.) nie ma od czego prowadzić; test włącza z nim Punkt końcowy. Test: only it on: (7.3, 10) "Pionowa"; its word again (off): (10, 10) |
| 438 | Szkic › Widok – Bryły: normalnie, przezroczyste, ukryte | działa | Test: the box under the sketch: przezroczyste - shown at 0.3; ukryte - not shown; normalnie - shown, solid (each kept) |
| 439 | Szkic › Widok – Zaznaczaj i przyciągaj do modelu | działa | Narożnik kostki leży też na węźle siatki – rozróżnione po nazwie przyciągnięcia („Punkt 3D”). Test: the box's corner (10, 10): on - (10, 10) "Punkt 3D"; off - (10, 10), only the grid |
| 440 | Szkic › Widok – Zaznaczaj zamknięte obszary | działa | Test: a tap inside a rectangle: on - its closed shape picked (to extrude); off - nothing picked |
| 441 | Szkic › Widok – Pokaż wymiary | działa | Test: a dimensioned rectangle: 12 marks and sizes shown; off - 8 (the sizes hidden); on again - 12 |
| 442 | Szkic › Widok – Pokaż wiązania | działa | Test: a rectangle's marks (horizontal, vertical…): 8 shown; off - 0; on again - 8 |
| 443 | Szkic › Widok – Pokaż siatkę | działa | Test: the grid shown → hidden (kept) → shown again |
| 444 | Szkic › Widok – Przyciąganie do siatki biegunowej | działa | Test: rings 10 mm apart, spokes every 30°: near (-8.66, 5) - (-8.66, 5) "Siatka biegunowa"; near (0, 19.6) - (0, 20) "Siatka biegunowa"; off again - (-10, 5) |
| 445 | Szkic › Grzebień krzywizny | działa | Uwaga: przycisk „Grzebień krzywizny” nie podświetla się, gdy grzebień jest włączony (widać tylko sam grzebień) – DO-ZROBIENIA. Test: a spline: the curvature comb drawn (194 more points of lines in the view) → gone again; the button not lit while on (only the comb shows it is on) |
| 446 | Szkic › Widok szkicu | działa | Test: the view turned by a right-button drag (elevation 67.65°), Widok szkicu: square to the sketch again (89.99°) |

### Partie 10– – tryb 2D, dogłębnie

Spis: polecenia z `src/draft2d/commands.ts` i `more.ts` i ich opcje (słowa kluczowe pytań, ok. 85 w ok. 30 poleceniach). Jak sprawdzane: każda pozycja na świeżej stronie w trybie 2D; polecenie z wstążki (albo wpisane w linii poleceń), opcja wybrana przyciskiem na pasku pytania, punkty klikane na rysunku, wartości wpisywane z klawiatury; wynik odczytany z rysunku na stronie (SVG: ścieżki, okręgi, `getBBox`), słowa paska pytania sprawdzane na angielski. Kliknięcie w miejscu, które niczego nie łapie, zostawia punkt „próbny” z polami Długość/Kąt – zatwierdza go Enter albo następne kliknięcie (tak też robi test).

#### Partia 10 (447–487)

Pełny przebieg 18.12 (po poprawkach): 41/41; test 2D z pierwszej kolejki (`2d-tools.real.mjs`) 47/47.

| Nr | Co sprawdzone | Wynik | Uwagi |
|---|---|---|---|
| 447 | 2D › Okrąg – środek i promień | działa | Test: centre clicked at (0, 0), 25 typed: a circle of radius 25 |
| 448 | 2D › Okrąg – Średnica | działa | Test: centre, Średnica, 30: radius 15 |
| 449 | 2D › Okrąg – 2P | działa | Test: 2P, (0, 0) and (20, 0): radius 10 round (10, 0) |
| 450 | 2D › Okrąg – 3P | działa | Test: 3P through (0, 0), (20, 0), (10, 10): radius 10 round (10, 0) |
| 451 | 2D › Okrąg – styczny do dwóch obiektów i promień (TTR) | działa | Test: touching the lines y = 0 and x = 0, radius 5: round (5, 5) |
| 452 | 2D › Łuk – 3 punkty | działa | Test: start (0, 0), through (10, 10), end (20, 0): an arc of radius 10 between them |
| 453 | 2D › Łuk – Środek | działa | Test: Środek (0, 0), from (10, 0) round to (0, 10): a quarter, 10 × 10 at (5, 5) |
| 454 | 2D › Łuk – Kąt | działa | Test: Środek (0, 0), from (10, 0), Kąt 180: half round, 20 × 10 at (0, 5) |
| 455 | 2D › Łuk – od końca linii (styczny) | działa | Test: the line's end at (0, 0) picked, then (10, 10): path (2 points, 1 arcs), 10 × 10 at (5, 5) |
| 456 | 2D › Prostokąt – dwa narożniki | działa | Test: (0, 0) and (30, 20): 30 × 20 at (15, 10) |
| 457 | 2D › Prostokąt – Zaokrąglij | działa | Test: Zaokrąglenie 3, then the corners: 4 round corners of radius 3 |
| 458 | 2D › Prostokąt – Fazuj | działa | Test: Fazowanie 3 × 3: 8 corners' points, the cut at (3, 0)-(0, 3) |
| 459 | 2D › Prostokąt – Obrót | działa | Test: Obrót 30, then the corners (0, 0) and (30, 20): sides turned 30° (35.98 mm) |
| 460 | 2D › Prostokąt – od środka | działa | Kliknięty narożnik łapie śledzenie biegunowe (30°) – test wpisuje go w linii poleceń. Test: centre (0, 0) clicked, corner 15,10 typed on the command line: 30 × 20 at (0, 0) |
| 461 | 2D › Prostokąt – 3 punkty | działa | Test: (0, 0), (20, 0) one side, (20, 10) the far side: 20 × 10 at (10, 5) |
| 462 | 2D › Wielokąt – Wpisany | działa | Test: 6 sides, centre (0, 0), 10 to a corner (wpisany, as it asks first): corners 10 from the centre |
| 463 | 2D › Wielokąt – Opisany | działa | Test: 6 sides, Opisany, 10: sides 10 from the centre, corners 11.55 out |
| 464 | 2D › Splajn – Zamknij | działa | Test: four points, Zamknij: a closed spline - back to its start (path (13 points)) |
| 465 | 2D › Splajn – Cofnij | działa | Test: (0, 0), (0, 40), (40, 40), (40, 0), Cofnij - (40, 0) taken back -, (80, 40), (80, 0), Enter: on through (80, 40) to (80, 0), not (40, 0) |
| 466 | 2D › Linia konstrukcyjna – Poziomo, Pionowo, Kąt, przez punkty | działa | Test: Poziomo through (0, 5): 0°; Pionowo through (5, 0): 90°; Kąt 30: 30°; through (0, 0) and (10, 10): 45° |
| 467 | 2D › Chmurka – prostokątna (jak przychodzi) | działa | Test: two corners: a cloud of 20 arcs, 30 × 20 at (15, 10) |
| 468 | 2D › Chmurka – Wielokątna | działa | Test: Wielobok, three corners, Enter: a cloud of 16 arcs, 30 × 20 at (15, 10) |
| 469 | 2D › Chmurka – Odręczna | działa | Test: Odręcznie, the pointer moved round: a cloud of 14 arcs, 25 × 25 at (12.5, 12.5) |
| 470 | 2D › Chmurka – Okrąg | działa | Test: Okrąg, centre (0, 0), 15 out: a round cloud, 29.8 × 29.9 at (0.1, 0) |
| 471 | 2D › Chmurka – Obiekt (zachowaj: Tak, Nie) | działa | Test: a rectangle picked, Obiekt: Tak - the cloud beside it (1 → 2 objects); Nie - the rectangle made a cloud (3 → 3) |
| 472 | 2D › Chmurka – Długość łuku | działa | Test: the same 30 × 20 cloud: 20 arcs as it comes, 14 with Długość łuku 8 |
| 473 | 2D › Chmurka – Odwrócona | działa | Test: the same corners: as it comes 30 × 20 at (15, 10) (the arcs inside); Odwrócona 32 × 22 at (55, 10) (the arcs out past the corners) |
| 474 | 2D › Tekst – Wyrównaj, Wysokość, Obrót | poprawione | Błąd: pytanie Tekstu pokazywało wyrównanie po angielsku – „Punkt początkowy (left, 2.5)”; teraz „(do lewej, 2.5)”, „(do środka…)”, „(do prawej…)” (`pl.json`). Test: Wyrównaj Do lewej / Środek / Do prawej: anchored start / middle / end; Wysokość 7: font 7; Obrót 90: translate(0 40) scale(1 -1) rotate(-90) |
| 475 | 2D › Kreskowanie – Wzór (każdy) | działa | Test: inside a 30 × 20 rectangle: Pełne (21 chars of path, filled); Ansi31 (212 chars of path); Ansi32 (151 chars of path); Ansi37 (442 chars of path); Krzyżowe (133 chars of path); Kropki (792 chars of path); Cegła (191 chars of path); Plaster miodu (918 chars of path); Ziemia (198 chars of path); Stal (230 chars of path) |
| 476 | 2D › Kreskowanie – Skala, Kąt | działa | Test: Ansi31 in a 30 × 20 rectangle: 11 lines; Skala 2: 6; Kąt 45: 5 at another slope |
| 477 | 2D › Kreskowanie – Obiekty | działa | Test: Obiekty, the circle picked: hatched inside it, 19.9 × 19.9 at (0, 0) |
| 478 | 2D › Blok i Wstaw – Skala, Obrót | działa | Test: a 10 × 5 rectangle made block B1; Wstaw B1, Skala 2, Obrót 90, at (50, 50): 10 × 20 at (45, 60) |
| 483 | 2D › Blok – co z wybranymi obiektami (zamień w blok, zostaw, usuń) | działa | Test: Zamień je w blok: 1 → 1 objects; Zostaw je: 1 → 1 objects; Usuń je: 1 → 0 objects |
| 484 | 2D › Linia – Zamknij, Cofnij | działa | Uwaga: „Zamknij” pojawia się dopiero, gdy dwa odcinki są zatwierdzone – zaraz po trzecim kliknięciu (punkt próbny) go nie ma; trójkąt zamyka się kliknięciem w pierwszy punkt (DO-ZROBIENIA). Cofnij – jak w 486. Test: four points, Zamknij: 4 lines, the last back to (0, 0) (right after the third point it is not offered yet - see DO-ZROBIENIA); (60, 0), (100, 0), (100, 40), Cofnij: only (100, 40) taken back - (60, 0)-(100, 0) kept -, on to (60, 40) instead |
| 485 | 2D › Polilinia – Łuk, Linia, Szerokość, Zamknij | działa | Test: (0, 0), (40, 0), Łuk to (40, 40) - a half round out to x 60 -, Linia to (0, 40), Szerokość 2, Zamknij: one closed polyline, 1 arc, drawn 2 wide |
| 486 | 2D › Polilinia – Cofnij | poprawione | Błąd: Cofnij zaraz po kliknięciu punktu (który zostaje próbny, z polami Długość/Kąt) zabierało dwa punkty – ten kliknięty i poprzedni; teraz tylko kliknięty. `src/draft2d/workspace.ts`. Test: (0, 0), (40, 0), (40, 40), Cofnij, (0, 40): only (40, 40) taken back - (0, 0), (40, 0), (0, 40) |
| 487 | 2D › Wymiar rzędnych – Początek układu | działa | Test: the point (30, 20): as it comes "20"; Początek układu moved to (10, 10): "10" |
| 479 | 2D › Pierścień – średnice | działa | Test: inside 10, outside 20, at (0, 0): a ring through radius 7.5 (its wall 5 wide; stroke 5) |
| 480 | 2D › Rowek – środki i szerokość, całkowity, od środka, łukowy | działa | Test: centres 30 apart, 10 wide: 40 × 10 at (15, 0); overall 40: 40 × 10 at (20, 20); from the middle: 40 × 10 at (0, 40); along an arc of radius 20, 6 wide: 26 × 26 at (10, -30) |
| 481 | 2D › Spirala, Równanie, Stożkowa | działa | Test: spiral from 2 mm, 3 mm a turn, 3 turns: 20.51 × 19.02 at (0.74, -0.75); x = 10 cos t, y = 5 sin t, its 0,0 put at (40, 0): 20 × 10 at (40, 0); conic, Rho 0.5: 20 × 5 at (10, -37.5) |
| 482 | 2D › Punkty z listy – Punkty, Polilinia, Splajn | działa | Test: Punkty: path (4 points); path (4 points); path (4 points); Polilinia: path (3 points); Splajn: path (7 points) |

#### Partia 11 (488–518)

Pełny przebieg 18.12: 31/31. Obiekty zaznaczane kliknięciem przed poleceniem (jak w AutoCAD), dokładne punkty wpisywane w linii poleceń.

| Nr | Co sprawdzone | Wynik | Uwagi |
|---|---|---|---|
| 488 | 2D › Przesuń – punkt bazowy, drugi punkt | działa | Test: a line (0, 0)-(20, 0) picked, Przesuń, base (0, 0), second point 10,5 typed: (10, 5)-(30, 5) |
| 489 | 2D › Przesuń – Przemieszczenie | działa | Test: its option: "Przesunięcie"; Przesunięcie 5,-5 (x,y): (5, -5)-(25, -5) |
| 490 | 2D › Kopiuj – kilka kopii, Szyk | działa | Test: copies at 0,10 and 0,20; Szyk 4 with the next at 30,0: 6 lines, starting at 0,0 / 0,10 / 0,20 / 30,0 / 60,0 / 90,0 |
| 491 | 2D › Obróć – kąt | działa | Test: about (0, 0), 90 typed: (0, 0)-(0, 20) |
| 492 | 2D › Obróć – Kopiuj | działa | Test: Kopiuj, 90: the line stays, a turned copy - (0, 0)-(20, 0) (0, 0)-(0, 20) |
| 493 | 2D › Obróć – Odniesienie | działa | Test: Odniesienie: from 0° to 45°: (0, 0)-(14.14, 14.14) |
| 494 | 2D › Skaluj – współczynnik | działa | Test: about (0, 0), 1.5: (0, 0)-(30, 0) |
| 495 | 2D › Skaluj – Kopiuj | działa | Test: Kopiuj, 0.5: the line stays, a half copy - (0, 0)-(20, 0) (0, 0)-(10, 0) |
| 496 | 2D › Skaluj – Odniesienie | działa | Test: Odniesienie: the length from (0, 0) to 20,0 made 50: (0, 0)-(50, 0) |
| 497 | 2D › Lustro – zostaw oryginały, usuń oryginały | działa | Test: over x = 30: as it comes the original kept (2 lines); Usuń oryginały: only the mirrored (60, 0)-(40, 10) |
| 498 | 2D › Odsuń – odległość | działa | Test: 5 typed, the side above clicked: (0, 0)-(40, 0) (0, 5)-(40, 5) |
| 499 | 2D › Odsuń – Na wylot (przez punkt) | działa | Test: its options: Przez punkt, Obie strony, OK, Anuluj; Przez punkt 20,7: (0, 0)-(40, 0) (0, 7)-(40, 7) |
| 500 | 2D › Odsuń – Obie strony | działa | Test: Obie strony, 5: (0, 0)-(40, 0) (0, 5)-(40, 5) (0, -5)-(40, -5) |
| 501 | 2D › Zaokrąglenie – Promień | działa | Test: Promień 5, the two lines picked: a round of radius 5 between them |
| 502 | 2D › Zaokrąglenie – Polilinia | działa | Test: Promień 4, Polilinia, the rectangle picked: its 4 corners rounded |
| 503 | 2D › Fazowanie – Odległość | działa | Test: Odległość 5 and 8: the cut (5, 0)-(0, 8) |
| 504 | 2D › Szyk – prostokątny | działa | Test: the kinds: Prostokątny, Biegunowy, Ścieżka, Anuluj; 2 rows 10 apart, 3 columns 15 apart: circles at 0,0 / 0,10 / 15,0 / 15,10 / 30,0 / 30,10 |
| 505 | 2D › Szyk – biegunowy, obracane i nie | poprawione | Błąd: pytanie „Rotate the items as they go round? <Yes>” było po angielsku – teraz „Obracać elementy razem z obrotem wokół środka? <Tak>” (`pl.json`). Test: round (0, 0), 4 over 360°: Tak - each turned with it (2 upright); Nie - all kept level ((10, 0)-(15, 0) (-2.5, 12.5)-(2.5, 12.5) (-15, 0)-(-10, 0) (-2.5, -12.5)-(2.5, -12.5)) |
| 506 | 2D › Szyk – po ścieżce | poprawione | Błąd: „Turn the items with the path? <Yes>” po angielsku – teraz „Obracać elementy zgodnie z kierunkiem ścieżki? <Tak>” (`pl.json`). Test: the kind's word: "Ścieżka"; along the line, 4 items: 4 circles |
| 507 | 2D › Przerwij – dwa punkty, Pierwszy punkt | działa | Test: picked at 10, then 20: (0, 0)-(10, 0) (20, 0)-(40, 0); picked at 30, Pierwszy punkt 5, then 15: (0, 0)-(5, 0) (15, 0)-(40, 0) |
| 508 | 2D › Wydłuż – O ile, Razem | działa | Test: its options: O ile, Razem, Anuluj; O ile 5: 25 mm; Razem 40: 40 mm |
| 509 | 2D › Wyrównaj – bez skali i ze skalą | działa | Test: (0, 0)→50,50 and (10, 0)→50,70: Nie - turned upright, 10 long; Tak - stretched to 20 |
| 510 | 2D › Rozciągnij – okno | działa | Drugi narożnik okna zostaje punktem próbnym – zatwierdzony Enterem (jak w partii 10). Test: a window round the right side, moved 10 to the right: the rectangle 30 × 10 at (15, 5) |
| 511 | 2D › Dopasuj właściwości | działa | Test: the second line takes the first's properties (stroke #ffffff / #ffffff) |
| 512 | 2D › Grupa i Edytuj grupę – Dodaj, Usuń, Zmień nazwę, Wybieralna | działa | Test: its options: Dodaj, Usuń, Zmień nazwę, Wybieralna, Gotowe, Anuluj; a click on one picks: the group of 2 → Dodaj: 3 → Usuń: 2 → Wybieralna off: only the one clicked (1) |
| 513 | 2D › Pole – narożniki, Obiekt, Wewnątrz | działa | Test: four corners: "Pole = 200,  Obwód = 60"; Obiekt: "Pole = 200,  Obwód = 60 Pole = 200,  Obwód = 60"; Wewnątrz: "Pole = 200,  Obwód = 60 Pole = 200 (bez wysp),  Obwód = 60" |
| 514 | 2D › Przenieś na warstwę obiektu – Nazwa | działa | Test: its options: Nazwa, Gotowe, Anuluj; Nazwa 0: "1 obiekt przeniesiony na warstwę 0" |
| 515 | 2D › Powiększenie – Wszystko, Zakres, Okno, Poprzedni | działa | Test: Okno round the first rectangle: 4.62 → 34.94 px a mm; Poprzedni: back to 4.62; Zakres: 13.58 (both rectangles in view); Wszystko: 13.58 |
| 516 | 2D › Kolejność rysowania – każda opcja | działa | Test: its options: Na wierzch, Pod spód, Nad obiektami, Pod obiektami, Gotowe, Anuluj; the first circle brought to the front (5,0), then sent back (0,5) |
| 517 | 2D › Usuń duplikaty (Overkill) | działa | Test: two lines one on the other, Enter (everything): 2 → 1 |
| 518 | 2D › Rozbij i Połącz | działa | Test: a rectangle exploded: 4 lines; all picked, Połącz: 1 again |

#### Partia 12 (519–539)

Pełny przebieg 18.12 (po poprawkach): 21/21. Ustawienia trybu 2D odczytane z `localStorage` („sg.draft2d.aids”).

| Nr | Co sprawdzone | Wynik | Uwagi |
|---|---|---|---|
| 519 | 2D › GRID (F7) – siatka | działa | Test: lit as it comes → off by a click (kept) → on again by F7 |
| 520 | 2D › SNAP (F9) – skok po siatce | działa | Test: a click near (13.4, 7.7): SNAP off - the end where clicked (0, 0)-(13.4, 7.7); F9 (SNAP on, step 1) - on whole millimetres (0, 0)-(13, 8) |
| 521 | 2D › ORTHO (F8) – tylko poziomo i pionowo | działa | Test: a click at (30, 8) from (0, 0): ORTHO off - (0, 0)-(30, 8); F8 (on) - level (0, 0)-(30, 0) |
| 522 | 2D › POLAR (F10) – śledzenie biegunowe | działa | Test: a click at about 16° from (0, 0): POLAR on - caught at 15°; F10 (off) - 15.82° |
| 523 | 2D › OSNAP – przyciąganie do obiektów | działa | Test: a line begun by a click by another's end (20, 7.3): OSNAP on - from that end; off - from where clicked (20.4, 7.6)-(40, 0) |
| 524 | 2D › LWT – grubości linii | działa | Test: a line on Kontury (0.50 mm): drawn 2 wide; LWT off - 1 |
| 525 | 2D › DYN – długości i kąty przy kursorze | działa | Test: DYN on: a click not caught on anything opens Długość / Kąt by it; off: the point is taken at once, no boxes |
| 526 | 2D › ⚙ – Odstęp siatki, Krok skoku | poprawione | Błąd: okno z wartością (Odstęp siatki, Krok skoku – i każde okno aplikacji z polem) otwierało się z kursorem przed wartością: wpisane 5 przy 10 dawało 510. Teraz wartość jest zaznaczona i wpisana ją zastępuje. `src/ui/ui.ts`. Test: Odstęp siatki 5, Krok skoku 2 (kept); with SNAP on a click near (13.4, 7.7) lands on (0, 0)-(14, 8) |
| 527 | 2D › ⚙ – Krok kąta biegunowego (każdy) | działa | Test: the list: 5°, 10°, 15°, 22.5°, 30°, 45°, 90°; each kept as picked |
| 528 | 2D › ⚙ – Przyciąganie do obiektów… (okno trybów) | działa | Test: Punkt końcowy clicked: off (8 kinds kept, without it); Wyczyść wszystko: 0; Zaznacz wszystko: 12 |
| 529 | 2D › ⚙ – Narzędzia po lewej, na wstążce | działa | Test: the ribbon (9 tabs) → the tools at the left (no ribbon; kept) → the ribbon again |
| 530 | 2D › ⚙ – Celownik kreślarski | działa | Test: on (kept): the pointer is the crosshair - the plain cursor hidden ("none") |
| 531 | 2D › ⚙ – Wiersz poleceń na dolnym pasku | działa | Test: the command line on the bar → gone (kept) → back |
| 532 | 2D › Warstwy – nowa, nazwa, bieżąca, liczba obiektów | poprawione | Błąd: liczba obiektów w podpowiedzi warstwy (i bloku, zaznaczenia) miała zawsze formę „obiekty” – „0 obiekty”, „1 obiekty”; teraz „0 obiektów”, „1 obiekt”, „2 obiekty”. `src/draft2d/workspace.ts`, `pl.json`. Test: Nowe, named Rury: 8 → 9 layers; made current, a line drawn on it - "Rury - 1 obiekt (dwuklik, by zmienić nazwę)"; an empty layer: "Kontury - 0 obiektów (dwuklik, by zmienić nazwę)" |
| 533 | 2D › Warstwy – wł./wył., zamroź, zablokuj, drukuj | działa | Test: a line on Kontury: 💡 off - not shown; ☀ frozen - not shown; 🔓 locked - shown, Erase takes nothing; 🖨 - unlit (not printed) |
| 534 | 2D › Warstwy – kolor, rodzaj linii, grubość | działa | Uwaga: grubości 0,50 i 1,00 rysują się na ekranie tą samą kreską (2 px) – pokaz grubości jest stopniowany. Test: the line on Kontury follows its layer: colour #ffffff → #00ff00, Ciągła → Kreskowa (dashes 55.4443 27.7221), weight 0.50 → 1.00 |
| 535 | 2D › Warstwy – polecenia: wyłącz/włącz, zamroź, zablokuj/odblokuj, izoluj, bieżąca | działa | Uwaga: po wpisaniu polecenia w linii poleceń otwarta lista historii zasłania lewą część paska pytania z przyciskami opcji (tu „Nazwa N”) – DO-ZROBIENIA; test wybiera opcję jej klawiszem. Test: two lines on two layers: LAYOFF on one - 1 shown; LAYON - 2; LAYFRZ - 1; LAYISO on the other - only its layer shown (1); LAYUNISO - 2; LAYMCUR - Ukryte made current |
| 536 | 2D › Właściwości obiektu – kolor, rodzaj linii, grubość (wstążka) | działa | Test: a line picked, its Kolor / Rodzaj linii / Grubość linii set on the ribbon: {"stroke":"#ffffff","dash":"","w":"1"} → {"stroke":"#ff0000","dash":"55.4443 27.7221","w":"2"} |
| 537 | 2D › Właściwości rysunku – wysokość tekstu, skala rodzaju linii, styl wymiarowania | działa | Test: the drawing's Wysokość tekstu 5: a new text 5 high; Skala rodzaju linii 2 taken |
| 538 | 2D › Drukuj – papier, orientacja, pole, skala, styl (każda opcja) | działa | Test: 4 lists - Rozmiar: 14 (ISO A4 - 210 × 297 mm |
| 539 | 2D › Drukuj – Wskaż okno, Podgląd, Zapisz SVG, Zachowaj ustawienia | działa | Test: Zapisz SVG: Bez nazwy - print.svg downloaded; Zachowaj ustawienia; Wskaż okno: the window closes, "Pierwszy narożnik obszaru wydruku" asked on the drawing |
