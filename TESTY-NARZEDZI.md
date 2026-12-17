# Testy wszystkich narzędzi (partie po 50)

Zadanie: `ZADANIE-TESTY-NARZEDZI.md`. Spis zrobiony z programu skryptem `tests/browser/tools-inventory.mjs` (drzewo narzędzi `allTools()`, narzędzia szkicu na płaszczyźnie XY, narzędzia rysunku z `src/bim/drawing.ts`, polecenia 2D `COMMANDS` + `MORE_COMMANDS` według kart wstążki 2D) oraz lista okien z zadania. Numery są stałe.

Wynik: `—` (jeszcze nie), `działa`, `poprawione`, `nie działa`, `nie dotyczy`.

Razem: **382** pozycji, **8** partii.

## Postęp

| Partia | Zakres | Stan | Commit |
|---|---|---|---|
| 1 | 1–50 | działa 43, poprawione 7, nie działa 0 (`tests/browser/tools-01.real.mjs`: 50/50) | 81e260d |
| 2 | 51–100 | działa 44, poprawione 6, nie działa 0 (`tests/browser/tools-02.real.mjs`: 50/50) | a41da69 |
| 3 | 101–150 | działa 35, poprawione 13, nie działa 0, nie dotyczy 2 (`tests/browser/tools-03.real.mjs`: 50/50) | e83f8f1 |
| 4 | 151–200 | działa 44, poprawione 6, nie działa 0 (`tests/browser/tools-04.real.mjs`: 50/50) | c170ffe |
| 5 | 201–250 | działa 43, poprawione 7, nie działa 0 (`tests/browser/tools-05.real.mjs`: 50/50) | 9693891 |
| 6 | 251–300 | działa 45, poprawione 5, nie działa 0 (`tests/browser/tools-06.real.mjs`: 50/50) | 20ca7b7 |
| 7 | 301–350 | działa 47, poprawione 3, nie działa 0 (`tests/browser/tools-07.real.mjs`: 50/50) | d757d0a |
| 8 | 351–382 | działa 21, poprawione 10, nie działa 0, nie dotyczy 1 (`tests/browser/tools-08.real.mjs`: 32/32) | ca7af72 |

## Spis

