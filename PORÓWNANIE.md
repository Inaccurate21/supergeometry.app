# Porównanie z innymi programami (21.12.2026)

Zadanie: ZADANIE-PORÓWNANIE.md. Źródła: repozytoria na GitHubie (README, dokumentacja, kod), sklonowane 21.12.
Wszystkie pięć programów odnalezione – to na pewno te:

| Program | Repozytorium | Licencja kodu | Na czym stoi |
|---|---|---|---|
| Kerno | github.com/jessegyger/kerno (mycad.space) | Apache-2.0 | przeglądarka, TypeScript, jądro B-rep w WASM, PlaneGCS |
| SolidCraft | github.com/tangency-labs/solidcraft (solidcraft.io) | MIT lub Apache-2.0 (nazwa/logo osobno) | Rust, pulpit + przeglądarka |
| MitCad | github.com/mitcad/Mitcad (mitcad.org) | MIT | C++/Qt + Rust, OCCT, pulpit |
| FluidCAD | github.com/Fluid-CAD/FluidCAD (fluidcad.io) | MIT | JavaScript, pulpit + przeglądarka, model = plik JS |
| ShapeCraft | github.com/jackharvest/shapecraft | Apache-2.0 | Rust + OCCT, pulpit, Android, iOS |

Legenda: **✗** nie mamy · **~** mamy częściowo · **✓** mamy (sprawdzone w kodzie).

---

## 1. Najważniejsze: projekty z Fusiona do formatu superGeometry

Są **dwie drogi** i obie są opisane w otwartym kodzie.

### A. Most Kerno (dodatek uruchamiany w Fusionie)
- `fusion/FusionKernoBridge/FusionKernoBridge.py` (≈10 450 wierszy Pythona, Apache-2.0) – dodatek do Fusiona.
  Uruchomiony w Fusionie stawia serwer HTTP na `127.0.0.1:8765` z tokenem.
- Punkty: `/health`, `/designs` (otwarte dokumenty + pliki z chmury, wszystkie huby/projekty/foldery),
  `/export` → zadanie, `/job/<id>` → stan + manifest, `/library/*` (skan całej biblioteki, eksport partiami,
  miniatury, podgląd siatki), `/walker/*` (przechodzenie osi czasu na żywo).
- Co przenosi: **parametry użytkownika z wyrażeniami** i **oś czasu krok po kroku** jako JSON
  (`{version, source, parameters, steps, warnings}`): szkice z wiązaniami i wymiarami, teksty w szkicu, płaszczyzny,
  wyciągnięcie, obrót, loft, przeciągnięcie, rura, sprężyna, zaokrąglenie, fazka, skorupa, pochylenie, otwór, gwint,
  szyki, lustro, łączenie, podział bryły, przesunięcie/obrót, przesunięcie ścian, skala, prymitywy.
  Czego nie umie – oznacza jako „unsupported” i bierze bryłę z eksportu STEP.
  Dodatkowo eksportuje każdy projekt do STEP, F3D, STL, IGES, SAT, SMT.
- Wada: **trzeba mieć działającego Fusiona** (z kontem), bo to jego API czyta model.

### B. MitCad – bezpośredni odczyt pliku `.f3d` / `.f3z` (bez Fusiona)
- MitCad otwiera `.f3d` **z historią**, nie potrzebując Fusiona. Kod czytnika jest w Ruście, licencja **MIT**:
  `core/f3d-file` (kontener zip), `core/f3d-decode` (strumienie `MetaStream.dat`/`BulkStream.dat`, rekordy, szkice),
  `core/f3d-design` (budowa operacji), `core/asm` (bryły B-rep z plików `.smb`/`.smbh`), `core/f3d-names`.
  Razem ok. 60 tys. wierszy. Zależności: tylko własne crate'y + serde_json – da się skompilować do WASM.
