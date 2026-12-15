# Testy narzędzi - spis i postęp

Spis zrobiony 15.12.2026 z samego programu (drzewo narzędzi `allTools()`, narzędzia szkicu z paska w szkicu, polecenia 2D z `COMMANDS` w układzie wstążki `RIBBON`, pozycje menu Plik i Więcej, sekcje Ustawień) - zasady w `ZADANIE-TESTY-NARZEDZI.md`. **Numery są stałe - nie przenumerowywać.** Nowe narzędzia dopisywać na końcu.

Razem: **404** pozycji = 9 partii po 50.

## Postęp

| Partia | Zakres | Stan | Commit |
|---|---|---|---|
| 1 | 1–50 (3D) | — | |
| 2 | 51–100 (3D) | — | |
| 3 | 101–150 (3D, szkic) | — | |
| 4 | 151–200 (szkic) | — | |
| 5 | 201–250 (szkic, 2D) | — | |
| 6 | 251–300 (2D) | — | |
| 7 | 301–350 (2D, okno) | — | |
| 8 | 351–400 (okno) | — | |
| 9 | 401–404 (okno) | — | |

Wynik: `—` (jeszcze nie), `działa`, `poprawione`, `nie działa`, `nie dotyczy`.

## Spis

| Nr | Obszar | Narzędzie (nazwa w programie) | Id / polecenie | Partia | Wynik | Uwagi |
|---|---|---|---|---|---|---|
| 1 | 3D | Szkic | `sketch` | 1 | — | skrót: S |
| 2 | 3D | Utwórz > Wyciągnij | `extrude` | 1 | — |  |
| 3 | 3D | Utwórz > Obrót | `revolve` | 1 | — |  |
| 4 | 3D | Utwórz > Przeciągnięcie | `sweep` | 1 | — |  |
| 5 | 3D | Utwórz > Rura | `pipe` | 1 | — |  |
| 6 | 3D | Utwórz > Przejście | `loft` | 1 | — |  |
| 7 | 3D | Utwórz > Otwór | `hole` | 1 | — |  |
| 8 | 3D | Utwórz > Gwint | `threadC` | 1 | — |  |
| 9 | 3D | Utwórz > Bryły podstawowe > Prostopadłościan | `prim-box` | 1 | — |  |
| 10 | 3D | Utwórz > Bryły podstawowe > Walec | `prim-cylinder` | 1 | — |  |
| 11 | 3D | Utwórz > Bryły podstawowe > Stożek | `prim-cone` | 1 | — |  |
| 12 | 3D | Utwórz > Bryły podstawowe > Kula | `prim-sphere` | 1 | — |  |
| 13 | 3D | Utwórz > Bryły podstawowe > Torus | `prim-torus` | 1 | — |  |
| 14 | 3D | Utwórz > Bryły podstawowe > Zwój | `prim-coil` | 1 | — |  |
| 15 | 3D | Utwórz > Bryły podstawowe > Tuleja | `prim-tube` | 1 | — |  |
| 16 | 3D | Utwórz > Bryły podstawowe > Graniastosłup | `prim-prism` | 1 | — |  |
| 17 | 3D | Utwórz > Bryły podstawowe > Ostrosłup | `prim-pyramid` | 1 | — |  |
| 18 | 3D | Utwórz > Bryły podstawowe > Klin | `prim-wedge` | 1 | — |  |
| 19 | 3D | Utwórz > Bryły podstawowe > Kapsuła | `prim-capsule` | 1 | — |  |
| 20 | 3D | Utwórz > Bryły podstawowe > Elipsoida | `prim-ellipsoid` | 1 | — |  |
| 21 | 3D | (separator w menu) | `---create1` | 1 | nie dotyczy | to nie narzędzie, tylko kreska w menu |
| 22 | 3D | Utwórz > Pchnij/ciągnij | `pressPull` | 1 | — |  |
| 23 | 3D | Utwórz > Połącz | `combine` | 1 | — |  |
| 24 | 3D | Utwórz > Podziel bryłę | `splitBodyC` | 1 | — |  |
| 25 | 3D | Utwórz > Podziel powierzchnię | `splitFace` | 1 | — |  |
| 26 | 3D | Utwórz > Skorupa | `shellC` | 1 | — |  |
| 27 | 3D | Utwórz > Zaokrąglenie | `filletC` | 1 | — |  |
| 28 | 3D | Utwórz > Fazowanie | `chamferC` | 1 | — |  |
| 29 | 3D | Utwórz > Wręg | `lip` | 1 | — |  |
| 30 | 3D | Utwórz > Słupek | `boss` | 1 | — |  |
| 31 | 3D | Utwórz > Zatrzask | `snap` | 1 | — |  |
| 32 | 3D | Utwórz > Żebro | `rib` | 1 | — |  |
| 33 | 3D | Utwórz > Kołnierz | `flangeC` | 1 | — |  |
| 34 | 3D | Utwórz > Zawinięcie | `hemC` | 1 | — |  |
| 35 | 3D | Utwórz > Rozwinięcie | `flatC` | 1 | — |  |
| 36 | 3D | Utwórz > Ramka | `frame` | 1 | — |  |
| 37 | 3D | Utwórz > Lista cięcia | `cutList` | 1 | — |  |
| 38 | 3D | Utwórz > Część znormalizowana | `stdPart` | 1 | — |  |
| 39 | 3D | Utwórz > Śruba i nakrętka | `bolt` | 1 | — |  |
| 40 | 3D | Utwórz > Pasowania (ISO 286) | `fits` | 1 | — |  |
| 41 | 3D | Utwórz > Koło zębate | `gear` | 1 | — |  |
| 42 | 3D | Utwórz > Kształtka rurowa | `fitting` | 1 | — |  |
| 43 | 3D | Utwórz > Sprężyna | `spring` | 1 | — |  |
| 44 | 3D | Utwórz > Koło łańcuchowe i łańcuch | `sprocket` | 1 | — |  |
| 45 | 3D | Utwórz > Koła pasowe i pasek | `pulley` | 1 | — |  |
| 46 | 3D | Utwórz > Radełkowanie | `knurl` | 1 | — |  |
| 47 | 3D | Utwórz > Zawias drukowany w całości | `hinge` | 1 | — |  |
| 48 | 3D | Utwórz > Podpory do druku | `supports` | 1 | — |  |
| 49 | 3D | Utwórz > Forma | `mold` | 1 | — |  |
| 50 | 3D | Utwórz > Podział do druku | `printSplit` | 1 | — |  |
| 51 | 3D | Utwórz > Frezowanie 2.5D | `mill` | 2 | — |  |
| 52 | 3D | Utwórz > Laser / rozkrój | `cutLayout` | 2 | — |  |
| 53 | 3D | Utwórz > Połączenie na wczepy / jaskółczy ogon | `boxJoint` | 2 | — |  |
| 54 | 3D | Utwórz > Zawias giętki | `livingHinge` | 2 | — |  |
| 55 | 3D | Utwórz > Chropowatość | `texture` | 2 | — |  |
| 56 | 3D | Utwórz > Wypełnienie (gyroid, plaster miodu) | `infill` | 2 | — |  |
| 57 | 3D | Utwórz > Orientacja druku | `printOrient` | 2 | — |  |
| 58 | 3D | Modyfikuj > Zaokrąglenie | `fillet` | 2 | — |  |
| 59 | 3D | Modyfikuj > Fazowanie | `chamfer` | 2 | — |  |
| 60 | 3D | Modyfikuj > Skorupa | `shell` | 2 | — |  |
| 61 | 3D | Modyfikuj > Odsuń ścianę | `offsetFace` | 2 | — |  |
| 62 | 3D | Modyfikuj > Pochylenie | `draft` | 2 | — |  |
| 63 | 3D | Modyfikuj > Pogrub | `thick` | 2 | — |  |
| 64 | 3D | Modyfikuj > Odsuń krawędź | `offsetEdge` | 2 | — |  |
| 65 | 3D | Modyfikuj > Gwint | `thread` | 2 | — |  |
| 66 | 3D | Modyfikuj > Owiń i wytłocz | `wrap` | 2 | — |  |
| 67 | 3D | Modyfikuj > Napraw > Wypełnienie | `fillNetwork` | 2 | — |  |
| 68 | 3D | Modyfikuj > Napraw > Wypełnij do płaszczyzny | `fillToPlane` | 2 | — |  |
| 69 | 3D | Modyfikuj > Napraw > Napraw bryłę | `repair` | 2 | — |  |
| 70 | 3D | Modyfikuj > Zastąp ścianę | `replace` | 2 | — |  |
| 71 | 3D | Połącz > Suma | `union` | 2 | — |  |
| 72 | 3D | Połącz > Odejmij | `subtract` | 2 | — |  |
| 73 | 3D | Połącz > Część wspólna | `intersect` | 2 | — |  |
| 74 | 3D | Połącz > Podziel bryłę | `split` | 2 | — |  |
| 75 | 3D | Przekształć > Przesuń > Przesuń/obróć | `move` | 2 | — | skrót: M |
| 76 | 3D | Przekształć > Przesuń > Przesuń o wektor | `translate` | 2 | — |  |
| 77 | 3D | Przekształć > Przesuń > Obróć wokół osi | `rotate` | 2 | — |  |
| 78 | 3D | Przekształć > Skaluj | `scale` | 2 | — |  |
| 79 | 3D | Przekształć > Skaluj krawędź | `scaleEdge` | 2 | — |  |
| 80 | 3D | Przekształć > Lustro | `mirror` | 2 | — |  |
| 81 | 3D | Przekształć > Szyk > Liniowy | `linear` | 2 | — |  |
| 82 | 3D | Przekształć > Szyk > Kołowy | `circular` | 2 | — |  |
| 83 | 3D | Przekształć > Szyk > Z listy (CSV) | `listPattern` | 2 | — |  |
| 84 | 3D | Konstrukcja > Płaszczyzna > Płaszczyzna odsunięta | `offset` | 2 | — |  |
| 85 | 3D | Konstrukcja > Płaszczyzna > Płaszczyzna środkowa | `mid` | 2 | — |  |
| 86 | 3D | Konstrukcja > Płaszczyzna > Przez 3 punkty | `3pt` | 2 | — |  |
| 87 | 3D | Konstrukcja > Płaszczyzna > Na krzywej w punkcie | `curve` | 2 | — |  |
| 88 | 3D | Konstrukcja > Płaszczyzna > Prostopadła do krawędzi w punkcie | `perp` | 2 | — |  |
| 89 | 3D | Konstrukcja > Płaszczyzna > Przez krawędź pod kątem | `angle` | 2 | — |  |
| 90 | 3D | Konstrukcja > Płaszczyzna > Równoległa do ściany w punkcie | `parallel` | 2 | — |  |
| 91 | 3D | Konstrukcja > Oś > Prostopadła do ściany | `axisFace` | 2 | — |  |
| 92 | 3D | Konstrukcja > Oś > Wzdłuż krawędzi | `axisEdge` | 2 | — |  |
| 93 | 3D | Konstrukcja > Oś > Walec / stożek | `axisRound` | 2 | — |  |
| 94 | 3D | Konstrukcja > Oś > Od punktu do punktu | `axis2pt` | 2 | — |  |
| 95 | 3D | Konstrukcja > Oś > Przecięcie 2 płaszczyzn | `axisPlanes` | 2 | — |  |
| 96 | 3D | Konstrukcja > Punkt | `cpoint` | 2 | — |  |
| 97 | 3D | Swobodna forma > Prostopadłościan | `ff-box` | 2 | — |  |
| 98 | 3D | Swobodna forma > Kula | `ff-sphere` | 2 | — |  |
| 99 | 3D | Swobodna forma > Walec | `ff-cylinder` | 2 | — |  |
| 100 | 3D | Swobodna forma > Torus | `ff-torus` | 2 | — |  |
| 101 | 3D | Swobodna forma > Powierzchnia | `ff-plane` | 3 | — |  |
| 102 | 3D | Swobodna forma > Swobodna ściana | `faceFreeform` | 3 | — |  |
| 103 | 3D | Swobodna forma > Połącz | `connect` | 3 | — |  |
| 104 | 3D | Więcej > Sprawdź > Właściwości fizyczne | `massProps` | 3 | — |  |
| 105 | 3D | Więcej > Sprawdź > Kolizje | `interference` | 3 | — |  |
| 106 | 3D | Więcej > Sprawdź > Łańcuch wymiarowy | `stackup` | 3 | — |  |
| 107 | 3D | Więcej > Wstaw > Obraz na płaszczyźnie | `image` | 3 | — |  |
| 108 | 3D | Więcej > Wstaw > Plik | `file` | 3 | — |  |
| 109 | 3D | Więcej > Wstaw > Projekt | `project` | 3 | — |  |
| 110 | 3D | Więcej > Wstaw > Obraz referencyjny | `refImage` | 3 | — |  |
| 111 | 3D | Więcej > Wstaw > Przeglądarka | `browser` | 3 | — |  |
| 112 | 3D | Więcej > BIM > Materiały | `bimMaterials` | 3 | — |  |
| 113 | 3D | Więcej > BIM > Arkusz techniczny | `bimSheet` | 3 | — |  |
| 114 | 3D | Więcej > BIM > Rysunki | `bimDrawings` | 3 | — |  |
| 115 | 3D | Więcej > BIM > Projektowanie 2D | `draft2d` | 3 | — |  |
| 116 | 3D | Więcej > BIM > Złożenia | `bimAssemblies` | 3 | — |  |
| 117 | 3D | Więcej > Render | `renderM` | 3 | — |  |
| 118 | 3D | Więcej > Skrypty | `scripts` | 3 | — |  |
| 119 | 3D | Więcej > Wersje | `versionsM` | 3 | — |  |
| 120 | 3D | Więcej > Konfiguracje | `configsM` | 3 | — |  |
| 121 | 3D | Widok > Widok przekroju | `section` | 3 | — |  |
| 122 | 3D | Widok > Pudełko przekroju | `sectionBox` | 3 | — |  |
| 123 | 3D | Widok > Pomiar | `measure` | 3 | — |  |
| 124 | 3D | Widok > Wymiary | `autoSizes` | 3 | — |  |
| 125 | 3D | Widok > Filtr | `selFilter` | 3 | — |  |
| 126 | 3D | Widok > Kalkulator | `calculator` | 3 | — |  |
| 127 | 3D | Widok > Zmienne | `variables` | 3 | — |  |
| 128 | 3D | Widok > Izoluj | `isolate` | 3 | — |  |
| 129 | 3D | Widok > Drukuj / Udostępnij | `printShare` | 3 | — |  |
| 130 | 3D | Projekt > Zapisz | `save` | 3 | — |  |
| 131 | 3D | Projekt > Zapisz jako… | `saveAs` | 3 | — |  |
| 132 | 3D | Projekt > Wersje | `versions` | 3 | — |  |
| 133 | 3D | Projekt > Zmień nazwy brył… | `renameBodies` | 3 | — |  |
| 134 | 3D | Projekt > Render | `render` | 3 | — |  |
| 135 | 3D | Projekt > Cofnij | `undo` | 3 | — |  |
| 136 | 3D | Projekt > Ponów | `redo` | 3 | — |  |
| 137 | 3D | Projekt > Dopasuj widok | `fit` | 3 | — |  |
| 138 | 3D | Projekt > Szukaj poleceń | `search` | 3 | — |  |
| 139 | 3D | Projekt > Rysunki | `drawings` | 3 | — |  |
| 140 | 3D | Projekt > Projektowanie 2D | `draft2dP` | 3 | — |  |
| 141 | 3D | Projekt > Arkusz techniczny | `sheet` | 3 | — |  |
| 142 | 3D | Projekt > Skróty klawiszowe | `shortcuts` | 3 | — |  |
| 143 | szkic | Zakończ szkic | `exit` | 3 | — | skrót: Esc |
| 144 | szkic | (separator w menu) | `---1` | 3 | nie dotyczy | to nie narzędzie, tylko kreska w menu |
| 145 | szkic | Zaznacz | `select` | 3 | — | skrót: V |
| 146 | szkic | Linia | `line` | 3 | — | skrót: L |
| 147 | szkic | Łuk > 3 punkty | `arc-3pt` | 3 | — |  |
| 148 | szkic | Łuk > Środek | `arc-center` | 3 | — |  |
| 149 | szkic | Łuk > Krzywa stożkowa | `arc-conic` | 3 | — |  |
| 150 | szkic | Splajn > Punkty przejścia | `spline-fit` | 3 | — |  |
| 151 | szkic | Splajn > Punkty kontrolne | `spline-control` | 4 | — |  |
| 152 | szkic | Splajn > Rysuj (odręcznie) | `spline-draw` | 4 | — |  |
| 153 | szkic | Splajn > Krzywa z równania | `spline-equation` | 4 | — |  |
| 154 | szkic | Prostokąt > Środek | `rect-center` | 4 | — |  |
| 155 | szkic | Prostokąt > Przekątna | `rect-diagonal` | 4 | — |  |
| 156 | szkic | Prostokąt > 3 punkty | `rect-3pt` | 4 | — |  |
| 157 | szkic | Okrąg > Środek | `circle-center` | 4 | — |  |
| 158 | szkic | Okrąg > 2 punkty | `circle-2pt` | 4 | — |  |
| 159 | szkic | Okrąg > 3 punkty | `circle-3pt` | 4 | — |  |
| 160 | szkic | Elipsa > Środek | `ellipse-center` | 4 | — |  |
| 161 | szkic | Elipsa > Końce osi | `ellipse-axis` | 4 | — |  |
| 162 | szkic | Elipsa > W prostokącie (2 narożniki) | `ellipse-box` | 4 | — |  |
| 163 | szkic | Szczelina > Środek do środka | `slot-cc` | 4 | — |  |
| 164 | szkic | Szczelina > Całkowita (od końca do końca) | `slot-overall` | 4 | — |  |
| 165 | szkic | Szczelina > Środek | `slot-center` | 4 | — |  |
| 166 | szkic | Punkt | `point` | 4 | — |  |
| 167 | szkic | Wymiar | `dimension` | 4 | — |  |
| 168 | szkic | Wymiaruj automatycznie > Pokaż wymiary | `autoDims-show` | 4 | — |  |
| 169 | szkic | Wymiaruj automatycznie > Zwymiaruj wszystko | `autoDims-all` | 4 | — |  |
| 170 | szkic | Wielokąt > Trójkąt | `polygon-3` | 4 | — |  |
| 171 | szkic | Wielokąt > Kwadrat | `polygon-4` | 4 | — |  |
| 172 | szkic | Wielokąt > Pięciokąt | `polygon-5` | 4 | — |  |
| 173 | szkic | Wielokąt > Sześciokąt | `polygon-6` | 4 | — |  |
| 174 | szkic | Wielokąt > Ośmiokąt | `polygon-8` | 4 | — |  |
| 175 | szkic | Wielokąt > Wpisany | `polygon-inscribed` | 4 | — |  |
| 176 | szkic | Wielokąt > Opisany | `polygon-circumscribed` | 4 | — |  |
| 177 | szkic | Wielokąt > Krawędź | `polygon-edge` | 4 | — |  |
| 178 | szkic | Tekst | `text` | 4 | — |  |
| 179 | szkic | Spirala | `spiral` | 4 | — |  |
| 180 | szkic | Punkty z listy | `pointsList` | 4 | — |  |
| 181 | szkic | Projekt > Rzutuj krawędzie | `project-edges` | 4 | — |  |
| 182 | szkic | Projekt > Sylwetka | `project-silhouette` | 4 | — |  |
| 183 | szkic | Wypełnij wzorem | `fill` | 4 | — |  |
| 184 | szkic | Zaokrąglenie > Zaokrąglenie (okrągłe) | `fillet-round` | 4 | — |  |
| 185 | szkic | Zaokrąglenie > Fazowanie (proste) | `fillet-chamfer` | 4 | — |  |
| 186 | szkic | Przytnij > Wytnij | `trim-cut` | 4 | — |  |
| 187 | szkic | Przytnij > Połącz linie | `trim-join` | 4 | — |  |
| 188 | szkic | Wyrównaj | `align` | 4 | — |  |
| 189 | szkic | Przedłuż | `extend` | 4 | — | skrót: E |
| 190 | szkic | Podziel > Podziel (w połowie) | `split-middle` | 4 | — |  |
| 191 | szkic | Podziel > Przerwij w punkcie | `split-point` | 4 | — |  |
| 192 | szkic | Przerwij | `break` | 4 | — |  |
| 193 | szkic | Połącz | `join` | 4 | — |  |
| 194 | szkic | Zamknij szczeliny | `closeGaps` | 4 | — |  |
| 195 | szkic | Odsuń boki | `offsetSides` | 4 | — |  |
| 196 | szkic | Szyk > Liniowy | `patternLinear` | 4 | — |  |
| 197 | szkic | Szyk > Kołowy | `patternCircular` | 4 | — |  |
| 198 | szkic | Szyk wzdłuż ścieżki | `patternPath` | 4 | — |  |
| 199 | szkic | Usuń | `delete` | 4 | — | skrót: Del |
| 200 | szkic | □  Punkt końcowy | `osnap-endpoint` | 4 | — |  |
| 201 | szkic | △  Punkt środkowy | `osnap-midpoint` | 5 | — |  |
| 202 | szkic | ○  Środek | `osnap-center` | 5 | — |  |
| 203 | szkic | ◇  Kwadrant | `osnap-quadrant` | 5 | — |  |
| 204 | szkic | ✕  Przecięcie | `osnap-intersection` | 5 | — |  |
| 205 | szkic | ⧖  Najbliższy (na krzywej) | `osnap-nearest` | 5 | — |  |
| 206 | szkic | ⋯  Przedłużenie | `osnap-extension` | 5 | — |  |
| 207 | szkic | ⟂  Prostopadle | `osnap-perpendicular` | 5 | — |  |
| 208 | szkic | ∥  Równolegle | `osnap-parallel` | 5 | — |  |
| 209 | szkic | ◯  Stycznie | `osnap-tangent` | 5 | — |  |
| 210 | szkic | ┼  Śledzenie (w linii z punktami) | `osnap-tracking` | 5 | — |  |
| 211 | szkic | Bryły: normalnie | `skv-normal` | 5 | — |  |
| 212 | szkic | Bryły: przezroczyste | `skv-ghost` | 5 | — |  |
| 213 | szkic | Bryły: ukryte | `skv-hidden` | 5 | — |  |
| 214 | szkic | Zaznaczaj i przyciągaj do modelu | `skv-pick` | 5 | — |  |
| 215 | szkic | Zaznaczaj zamknięte obszary (do wyciągania) | `skv-region` | 5 | — |  |
| 216 | szkic | Pokaż wymiary | `skv-dims` | 5 | — |  |
| 217 | szkic | Pokaż wiązania | `skv-marks` | 5 | — |  |
| 218 | szkic | Grzebień krzywizny | `skv-comb` | 5 | — |  |
| 219 | szkic | Przyciąganie do siatki biegunowej | `skv-polar` | 5 | — |  |
| 220 | szkic | Pokaż siatkę | `skv-grid` | 5 | — |  |
| 221 | szkic | Wszystkie wł. | `osnap-all` | 5 | — |  |
| 222 | szkic | Wszystkie wył. | `osnap-none` | 5 | — |  |
| 223 | 2D | Start > Rysuj > Linia | `LINE (L)` | 5 | — |  |
| 224 | 2D | Start > Rysuj > Polilinia | `PLINE (PL)` | 5 | — |  |
| 225 | 2D | Start > Rysuj > Okrąg | `CIRCLE (C)` | 5 | — |  |
| 226 | 2D | Start > Rysuj > Łuk | `ARC (A)` | 5 | — |  |
| 227 | 2D | Start > Rysuj > Prostokąt | `RECTANG (REC, RECTANGLE)` | 5 | — |  |
| 228 | 2D | Start > Rysuj > Wielokąt | `POLYGON (POL)` | 5 | — |  |
| 229 | 2D | Start > Rysuj > Elipsa | `ELLIPSE (EL)` | 5 | — |  |
| 230 | 2D | Start > Rysuj > Splajn | `SPLINE (SPL)` | 5 | — |  |
| 231 | 2D | Start > Rysuj > Kreskowanie | `HATCH (H, BH, BHATCH)` | 5 | — |  |
| 232 | 2D | Start > Modyfikuj > Przesuń | `MOVE (M)` | 5 | — |  |
| 233 | 2D | Start > Modyfikuj > Kopiuj | `COPY (CO, CP)` | 5 | — |  |
| 234 | 2D | Start > Modyfikuj > Skaluj | `SCALE (SC)` | 5 | — |  |
| 235 | 2D | Start > Modyfikuj > Obróć | `ROTATE (RO)` | 5 | — |  |
| 236 | 2D | Start > Modyfikuj > Lustro | `MIRROR (MI)` | 5 | — |  |
| 237 | 2D | Start > Modyfikuj > Odsunięcie | `OFFSET (O)` | 5 | — |  |
| 238 | 2D | Start > Modyfikuj > Przytnij | `TRIM (TR)` | 5 | — |  |
| 239 | 2D | Start > Modyfikuj > Zaokrąglenie | `FILLET (F)` | 5 | — |  |
| 240 | 2D | Start > Modyfikuj > Wymaż | `ERASE (E, DEL)` | 5 | — |  |
| 241 | 2D | Start > Opisy > Tekst wielowierszowy | `MTEXT (MT, T)` | 5 | — |  |
| 242 | 2D | Start > Opisy > Wymiar liniowy | `DIMLINEAR (DLI, DIM)` | 5 | — |  |
| 243 | 2D | Start > Opisy > Odnośnik | `MLEADER (MLD, LE, LEADER, QLEADER)` | 5 | — |  |
| 244 | 2D | Start > @props > Dopasuj właściwości | `MATCHPROP (MA)` | 5 | — |  |
| 245 | 2D | Start > Blok > Utwórz blok | `BLOCK (B)` | 5 | — |  |
| 246 | 2D | Start > Blok > Wstaw blok | `INSERT (I)` | 5 | — |  |
| 247 | 2D | Rysuj > Linie > Przełącz linie konstrukcyjne | `CONSTRUCTION (CONS, CONSTR)` | 5 | — |  |
| 248 | 2D | Rysuj > Linie > Linia konstrukcyjna | `XLINE (XL)` | 5 | — |  |
| 249 | 2D | Rysuj > Linie > Półprosta | `RAY` | 5 | — |  |
| 250 | 2D | Rysuj > Linie > Linia styczna | `TANLINE (TL)` | 5 | — |  |
| 251 | 2D | Rysuj > Linie > Punkt | `POINT (PO)` | 6 | — |  |
| 252 | 2D | Rysuj > Linie > Punkty z listy | `PTLIST (PTS)` | 6 | — |  |
| 253 | 2D | Rysuj > Prostokąty i okręgi > Prostokąt ze środka | `RECTCEN (RECC)` | 6 | — |  |
| 254 | 2D | Rysuj > Prostokąty i okręgi > Prostokąt z 3 punktów | `RECT3P (REC3)` | 6 | — |  |
| 255 | 2D | Rysuj > Prostokąty i okręgi > Okrąg z 2 punktów | `CIRCLE2P (C2P)` | 6 | — |  |
| 256 | 2D | Rysuj > Prostokąty i okręgi > Okrąg z 3 punktów | `CIRCLE3P (C3P)` | 6 | — |  |
| 257 | 2D | Rysuj > Prostokąty i okręgi > Okrąg styczny | `CIRCLETTR (TTR)` | 6 | — |  |
| 258 | 2D | Rysuj > Prostokąty i okręgi > Pierścień | `DONUT (DO)` | 6 | — |  |
| 259 | 2D | Rysuj > Łuki > Łuk ze środka | `ARCCEN (AC)` | 6 | — |  |
| 260 | 2D | Rysuj > Łuki > Łuk styczny | `ARCTAN (AT)` | 6 | — |  |
| 261 | 2D | Rysuj > Łuki > Łuk: początek, koniec, promień | `ARCSER (ASER)` | 6 | — |  |
| 262 | 2D | Rysuj > Łuki > Łuk: początek, koniec, kąt | `ARCSEA (ASEA)` | 6 | — |  |
| 263 | 2D | Rysuj > Krzywe > Krzywa przejściowa | `BLEND (BLE)` | 6 | — |  |
| 264 | 2D | Rysuj > Krzywe > Krzywa stożkowa | `CONIC (CON)` | 6 | — |  |
| 265 | 2D | Rysuj > Krzywe > Spirala | `SPIRAL (SPI)` | 6 | — |  |
| 266 | 2D | Rysuj > Krzywe > Krzywa z równania | `EQUATION (EQ)` | 6 | — |  |
| 267 | 2D | Rysuj > Kształty > Szczelina | `SLOT (SL)` | 6 | — |  |
| 268 | 2D | Rysuj > Kształty > Rowek całkowity | `SLOTOVERALL (SLO)` | 6 | — |  |
| 269 | 2D | Rysuj > Kształty > Rowek ze środka | `SLOTCEN (SLC)` | 6 | — |  |
| 270 | 2D | Rysuj > Kształty > Rowek łukowy | `ARCSLOT (ASL)` | 6 | — |  |
| 271 | 2D | Modyfikuj > Przesuń > Wyrównaj | `ALIGN (AL)` | 6 | — |  |
| 272 | 2D | Modyfikuj > Przesuń > Rozciągnij | `STRETCH (S)` | 6 | — |  |
| 273 | 2D | Modyfikuj > Zmień > Przedłuż | `EXTEND (EX)` | 6 | — |  |
| 274 | 2D | Modyfikuj > Zmień > Odsuń na obie strony | `OFFSETBOTH (OB)` | 6 | — |  |
| 275 | 2D | Modyfikuj > Zmień > Fazowanie | `CHAMFER (CHA)` | 6 | — |  |
| 276 | 2D | Modyfikuj > Zmień > Wydłuż | `LENGTHEN (LEN)` | 6 | — |  |
| 277 | 2D | Modyfikuj > Zmień > Przerwij | `BREAK (BR)` | 6 | — |  |
| 278 | 2D | Modyfikuj > Zmień > Przerwij w punkcie | `BREAKATPOINT (BRP)` | 6 | — |  |
| 279 | 2D | Modyfikuj > Zmień > Połącz | `JOIN (J)` | 6 | — |  |
| 280 | 2D | Modyfikuj > Zmień > Zamknij szczeliny | `CLOSEGAPS (GAPS)` | 6 | — |  |
| 281 | 2D | Modyfikuj > Zmień > Rozbij | `EXPLODE (X)` | 6 | — |  |
| 282 | 2D | Modyfikuj > Więcej > Szyk | `ARRAY (AR, ARRAYRECT, ARRAYPOLAR, ARRAYPATH)` | 6 | — |  |
| 283 | 2D | Modyfikuj > Więcej > Podziel | `DIVIDE (DIV)` | 6 | — |  |
| 284 | 2D | Modyfikuj > Więcej > Odmierz | `MEASURE (ME)` | 6 | — |  |
| 285 | 2D | Modyfikuj > Więcej > Usuń duplikaty | `OVERKILL (OK)` | 6 | — |  |
| 286 | 2D | Modyfikuj > Kolejność rysowania > Kolejność rysowania | `DRAWORDER (DR)` | 6 | — |  |
| 287 | 2D | Modyfikuj > Kolejność rysowania > Teksty i wymiary na wierzch | `TEXTTOFRONT` | 6 | — |  |
| 288 | 2D | Modyfikuj > Kolejność rysowania > Kreskowania pod spód | `HATCHTOBACK` | 6 | — |  |
| 289 | 2D | Modyfikuj > Grupy > Grupa | `GROUP (G)` | 6 | — |  |
| 290 | 2D | Modyfikuj > Grupy > Rozgrupuj | `UNGROUP (UNG)` | 6 | — |  |
| 291 | 2D | Modyfikuj > Grupy > Edycja grupy | `GROUPEDIT (GE)` | 6 | — |  |
| 292 | 2D | Wstaw > Odniesienie > Obraz | `IMAGEATTACH (IAT, IMAGE)` | 6 | — |  |
| 293 | 2D | Wstaw > Odniesienie > Otwórz DXF / DWG | `DXFIN (DWGIN)` | 6 | — |  |
| 294 | 2D | Wstaw > Zawartość > Tabela | `TABLE (TB)` | 6 | — |  |
| 295 | 2D | Opisy > Wymiary > Wymiar wyrównany | `DIMALIGNED (DAL)` | 6 | — |  |
| 296 | 2D | Opisy > Wymiary > Wymiar kątowy | `DIMANGULAR (DAN)` | 6 | — |  |
| 297 | 2D | Opisy > Wymiary > Wymiar promienia | `DIMRADIUS (DRA)` | 6 | — |  |
| 298 | 2D | Opisy > Wymiary > Wymiar średnicy | `DIMDIAMETER (DDI)` | 6 | — |  |
| 299 | 2D | Opisy > Wymiary > Wymiar długości łuku | `DIMARC (DAR)` | 6 | — |  |
| 300 | 2D | Opisy > Wymiary > Wymiar współrzędnych | `DIMORDINATE (DOR)` | 6 | — |  |
| 301 | 2D | Opisy > Wymiary > Wymiar łańcuchowy | `DIMCONTINUE (DCO)` | 7 | — |  |
| 302 | 2D | Opisy > Wymiary > Wymiar od bazy | `DIMBASELINE (DBA)` | 7 | — |  |
| 303 | 2D | Opisy > Tekst > Tekst | `TEXT (DT, DTEXT)` | 7 | — |  |
| 304 | 2D | Opisy > Tekst > Chmurka rewizji | `REVCLOUD (RC)` | 7 | — |  |
| 305 | 2D | Opisy > Tekst > Znajdź i zamień | `FIND (FR)` | 7 | — |  |
| 306 | 2D | Opisy > Odnośniki > Dodaj linię odniesienia | `LEADERADD (AIMLEADERADD, LEA)` | 7 | — |  |
| 307 | 2D | Opisy > Odnośniki > Usuń linię odniesienia | `LEADERREMOVE (AIMLEADERREMOVE, LR)` | 7 | — |  |
| 308 | 2D | Opisy > Środki > Znacznik środka | `CENTERMARK (CM)` | 7 | — |  |
| 309 | 2D | Opisy > Środki > Linia środkowa | `CENTERLINE (CL)` | 7 | — |  |
| 310 | 2D | Warstwy > Warstwy > Warstwy | `LAYER (LA)` | 7 | — |  |
| 311 | 2D | Warstwy > Warstwy > Ustaw warstwę obiektu jako bieżącą | `LAYMCUR` | 7 | — |  |
| 312 | 2D | Warstwy > Warstwy > Przenieś na warstwę | `LAYMCH` | 7 | — |  |
| 313 | 2D | Warstwy > Warstwy > Izoluj warstwy | `LAYISO` | 7 | — |  |
| 314 | 2D | Warstwy > Warstwy > Cofnij izolację warstw | `LAYUNISO` | 7 | — |  |
| 315 | 2D | Warstwy > Warstwy > Wyłącz warstwę | `LAYOFF` | 7 | — |  |
| 316 | 2D | Warstwy > Warstwy > Wszystkie warstwy włączone | `LAYON (LAYTHW)` | 7 | — |  |
| 317 | 2D | Warstwy > Warstwy > Zamroź warstwę | `LAYFRZ` | 7 | — |  |
| 318 | 2D | Warstwy > Warstwy > Zablokuj warstwę | `LAYLCK` | 7 | — |  |
| 319 | 2D | Warstwy > Warstwy > Odblokuj warstwę | `LAYULK` | 7 | — |  |
| 320 | 2D | Warstwy > Wygląd > Właściwości | `PROPERTIES (PR, CH, MO)` | 7 | — |  |
| 321 | 2D | Zapytania > Pomiar > Szybki pomiar | `QMEASURE (QM, QUICKMEASURE)` | 7 | — |  |
| 322 | 2D | Zapytania > Pomiar > Odległość | `DIST (DI)` | 7 | — |  |
| 323 | 2D | Zapytania > Pomiar > Zmierz promień | `MEASURERADIUS (MRA)` | 7 | — |  |
| 324 | 2D | Zapytania > Pomiar > Zmierz kąt | `MEASUREANGLE (MAN)` | 7 | — |  |
| 325 | 2D | Zapytania > Pomiar > Długość razem | `MEASURELENGTH (LENGTHS)` | 7 | — |  |
| 326 | 2D | Zapytania > Informacje > Pole | `AREA (AA)` | 7 | — |  |
| 327 | 2D | Zapytania > Informacje > Współrzędne punktu | `ID` | 7 | — |  |
| 328 | 2D | Zapytania > Informacje > Lista | `LIST (LI)` | 7 | — |  |
| 329 | 2D | Widok > Powiększanie > Powiększanie | `ZOOM (Z)` | 7 | — |  |
| 330 | 2D | Widok > Zaznacz > Zaznacz wszystko | `SELECTALL (ALL)` | 7 | — |  |
| 331 | 2D | Widok > Zaznacz > Zaznacz podobne | `SELECTSIMILAR (SS)` | 7 | — |  |
| 332 | 2D | Widok > Rysunek > Jednostki i style | `UNITS (UN)` | 7 | — |  |
| 333 | 2D | Widok > Rysunek > Cofnij | `UNDO (U)` | 7 | — |  |
| 334 | 2D | Widok > Rysunek > Ponów | `REDO` | 7 | — |  |
| 335 | 2D | Widok > Pliki > Drukuj | `PLOT (PRINT)` | 7 | — |  |
| 336 | 2D | Widok > Pliki > Zapisz DXF | `DXFOUT` | 7 | — |  |
| 337 | 2D | tylko wiersz poleceń > Powiększenie na skok kółka | `ZOOMFACTOR (ZF)` | 7 | — | poza wstążką |
| 338 | okno | menu Plik > Nowy projekt | `m-new` | 7 | — |  |
| 339 | okno | menu Plik > Otwórz… | `m-open` | 7 | — |  |
| 340 | okno | menu Plik > Zapisz | `m-save` | 7 | — |  |
| 341 | okno | menu Plik > Zapisz jako… | `m-saveas` | 7 | — |  |
| 342 | okno | menu Plik > Wersje… | `m-versions` | 7 | — |  |
| 343 | okno | menu Plik > Synchronizacja i wysyłanie… | `m-sync` | 7 | — |  |
| 344 | okno | menu Plik > Kopia zapasowa wszystkich projektów… | `m-backup` | 7 | — |  |
| 345 | okno | menu Plik > Przywróć z kopii zapasowej… | `m-restore` | 7 | — |  |
| 346 | okno | menu Plik > Importuj plik… | `m-import` | 7 | — |  |
| 347 | okno | menu Plik > Kopiuj | `m-copy` | 7 | — |  |
| 348 | okno | menu Plik > Wklej | `m-paste` | 7 | — |  |
| 349 | okno | menu Plik > Eksportuj | `m-export` | 7 | — |  |
| 350 | okno | menu Plik > Eksportuj szkic | `m-exportsk` | 7 | — |  |
| 351 | okno | menu Plik > Eksportuj MP4 timelapse | `m-timelapse` | 8 | — |  |
| 352 | okno | menu Więcej > Ustawienia aplikacji | `m-settings` | 8 | — |  |
| 353 | okno | menu Więcej > Dostosuj paski… | `m-bars` | 8 | — |  |
| 354 | okno | menu Więcej > Obszary robocze… | `m-workspaces` | 8 | — |  |
| 355 | okno | menu Więcej > Prezentacja | `m-present` | 8 | — |  |
| 356 | okno | menu Więcej > Komendy głosowe | `m-voice` | 8 | — |  |
| 357 | okno | menu Więcej > Pełny ekran | `m-fullscreen` | 8 | — |  |
| 358 | okno | menu Więcej > Aktualizuj | `m-update` | 8 | — |  |
| 359 | okno | menu Więcej > Tryb offline | `m-offline` | 8 | — |  |
| 360 | okno | menu Więcej > Przewodnik wideo | `m-hints` | 8 | — |  |
| 361 | okno | menu Więcej > Samouczek | `m-tutorial` | 8 | — |  |
| 362 | okno | menu Więcej > Pomoc | `m-help` | 8 | — |  |
| 363 | okno | menu Więcej > Opinie | `m-feedback` | 8 | — |  |
| 364 | okno | menu Więcej > O aplikacji | `m-about` | 8 | — |  |
| 365 | okno | menu Więcej > GitHub | `m-github` | 8 | — |  |
| 366 | okno | menu Więcej > Wsparcie | `m-donate` | 8 | — |  |
| 367 | okno | menu Więcej > Wersja 1.10.38.0 · Co nowego | `m-version` | 8 | — |  |
| 368 | okno | Ustawienia > Ekran > Motyw | `settings:Ekran/Motyw` | 8 | — |  |
| 369 | okno | Ustawienia > Ekran > Język (Language) | `settings:Ekran/Język (Language)` | 8 | — |  |
| 370 | okno | Ustawienia > Sterowanie > Mysz | `settings:Sterowanie/Mysz` | 8 | — |  |
| 371 | okno | Ustawienia > Sterowanie > S Pen | `settings:Sterowanie/S Pen` | 8 | — |  |
| 372 | okno | Ustawienia > Sterowanie > Skróty klawiszowe | `settings:Sterowanie/Skróty klawiszowe` | 8 | — |  |
| 373 | okno | Ustawienia > Projekt | `settings:Projekt` | 8 | — |  |
| 374 | okno | Ustawienia > Aplikacja > Aktualizacje | `settings:Aplikacja/Aktualizacje` | 8 | — |  |
| 375 | okno | Ustawienia > Aplikacja > Diagnostyka | `settings:Aplikacja/Diagnostyka` | 8 | — |  |
| 376 | okno | Przeglądarka (drzewo projektu) | `browser` | 8 | — |  |
| 377 | okno | Historia | `history` | 8 | — |  |
| 378 | okno | Zmienne | `variables` | 8 | — |  |
| 379 | okno | Kalkulator | `calculator` | 8 | — |  |
| 380 | okno | Koło skrótów (S) w 3D - otwarcie i edycja | `radial:3d` | 8 | — |  |
| 381 | okno | Koło skrótów (S) w szkicu - otwarcie i edycja | `radial:sketch` | 8 | — |  |
| 382 | okno | Koło skrótów (S) w 2D | `radial:2d` | 8 | — |  |
| 383 | okno | Edycja pasków (Dostosuj paski) | `bars:edit` | 8 | — |  |
| 384 | okno | Edycja wstążki 3D | `ribbon:edit` | 8 | — |  |
| 385 | okno | Edycja wstążki 2D | `ribbon2d:edit` | 8 | — |  |
| 386 | okno | Karty projektów (nowa karta, przełączanie, zamknięcie) | `tabs` | 8 | — |  |
| 387 | okno | Okno projektów (Plik > Otwórz) | `projects` | 8 | — |  |
| 388 | okno | Eksport STEP | `export:step` | 8 | — |  |
| 389 | okno | Eksport STL | `export:stl` | 8 | — |  |
| 390 | okno | Eksport 3MF | `export:3mf` | 8 | — |  |
| 391 | okno | Eksport DXF szkicu | `export:dxf` | 8 | — |  |
| 392 | okno | Eksport SVG szkicu | `export:svg` | 8 | — |  |
| 393 | okno | Import STEP / STL / 3MF | `import:3d` | 8 | — |  |
| 394 | okno | Import DXF / SVG do szkicu | `import:dxf` | 8 | — |  |
| 395 | okno | Import DWG (do trybu 2D) | `import:dwg` | 8 | — | sprawdzone w tests/browser/dwg.real.mjs |
| 396 | okno | Wydruk / PDF (3D: Drukuj / Udostępnij) | `print:3d` | 8 | — |  |
| 397 | okno | Wydruk / PDF (2D: okno druku) | `print:2d` | 8 | — |  |
| 398 | okno | Synchronizacja - tylko otwarcie okna | `sync` | 8 | — | bez wysyłania |
| 399 | okno | Aktualizacje - tylko okno | `update` | 8 | — | bez instalowania |
| 400 | okno | O programie (z licencjami) | `about` | 8 | — |  |
| 401 | okno | Paleta Warstwy 2D | `pal:layers` | 9 | — | sprawdzone w tests/browser/24-palettes.real.mjs |
| 402 | okno | Paleta Właściwości 2D | `pal:props` | 9 | — | sprawdzone w tests/browser/24-palettes.real.mjs |
| 403 | okno | Wiersz poleceń 2D z podpowiedziami | `cmdline` | 9 | — | sprawdzone w tests/browser/cmdline.real.mjs |
| 404 | okno | Narzędzia rysunku (arkusz) - do rozpisania przy swojej partii | `drawing` | 9 | — | spis narzędzi arkusza dopisać na końcu tabeli, gdy przyjdzie ich partia |