| Nr | Obszar | Narzędzie (nazwa w programie, PL) | Id / polecenie | Partia | Wynik | Uwagi |
|---|---|---|---|---|---|---|
| 1 | 3D | Szkic | `sketch (S)` | 1 | działa | Test: S, XY, R (rectangle) two clicks, Finish sketch: a sketch step; Undo/Redo |
| 2 | 3D | Utwórz › Wyciągnij | `extrude` | 1 | działa | Test: Odsuń ścianę 01: a step made, Undo/Redo work |
| 3 | 3D | Utwórz › Obrót | `revolve` | 1 | działa | Test: Obrót 01: a step made, Undo/Redo work |
| 4 | 3D | Utwórz › Przeciągnięcie | `sweep` | 1 | działa | Test: Przeciągnięcie 01: a step made, Undo/Redo work |
| 5 | 3D | Utwórz › Rura | `pipe` | 1 | działa | Test: Rura 01: a step made, Undo/Redo work |
| 6 | 3D | Utwórz › Przejście | `loft` | 1 | poprawione | poprawione: komunikat o przejściu przetłumaczony. Test: two square faces: "⚠ Przejście składa się samo w sobie między tymi profilami i nie ma wnę…"; the real loft between sketches: to check deeper |
| 7 | 3D | Utwórz › Otwór | `hole` | 1 | działa | Test: Otwór 01: a step made, Undo/Redo work |
| 8 | 3D | Utwórz › Gwint | `threadC` | 1 | działa | Test: Gwint 01: a step made, Undo/Redo work |
| 9 | 3D | Utwórz › Bryły podstawowe › Prostopadłościan | `prim-box` | 1 | działa | Test: window (Prostopadłościan × Płaszczyzna…), a size typed, Enter: 2 step(s); Undo/Redo; Cancel leaves nothing |
| 10 | 3D | Utwórz › Bryły podstawowe › Walec | `prim-cylinder` | 1 | działa | Test: window (Walec × Płaszczyzna…), a size typed, Enter: 2 step(s); Undo/Redo; Cancel leaves nothing |
| 11 | 3D | Utwórz › Bryły podstawowe › Stożek | `prim-cone` | 1 | działa | Test: window (Stożek × Płaszczyzna…), a size typed, Enter: 2 step(s); Undo/Redo; Cancel leaves nothing |
| 12 | 3D | Utwórz › Bryły podstawowe › Kula | `prim-sphere` | 1 | działa | Test: window (Kula × Płaszczyzna…), a size typed, Enter: 2 step(s); Undo/Redo; Cancel leaves nothing |
| 13 | 3D | Utwórz › Bryły podstawowe › Torus | `prim-torus` | 1 | działa | Test: window (Torus × Płaszczyzna…), a size typed, Enter: 2 step(s); Undo/Redo; Cancel leaves nothing |
| 14 | 3D | Utwórz › Bryły podstawowe › Zwój | `prim-coil` | 1 | działa | Test: window (Zwój × Płaszczyzna…), a size typed, Enter: 2 step(s); Undo/Redo; Cancel leaves nothing |
| 15 | 3D | Utwórz › Bryły podstawowe › Tuleja | `prim-tube` | 1 | działa | Test: window (Tuleja × Płaszczyzna…), a size typed, Enter: 2 step(s); Undo/Redo; Cancel leaves nothing |
| 16 | 3D | Utwórz › Bryły podstawowe › Graniastosłup | `prim-prism` | 1 | działa | Test: window (Graniastosłup × Płaszczyzna…), a size typed, Enter: 2 step(s); Undo/Redo; Cancel leaves nothing |
| 17 | 3D | Utwórz › Bryły podstawowe › Ostrosłup | `prim-pyramid` | 1 | działa | Test: window (Ostrosłup × Płaszczyzna…), a size typed, Enter: 2 step(s); Undo/Redo; Cancel leaves nothing |
| 18 | 3D | Utwórz › Bryły podstawowe › Klin | `prim-wedge` | 1 | działa | Test: window (Klin × Płaszczyzna…), a size typed, Enter: 2 step(s); Undo/Redo; Cancel leaves nothing |
| 19 | 3D | Utwórz › Bryły podstawowe › Kapsuła | `prim-capsule` | 1 | działa | Test: window (Kapsuła × Płaszczyzna…), a size typed, Enter: 2 step(s); Undo/Redo; Cancel leaves nothing |
| 20 | 3D | Utwórz › Bryły podstawowe › Elipsoida | `prim-ellipsoid` | 1 | działa | Test: window (Elipsoida × Płaszczyzna…), a size typed, Enter: 2 step(s); Undo/Redo; Cancel leaves nothing |
| 21 | 3D | Utwórz › Pchnij/ciągnij | `pressPull` | 1 | działa | Test: Odsuń ścianę 01: a step made, Undo/Redo work |
| 22 | 3D | Utwórz › Połącz | `combine` | 1 | działa | Test: two overlapping boxes joined into one body; Undo/Redo |
| 23 | 3D | Utwórz › Podziel bryłę | `splitBodyC` | 1 | działa | Test: the box split by XZ: two bodies; Undo/Redo |
| 24 | 3D | Utwórz › Podziel powierzchnię | `splitFace` | 1 | działa | Test: opens and asks for a sketch's shape or edges; with a sketch on the face: to check deeper |
| 25 | 3D | Utwórz › Skorupa | `shellC` | 1 | działa | Test: Skorupa 01: a step made, Undo/Redo work |
| 26 | 3D | Utwórz › Zaokrąglenie | `filletC` | 1 | działa | Test: Zaokrąglenie 01: a step made, Undo/Redo work |
| 27 | 3D | Utwórz › Fazowanie | `chamferC` | 1 | działa | Test: Fazowanie 01: a step made, Undo/Redo work |
| 28 | 3D | Utwórz › Wręg | `lip` | 1 | poprawione | poprawione: błąd Wręgu (i 298 innych komunikatów narzędzi) po polsku. Test: solid box: "Ta ściana nie obiega otworu: dotknij obrzeża pustej w środ…"; on a shelled box's rim: to check deeper (the rim is a thin face) |
| 29 | 3D | Utwórz › Słupek | `boss` | 1 | działa | Test: Słupek 01: a step made, Undo/Redo work |
| 30 | 3D | Utwórz › Zatrzask | `snap` | 1 | działa | Test: Zatrzask 01: a step made, Undo/Redo work |
| 31 | 3D | Utwórz › Żebro | `rib` | 1 | działa | Test: opens with its card (lines, thickness, height); ribs inside a shelled box: to check deeper |
| 32 | 3D | Utwórz › Kołnierz | `flangeC` | 1 | działa | Test: Kołnierz 01: a step made, Undo/Redo work |
| 33 | 3D | Utwórz › Zawinięcie | `hemC` | 1 | działa | Test: Zawinięcie 01: a step made, Undo/Redo work |
| 34 | 3D | Utwórz › Rozwinięcie | `flatC` | 1 | działa | Test: window: "Rozwinięcie 40 × 52.26 mm, grubość 1, współczynnik K 0.44, gięcia: 1. # Kierunek Kąt R wew…"; To Sketch makes a sketch, Undo/Redo; Save DXF not pres… |
| 35 | 3D | Utwórz › Ramka | `frame` | 1 | poprawione | poprawione: „1 krzywa / N krzywych” po polsku. Test: Ramka 01: a frame body along the line (tapped at y 595), Enter; Undo/Redo |
| 36 | 3D | Utwórz › Lista cięcia | `cutList` | 1 | poprawione | poprawione: odmiana „1 kawałek / 3 kawałki / 7 kawałków”. Test: the list: Lista cięcia 1 kawałek, razem 18 mm. Ilość Profil Długość Cięcia końców 1 Profil zamknięty 20×20×2 1 |
| 37 | 3D | Utwórz › Część znormalizowana | `stdPart` | 1 | poprawione | poprawione: nazwy części znormalizowanych (np. Śruba z łbem sześciokątnym M8×30) po polsku. Test: Śruba z łbem sześciokątnym M8×30: a step made, Undo/Redo work |
| 38 | 3D | Utwórz › Śruba i nakrętka | `bolt` | 1 | działa | Test: Śruba z łbem sześciokątnym M8×30: a step made, Undo/Redo work |
| 39 | 3D | Utwórz › Pasowania (ISO 286) | `fits` | 1 | poprawione | poprawione: uwaga o pasowaniu po polsku. Test: note in Polish; result: Ø25 H7/g6 Pasowanie luźne: luz od +0.007 do +0.041 mm (mniej niż 0: wcisk). Górna Dolna Na |
| 40 | 3D | Utwórz › Koło zębate | `gear` | 1 | działa | Test: Koło zębate 01: made with Enter, Undo/Redo, Esc leaves nothing |
| 41 | 3D | Utwórz › Kształtka rurowa | `fitting` | 1 | działa | Test: Kształtka rurowa: made with Enter, Undo/Redo, Esc leaves nothing |
| 42 | 3D | Utwórz › Sprężyna | `spring` | 1 | działa | Test: Sprężyna: made with Enter, Undo/Redo, Esc leaves nothing |
| 43 | 3D | Utwórz › Koło łańcuchowe i łańcuch | `sprocket` | 1 | działa | Test: Koło łańcuchowe: made with Enter, Undo/Redo, Esc leaves nothing |
| 44 | 3D | Utwórz › Koła pasowe i pasek | `pulley` | 1 | działa | Test: Koło pasowe: made with Enter, Undo/Redo, Esc leaves nothing |
| 45 | 3D | Utwórz › Radełkowanie | `knurl` | 1 | działa | Test: Radełkowanie: made with Enter, Undo/Redo, Esc leaves nothing |
| 46 | 3D | Utwórz › Zawias drukowany w całości | `hinge` | 1 | działa | Test: Zawias drukowany w całości: made with Enter, Undo/Redo, Esc leaves nothing |
| 47 | 3D | Utwórz › Podpory do druku | `supports` | 1 | poprawione | poprawione: ostrzeżenia „⚠ …” tłumaczone. Test: a box needs none: said in Polish; Esc leaves nothing; supports under an overhang: to check deeper |
| 48 | 3D | Utwórz › Forma | `mold` | 1 | działa | Test: Forma 01: a step made, Undo/Redo work |
| 49 | 3D | Utwórz › Podział do druku | `printSplit` | 1 | działa | Test: Podział do druku 01: a step made, Undo/Redo work |
| 50 | 3D | Utwórz › Frezowanie 2.5D | `mill` | 1 | działa | Test: its card (tool Ø, steps, feeds, spindle) in Polish; Esc leaves nothing; the G-code file not saved here |
| 51 | 3D | Utwórz › Laser / rozkrój | `cutLayout` | 2 | poprawione | poprawione: „Laser” (to samo słowo po polsku) nie jest już zgłaszany jako brak tłumaczenia. Test: opens (Laser / rozkrój BETA | KOPII KAŻDEJ 1 SZEROKOŚĆ ARKUSZA 600 mm WYSOKOŚ…), Esc leaves nothing; its card (copies, sheet, gap); the file (DXF/SVG) not saved here |
| 52 | 3D | Utwórz › Połączenie na wczepy / jaskółczy ogon | `boxJoint` | 2 | działa | Test: opens (Złącze 01 | PIERWSZA PŁYTA (ZACHOWUJE KOŃCE) DRUGA PŁYTA RODZAJ Wczepy…), Esc leaves nothing; two plates meeting at a corner: to check deeper |
| 53 | 3D | Utwórz › Zawias giętki | `livingHinge` | 2 | działa | Test: Zawias giętki 01: a step made, Undo/Redo work |
| 54 | 3D | Utwórz › Chropowatość | `texture` | 2 | poprawione | poprawione: podpowiedź „Chropowatość: kliknij model” (było „Powierzchnia Texture…”), opis w oknie po polsku. Test: window "Chropowatość × Chropowata powierzchnia Z obrazu Głębokość (mm) Odstęp punktów (mm) Spód zo…"; Zastosuj keeps it on the body (doc.textures), Undo/Redo |
| 55 | 3D | Utwórz › Wypełnienie (gyroid, plaster miodu) | `infill` | 2 | poprawione | poprawione: opis w oknie Wypełnienie po polsku („Zostaje materiału”, „bryły”, „Trafia do plików STL i 3MF…”). Test: window "Wypełnienie (gyroid, plaster miodu) × Gyroid Plaster miodu Siatka Komórka (mm) Ścianka (mm…"; Zastosuj keeps it on the body (doc.infills), Undo/Redo |
| 56 | 3D | Utwórz › Orientacja druku | `printOrient` | 2 | działa | Test: card (Orientacja druku BETA | POŁÓŻ 1. −Z na dół · podpory 0 cm² · wysokość 20 mm ▾ ST…); the 2nd way picked, turned: a Move step, Undo/Redo |
| 57 | 3D | Modyfikuj › Zaokrąglenie | `fillet` | 2 | działa | Test: Zaokrąglenie 01: a step made, Undo/Redo work |
| 58 | 3D | Modyfikuj › Fazowanie | `chamfer` | 2 | działa | Test: Fazowanie 01: a step made, Undo/Redo work |
| 59 | 3D | Modyfikuj › Skorupa | `shell` | 2 | działa | Test: Skorupa 01: a step made, Undo/Redo work |
| 60 | 3D | Modyfikuj › Odsuń ścianę | `offsetFace` | 2 | działa | Test: Odsuń ścianę 01: a step made, Undo/Redo work |
| 61 | 3D | Modyfikuj › Pochylenie | `draft` | 2 | działa | Test: Pochylenie 01: a step made, Undo/Redo work |
| 62 | 3D | Modyfikuj › Pogrub | `thick` | 2 | działa | Test: Pogrub 01: a step made, Undo/Redo work |
| 63 | 3D | Modyfikuj › Odsuń krawędź | `offsetEdge` | 2 | poprawione | poprawione: komunikat „Najpierw dokończ wybieranie: Na ścianie” po polsku. Test: Odsuń krawędź 01: a step made, Undo/Redo work |
| 64 | 3D | Modyfikuj › Gwint | `thread` | 2 | działa | Test: Gwint 01: a step made, Undo/Redo work |
| 65 | 3D | Modyfikuj › Owiń i wytłocz | `wrap` | 2 | działa | Test: opens (Owiń i wytłocz: kliknij model × | Szkic S Swobodna forma ▾ Przekształć…), Esc leaves nothing; a sketch wrapped onto a round face: to check deeper |
| 66 | 3D | Modyfikuj › Napraw › Wypełnienie | `fillNetwork` | 2 | działa | Test: opens (Wypełnienie 01 | OBRYS PROWADNICE Brak…), Esc leaves nothing; a hole of an open surface: to check deeper |
| 67 | 3D | Modyfikuj › Napraw › Wypełnij do płaszczyzny | `fillToPlane` | 2 | działa | Test: opens (Wypełnij do płaszczyzny 01 | WYPEŁNIJ DO XY · XZ · YZ ▾…), Esc leaves nothing; on an open surface: to check deeper |
| 68 | 3D | Modyfikuj › Napraw › Napraw bryłę | `repair` | 2 | działa | Test: a tap on the body: a Repair step (Repair added to History - it notes what it fixed); Undo/Redo |
| 69 | 3D | Modyfikuj › Napraw › Siatka na bryłę | `meshSolid` | 2 | działa | Test: opens (Siatka na bryłę: kliknij model × | Szkic S Swobodna forma ▾ Przekształ…), Esc leaves nothing; on a mesh: meshsolid/meshthread.real.mjs |
| 70 | 3D | Modyfikuj › Zastąp ścianę | `replace` | 2 | działa | Test: opens (Zastąp ścianę 01 | ZASTĄP XY · XZ · YZ ▾…), Esc leaves nothing; with a surface to put in its place: to check deeper |
| 71 | 3D | Połącz › Suma | `union` | 2 | działa | Test: two bodies picked (2 bryły×), Union: one body; Undo/Redo |
| 72 | 3D | Połącz › Odejmij | `subtract` | 2 | działa | Test: Odejmij 01: two overlapping boxes, 1 body left; Undo/Redo |
| 73 | 3D | Połącz › Część wspólna | `intersect` | 2 | działa | Test: Część wspólna 01: two overlapping boxes, 1 body left; Undo/Redo |
| 74 | 3D | Połącz › Podziel bryłę | `split` | 2 | działa | Test: split by XZ: two bodies; Undo/Redo |
| 75 | 3D | Przekształć › Przesuń › Przesuń/obróć | `move (M)` | 2 | działa | Test: the body tapped, Move / Copy window: Distance X 10, OK: a Move step; Undo/Redo |
| 76 | 3D | Przekształć › Przesuń › Przesuń o wektor | `translate` | 2 | działa | Test: Przesuń o wektor 01: a step made, Undo/Redo work |
| 77 | 3D | Przekształć › Przesuń › Obróć wokół osi | `rotate` | 2 | poprawione | poprawione: podpowiedź „Obróć wokół osi: kliknij model” (było „Obrót Around Axis…”). Test: Obrót 01: a step made, Undo/Redo work |
| 78 | 3D | Przekształć › Skaluj | `scale` | 2 | działa | Test: Skaluj 01: a step made, Undo/Redo work |
| 79 | 3D | Przekształć › Skaluj krawędź | `scaleEdge` | 2 | poprawione | poprawione: nazwa narzędzia w podpowiedzi cała po polsku (wzorzec z pełną nazwą ma pierwszeństwo). Test: Skaluj Krawędź 01: a step made, Undo/Redo work |
| 80 | 3D | Przekształć › Lustro | `mirror` | 2 | działa | Test: Lustro 01: a step made, Undo/Redo work |
| 81 | 3D | Przekształć › Szyk › Liniowy | `linear` | 2 | działa | Test: Szyk 01: a step made, Undo/Redo work |
| 82 | 3D | Przekształć › Szyk › Kołowy | `circular` | 2 | działa | Test: Szyk 01: a step made, Undo/Redo work |
| 83 | 3D | Przekształć › Szyk › Z listy (CSV) | `listPattern` | 2 | działa | Test: opens (Szyk z listy 01 | BRYŁY Bryła 1 Lista z pliku… Lista ze schowka…), Esc leaves nothing; a CSV of positions: to check deeper |
| 84 | 3D | Konstrukcja › Płaszczyzna › Płaszczyzna odsunięta | `offset` | 2 | działa | Test: Płaszczyzna 01: a step made, Undo/Redo work |
| 85 | 3D | Konstrukcja › Płaszczyzna › Płaszczyzna środkowa | `mid` | 2 | działa | Test: Płaszczyzna środkowa 01: a step made, Undo/Redo work |
| 86 | 3D | Konstrukcja › Płaszczyzna › Przez 3 punkty | `3pt` | 2 | działa | Test: Płaszczyzna przez 3 punkty 01: a step made, Undo/Redo work |
| 87 | 3D | Konstrukcja › Płaszczyzna › Na krzywej w punkcie | `curve` | 2 | działa | Test: Na krzywej: a step made, Undo/Redo work |
| 88 | 3D | Konstrukcja › Płaszczyzna › Prostopadła do krawędzi w punkcie | `perp` | 2 | działa | Test: Prostopadłe: a step made, Undo/Redo work |
| 89 | 3D | Konstrukcja › Płaszczyzna › Przez krawędź pod kątem | `angle` | 2 | działa | Test: Płaszczyzna pod kątem 01: a step made, Undo/Redo work |
| 90 | 3D | Konstrukcja › Płaszczyzna › Równoległa do ściany w punkcie | `parallel` | 2 | działa | Test: Równoległe: a step made, Undo/Redo work |
| 91 | 3D | Konstrukcja › Oś › Prostopadła do ściany | `axisFace` | 2 | działa | Test: Oś 01: a step made, Undo/Redo work |
| 92 | 3D | Konstrukcja › Oś › Wzdłuż krawędzi | `axisEdge` | 2 | działa | Test: Oś 01: a step made, Undo/Redo work |
| 93 | 3D | Konstrukcja › Oś › Walec / stożek | `axisRound` | 2 | działa | Test: Oś 01: a step made, Undo/Redo work |
| 94 | 3D | Konstrukcja › Oś › Od punktu do punktu | `axis2pt` | 2 | działa | Test: Od punktu do punktu: a step made, Undo/Redo work |
| 95 | 3D | Konstrukcja › Oś › Przecięcie 2 płaszczyzn | `axisPlanes` | 2 | działa | Test: 2 płaszczyzny: a step made, Undo/Redo work |
| 96 | 3D | Konstrukcja › Punkt | `cpoint` | 2 | działa | Test: Punkt 01: a step made, Undo/Redo work |
| 97 | 3D | Swobodna forma › Prostopadłościan | `ff-box` | 2 | działa | Test: Swobodna forma · Nowy kształt: made (Enter, or the tick), Undo/Redo, Esc leaves nothing |
| 98 | 3D | Swobodna forma › Kula | `ff-sphere` | 2 | działa | Test: Swobodna forma · Nowy kształt: made (Enter, or the tick), Undo/Redo, Esc leaves nothing |
| 99 | 3D | Swobodna forma › Walec | `ff-cylinder` | 2 | działa | Test: Swobodna forma · Nowy kształt: made (Enter, or the tick), Undo/Redo, Esc leaves nothing |
| 100 | 3D | Swobodna forma › Torus | `ff-torus` | 2 | działa | Test: Swobodna forma · Nowy kształt: made (Enter, or the tick), Undo/Redo, Esc leaves nothing |
| 101 | 3D | Swobodna forma › Powierzchnia | `ff-plane` | 3 | działa | Test: Swobodna forma › Powierzchnia (XY, ptaszek): Swobodna powierzchnia: on XY, the tick makes it (an open surface); Undo/Redo |
| 102 | 3D | Swobodna forma › Swobodna ściana | `faceFreeform` | 3 | działa | Test: Swobodna forma › Swobodna ściana (górna ściana): shows "Swobodna ściana BETA / KOMÓREK W POPRZEK 5 ▾ Zaznacz wszystko Dodaj sz…"; Esc leaves nothing; a cage laid on the face; Done with nothing moved makes no step |
| 103 | 3D | Swobodna forma › Połącz | `connect` | 3 | działa | Test: Swobodna forma › Połącz (BETA): shows "Połącz 01 BETA / Z PUNKTU DO PUNKTU PROWADNICA OPERACJA Auto ▾ WYGIĘCI…"; Esc leaves nothing; two bodies' points to join: to check deeper |
| 104 | 3D | Więcej › Sprawdź › Właściwości fizyczne | `massProps` | 3 | działa | Test: Więcej › Sprawdź › Właściwości fizyczne: shows "Właściwości fizyczne × Bryła 1 Materiał brak (Więcej → BIM → Materiały…"; its × leaves nothing; the 20 mm box: 8000 mm³ |
| 105 | 3D | Więcej › Sprawdź › Kolizje | `interference` | 3 | poprawione | poprawione: nazwy brył w oknie Kolizji po polsku (Bryła 1 / Bryła 2). Test: Więcej › Sprawdź › Kolizje (dwie nachodzące bryły): shows "Kolizje × Bryła 1 ↔ Bryła 2 Część wspólna 2000 mm³ Gdzie 7.5 mm, 0 mm,…"; its × leaves nothing; two boxes 15 mm apart found overlapping |
| 106 | 3D | Więcej › Sprawdź › Łańcuch wymiarowy | `stackup` | 3 | poprawione | poprawione: „Add a size” → „Dodaj wymiar”. Test: Więcej › Sprawdź › Łańcuch wymiarowy: shows "Łańcuch wymiarowy × Każdy wymiar jak na rysunku: 50 ±0.1 · 20 +0.05/-0…"; its × leaves nothing |
| 107 | 3D | Więcej › Wstaw › Obraz na płaszczyźnie | `image` | 3 | działa | Test: Więcej › Wstaw › Obraz na płaszczyźnie: asks the system for a file (an image); none picked here, nothing left |
| 108 | 3D | Więcej › Wstaw › Plik | `file` | 3 | działa | Test: Więcej › Wstaw › Plik: asks the system for a file (STEP, STL, DXF, DWG...); none picked here, nothing left |
| 109 | 3D | Więcej › Wstaw › Projekt | `project` | 3 | działa | Test: Więcej › Wstaw › Projekt: asks the system for a file (a .super project); none picked here, nothing left |
| 110 | 3D | Więcej › Wstaw › Obraz referencyjny | `refImage` | 3 | działa | Test: Więcej › Wstaw › Obraz referencyjny: asks the system for a file (an image to draw over); none picked here, nothing left |
| 111 | 3D | Więcej › Wstaw › Przeglądarka | `browser` | 3 | działa | Test: Więcej › Wstaw › Przeglądarka: shows "Wpisz adres strony albo słowa do wyszukania (Google) lub wklej link do…"; its × leaves nothing; no page opened (nothing sent out) |
| 112 | 3D | Więcej › BIM › Materiały | `bimMaterials` | 3 | poprawione | poprawione: nazwy brył w oknie Materiałów po polsku. Test: Więcej › BIM › Materiały: shows "BIM / Materiały Arkusz techniczny Rysunki Złożenia…"; Esc leaves nothing |
| 113 | 3D | Więcej › BIM › Arkusz techniczny | `bimSheet` | 3 | poprawione | poprawione: ostrzeżenie o braku materiału składane z całych zdań (z liczbą brył po polsku), „1 część”/„N części”, „2. Materiały”. Test: Więcej › BIM › Arkusz techniczny: shows "Arkusz techniczny Drukuj / PDF Lista części (CSV) Zamknij PROJEKT Bez …"; Zamknij leaves nothing; the parts list of the box, 1 part, no material yet |
| 114 | 3D | Więcej › BIM › Rysunki | `bimDrawings` | 3 | działa | Test: Więcej › BIM › Rysunki: shows "Ustawienia rysunku Wszystko to można później zmienić we Właściwościach…"; Anuluj leaves nothing; the drawing's settings; the drawing itself in its own batch |
| 115 | 3D | Więcej › BIM › Projektowanie 2D | `draft2d` | 3 | poprawione | poprawione: „(unsaved)” → „(niezapisany)” i opisy trybów w wyszukiwarce. Test: Więcej › BIM › Projektowanie 2D: shows "3D 2D Projektowanie 2D Warstwy Właściwości Drukuj / PDF DXF Początek R…"; the 3D switch leaves nothing; 2D drafting opened; its tools in their own batch |
| 116 | 3D | Więcej › BIM › Złożenia | `bimAssemblies` | 3 | działa | Test: Więcej › BIM › Złożenia (BETA): shows "Złożenia BETA / Dodaj złącze…"; Esc leaves nothing |
| 117 | 3D | Więcej › Render | `renderM` | 3 | działa | Test: Więcej › Render: shows "1920 × 1080…"; Esc leaves nothing |
| 118 | 3D | Więcej › Skrypty | `scripts` | 3 | poprawione | poprawione: Esc zamyka okno Skryptów, także zaraz po „Uruchom” (fokus wraca na przycisk). Test: Więcej › Skrypty (przykład: Uruchom): the example script (a plate with 12 holes) made 2 step(s); Esc closes the window |
| 119 | 3D | Więcej › Wersje | `versionsM` | 3 | poprawione | poprawione: Esc zamyka okno Wersji (okno dostaje fokus po otwarciu). Test: Więcej › Wersje: shows "Wersje Zachowaj tę wersję… Brak wersji. Zachowaj jedną przed dużą zmia…"; Esc leaves nothing |
| 120 | 3D | Więcej › Konfiguracje | `configsM` | 3 | poprawione | poprawione: Esc zamyka okno Konfiguracji (okno dostaje fokus po otwarciu). Test: Więcej › Konfiguracje: shows "Konfiguracje Wersje części w jednym projekcie: każda z własnymi wartoś…"; Esc leaves nothing |
| 121 | 3D | Widok › Widok przekroju | `section` | 3 | działa | Test: Widok › Widok przekroju (lewy pasek: Przekrój): shows "Przekrój / …"; Esc leaves nothing; the section tool on; its card |
| 122 | 3D | Widok › Pudełko przekroju | `sectionBox` | 3 | działa | Test: Więcej › Pudełko przekroju: shows "Pudełko przekroju / Przesuń całe pudełko X MIN -11 mm X MAX 11 mm Y MI…"; Usuń pudełko leaves nothing; the box is gone (it stays on after Esc, until removed - as it is meant to) |
| 123 | 3D | Widok › Pomiar | `measure` | 3 | działa | Test: Widok › Pomiar (krawędź: 20 mm): an edge of the box measured: 20 mm; Esc leaves it |
| 124 | 3D | Widok › Wymiary | `autoSizes` | 3 | działa | Test: Widok › Wymiary (włącz, wyłącz): the box's sizes shown on the model (3 × "20 mm"), the second click hides them |
| 125 | 3D | Widok › Filtr | `selFilter` | 3 | działa | Test: Widok › Filtr: shows "Filtr wyboru Wszystko Brak × Profil… ▾ Zapisz jako… Bryły ▲ ▼ Ściany ▲…"; its × leaves nothing |
| 126 | 3D | Widok › Kalkulator | `calculator` | 3 | działa | Test: Widok › Kalkulator (12*3+4): typed 12*3+4, Enter: 40; its × closes it |
| 127 | 3D | Widok › Zmienne | `variables` | 3 | działa | Test: Więcej › Zmienne: shows "Zmienne / Nowa zmienna…"; Esc leaves nothing |
| 128 | 3D | Widok › Izoluj | `isolate` | 3 | działa | Test: Widok › Izoluj (zaznaczona bryła): two boxes, one picked and isolated (bodies 2; 1 bryła ×); to check deeper what is hidden |
| 129 | 3D | Widok › Drukuj / Udostępnij | `printShare` | 3 | działa | Test: Więcej › Drukuj / Udostępnij: shows "Drukuj / Udostępnij Gotowe do druku: bryła jest zamknięta i pełna. Roz…"; Esc leaves nothing; the files not saved here |
| 130 | 3D | Projekt › Zapisz | `save` | 3 | nie dotyczy | nie dotyczy: menu zamyka się i przeglądarka prosi o własne okno zapisu systemu (nie do obsłużenia przez test; sprawdzane ręcznie). Esc zamyka menu Plik (poprawione). Test: Projekt › Zapisz (Plik › Zapisz): the menu closes, the system's own save window is asked for (the browser's, not usable by a test): nothing else happens; checked by hand only |
| 131 | 3D | Projekt › Zapisz jako… | `saveAs` | 3 | nie dotyczy | nie dotyczy: jak 130 – okno zapisu systemu, sprawdzane ręcznie. Test: Projekt › Zapisz jako… (Plik): the menu closes, the system's own save window is asked for (the browser's, not usable by a test): nothing else happens; checked by hand only |
| 132 | 3D | Projekt › Wersje | `versions` | 3 | poprawione | poprawione: Esc zamyka okno Wersji; Esc zamyka też otwarte menu Plik / Więcej. Test: Projekt › Wersje (Plik › Wersje…): shows "Wersje Zachowaj tę wersję… Brak wersji. Zachowaj jedną przed dużą zmia…"; Esc leaves nothing |
| 133 | 3D | Projekt › Zmień nazwy brył… | `renameBodies` | 3 | poprawione | poprawione: „Zmień nazwy 2 brył…” (liczba po polsku, w menu i w tytule okna), „Teraz: Bryła 1, Bryła 2” po polsku. Test: Projekt › Zmień nazwy brył… (dwie bryły, prawy klik): shows "Zmień nazwy 2 brył Teraz: Bryła 1, Bryła 2 Nowa nazwa ({name} obecna n…"; Anuluj leaves nothing; two bodies picked, right-click › Zmień nazwy 2 brył… |
| 134 | 3D | Projekt › Render | `render` | 3 | działa | Test: Projekt › Render: shows "1920 × 1080…"; Esc leaves nothing; the same as 117 (Więcej › Render) |
| 135 | 3D | Projekt › Cofnij | `undo` | 3 | działa | Test: Projekt › Cofnij (przycisk): a box made, the Undo button takes it back (its sketch and its step together) |
| 136 | 3D | Projekt › Ponów | `redo` | 3 | działa | Test: Projekt › Ponów (przycisk): a box made, Undo, then the Redo button puts it back |
| 137 | 3D | Projekt › Dopasuj widok | `fit` | 3 | działa | Test: Projekt › Dopasuj widok (prawy pasek: Dopasuj): zoomed out, Dopasuj brings the view back round the box (camera 432,-757,514 → 18,-39,36) |
| 138 | 3D | Projekt › Szukaj poleceń | `search` | 3 | poprawione | poprawione: podpowiedź w polu wyszukiwania przetłumaczona; najlepsze trafienie po nazwie na pierwszym miejscu; wpisywany tekst nie jest już „tłumaczony” w polu; opisy celów po polsku. Test: Projekt › Szukaj poleceń (X, „walec”, Enter): X: the search box ("Polecenie albo do czego służy…"), "walec" lists Walec, Enter opens the first one (Walec) |
| 139 | 3D | Projekt › Rysunki | `drawings` | 3 | poprawione | poprawione: wyszukiwanie „Rysunki” daje Rysunki na pierwszym miejscu (kolejność trafień). Test: Projekt › Rysunki (przez Szukaj poleceń): shows "Ustawienia rysunku Wszystko to można później zmienić we Właściwościach…"; Anuluj leaves nothing; found by X, the same as 114 |
| 140 | 3D | Projekt › Projektowanie 2D | `draft2dP` | 3 | działa | Test: Projekt › Projektowanie 2D (przełącznik 2D): shows "3D 2D Projektowanie 2D Warstwy Właściwości Drukuj / PDF DXF Początek R…"; the 3D switch leaves nothing; the 2D switch in the top bar, the same as 115 |
| 141 | 3D | Projekt › Arkusz techniczny | `sheet` | 3 | poprawione | poprawione: kolejność trafień wyszukiwania (najlepsze po nazwie pierwsze). Test: Projekt › Arkusz techniczny (przez Szukaj poleceń): shows "Arkusz techniczny Drukuj / PDF Lista części (CSV) Zamknij PROJEKT Bez …"; Zamknij leaves nothing; found by X, the same as 113 |
| 142 | 3D | Projekt › Skróty klawiszowe | `shortcuts` | 3 | działa | Test: Projekt › Skróty klawiszowe (?): shows "Skróty klawiszowe Kliknij klawisz, by go zmienić, potem naciśnij nowy …"; Esc leaves nothing |
| 143 | szkic | Zakończ szkic | `exit` | 3 | działa | Test: Szkic › Zakończ szkic (linia, ptaszek): a line drawn, the tick (Szkic Linia) ends the sketch: a step; Undo/Redo |
| 144 | szkic | Zaznacz | `select` | 3 | działa | Test: Szkic › Zaznacz (linia klikana): with no tool on, a click on the line picks it (1 picked); Szkic Linia |
| 145 | szkic | Linia | `line` | 3 | działa | Test: Szkic › Linia: Szkic Linia: 1 shape(s) drawn by 2 clicks; Undo takes it back |
| 146 | szkic | Łuk › 3 punkty | `arc-3pt` | 3 | działa | Test: Szkic › Łuk › 3 punkty: Szkic Łuk: 1 shape(s) drawn by 3 clicks; Undo takes it back |
| 147 | szkic | Łuk › Środek | `arc-center` | 3 | działa | Test: Szkic › Łuk › Środek: Szkic Łuk: 1 shape(s) drawn by 3 clicks; Undo takes it back |
| 148 | szkic | Łuk › Krzywa stożkowa | `arc-conic` | 3 | działa | Test: Szkic › Łuk › Krzywa stożkowa: Szkic Łuk: 1 shape(s) drawn by 3 clicks; Undo takes it back |
| 149 | szkic | Splajn › Punkty przejścia | `spline-fit` | 3 | działa | Test: Szkic › Splajn › Punkty przejścia: Szkic Splajn: 1 shape(s) drawn by 4 clicks + Enter; Undo takes it back |
| 150 | szkic | Splajn › Punkty kontrolne | `spline-control` | 3 | działa | Test: Szkic › Splajn › Punkty kontrolne: Szkic Splajn: 1 shape(s) drawn by 4 clicks + Enter; Undo takes it back |
| 151 | szkic | Splajn › Rysuj (odręcznie) | `spline-draw` | 4 | działa | Test: Szkic › Splajn › Rysuj (odręcznie): Szkic Splajn: a stroke dragged with the mouse - curves -1 → 1; Undo takes it back |
| 152 | szkic | Splajn › Krzywa z równania | `spline-equation` | 4 | działa | Test: Szkic › Splajn › Krzywa z równania: Szkic Splajn: x(t), y(t) as given, OK - curves -1 → 1; Undo takes it back |
| 153 | szkic | Prostokąt › Środek | `rect-center` | 4 | działa | Test: Szkic › Prostokąt › Środek: Szkic Prostokąt: centre, corner - curves -1 → 4; Undo takes it back |
| 154 | szkic | Prostokąt › Przekątna | `rect-diagonal` | 4 | działa | Test: Szkic › Prostokąt › Przekątna: Szkic Prostokąt: two corners - curves -1 → 4; Undo takes it back |
| 155 | szkic | Prostokąt › 3 punkty | `rect-3pt` | 4 | działa | Test: Szkic › Prostokąt › 3 punkty: Szkic Prostokąt: a side, then the width - curves -1 → 4; Undo takes it back |
| 156 | szkic | Okrąg › Środek | `circle-center` | 4 | działa | Test: Szkic › Okrąg › Środek: Szkic Okrąg: centre, size - curves -1 → 1; Undo takes it back |
| 157 | szkic | Okrąg › 2 punkty | `circle-2pt` | 4 | działa | Test: Szkic › Okrąg › 2 punkty: Szkic Okrąg: two opposite points - curves -1 → 1; Undo takes it back |
| 158 | szkic | Okrąg › 3 punkty | `circle-3pt` | 4 | działa | Test: Szkic › Okrąg › 3 punkty: Szkic Okrąg: three points - curves -1 → 1; Undo takes it back |
| 159 | szkic | Elipsa › Środek | `ellipse-center` | 4 | działa | Test: Szkic › Elipsa › Środek: Szkic Elipsa: centre, long side, width - curves -1 → 1; Undo takes it back |
| 160 | szkic | Elipsa › Końce osi | `ellipse-axis` | 4 | działa | Test: Szkic › Elipsa › Końce osi: Szkic Elipsa: the axis' ends, width - curves -1 → 1; Undo takes it back |
| 161 | szkic | Elipsa › W prostokącie (2 narożniki) | `ellipse-box` | 4 | działa | Test: Szkic › Elipsa › W prostokącie (2 narożniki): Szkic Elipsa: two corners - curves -1 → 1; Undo takes it back |
| 162 | szkic | Szczelina › Środek do środka | `slot-cc` | 4 | działa | Test: Szkic › Szczelina › Środek do środka: Szkic Szczelina: two centres, width - curves -1 → 5; Undo takes it back |
| 163 | szkic | Szczelina › Całkowita (od końca do końca) | `slot-overall` | 4 | działa | Test: Szkic › Szczelina › Całkowita: Szkic Szczelina: two ends, width - curves -1 → 5; Undo takes it back |
| 164 | szkic | Szczelina › Środek | `slot-center` | 4 | działa | Test: Szkic › Szczelina › Środek: Szkic Szczelina: centre, end, width - curves -1 → 5; Undo takes it back |
| 165 | szkic | Punkt | `point` | 4 | działa | Test: Szkic › Punkt: Szkic Punkt: a click - curves -1 → 1; Undo takes it back |
| 166 | szkic | Wymiar | `dimension` | 4 | działa | Test: Szkic › Wymiar: Szkic Wymiar: a line tapped, the size placed, 60 typed - sizes 1 → 2; Undo takes it back |
| 167 | szkic | Wymiaruj automatycznie › Pokaż wymiary | `autoDims-show` | 4 | poprawione | poprawione: „Wymiaruj automatycznie” nie było na dolnej linii szkicu (brak w grupie Rysuj) – dodane. Test: Szkic › Wymiaruj automatycznie › Pokaż wymiary: the sizes no dimension holds shown in grey (false → true), and hidden again |
| 168 | szkic | Wymiaruj automatycznie › Zwymiaruj wszystko | `autoDims-all` | 4 | poprawione | poprawione: „Wymiaruj automatycznie” dodane do grupy Rysuj na dolnej linii szkicu (wcześniej niedostępne z menu). Test: Szkic › Wymiaruj automatycznie › Zwymiaruj wszystko: Szkic Linia: a rectangle, every size given a dimension - sizes 8 → 12; Undo takes it back |
| 169 | szkic | Wielokąt › Trójkąt | `polygon-3` | 4 | działa | Test: Szkic › Wielokąt › Trójkąt: Szkic Wielokąt: two clicks - curves -1 → 3; Undo takes it back |
| 170 | szkic | Wielokąt › Kwadrat | `polygon-4` | 4 | działa | Test: Szkic › Wielokąt › Kwadrat: Szkic Wielokąt: two clicks - curves -1 → 4; Undo takes it back |
| 171 | szkic | Wielokąt › Pięciokąt | `polygon-5` | 4 | działa | Test: Szkic › Wielokąt › Pięciokąt: Szkic Wielokąt: two clicks - curves -1 → 5; Undo takes it back |
| 172 | szkic | Wielokąt › Sześciokąt | `polygon-6` | 4 | działa | Test: Szkic › Wielokąt › Sześciokąt: Szkic Wielokąt: two clicks - curves -1 → 6; Undo takes it back |
| 173 | szkic | Wielokąt › Ośmiokąt | `polygon-8` | 4 | działa | Test: Szkic › Wielokąt › Ośmiokąt: Szkic Wielokąt: two clicks - curves -1 → 8; Undo takes it back |
| 174 | szkic | Wielokąt › Wpisany | `polygon-inscribed` | 4 | działa | Test: Szkic › Wielokąt › Wpisany: Szkic Wielokąt: two clicks - curves -1 → 8; Undo takes it back |
| 175 | szkic | Wielokąt › Opisany | `polygon-circumscribed` | 4 | działa | Test: Szkic › Wielokąt › Opisany: Szkic Wielokąt: two clicks - curves -1 → 8; Undo takes it back |
| 176 | szkic | Wielokąt › Krawędź | `polygon-edge` | 4 | działa | Test: Szkic › Wielokąt › Krawędź: Szkic Wielokąt: two clicks - curves -1 → 8; Undo takes it back |
| 177 | szkic | Tekst | `text` | 4 | działa | Test: Szkic › Tekst: Szkic Tekst: a click, AB typed, Enter - curves -1 → 15; Undo takes it back |
| 178 | szkic | Spirala | `spiral` | 4 | działa | Test: Szkic › Spirala: Szkic Linia: as given, OK - curves -1 → 1; Undo takes it back |
| 179 | szkic | Punkty z listy | `pointsList` | 4 | działa | Test: Szkic › Punkty z listy: Szkic Linia: OK, a CSV file of 4 points picked in the file window - curves -1 → 1; Undo takes it back |
| 180 | szkic | Projekt › Rzutuj krawędzie | `project-edges` | 4 | poprawione | poprawione: opis „edges and curves tapped” → „krawędzie i krzywe wskazane kliknięciem”. Test: Szkic › Projekt › Rzutuj krawędzie: Szkic Projekt: an edge of the box tapped - curves -1 → 1; Undo takes it back |
| 181 | szkic | Projekt › Sylwetka | `project-silhouette` | 4 | działa | Test: Szkic › Projekt › Sylwetka: Szkic Sylwetka: the box tapped - curves -1 → 4; Undo takes it back |
| 182 | szkic | Odsuń krawędź | `offset` | 4 | działa | Test: Szkic › Odsuń krawędź: Szkic Odsuń krawędź: a rectangle's side tapped, Enter - curves 4 → 8; Undo takes it back |
| 183 | szkic | Wypełnij wzorem | `fill` | 4 | działa | Test: Szkic › Wypełnij wzorem: Szkic Wypełnij wzorem: inside a rectangle tapped - curves 4 → 33; Undo takes it back |
| 184 | szkic | Zaokrąglenie › Zaokrąglenie (okrągłe) | `fillet-round` | 4 | poprawione | poprawione: promień wpisany z klawiatury po kliknięciu narożnika trafia do pola (wcześniej przy włączonej klawiaturze ekranowej cyfry nie trafiały nigdzie, a Enter uruchamiał narzędzie od nowa i zaokrąglenie przepadało). Test: Szkic › Zaokrąglenie › Zaokrąglenie (okrągłe): Szkic Zaokrąglenie: a rectangle's corner tapped, 1 typed, Enter - curves 4 → 5; Undo takes it back |
| 185 | szkic | Zaokrąglenie › Fazowanie (proste) | `fillet-chamfer` | 4 | poprawione | poprawione: jak 184 – odległość fazy wpisana z klawiatury trafia do pola. Test: Szkic › Zaokrąglenie › Fazowanie (proste): Szkic Fazowanie: a rectangle's corner tapped, 1 typed, Enter - curves 4 → 5; Undo takes it back |
| 186 | szkic | Lustro | `mirror` | 4 | działa | Test: Szkic › Lustro: Szkic Lustro: a line, then the line to flip it across - curves 2 → 3; Undo takes it back |
| 187 | szkic | Przytnij › Wytnij | `trim-cut` | 4 | działa | Test: Szkic › Przytnij › Wytnij: Szkic Przytnij: two crossing lines, one's end tapped - the curves changed; Undo takes it back |
| 188 | szkic | Przytnij › Połącz linie | `trim-join` | 4 | działa | Test: Szkic › Przytnij › Połącz linie: Szkic Przytnij: two lines in line, one tapped - curves 2 → 1; Undo takes it back |
| 189 | szkic | Wyrównaj | `align` | 4 | działa | Test: Szkic › Wyrównaj: Szkic Wyrównaj: the line to move, then the one to line up with - the curves changed; Undo takes it back |
| 190 | szkic | Przedłuż | `extend` | 4 | działa | Test: Szkic › Przedłuż: Szkic Przedłuż: a line's end, then the line to reach - sizes 2 → 3; Undo takes it back |
| 191 | szkic | Podziel › Podziel (w połowie) | `split-middle` | 4 | działa | Test: Szkic › Podziel › Podziel (w połowie): Szkic Podziel: a line tapped - curves 1 → 2; Undo takes it back |
| 192 | szkic | Podziel › Przerwij w punkcie | `split-point` | 4 | działa | Test: Szkic › Podziel › Przerwij w punkcie: Szkic Przerwij w punkcie: a line tapped where to break it - curves 1 → 2; Undo takes it back |
| 193 | szkic | Przerwij | `break` | 4 | działa | Test: Szkic › Przerwij: Szkic Przerwij: two crossing lines, one tapped - curves 2 → 3; Undo takes it back |
| 194 | szkic | Połącz | `join` | 4 | poprawione | poprawione: „Połącz” nie było na dolnej linii szkicu (brak w grupie Modyfikuj) – dodane. Test: Szkic › Połącz: Szkic Połącz: two lines in line, one tapped - curves 2 → 1; Undo takes it back |
| 195 | szkic | Zamknij szczeliny | `closeGaps` | 4 | działa | Test: Szkic › Zamknij szczeliny: Szkic: two lines whose ends miss by about 2 mm, gaps up to 3 mm, OK - sizes 1 → 2; Undo takes it back |
| 196 | szkic | Odsuń boki | `offsetSides` | 4 | działa | Test: Szkic › Odsuń boki: Szkic Linia: a rectangle's side picked, each side 2 mm, OK - curves 4 → 8; Undo takes it back |
| 197 | szkic | Przesuń/obróć | `move` | 4 | działa | Test: Szkic › Przesuń/obróć: Szkic Przesuń: a line tapped, ΔX 10, Zastosuj - the curves changed; Undo takes it back |
| 198 | szkic | Obróć wokół | `rotate` | 4 | działa | Test: Szkic › Obróć wokół: Szkic Obróć wokół: a line, the point to turn it about, 30 typed - sizes 1 → 0; Undo takes it back |
| 199 | szkic | Skaluj | `scale` | 4 | działa | Test: Szkic › Skaluj: Szkic Skaluj: a line tapped, factor 2 - the curves changed; Undo takes it back |
| 200 | szkic | Szyk › Liniowy | `patternLinear` | 4 | działa | Test: Szkic › Szyk › Liniowy: Szkic Szyk – liniowy: a line tapped, Enter - curves 1 → 3; Undo takes it back |
| 201 | szkic | Szyk › Kołowy | `patternCircular` | 5 | działa | Test: Szkic › Szyk › Kołowy: Szkic Szyk – kołowy: a line tapped, Środek, the centre tapped, Zastosuj - curves 1 → 3; Undo takes it back |
| 202 | szkic | Szyk wzdłuż ścieżki | `patternPath` | 5 | działa | Test: Szkic › Szyk wzdłuż ścieżki: Szkic 2 krzywe: a short line and then the path picked (Shift), the tool, OK - curves 2 → 6; Undo takes it back |
| 203 | szkic | Usuń | `delete` | 5 | działa | Test: Szkic › Usuń: a line tapped, Usuń: curves 1 → 0; Undo brings it back |
| 204 | szkic | Przyciąganie (OSNAP): 11 trybów + Wszystkie wł./wył. | `osnap-*` | 5 | działa | Test: Szkic › Przyciąganie (OSNAP): 11 trybów + Wszystkie wł./wył.: 11 modes, each on/off by its word (the setting changes, and back); Wszystkie wł. - all on, Wszystkie wył. - all off; back as they came |
| 205 | szkic | Widok szkicu: bryły normalnie/przezroczyste/ukryte, zaznaczanie modelu i obszarów, wymiary, wiązania, grzebień, siatka biegunowa, siatka | `skv-*` | 5 | działa | Test: Szkic › Widok szkicu: bryły, zaznaczanie, wymiary, wiązania, grzebień, siatka biegunowa, siatka: the bodies normal/see-through/hidden, picking the model and closed areas, sizes, constraints, the grid - each changes its setting; polar snap false → true (its dialog, OK); the comb on and off; all back as they came |
| 206 | rysunek | Widok bazowy | `base` | 5 | poprawione | poprawione: tytuł nowego rysunku projektu bez nazwy to „Bez nazwy” (było angielskie „Untitled” w oknie ustawień, w nagłówku i we Właściwościach). Test: Rysunek › Widok bazowy: Widok bazowy: "Widok bazowy" OK, a tap on the empty paper - extra 0 → 1; Ctrl+Z takes it back |
| 207 | rysunek | Widok rzutowany | `projection` | 5 | działa | Test: Rysunek › Widok rzutowany: Widok rzutowany: the front view, then where - extra 0 → 1; Ctrl+Z takes it back |
| 208 | rysunek | Widok przekroju | `section` | 5 | działa | Test: Rysunek › Widok przekroju: Widok przekroju: the cut line's ends, then where - sections 0 → 1; Ctrl+Z takes it back |
| 209 | rysunek | Widok szczegółu | `detail` | 5 | działa | Test: Rysunek › Widok szczegółu: Widok szczegółu: the middle, the size, then where - details 0 → 1; Ctrl+Z takes it back |
| 210 | rysunek | Widok pomocniczy | `aux` | 5 | działa | Test: Rysunek › Widok pomocniczy: Widok pomocniczy: a wedge's slanted edge, then where - extra 0 → 1; Ctrl+Z takes it back |
| 211 | rysunek | Przytnij widok | `crop` | 5 | działa | Test: Rysunek › Przytnij widok: Przytnij widok: two corners - viewEdits 0 → 1; Ctrl+Z takes it back |
| 212 | rysunek | Przerwij widok | `breakView` | 5 | działa | Test: Rysunek › Przerwij widok: Przerwij widok: where the stretch starts and ends - viewEdits 0 → 1; Ctrl+Z takes it back |
| 213 | rysunek | Przekrój wyrwany | `brokenOut` | 5 | działa | Test: Rysunek › Przekrój wyrwany: Przekrój wyrwany: four corners round, the first again, dialog OK - viewEdits 0 → 1; Ctrl+Z takes it back |
| 214 | rysunek | Długość linii | `length` | 5 | poprawione | poprawione: koniec walca widziany z boku (linia u góry i u dołu widoku z przodu) jest teraz prostą krawędzią widoku – wcześniej kliknięcie w nią nie dawało nic, bo okrąg widziany krawędzią nie był krawędzią wcale. Test: Rysunek › Długość linii: Długość linii: the bottom edge - dims 0 → 1; Ctrl+Z takes it back |
| 215 | rysunek | Punkt-punkt | `distance` | 5 | działa | Test: Rysunek › Punkt-punkt: Punkt-punkt: two corners - dims 0 → 1; Ctrl+Z takes it back |
| 216 | rysunek | Punkt-linia | `pointLine` | 5 | działa | Test: Rysunek › Punkt-linia: Punkt-linia: a corner, then the opposite edge - dims 0 → 1; Ctrl+Z takes it back |
| 217 | rysunek | Linia-linia | `lineLine` | 5 | działa | Test: Rysunek › Linia-linia: Linia-linia: two opposite edges - dims 0 → 1; Ctrl+Z takes it back |
| 218 | rysunek | Odległość min-maks | `minmax` | 5 | działa | Test: Rysunek › Odległość min-maks: Odległość min-maks: two opposite edges - dims 0 → 1; Ctrl+Z takes it back |
| 219 | rysunek | Kąt między liniami | `angle` | 5 | poprawione | poprawione: jak 214 – kąt między krawędzią boczną a dolną (koniec walca) da się zwymiarować. Test: Rysunek › Kąt między liniami: Kąt między liniami: two edges at a corner - dims 0 → 1; Ctrl+Z takes it back |
| 220 | rysunek | Kąt z 3 punktów | `angle3` | 5 | działa | Test: Rysunek › Kąt z 3 punktów: Kąt z 3 punktów: a corner, the corner, a corner - dims 0 → 1; Ctrl+Z takes it back |
| 221 | rysunek | Kąt łuku | `arcAngle` | 5 | działa | Test: Rysunek › Kąt łuku: Kąt łuku: a capsule's round end (an arc) - dims 0 → 1; Ctrl+Z takes it back |
| 222 | rysunek | Promień | `radius` | 5 | działa | Test: Rysunek › Promień: Promień: the circle - dims 0 → 1; Ctrl+Z takes it back |
| 223 | rysunek | Średnica | `diameter` | 5 | działa | Test: Rysunek › Średnica: Średnica: the circle - dims 0 → 1; Ctrl+Z takes it back |
| 224 | rysunek | Długość łuku | `arcLength` | 5 | działa | Test: Rysunek › Długość łuku: Długość łuku: a capsule's round end (an arc) - dims 0 → 1; Ctrl+Z takes it back |
| 225 | rysunek | Od bazy | `baseline` | 5 | działa | Test: Rysunek › Od bazy: Od bazy: the overall size, then a point - dims 0 → 1; Ctrl+Z takes it back |
| 226 | rysunek | Łańcuch | `chain` | 5 | działa | Test: Rysunek › Łańcuch: Łańcuch: the overall size, then a point - dims 0 → 1; Ctrl+Z takes it back |
| 227 | rysunek | Rzędne | `ordinate` | 5 | działa | Test: Rysunek › Rzędne: Rzędne: the origin, then two points - dims 0 → 6; Ctrl+Z ×3 takes it back |
| 228 | rysunek | Opis otworu i gwintu | `holeNote` | 5 | działa | Test: Rysunek › Opis otworu i gwintu: Opis otworu i gwintu: the circle, then where, "AB" written - shapes 0 → 1; Ctrl+Z ×2 takes it back |
| 229 | rysunek | Tabela otworów | `holeTable` | 5 | działa | Test: Rysunek › Tabela otworów: Tabela otworów: the origin, then where - holeTables 0 → 1; Ctrl+Z takes it back |
| 230 | rysunek | Znacznik środka | `center` | 5 | działa | Test: Rysunek › Znacznik środka: Znacznik środka: the circle - marks 0 → 1; Ctrl+Z takes it back |
| 231 | rysunek | Oś przez 2 punkty | `cline` | 5 | poprawione | poprawione: jak 214 – środki górnej i dolnej krawędzi walca (jego końce) są punktami do wskazania. Test: Rysunek › Oś przez 2 punkty: Oś przez 2 punkty: two points - marks 0 → 1; Ctrl+Z takes it back |
| 232 | rysunek | Oś między 2 liniami | `clineLines` | 5 | działa | Test: Rysunek › Oś między 2 liniami: Oś między 2 liniami: two opposite edges - marks 0 → 1; Ctrl+Z takes it back |
| 233 | rysunek | Znacznik przecięcia | `cross` | 5 | poprawione | poprawione: jak 214 – znacznik przecięcia krawędzi bocznej i dolnej walca. Test: Rysunek › Znacznik przecięcia: Znacznik przecięcia: two edges - marks 0 → 1; Ctrl+Z takes it back |
| 234 | rysunek | Notatka | `note` | 5 | działa | Test: Rysunek › Notatka: Notatka: a tap on the paper, "AB" written - notes 0 → 1; Ctrl+Z takes it back |
| 235 | rysunek | Odnośnik | `leader` | 5 | działa | Test: Rysunek › Odnośnik: Odnośnik: where it points, where it ends, Enter, "AB" written - shapes 0 → 1; Ctrl+Z ×2 takes it back |
| 236 | rysunek | Linia | `polyline` | 5 | działa | Test: Rysunek › Linia: Linia: three points, Enter - shapes 0 → 1; Ctrl+Z takes it back |
| 237 | rysunek | Splajn | `spline` | 5 | działa | Test: Rysunek › Splajn: Splajn: three points, Enter - shapes 0 → 1; Ctrl+Z takes it back |
| 238 | rysunek | Chmurka rewizji | `cloud` | 5 | działa | Test: Rysunek › Chmurka rewizji: Chmurka rewizji: two corners - shapes 0 → 1; Ctrl+Z takes it back |
| 239 | rysunek | Chropowatość | `surface` | 5 | działa | Test: Rysunek › Chropowatość: Chropowatość: the edge, then where, dialog OK - shapes 0 → 1; Ctrl+Z takes it back |
| 240 | rysunek | Baza | `datum` | 5 | działa | Test: Rysunek › Baza: Baza: the edge, then where, dialog OK - shapes 0 → 1; Ctrl+Z takes it back |
| 241 | rysunek | Ramka tolerancji | `fcf` | 5 | działa | Test: Rysunek › Ramka tolerancji: Ramka tolerancji: the edge, then where, dialog OK - shapes 0 → 1; Ctrl+Z takes it back |
| 242 | rysunek | Symbol spoiny | `weld` | 5 | działa | Test: Rysunek › Symbol spoiny: Symbol spoiny: the joint, then where, dialog OK - shapes 0 → 1; Ctrl+Z takes it back |
| 243 | 2D | Start › Rysuj › Linia | `LINE` | 5 | działa | Test: 2D › Start › Rysuj › Linia: Linia: Pierwszy punkt › Następny punkt - two points, Esc; one path drawn; Ctrl+Z takes it back |
| 244 | 2D | Start › Rysuj › Polilinia | `PLINE` | 5 | poprawione | poprawione: Enter po kliknięciu punktów kończy polilinię (jak przycisk Gotowe) – wcześniej pierwszy Enter przechodził do pola kąta, drugi dopiero kładł punkt, a Esc potem kasował całą polilinię. Test: 2D › Start › Rysuj › Polilinia: Polilinia: Punkt początkowy › Następny punkt - three points, Enter; one path drawn; Ctrl+Z takes it back |
| 245 | 2D | Start › Rysuj › Okrąg | `CIRCLE` | 5 | działa | Test: 2D › Start › Rysuj › Okrąg: Okrąg: Punkt środkowy › Promień - the centre, a point on it; one circle drawn; Ctrl+Z takes it back |
| 246 | 2D | Start › Rysuj › Łuk | `ARC` | 5 | działa | Test: 2D › Start › Rysuj › Łuk: Łuk: Punkt początkowy › Drugi punkt › Punkt końcowy - three points on it; one path drawn; Ctrl+Z takes it back |
| 247 | 2D | Start › Rysuj › Prostokąt | `RECTANG` | 5 | działa | Test: 2D › Start › Rysuj › Prostokąt: Prostokąt: Pierwszy narożnik › Drugi narożnik - two corners; one path drawn; Ctrl+Z takes it back |
| 248 | 2D | Start › Rysuj › Wielokąt | `POLYGON` | 5 | działa | Test: 2D › Start › Rysuj › Wielokąt: Wielokąt: Liczba boków <6> › Środek › Narożnik (wpisany) - Enter (6 sides), the centre, a corner; one path drawn; Ctrl+Z takes it back |
| 249 | 2D | Start › Rysuj › Elipsa | `ELLIPSE` | 5 | działa | Test: 2D › Start › Rysuj › Elipsa: Elipsa: Środek › Koniec pierwszej osi › Połowa długości drugiej osi - the centre, an axis' end, the other's reach; one ellipse drawn; Ctrl+Z takes it back |
| 250 | 2D | Start › Rysuj › Splajn | `SPLINE` | 5 | poprawione | poprawione: jak 244 – Enter kończy splajn. Test: 2D › Start › Rysuj › Splajn: Splajn: Pierwszy punkt › Następny punkt - four points, Enter; one path drawn; Ctrl+Z takes it back |
| 251 | 2D | Start › Rysuj › Kreskowanie | `HATCH` | 6 | działa | Test: Kreskowanie: Wskaż wnętrze obszaru (Enter: koniec) - a click inside a rectangle, Enter; objects 1 → 2; Ctrl+Z takes it back |
| 252 | 2D | Start › Modyfikuj › Przesuń | `MOVE` | 6 | działa | Test: Przesuń: Wybierz obiekty › Punkt bazowy › Drugi punkt - the line, Enter, the base point, where to; the objects changed; Ctrl+Z takes it back |
| 253 | 2D | Start › Modyfikuj › Kopiuj | `COPY` | 6 | działa | Test: Kopiuj: Wybierz obiekty › Punkt bazowy › Drugi punkt (Enter: koniec) - the line, Enter, the base point, where to; objects 1 → 2; Ctrl+Z takes it back |
| 254 | 2D | Start › Modyfikuj › Skaluj | `SCALE` | 6 | działa | Test: Skaluj: Wybierz obiekty › Punkt bazowy › Współczynnik skali - the line, Enter, the base point, 2 typed; the objects changed; Ctrl+Z takes it back |
| 255 | 2D | Start › Modyfikuj › Obróć | `ROTATE` | 6 | działa | Test: Obróć: Wybierz obiekty › Punkt bazowy › Kąt obrotu - the line, Enter, the point it turns round, 90 typed; the objects changed; Ctrl+Z takes it back |
| 256 | 2D | Start › Modyfikuj › Lustro | `MIRROR` | 6 | działa | Test: Lustro: Wybierz obiekty › Pierwszy punkt osi odbicia › Drugi punkt osi odbicia - the line, Enter, two points of the mirror line; objects 1 → 2; Ctrl+Z takes it back |
| 257 | 2D | Start › Modyfikuj › Odsunięcie | `OFFSET` | 6 | działa | Test: Odsunięcie: Obiekty do odsunięcia (Enter: koniec) › Strona odsunięcia › Obiekty do odsunięcia (Enter: koniec) - the line, Enter, the side clicked; objects 1 → 2; Ctrl+Z takes it back |
| 258 | 2D | Start › Modyfikuj › Przytnij | `TRIM` | 6 | działa | Test: Przytnij: Przytnij: kliknij fragment albo przeciągnij przez kilka - the part between two uprights clicked; objects 3 → 4; Ctrl+Z takes it back |
| 259 | 2D | Start › Modyfikuj › Zaokrąglenie | `FILLET` | 6 | działa | Test: Zaokrąglenie: Pierwszy obiekt (promień 0) › Promień zaokrąglenia <0> › Pierwszy obiekt (promień 5) › Drugi obiekt - R 5, two lines that miss each other's end; objects 2 → 3; Ctrl+Z takes it back |
| 260 | 2D | Start › Modyfikuj › Wymaż | `ERASE` | 6 | działa | Test: Wymaż: Wybierz obiekty - the line, Enter; objects 1 → 0; Ctrl+Z takes it back |
| 261 | 2D | Start › Opisy › Tekst wielowierszowy | `MTEXT` | 6 | działa | Test: Tekst wielowierszowy: Pierwszy narożnik › Przeciwległy narożnik (szerokość) › Tekst › Pierwszy narożnik - two corners, Enter (the width as clicked), AB typed, Ctrl+Enter; objects 0 → 1; Ctrl+Z takes it back |
| 262 | 2D | Start › Opisy › Wymiar liniowy | `DIMLINEAR` | 6 | działa | Test: Wymiar liniowy: Początek pierwszej linii pomocniczej albo kliknij obiekt (Enter: wskaż obiekt) › Początek drugiej linii pomocniczej › Położenie linii wymiarowej › Początek pierwszej linii pomocniczej albo kliknij obiekt (Enter: wskaż obiekt) - two ends, where the line goes; objects 1 → 2; Ctrl+Z takes it back |
| 263 | 2D | Start › Opisy › Odnośnik | `MLEADER` | 6 | działa | Test: Odnośnik: Grot strzałki › Miejsce tekstu › Następny punkt (Enter: wpisz tekst) › Tekst › Grot strzałki - the end it points at, where its text goes, Enter (the point as clicked), Enter (no more bends), AB typed, Ctrl+Enter; objects 1 → 2; Ctrl+Z takes it back |
| 264 | 2D | Start › props › Dopasuj właściwości | `MATCHPROP` | 6 | działa | Test: Dopasuj właściwości: Obiekt źródłowy › Obiekt docelowy (Enter: koniec) - a construction line, then a plain one, Enter: it takes its line; the objects changed; Ctrl+Z takes it back |
| 265 | 2D | Start › Blok › Utwórz blok | `BLOCK` | 6 | działa | Test: Utwórz blok: Zaznacz obiekty do bloku › Punkt bazowy (za który blok jest trzymany przy wstawianiu) - the line, Enter, the base point, its name, OK; the objects changed; Ctrl+Z takes it back |
| 266 | 2D | Start › Blok › Wstaw blok | `INSERT` | 6 | poprawione | poprawione: okno wstawiania bloku nie reagowało na Esc i nie miało fokusu – teraz Esc je zamyka. Test: Wstaw blok: (okno) › Punkt wstawienia (Enter: koniec) - the block's tile in its window, where it goes; objects 1 → 2; Ctrl+Z takes it back |
| 267 | 2D | Rysuj › Linie › Przełącz linie konstrukcyjne | `CONSTRUCTION` | 6 | działa | Test: Przełącz linie konstrukcyjne: Obiekty do zamiany na konstrukcyjne lub z powrotem (Enter: rysuj linie konstrukcyjne) - the line, Enter: a construction line; the objects changed; Ctrl+Z takes it back |
| 268 | 2D | Rysuj › Linie › Linia konstrukcyjna | `XLINE` | 6 | działa | Test: Linia konstrukcyjna: Punkt › Punkt przejścia (Enter: koniec) - a point and one it goes through; objects 0 → 1; Ctrl+Z takes it back |
| 269 | 2D | Rysuj › Linie › Półprosta | `RAY` | 6 | działa | Test: Półprosta: Punkt początkowy › Punkt przejścia (Enter: koniec) - where it starts, the way it goes; objects 0 → 1; Ctrl+Z takes it back |
| 270 | 2D | Rysuj › Linie › Linia styczna | `TANLINE` | 6 | działa | Test: Linia styczna: Pierwszy okrąg lub łuk › Drugi okrąg lub łuk › Pierwszy okrąg lub łuk - two circles near their tops; objects 2 → 3; Ctrl+Z takes it back |
| 271 | 2D | Rysuj › Linie › Punkt | `POINT` | 6 | działa | Test: Punkt: Punkt (Enter: koniec) - a click, Enter; objects 0 → 1; Ctrl+Z takes it back |
| 272 | 2D | Rysuj › Linie › Punkty z listy | `PTLIST` | 6 | działa | Test: Punkty z listy: Punkty, jedno x,y w linii › Jako - four points typed in its window, OK, as a polyline; objects 0 → 1; Ctrl+Z takes it back |
| 273 | 2D | Rysuj › Prostokąty i okręgi › Prostokąt ze środka | `RECTCEN` | 6 | działa | Test: Prostokąt ze środka: Środek › Narożnik - the centre, a corner; objects 0 → 1; Ctrl+Z takes it back |
| 274 | 2D | Rysuj › Prostokąty i okręgi › Prostokąt z 3 punktów | `RECT3P` | 6 | działa | Test: Prostokąt z 3 punktów: Pierwszy narożnik › Drugi narożnik (jeden bok) › Wysokość (punkt po drugiej stronie) - a side's ends, how high; objects 0 → 1; Ctrl+Z takes it back |
| 275 | 2D | Rysuj › Prostokąty i okręgi › Okrąg z 2 punktów | `CIRCLE2P` | 6 | działa | Test: Okrąg z 2 punktów: Pierwszy koniec średnicy › Drugi koniec - a diameter's ends; objects 0 → 1; Ctrl+Z takes it back |
| 276 | 2D | Rysuj › Prostokąty i okręgi › Okrąg z 3 punktów | `CIRCLE3P` | 6 | działa | Test: Okrąg z 3 punktów: Pierwszy punkt na okręgu › Drugi punkt › Trzeci punkt - three points; objects 0 → 1; Ctrl+Z takes it back |
| 277 | 2D | Rysuj › Prostokąty i okręgi › Okrąg styczny | `CIRCLETTR` | 6 | działa | Test: Okrąg styczny: Pierwszy obiekt do styczności › Drugi obiekt do styczności › Promień <10> › Pierwszy obiekt do styczności - two lines, radius 8 typed; objects 2 → 3; Ctrl+Z takes it back |
| 278 | 2D | Rysuj › Prostokąty i okręgi › Pierścień | `DONUT` | 6 | działa | Test: Pierścień: Średnica wewnętrzna <5> › Średnica zewnętrzna <10> › Środek (Enter: koniec) - the diameters as they come (Enter, Enter), where it goes; objects 0 → 1; Ctrl+Z takes it back |
| 279 | 2D | Rysuj › Łuki › Łuk ze środka | `ARCCEN` | 6 | działa | Test: Łuk ze środka: Środek › Punkt początkowy › Punkt końcowy (przeciwnie do wskazówek zegara) - the centre, the start, the end; objects 0 → 1; Ctrl+Z takes it back |
| 280 | 2D | Rysuj › Łuki › Łuk styczny | `ARCTAN` | 6 | działa | Test: Łuk styczny: Koniec linii, łuku lub polilinii, od którego kontynuować › Koniec łuku - near the line's end, where the arc goes; objects 1 → 2; Ctrl+Z takes it back |
| 281 | 2D | Rysuj › Łuki › Łuk: początek, koniec, promień | `ARCSER` | 6 | poprawione | poprawione: pytanie o promień było po angielsku (tekst z domyślną wartością w <…>) – teraz po polsku. Test: Łuk: początek, koniec, promień: Punkt początkowy › Punkt końcowy › Promień (minus: dłuższy łuk) <30> › Punkt początkowy - two ends, radius 30 typed; objects 0 → 1; Ctrl+Z takes it back |
| 282 | 2D | Rysuj › Łuki › Łuk: początek, koniec, kąt | `ARCSEA` | 6 | poprawione | poprawione: pytanie o kąt rozwarcia było po angielsku – teraz po polsku (jak 281). Test: Łuk: początek, koniec, kąt: Punkt początkowy › Punkt końcowy › Kąt rozwarcia (stopnie) <90> › Punkt początkowy - two ends, 90° typed; objects 0 → 1; Ctrl+Z takes it back |
| 283 | 2D | Rysuj › Krzywe › Krzywa przejściowa | `BLEND` | 6 | działa | Test: Krzywa przejściowa: Koniec pierwszej linii, łuku lub krzywej › Koniec drugiej - near two lines' ends; objects 2 → 3; Ctrl+Z takes it back |
| 284 | 2D | Rysuj › Krzywe › Krzywa stożkowa | `CONIC` | 6 | działa | Test: Krzywa stożkowa: Początek › Koniec › Narożnik, do którego zmierzają końce › Rho (od 0 do 1) <0.5> › Początek - start, end, the corner, rho as it comes; objects 0 → 1; Ctrl+Z takes it back |
| 285 | 2D | Rysuj › Krzywe › Spirala | `SPIRAL` | 6 | działa | Test: Spirala: Środek › Promień początkowy <0> › Odstęp między zwojami <5> › Liczba zwojów <3> › Środek - the centre, its sizes as they come; objects 0 → 1; Ctrl+Z takes it back |
| 286 | 2D | Rysuj › Krzywe › Krzywa z równania | `EQUATION` | 6 | działa | Test: Krzywa z równania: x(t) = › y(t) = › t od <0> › t do <6.2832> › Gdzie trafia jej punkt 0,0 - x(t), y(t) and t's range as they come, where 0,0 goes; objects 0 → 1; Ctrl+Z takes it back |
| 287 | 2D | Rysuj › Kształty › Szczelina | `SLOT` | 6 | działa | Test: Szczelina: Pierwszy środek › Drugi środek › Szerokość <10> › Pierwszy środek - the ends' centres, width 10 typed; objects 0 → 1; Ctrl+Z takes it back |
| 288 | 2D | Rysuj › Kształty › Rowek całkowity | `SLOTOVERALL` | 6 | działa | Test: Rowek całkowity: Pierwszy koniec › Drugi koniec › Szerokość <10> › Pierwszy koniec - the far ends, width 10 typed; objects 0 → 1; Ctrl+Z takes it back |
| 289 | 2D | Rysuj › Kształty › Rowek ze środka | `SLOTCEN` | 6 | działa | Test: Rowek ze środka: Środek rowka › Środek jednego końca › Szerokość <10> › Środek rowka - the middle, an end's centre, width 10 typed; objects 0 → 1; Ctrl+Z takes it back |
| 290 | 2D | Rysuj › Kształty › Rowek łukowy | `ARCSLOT` | 6 | działa | Test: Rowek łukowy: Środek łuku › Środek pierwszego końca › Środek drugiego końca (przeciwnie do wskazówek zegara) › Szerokość <10> › Środek łuku - the arc's centre, the two ends, width 6 typed; objects 0 → 1; Ctrl+Z takes it back |
| 291 | 2D | Modyfikuj › Przesuń › Wyrównaj | `ALIGN` | 6 | poprawione | poprawione: pytanie „Dopasować skalę?” było po angielsku – teraz po polsku. Test: Wyrównaj: Wybierz obiekty › Pierwszy punkt źródłowy › Pierwszy punkt docelowy › Drugi punkt źródłowy (Enter: tylko przesuń) › Drugi punkt docelowy › Dopasować skalę? <Nie> - the line, Enter, two pairs of points, Enter; the objects changed; Ctrl+Z takes it back |
| 292 | 2D | Modyfikuj › Przesuń › Rozciągnij | `STRETCH` | 6 | działa | Test: Rozciągnij: Pierwszy narożnik okna › Przeciwległy narożnik › Drugi punkt - a window round the right side, base point, where to; the objects changed; Ctrl+Z takes it back |
| 293 | 2D | Modyfikuj › Zmień › Przedłuż | `EXTEND` | 6 | działa | Test: Przedłuż: Przedłuż: kliknij koniec linii albo przeciągnij przez kilka - near the line's end (the upright ahead); the objects changed; Ctrl+Z takes it back |
| 294 | 2D | Modyfikuj › Zmień › Odsuń na obie strony | `OFFSETBOTH` | 6 | działa | Test: Odsuń na obie strony: Odległość odsunięcia <5> › Wybierz obiekty - 5 typed, the line, Enter; objects 1 → 3; Ctrl+Z takes it back |
| 295 | 2D | Modyfikuj › Zmień › Fazowanie | `CHAMFER` | 6 | działa | Test: Fazowanie: Pierwsza linia (1, 1) › Pierwsza długość <1> › Druga długość <5> › Pierwsza linia (5, 5) › Druga linia - D 5 and 5, two lines at a corner; objects 2 → 3; Ctrl+Z takes it back |
| 296 | 2D | Modyfikuj › Zmień › Wydłuż | `LENGTHEN` | 6 | poprawione | poprawione: pierwsze pytanie było puste (same słowa O ile/Razem) – teraz „O ile albo do jakiej długości”. Test: Wydłuż: O ile albo do jakiej długości › Długość do dodania (- skraca) <10> › Wskaż blisko zmienianego końca (Enter: koniec) - by 10, the line's end; the objects changed; Ctrl+Z takes it back |
| 297 | 2D | Modyfikuj › Zmień › Przerwij | `BREAK` | 6 | działa | Test: Przerwij: Wybierz obiekt (w miejscu początku przerwy) › Drugi punkt przerwania (@: ten sam punkt) - where the gap starts and ends; objects 1 → 2; Ctrl+Z takes it back |
| 298 | 2D | Modyfikuj › Zmień › Przerwij w punkcie | `BREAKATPOINT` | 6 | działa | Test: Przerwij w punkcie: Wybierz obiekt › Punkt przerwania - the line, where to split it; objects 1 → 2; Ctrl+Z takes it back |
| 299 | 2D | Modyfikuj › Zmień › Połącz | `JOIN` | 6 | działa | Test: Połącz: Wybierz obiekty - two lines end to end, Enter; objects 2 → 1; Ctrl+Z takes it back |
| 300 | 2D | Modyfikuj › Zmień › Zamknij szczeliny | `CLOSEGAPS` | 6 | działa | Test: Zamknij szczeliny: Wybierz obiekty › Szczeliny do <0.5> - two lines missing by 1, Enter, gaps up to 2 typed; the objects changed; Ctrl+Z takes it back |
| 301 | 2D | Modyfikuj › Zmień › Rozbij | `EXPLODE` | 7 | działa | Test: Rozbij: Wybierz obiekty - a rectangle, Enter: four lines; objects 1 → 4; Ctrl+Z takes it back |
| 302 | 2D | Modyfikuj › Więcej › Szyk | `ARRAY` | 7 | działa | Test: Szyk: Wybierz obiekty › Rodzaj szyku › Rzędy <3> › Kolumny <4> › Odstęp wierszy <9> › Odstęp kolumn <9> › Wybierz obiekty - a circle, Enter, rectangular, the counts and spacing as they come; objects 1 → 12; Ctrl+Z takes it back |
| 303 | 2D | Modyfikuj › Więcej › Podziel | `DIVIDE` | 7 | działa | Test: Podziel: Wybierz obiekt › Liczba odcinków <4> - the line, 4 parts typed: three points; objects 1 → 4; Ctrl+Z takes it back |
| 304 | 2D | Modyfikuj › Więcej › Odmierz | `MEASURE` | 7 | działa | Test: Odmierz: Wybierz obiekt › Długość odcinka <10> - the line (40 long), every 10 typed: three points; objects 1 → 4; Ctrl+Z takes it back |
| 305 | 2D | Modyfikuj › Więcej › Usuń duplikaty | `OVERKILL` | 7 | działa | Test: Usuń duplikaty: Wybierz obiekty (Enter: wszystko) - two same lines, Enter (everything); objects 2 → 1; Ctrl+Z takes it back |
| 306 | 2D | Modyfikuj › Kolejność rysowania › Kolejność rysowania | `DRAWORDER` | 7 | działa | Test: Kolejność rysowania: Wybierz obiekty › Jak ułożyć <Przód> - the line, Enter, to the front; the objects changed; Ctrl+Z takes it back |
| 307 | 2D | Modyfikuj › Kolejność rysowania › Teksty i wymiary na wierzch | `TEXTTOFRONT` | 7 | działa | Test: TEXTTOFRONT: (od razu) - a rectangle put over a text (draw order): the text to the front; the objects changed; Ctrl+Z takes it back |
| 308 | 2D | Modyfikuj › Kolejność rysowania › Kreskowania pod spód | `HATCHTOBACK` | 7 | działa | Test: HATCHTOBACK: (od razu) - a hatch drawn over a line: under it; the objects changed; Ctrl+Z takes it back |
| 309 | 2D | Modyfikuj › Grupy › Grupa | `GROUP` | 7 | działa | Test: Grupa: Zaznacz obiekty do zgrupowania › Nazwa grupy - a line and a circle, Enter, the name Para; the objects changed; Ctrl+Z takes it back |
| 310 | 2D | Modyfikuj › Grupy › Rozgrupuj | `UNGROUP` | 7 | poprawione | poprawione: przy oknie 1600 px grupa „Grupy” na karcie Modyfikuj wychodziła poza ekran (Rozgrupuj i Edycja grupy nieosiągalne) – wstążka dopasowywała się do angielskich, krótszych nazw, zanim przyszło tłumaczenie; teraz dopasowuje się jeszcze raz po nim. Test: Rozgrupuj: Zaznacz grupy do rozbicia - the group, Enter; the objects changed; Ctrl+Z takes it back |
| 311 | 2D | Modyfikuj › Grupy › Edycja grupy | `GROUPEDIT` | 7 | poprawione | poprawione: jak 310 – przycisk był poza ekranem. Test: Edycja grupy: Wskaż obiekt grupy › "ara" (Enter: koniec) › Nowa nazwa › "Dwa" (Enter: koniec) - the group, rename to Dwa, Enter; the objects changed; Ctrl+Z takes it back |
| 312 | 2D | Wstaw › Odniesienie › Obraz | `IMAGEATTACH` | 7 | działa | Test: Obraz: Lewy dolny narożnik › Szerokość (drugi narożnik albo wpisz) - a picture picked in the file window, where it goes, how wide; objects 0 → 1; Ctrl+Z takes it back |
| 313 | 2D | Wstaw › Odniesienie › Otwórz DXF / DWG | `DXFIN` | 7 | działa | Test: DXFIN: (od razu) - a DXF file (a line) picked in the file window; objects 0 → 1; Ctrl+Z takes it back |
| 314 | 2D | Wstaw › Zawartość › Tabela | `TABLE` | 7 | działa | Test: Tabela: Kolumny <3> › Lewy górny narożnik - 3 columns, 4 rows as they come, where it goes; objects 0 → 1; Ctrl+Z takes it back |
| 315 | 2D | Opisy › Wymiary › Wymiar wyrównany | `DIMALIGNED` | 7 | działa | Test: Wymiar wyrównany: Początek pierwszej linii pomocniczej albo kliknij obiekt (Enter: wskaż obiekt) › Początek drugiej linii pomocniczej › Położenie linii wymiarowej › Początek pierwszej linii pomocniczej albo kliknij obiekt (Enter: wskaż obiekt) - a slanted line's ends, where the dimension goes; objects 1 → 2; Ctrl+Z takes it back |
| 316 | 2D | Opisy › Wymiary › Wymiar kątowy | `DIMANGULAR` | 7 | działa | Test: Wymiar kątowy: Wybierz linię lub łuk › Wybierz drugą linię › Położenie łuku › Wybierz linię lub łuk - two lines from a corner, where the arc goes; objects 2 → 3; Ctrl+Z takes it back |
| 317 | 2D | Opisy › Wymiary › Wymiar promienia | `DIMRADIUS` | 7 | działa | Test: Wymiar promienia: Wybierz łuk lub okrąg › Położenie linii wymiarowej › Wybierz łuk lub okrąg - the circle, where the text goes; objects 1 → 2; Ctrl+Z takes it back |
| 318 | 2D | Opisy › Wymiary › Wymiar średnicy | `DIMDIAMETER` | 7 | działa | Test: Wymiar średnicy: Wybierz łuk lub okrąg › Położenie linii wymiarowej › Wybierz łuk lub okrąg - the circle, where the text goes; objects 1 → 2; Ctrl+Z takes it back |
| 319 | 2D | Opisy › Wymiary › Wymiar długości łuku | `DIMARC` | 7 | działa | Test: Wymiar długości łuku: Wybierz łuk › Położenie łuku › Wybierz łuk - an arc, where the dimension goes; objects 1 → 2; Ctrl+Z takes it back |
| 320 | 2D | Opisy › Wymiary › Wymiar współrzędnych | `DIMORDINATE` | 7 | działa | Test: Wymiar współrzędnych: Początek (0,0) › Punkt elementu (Enter: koniec) › Koniec odnośnika › Punkt elementu (Enter: koniec) - the origin, the line's end, where the leader goes, Enter; objects 1 → 2; Ctrl+Z takes it back |
| 321 | 2D | Opisy › Wymiary › Wymiar łańcuchowy | `DIMCONTINUE` | 7 | działa | Test: Wymiar łańcuchowy: Początek drugiej linii pomocniczej (Enter: koniec) - after a dimension: the next point, Enter; objects 2 → 3; Ctrl+Z takes it back |
| 322 | 2D | Opisy › Wymiary › Wymiar od bazy | `DIMBASELINE` | 7 | działa | Test: Wymiar od bazy: Początek drugiej linii pomocniczej (Enter: koniec) - after a dimension: the next point, Enter; objects 2 → 3; Ctrl+Z takes it back |
| 323 | 2D | Opisy › Tekst › Tekst | `TEXT` | 7 | działa | Test: Tekst: Punkt początkowy (left, 2.5) › Tekst (Enter w pustej linii: koniec) › Punkt początkowy (left, 2.5) - where, AB, Enter on an empty line; objects 0 → 1; Ctrl+Z takes it back |
| 324 | 2D | Opisy › Tekst › Chmurka rewizji | `REVCLOUD` | 7 | działa | Test: Chmurka rewizji: Pierwszy narożnik › Przeciwległy narożnik › Pierwszy narożnik - two corners; objects 0 → 1; Ctrl+Z takes it back |
| 325 | 2D | Opisy › Tekst › Znajdź i zamień | `FIND` | 7 | działa | Test: Znajdź i zamień: Znajdź › Zastąp - AB found, CD typed for it; the objects changed; Ctrl+Z takes it back |
| 326 | 2D | Opisy › Odnośniki › Dodaj linię odniesienia | `LEADERADD` | 7 | działa | Test: Dodaj linię odniesienia: Wskaż odnośnik › Grot strzałki (Enter: koniec) - the leader, another arrow point, Enter; the objects changed; Ctrl+Z takes it back |
| 327 | 2D | Opisy › Odnośniki › Usuń linię odniesienia | `LEADERREMOVE` | 7 | działa | Test: Usuń linię odniesienia: Wskaż odnośnik › Strzałka do usunięcia (Enter: koniec) › Wskaż odnośnik - the leader, the second arrow, Enter; the objects changed; Ctrl+Z takes it back |
| 328 | 2D | Opisy › Środki › Znacznik środka | `CENTERMARK` | 7 | działa | Test: Znacznik środka: Okręgi i łuki - the circle, Enter; objects 1 → 3; Ctrl+Z takes it back |
| 329 | 2D | Opisy › Środki › Linia środkowa | `CENTERLINE` | 7 | działa | Test: Linia środkowa: Pierwsza linia › Druga linia › Pierwsza linia - two lines side by side; objects 2 → 3; Ctrl+Z takes it back |
| 330 | 2D | Warstwy › Warstwy › Warstwy | `LAYER` | 7 | działa | Test: LAYER: (od razu) - the layers' list opened; the drawing as it was, said "Kontury" |
| 331 | 2D | Warstwy › Warstwy › Ustaw warstwę obiektu jako bieżącą | `LAYMCUR` | 7 | działa | Test: Ustaw warstwę obiektu jako bieżącą: Wybierz obiekt, którego warstwa stanie się bieżącą - the line on Środek: Środek is current; the objects changed; Ctrl+Z takes it back |
| 332 | 2D | Warstwy › Warstwy › Przenieś na warstwę | `LAYMCH` | 7 | poprawione | poprawione: wpisana nazwa warstwy tak, jak ją widać (np. „Środek”) dawała „Brak warstwy o nazwie Środek” – teraz przyjmowana jest też nazwa pokazywana po polsku, bez względu na wielkość liter. Test: Przenieś na warstwę: Wybierz obiekty › Obiekt na warstwie docelowej - the line on 0, Enter, the one on Środek; the objects changed; Ctrl+Z takes it back |
| 333 | 2D | Warstwy › Warstwy › Izoluj warstwy | `LAYISO` | 7 | działa | Test: Izoluj warstwy: Wybierz obiekty - the line on Środek, Enter: only Środek shown; objects 2 → 1; Ctrl+Z takes it back |
| 334 | 2D | Warstwy › Warstwy › Cofnij izolację warstw | `LAYUNISO` | 7 | działa | Test: LAYUNISO: (od razu) - after Środek was isolated: all back; objects 1 → 2; Ctrl+Z takes it back |
| 335 | 2D | Warstwy › Warstwy › Wyłącz warstwę | `LAYOFF` | 7 | działa | Test: Wyłącz warstwę: Wybierz obiekt na warstwie (Enter: koniec) - the line on Środek: Środek off; objects 2 → 1; Ctrl+Z takes it back |
| 336 | 2D | Warstwy › Warstwy › Wszystkie warstwy włączone | `LAYON` | 7 | działa | Test: LAYON: (od razu) - after Środek was turned off: all on; objects 1 → 2; Ctrl+Z takes it back |
| 337 | 2D | Warstwy › Warstwy › Zamroź warstwę | `LAYFRZ` | 7 | działa | Test: Zamroź warstwę: Wybierz obiekt na warstwie (Enter: koniec) - the line on Środek: Środek frozen; objects 2 → 1; Ctrl+Z takes it back |
| 338 | 2D | Warstwy › Warstwy › Zablokuj warstwę | `LAYLCK` | 7 | działa | Test: Zablokuj warstwę: Wybierz obiekt na warstwie (Enter: koniec) - the line on Środek: Środek locked; the objects changed; Ctrl+Z takes it back |
| 339 | 2D | Warstwy › Warstwy › Odblokuj warstwę | `LAYULK` | 7 | działa | Test: Odblokuj warstwę: Wybierz obiekt na warstwie (Enter: koniec) - after Środek was locked: its line, Enter; the objects changed; Ctrl+Z takes it back |
| 340 | 2D | Warstwy › Wygląd › Właściwości | `PROPERTIES` | 7 | działa | Test: PROPERTIES: (od razu) - its panel, the line clicked: its properties shown; the drawing as it was, said "Linia Warstwa 0 Kolor JakWarstwa Rodzaj linii JakWarstwa Grubość linii JakWarstwa" |
| 341 | 2D | Zapytania › Pomiar › Szybki pomiar | `QMEASURE` | 7 | działa | Test: Szybki pomiar: Prowadź nad obiektami (klik: zapisz, Enter lub Esc: koniec) - the line clicked: its length 40; the drawing as it was, said "40" |
| 342 | 2D | Zapytania › Pomiar › Odległość | `DIST` | 7 | działa | Test: Odległość: Pierwszy punkt › Drugi punkt - two points 30 and 40 apart: 50; the drawing as it was, said "50" |
| 343 | 2D | Zapytania › Pomiar › Zmierz promień | `MEASURERADIUS` | 7 | działa | Test: Zmierz promień: Wybierz łuk lub okrąg - a circle of radius 10; the drawing as it was, said "10" |
| 344 | 2D | Zapytania › Pomiar › Zmierz kąt | `MEASUREANGLE` | 7 | działa | Test: Zmierz kąt: Wskaż linię (Enter: trzy punkty) › Wybierz drugą linię - two lines at a right angle: 90; the drawing as it was, said "90" |
| 345 | 2D | Zapytania › Pomiar › Długość razem | `MEASURELENGTH` | 7 | działa | Test: Długość razem: Zaznacz obiekty do zsumowania - lines 40 and 20 long: 60; the drawing as it was, said "60" |
| 346 | 2D | Zapytania › Informacje › Pole | `AREA` | 7 | działa | Test: Pole: Pierwszy narożnik › Wybierz zamknięty obiekt - a 40×30 rectangle: 1200; the drawing as it was, said "1200" |
| 347 | 2D | Zapytania › Informacje › Współrzędne punktu | `ID` | 7 | działa | Test: Współrzędne punktu: Punkt - a click at (20, 30); the drawing as it was, said "20, Y = 30" |
| 348 | 2D | Zapytania › Informacje › Lista | `LIST` | 7 | działa | Test: Lista: Wybierz obiekty - the line, Enter: what it is, 40 long; the drawing as it was, said "40" |
| 349 | 2D | Widok › Powiększanie › Powiększanie | `ZOOM` | 7 | działa | Test: Powiększanie: Pierwszy narożnik okna - All: the whole drawing in view; the drawing as it was, said "X" |
| 350 | 2D | Widok › Zaznacz › Zaznacz wszystko | `SELECTALL` | 7 | działa | Test: SELECTALL: (od razu) - everything picked; the drawing as it was, said "2" |
| 351 | 2D | Widok › Zaznacz › Zaznacz podobne | `SELECTSIMILAR` | 8 | działa | Test: SELECTSIMILAR: (od razu) - a line picked first, the button: both lines picked, the circle not; the drawing as it was, said "2 zaznaczono" |
| 352 | 2D | Widok › Rysunek › Jednostki i style | `UNITS` | 8 | działa | Test: UNITS: (od razu) - the drawing's settings shown: text height, linetype scale, the dimension style; the drawing as it was, said "STYL WYMIAROWANIA Styl (niezapisany) Wysokość tekstu Wielkość strzałek Miejsca po przecinku (dokładność) Skala ogólna Odsunięcie linii pomocniczej Wysunięcie za linię wymiarową Groty strzałek Zamknięte wypełnione Przecinek dziesiętny Po wartości Obiekty 0 2 zaznaczono Właściwości Nic nie zaznaczono. Dotknij obiektów (lub przeciągnij okno: od lewej do prawej bierze to, co w całości w środku; od prawej do lewej - to, czego dotyka). Tu pokażą się ich właściwości. RYSUNEK Wysokość tekstu Skala rodzaju linii STYL WYMIAROWANIA Styl (niezapisany) Wysokość tekstu" |
| 353 | 2D | Widok › Rysunek › Cofnij | `UNDO` | 8 | działa | Test: UNDO: (od razu) - after a line: the button takes it away; objects 1 → 0; Ctrl+Y brings it back |
| 354 | 2D | Widok › Rysunek › Ponów | `REDO` | 8 | działa | Test: REDO: (od razu) - a line drawn and taken back (Ctrl+Z): the button brings it again; objects 0 → 1 |
| 355 | 2D | Widok › Pliki › Drukuj | `PLOT` | 8 | działa | Test: PLOT: (od razu) - its window (paper, what to print, scale, preview), Anuluj; the drawing as it was, said "Rozmiar" |
| 356 | 2D | Widok › Pliki › Zapisz DXF | `DXFOUT` | 8 | poprawione | poprawione: plik nazywał się „Untitled.dxf" – teraz „Bez nazwy.dxf" (tak samo Zapisz SVG i tytuł wydruku 2D). Test: DXFOUT: (od razu) - a line, the button; the drawing as it was, said "" |
| 357 | 2D | Inne (wiersz poleceń) › Powiększenie na skok kółka | `ZOOMFACTOR` | 8 | działa | Test: ZOOMFACTOR: Powiększenie na skok kółka (od 3 do 100) <50> › Powiększenie na skok kółka (od 3 do 100) <30> - typed ZOOMFACTOR, 30; asked again it offers <30>; 50 put back; the drawing as it was, said "Powiększenie na skok kółka" |
| 358 | okno | Ustawienia (każda sekcja) | `settings` | 8 | poprawione | poprawione: „Polski" przy wyborze języka liczyło się jako tekst bez tłumaczenia. Test: Więcej › Ustawienia aplikacji: Ekran, Sterowanie, Projekt, Aplikacja - each opened, its own settings shown, no English; Esc closes it |
| 359 | okno | Przeglądarka | `browserTree` | 8 | działa | Test: Przeglądarka on the top bar: hides it and shows it again; after a box it lists "Bryły (1)" |
| 360 | okno | Historia | `history` | 8 | działa | Test: Historia on the top bar: after a box it lists "Prostopadłościan 01"; the button again closes it |
| 361 | okno | Zmienne (okno listy) | `varList` | 8 | działa | Test: Więcej › Zmienne, Nowa zmienna, grubosc = 5, OK; then Zmienne at the left opens the list (🗑 = 5 mm · nieużywana / / / = 5 mm · nieużywana / · nieużyw…), again closes it |
| 362 | okno | Kalkulator | `calculator` | 8 | działa | Test: Kalkulator at the left: 2+3*4 typed, Enter: 14; × closes it |
| 363 | okno | Koło skrótów (S) | `radial` | 8 | działa | Test: S over the model: the wheel (Szkic Utwórz › Modyfikuj › Połącz › Przekształć › Konstrukcja › Swobod…); Esc closes it |
| 364 | okno | Edycja pasków bocznych i górnego | `barsEdit` | 8 | poprawione | poprawione: Esc nie zamykał okna (ani Obszarów roboczych, ani narzędzi wstążki) – teraz zamyka, jak inne okna; objaśnienie na dole okna było po angielsku – teraz po polsku. Test: Więcej › Dostosuj paski: the left, right and top bars, a bar of your own, how they move and look; Esc and Gotowe close it |
| 365 | okno | Edycja wstążki | `ribbonEdit` | 8 | działa | Test: the ribbon's ✎: "Rozmieszczanie narzędzi: przeciągnij narzędzie w inne miejsc…" - the tools can be dragged, × takes one off, + adds; Gotowe ends it |
| 366 | okno | Karty projektów | `tabs` | 8 | działa | Test: a box, + by the 3D/2D switch: a new empty project, the first one's tab beside it; its tab brings the box back; the other tab's × closes it |
| 367 | okno | Okno projektów | `projects` | 8 | działa | Test: Plik › Otwórz…: the Projekty window (Projekty Pełny ekran Nowy projekt Otwórz plik… Importuj model Bęben Ot…); × closes it |
| 368 | okno | Zapisz | `save` | 8 | poprawione | poprawione: plik nazywał się „Untitled.super" – teraz „Bez nazwy.super" (projekt bez nazwy, także Zapisz jako). Test: Ctrl+S: the project saved, Bez nazwy.super (2356 B) |
| 369 | okno | Zapisz jako | `saveAs` | 8 | poprawione | poprawione: jak 368. Test: Plik › Zapisz jako…: Bez nazwy.super (1885 B) |
| 370 | okno | Otwórz | `open` | 8 | działa | Test: Plik › Otwórz…, Otwórz plik…: the project saved by Ctrl+S picked - its box is back (1 body) |
| 371 | okno | Importuj plik | `import` | 8 | działa | Test: Plik › Importuj plik…: an STL (a tetrahedron) picked - bodies 1 → 2 |
| 372 | okno | Eksport STEP | `export-step` | 8 | poprawione | poprawione: plik nazywał się „Untitled.step" – teraz „Bez nazwy.step" (gdy w pliku jest więcej niż jedna bryła albo żadna). Test: Plik › Eksportuj › STEP: Bez nazwy.step (25818 B, ISO-10303-21) |
| 373 | okno | Eksport STL | `export-stl` | 8 | poprawione | poprawione: jak 372 („Untitled.stl"). Test: Plik › Eksportuj › STL: Bez nazwy.stl (884 B) |
| 374 | okno | Eksport 3MF | `export-3mf` | 8 | poprawione | poprawione: jak 372 („Untitled.3mf"). Test: Plik › Eksportuj › 3MF: Bez nazwy.3mf (6773 B, a zip) |
| 375 | okno | Eksport DXF | `export-dxf` | 8 | działa | Test: the drawing (Więcej › BIM › Rysunki), DXF on its bar: Bez nazwy.dxf (13308 B) |
| 376 | okno | Eksport DWG | `export-dwg` | 8 | nie dotyczy | nie dotyczy: program nie zapisuje DWG – DWG tylko się otwiera (otwartym czytnikiem LibreDWG), rysunki zapisuje się jako DXF. Test: nie dotyczy: DWG is read only (opened through the open LibreDWG reader); drawings are saved as DXF - Eksportuj has STL / STEP / 3MF / GLB / USDZ / Każda bryła osobno…, no DWG |
| 377 | okno | Eksport SVG | `export-svg` | 8 | poprawione | poprawione: plik nazywał się „Bez nazwy - drawing.svg" – teraz „Bez nazwy - rysunek.svg" (tak samo inne pobierane pliki z dopiskiem: film poklatkowy, lista części, w AR). Test: the drawing, SVG on its bar: Bez nazwy - rysunek.svg (13466 B) |
| 378 | okno | Eksport PDF | `export-pdf` | 8 | działa | Test: the drawing, Drukuj / PDF: its window (Drukuj × PAPIER Rozmiar ISO A3 - 297 × 420 mm ▾ Or…), Drukuj / PDF hands it to the system's print (Save as PDF there) |
| 379 | okno | Wydruk | `print` | 8 | działa | Test: Więcej › Drukuj / Udostępnij: Drukuj / Udostępnij Gotowe do druku: wszystkie bryły (2) są zamknięte i pełne. Rozmiar: 20…; × closes it |
| 380 | okno | Synchronizacja (tylko otwarcie okna) | `sync` | 8 | działa | Test: Plik › Synchronizacja i wysyłanie…: Synchronizacja i wysyłanie Synchronizacja między moimi urządzeniami Sparuj to ur…; closed, nothing sent |
| 381 | okno | Aktualizacje (tylko okno) | `updates` | 8 | działa | Test: Więcej › Aktualizuj: Aktualizuj Aktualizacje z GitHuba Masz najnowszą wersję (1.10.40.0). Sprawdź akt…; closed, nothing installed |
| 382 | okno | O programie | `about` | 8 | poprawione | poprawione (po partii 8, na prośbę właściciela): treść okna była README po angielsku – teraz polska kopia `README.pl.md` i `THIRD-PARTY-NOTICES.pl.md` (teksty licencji zostają w oryginale); po angielsku w aplikacji nadal angielskie README. Test: Więcej › O aplikacji: polski tekst („Darmowy program CAD 3D…", „Informacje prawne", „Kod innych autorów"), bez angielskiego; Esc zamyka |
