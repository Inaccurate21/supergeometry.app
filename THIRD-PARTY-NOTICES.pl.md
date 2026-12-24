# Kod innych autorów

superGeometry.app jest wolnym oprogramowaniem na licencji GNU AGPL v3 (zob. LICENSE). Wymienione tu części pochodzą od innych autorów i zachowują własne licencje, które pozwalają na ich użycie w tym programie (MIT, Apache-2.0 i GNU GPL v3 są zgodne z AGPL v3). Ich informacje o prawach autorskich są zachowane tutaj.

## GNU LibreDWG – odczyt rysunków DWG i DXF

Rysunki w formacie DWG (oraz pliki DXF otwierane w projekcie 2D) odczytuje GNU LibreDWG skompilowany do WebAssembly. Jest pobierany dopiero przy otwarciu takiego pliku i tylko czyta: rysunki są zapisywane jako DXF przez własny kod tego programu.

- GNU LibreDWG: Copyright (C) 2009-2025 Free Software Foundation, Inc. – projekt GNU – https://www.gnu.org/software/libredwg/ (źródła: https://github.com/LibreDWG/libredwg)
- Użyta tu kompilacja WebAssembly z nakładką JavaScript: `@mlightcad/libredwg-web` 0.9.11, autor MLight Lee – https://github.com/mlightcad/libredwg-web (jej źródła, razem ze źródłami LibreDWG, z którego jest zbudowana: https://github.com/mlightcad/libredwg, folder `bindings/javascript`)
- Licencja: GNU General Public License, wersja 3 lub późniejsza (pełny tekst w `licenses/GPL-3.0.txt`). Licencja GNU AGPL v3, na której jest ten program, pozwala łączyć go z kodem na GNU GPL v3 (punkt 13 obu licencji).
- Użyta bez zmian, tak jak opublikowana w paczce. Kod, który zamienia odczytane dane na obiekty tego programu (`src/io/dwg.ts`), należy do tego programu.
- Przykładowe rysunki w `tests/fixtures/dwg/` pochodzą z danych testowych LibreDWG (zob. notatkę obok nich).

DWG to format pliku innej firmy; ten program nie jest powiązany z jego właścicielem ani przez niego popierany i nie używa żadnego jego kodu ani biblioteki.

## Kompilacja jądra geometrii (replicad-opencascadejs)

Aplikacja działa na OpenCascade Technology skompilowanym do WebAssembly. Jest budowany tak, jak buduje go paczka `replicad-opencascadejs`, z jej własnej konfiguracji kompilacji, z dodanymi do listy kolejnymi klasami jądra (`kernel-build/`; zbudowane pliki są w `vendor/replicad-opencascadejs/`).

- OpenCascade Technology: Copyright (c) OPEN CASCADE SAS – https://dev.opencascade.org – GNU LGPL 2.1 z wyjątkiem Open CASCADE (tekst w `vendor/replicad-opencascadejs/LICENSE`)
- Konfiguracja kompilacji i jej pomocnicze pliki C++ (`kernel-build/custom_build_single.yml`, `kernel-build/wrappers/`): z replicad, autor Steve Genoud – https://github.com/sgenoud/replicad – licencja MIT, Copyright 2023 QuaroTech Sàrl. Zmienione tutaj: klasy dodane do listy (oznaczone w pliku).
- Zbudowane za pomocą opencascade.js (obraz `ghcr.io/taucad/opencascade.js`), LGPL 2.1.

## mesh2cad – zamiana siatki na bryłę CAD

Siatka na bryłę (siatka wczytana z pliku zamieniana na bryłę z prawdziwych ścian; kod w `src/mesh2cad/`) to przeniesiony silnik mesh2cad, przepisany w TypeScript. Przeniesione jest też dopasowanie powierzchni swobodnych (`src/mesh2cad/freeform.ts`): obszary, do których nie pasuje płaszczyzna, walec, stożek, kula ani torus, stają się ścianami B-spline. Gwinty w siatce odtwarza własny kod tego programu (`src/mesh2cad/thread.ts`: gwint znaleziony z kierunków jego ścian, wycięty i wycięty ponownie własnym krokiem Gwint programu); `recovery/thread_kernel.py` (Apache-2.0) nie jest używany.