- Format opisany w `core/f3d/ASM_FORMAT.md` i `OGS_FORMAT.md`; autorzy piszą, że to praca „czarnej skrzynki”
  (porównanie 229 plików), bez dekompilacji – czyli czysty prawnie opis.
- Co odtwarza: parametry, szkice z wiązaniami i wymiarami, płaszczyzny, wyciągnięcia, obroty, przeciągnięcia, lofty,
  rury, zaokrąglenia, fazki, otwory, gwinty, szyki, lustra, podziały, łączenie; komponenty i ich położenia, przeguby;
  bryły siatkowe; bryły Form (klatka podziałowa); wygląd i materiały. Po każdym kroku porównuje bryłę z bryłą
  zapisaną w pliku; czego nie umie odtworzyć – wstawia bryłę z pliku w to miejsce osi czasu, więc **wynik ma zawsze
  kształt z pliku**. Złożenia z wstawionymi projektami szuka w tym samym `.f3z` lub folderze obok.

### Ocena i propozycja
- Droga **B** jest lepsza dla nas: działa w przeglądarce i na telefonie, bez Fusiona i bez konta.
  Kroki (każdy osobno do zgody):
  1. **Same bryły z `.f3d`** – czytnik ASM (`core/asm`) skompilowany do WASM albo przepisany w TS według
     `ASM_FORMAT.md`; bryły jako nasze ciała (OCCT). To już daje „otwórz projekt z Fusiona” z dokładnym kształtem.
  2. **Szkice i parametry** – `f3d-decode` → nasze szkice (wiązania na nasze typy) i zmienne.
  3. **Oś czasu** – mapowanie operacji na nasze cechy, z bryłą z pliku jako zapasem (jak MitCad).
- Droga **A** jako dodatek: nasz własny, krótszy dodatek do Fusiona (napisany od nowa albo przeniesiony z Apache-2.0
  z notą) dla tych, którzy mają Fusiona – masowy eksport całej biblioteki z chmury.
- Licencje pozwalają przenieść kod (MIT/Apache-2.0) z notą w THIRD-PARTY-NOTICES.md. W interfejsie i notatkach
  do wydań piszemy tylko o „plikach .f3d / .f3z”, bez nazw programów.

---

## 2. Czego nie mamy (sprawdzone w naszym kodzie)

| Funkcja | Kto ma | My | Przydatność |
|---|---|---|---|
| Otwieranie `.f3d`/`.f3z` z historią | MitCad (Kerno przez most) | ✗ | **bardzo wysoka** (punkt 1) |
| Otwieranie plików Inventora `.ipt`, SolidCraft, FreeCAD z historią | MitCad, SolidCraft (wtyczka `.ipt`) | ~ (FCStd tylko kształt – do sprawdzenia) | średnia |
| Otwieranie Parasolid `.x_t`, `.sldprt`, NX `.prt`, Solid Edge `.par`, JT | ShapeCraft | ✗ | średnia (sprawdzić, czym to czytają – możliwe biblioteki zamknięte) |
| `.3dm` (Rhino) z bryłami i blokami | MitCad, SolidCraft | ✗ | niska |
| Eksport FBX, VRML | ShapeCraft | ✗ | niska |
| Eksport URDF (robotyka) | SolidCraft | ✗ | niska/średnia |
| „Wyślij do slicera” jednym kliknięciem (otwiera Bambu/Orca/Prusa/Cura z plikiem) | SolidCraft, MitCad | ✗ (jest eksport 3MF z kolorami) | **wysoka** dla druku; w przeglądarce trudne, na Androidzie przez „udostępnij” |
| Wiele stołów drukarki zapisanych w projekcie, pakowanie 0/45/90°, kolory → sloty filamentu w 3MF | Kerno | ~ (mamy jeden stół, orientację, nesting do lasera) | wysoka |
| Symulacja fizyczna „na próbę” (ciała sztywne: upuść części, potrząśnij, silnik RPM, guma/TPU, naprężenie na czerwono, dźwięk zderzeń) | Kerno (Rapier3D) | ✗ (mamy animację ruchu i kolizje) | średnia, efektowna |
| Zaokrąglenie/fazka **wierzchołka** (narożnika) z uchwytami odsunięcia | Kerno | ✗ (mamy „Corner setback” przy krawędziach) | średnia |
| Przełączanie Zaokrąglenie ↔ Fazka w trakcie bez utraty wyboru | Kerno | do sprawdzenia | niska, wygoda |
| Okno porównania: drugi plik (STEP/IGES/STL/inny projekt) obok, z pomiarem | Kerno | ~ (mamy analizę „Porównaj”) | średnia |
| Edytor ścieżek SVG wbudowany | Kerno | ✗ | niska |
| Monitor wydajności (czas każdej cechy) | Kerno | ~ | niska |
| Serwer MCP / panel agenta AI (własny klucz) | Kerno, SolidCraft, MitCad, FluidCAD, ShapeCraft | ✗ | do decyzji właściciela (wysyła dane na zewnątrz tylko za zgodą użytkownika) |
| Obliczenia ciężkie na komputerze w sieci LAN (tablet rysuje, PC liczy) | Kerno | ✗ | średnia dla telefonu |
| Model jako kod JS edytowany w obie strony (mysz ↔ kod) | FluidCAD | ~ (mamy makra/skrypty) | średnia |
| Paczki gotowych części do instalacji (koła zębate, złącza, profile T-slot, śmigła) | FluidCAD Hub, wtyczki SolidCraft | ~ (mamy bibliotekę części standardowych i generatory) | średnia |
| Wtyczki zamknięte w WASM (polecenia, importery, motywy) | SolidCraft, ShapeCraft | ✗ | średnia |
| Wiersz poleceń / skrypty Pythona do każdego polecenia | SolidCraft, MitCad, ShapeCraft | ✗ | niska dla nas |
| Render ze śledzeniem promieni (path tracing) | MitCad (Cycles) | ✗ (mamy studio renderów rastrowe) | średnia |
| „Zgłoś problem” z aplikacji (do GitHuba) | ShapeCraft | ✗ | średnia (wymaga zgody – wysyła dane) |
| Kursy w aplikacji z animowanym kursorem, w wielu językach | ShapeCraft | ~ (mamy samouczek i wideo-przewodnik) | średnia |
| IFC/RVT z kondygnacjami | MitCad | ~ (mamy IFC w BIM – do porównania głębokości) | niska |
| CAM / PCB (crate'y `cam`, `pcb`) | MitCad | ~ (mamy ścieżki lasera, G-code cięcia) | do sprawdzenia głębiej |

## 3. Co już mamy, choć wyglądało na brak (dla porządku)
Wycinanie z luzem w Łączeniu ✓, Press Pull ✓, zaokrąglenie G2 / cięciwą / zmienne / odsunięcie w narożu ✓,
krzywka w złożeniach ✓, lista części (CSV) ✓, kolizje ✓, kolory w 3MF ✓, zestawy zaznaczeń ✓, presety przycisków
myszy ✓, loft z prowadnicami ✓, menu S z wyszukiwaniem ✓, rysik S Pen ✓, blacha z rozwinięciem ✓, ramy/spawy ✓,
rysunki z PDF/DXF ✓, render studio ✓, USDZ ✓, automatyczne aktualizacje ✓.

## 4. Co dalej (nie wdrażam bez zgody)
- Pełna lista poleceń SolidCraft (`docs/features.md`, 1282 wiersze) i MitCad (`app/COMMANDS*.md`) – do przejścia
  pozycja po pozycji z naszym spisem (TESTY-NARZEDZI.md); to druga część porównania.
- Propozycje dopisane do DO-ZROBIENIA.md, sekcja „Propozycje z porównania”.