- Autor mesh2cad: gregfranco (Copyright (c) 2026 gregfranco)
- Kopia, z której go wzięto: folder `mesh2cad/` projektu Meshmelt, autor camchatt (współtwórcy MeshToCAD) – https://github.com/camchatt/meshmelt
- Licencja: MIT (pełny tekst poniżej i w `licenses/MESH2CAD-MIT.txt`)
- Używane są tylko części na licencji MIT. Reszta Meshmelt jest „all rights reserved” i nic z niej nie jest skopiowane do tego programu.

Tekst licencji (oryginalny, po angielsku):

```
MIT License

Copyright (c) 2026 gregfranco

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Odczyt plików .f3d (czytnik MitCad)

Wstaw plik czyta pliki .f3d modułem WebAssembly zbudowanym z bibliotek czytnika MitCad (`wasm/f3d/crates/`: `asm`, `f3d-file`, `zip`, `vec3` dla brył, `dump`, `f3d-decode`, `f3d-names`, `f3d-design` dla komponentów i wystąpień; zmiany są opisane w `wasm/f3d/CHANGES.md`). Budowa brył z tego, co odczyta (`src/kernel/f3dBuild.ts`), to przeniesiony do TypeScript budowniczy B-rep MitCad w C++ (`geometry/src/brep_import.cpp`).

- Autorzy: współtwórcy MitCad (Copyright (c) 2026 MitCad contributors) – https://github.com/mitcad/Mitcad
- Kopia, z której go wzięto: commit podany w `wasm/f3d/UPSTREAM`
- Licencja: MIT (pełny tekst poniżej i w `licenses/F3D-READER-MIT.txt`)

Tekst licencji (oryginalny, po angielsku):

```
MIT License

Copyright (c) 2026 MitCad contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Operacje na wielokątach w czytniku .rvt (i_overlay)

Ścianom pliku .rvt budowanym z wymiarów wycina się obrysy drzwi, okien i otworów biblioteką `i_overlay` (razem z jej zależnościami `i_float`, `i_shape`, `i_tree`, `i_key_sort` i `libm`), wkompilowaną w `src/io/f3d/sg_cad.wasm`.

- Autorzy: Nail Sharipov (i_overlay, i_float, i_shape, i_tree, i_key_sort) – https://github.com/iShape-Rust/iOverlay; współtwórcy Rust libm (libm) – https://github.com/rust-lang/compiler-builtins
- Licencja: MIT LUB Apache-2.0 (używana na licencji MIT; tekst MIT jak wyżej, z nazwiskami autorów)

## Budowa gwintu śrubowego (cq_warehouse)

Budowa śrubowych ścian prostokreślnych odtwarzanych gwintów przerabia kod gwintów cq_warehouse, przez `recovery/thread_kernel.py` z Meshmelt. (Nieużywane: program odtwarza gwinty własnym kodem i wycina je własnym krokiem Gwint, więc nie ma w nim kodu z `thread_kernel.py` ani cq_warehouse. Informacja jest tu zachowana na wypadek, gdyby kiedyś był.)

- Oryginalny autor: Gumyr (Copyright 2021 Gumyr) – https://github.com/gumyr/cq_warehouse
- Przerobione w 2026 przez współtwórców Meshmelt (camchatt) i ponownie dla tego programu (TypeScript, OpenCascade)
- Licencja: Apache License 2.0 (pełny tekst w `licenses/APACHE-2.0.txt`)

Jego informacja, tak jak została dołączona (po angielsku):

```
Thread construction attribution

Copyright 2021 Gumyr.
The helical ruled-face construction in recovery/thread_kernel.py adapts
cq_warehouse Thread.make_thread_faces, licensed under Apache License 2.0.
https://github.com/gumyr/cq_warehouse/blob/main/src/cq_warehouse/thread.py

Modified in 2026 for typed OCP-only operations, explicit measured profiles,
deterministic validation, and audit checks. No cq_warehouse runtime is bundled.
The accompanying THREAD-APACHE-2.0.txt contains the license terms.
```
