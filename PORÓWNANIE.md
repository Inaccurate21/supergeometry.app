# Porównanie z innymi programami (21.12.2026, stan uaktualniony 22.12.2026 – sekcja 7)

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
| Symulacja fizyczna „na próbę” (ciała sztywne: upuść części, potrząśnij, silnik RPM, guma/TPU, naprężenie na czerwono, dźwięk zderzeń) | Kerno (Rapier3D) | ✓ (23–24.12: bryły sztywne spadają, obracają się, zderzają, tarcie i odbicia; silnik, siły, sprężyny; potrząsanie stołem; guma/TPU z materiału; dźwięk uderzeń; naprężenia – w Wytrzymałości) | średnia, efektowna |
| Przepływ powietrza: tunel (kąt natarcia, siła nośna/opór), przepływ przez część (wloty/wyloty, spadek ciśnienia, wydatek), wentylator, dym | programy z modułem symulacji przepływu | ✓ BETA (23.12 tunel; 24.12 przez część z wlotami/wylotami, wentylator z krzywą, wiatr pod kątem, ściany w miejscu powierzchni, gęstsza siatka przy bryle, prawdziwe powietrze z modelem wirów, dym; testy na wzorach: rura 2,1%, Hagen–Poiseuille 3,7%) – szacunek, nie certyfikat | średnia |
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

## 4. Część 2 – pełna lista: czego nie mamy albo mamy tylko częściowo (22.12.2026)

Przeszedłem pozycja po pozycji: SolidCraft (`docs/features.md`, ~1000 poleceń), MitCad (podręcznik użytkownika,
~400 rozdziałów), FluidCAD (API, 90 funkcji), ShapeCraft (README, crate'y) i Kerno (README). Każdą pozycję
sprawdziłem w naszym kodzie. Rzeczy, które mamy (✓), pominąłem – jest ich większość. Zostało **129 pozycji** (L33, L58 i L70 okazały się już u nas – zostawione dla porządku).
Skróty: SC SolidCraft, MC MitCad, FC FluidCAD, SH ShapeCraft, KE Kerno. **✗** nie mamy, **~** częściowo.
Zgoda właściciela 22.12: „to co napisałeś już chcę” – P1–P14 zatwierdzone; reszta listy też do wdrażania po kolei.

### A. Otwieranie i zapis plików
| # | Funkcja | Kto | My | Uwagi |
|---|---|---|---|---|
| L1 | `.f3d`/`.f3z` z historią, bez programu źródłowego | MC | **~ → prawie ✓** | bryły, szkice, parametry i oś czasu jako nasze kroki (22.12); zostało: część 5 w DO-ZROBIENIA |
| L2 | **Parasolid XT** (`.x_t`, `.x_b`) – odczyt i zapis | SH | ~ | zrobione 23.12 (odczyt): Plik › Wstaw plik / Otwórz – .x_b i .x_t (też tekstowe, z wersji 13 i nowszych), bryły dokładne z kolorami; czytnik MIT przeniesiony do WebAssembly, odczyt postaci tekstowej dopisany u nas; zostało: zapis XT i pliki sprzed wersji 13 |
| L3 | `.sldprt` / NX `.prt` / Solid Edge `.par` / JT – bryły z wnętrza pliku | SH | ~ | zrobione 23.12: .sldprt (aktywna konfiguracja) i .sldasm w .zip z częściami – komponenty na miejscach, ukryte i wygaszone pominięte; .prt/.par/.psm/JT – wyszukanie zapisanych w środku danych XT (też spakowanych zlib i w strumieniach plików złożonych), sprawdzone na naszych plikach próbnych, nie na prawdziwych |
| L4 | `.shapr` (projekty z tabletowego programu CAD) – odczyt z historią | SH | ~ | zrobione 23.12: .shapr – bryły z zapisanych w nim danych XT (sprawdzone na naszym pliku próbnym); bez historii |
| L5 | `.ipt` / `.iam` z historią | MC, SC | ~ | zrobione 23.12: .ipt (bryły) i .iam w .zip z częściami – komponenty i podzłożenia na miejscach (też lustrzane i skalowane), brakujące części wymienione, ukryte i wygaszone pominięte; bez historii |
| L6 | `.3dm` z bryłami i blokami | MC, SC | ✓ | zrobione 23.12: .3dm dokładnie – bryły, powierzchnie NURBS z przycięciami i wyciągnięcia jako bryły OCCT, bloki w każdym miejscu wstawienia, kolory, jednostki na mm, siatki jako siatki; plik z samymi siatkami jak dotąd (rhino3dm, z warstwami) |
| L7 | `.rvt` z kondygnacjami | MC | ~ | etap 20: elementy jako siatki (geometria z pliku albo ściany/stropy z wymiarów), kondygnacje jako foldery, kolory materiałów; 24.12: dachy z obrysu, otwory drzwi/okien w ścianach prostych, góra ściany pod dachem; rodziny bez geometrii, schody i ściany kurtynowe jeszcze nie |
| L8 | `.kicad_pcb` / Gerber jako płytka 3D | MC, SC | ✓ | Plik › Importuj: .kicad_pcb – obrys (linie, łuki, okręgi, prostokąty, wielokąty), grubość, otwory padów i przelotek, elementy jako bloki z pól zajętości na wierzchu i od spodu; Gerbera nie czytamy |
| L9 | Chmura punktów (`.ply`, `.xyz`, `.e57`): wstaw, wyrównaj, odchyłka od bryły | MC, SC | ✓ | Więcej › Wstaw › Chmura punktów: .xyz/.txt/.csv/.pts/.ply/.e57 (wszystkie skany z pozycją, liczby zmiennoprzecinkowe i skalowane, punkty błędne pominięte), kolory odchyłki, dopasowanie do brył, CSV |
| L10 | Eksport URDF (robotyka), MJCF, SDF | SC, MC | ✓ | Plik › Eksportuj: URDF, SDF i MJCF z masami i złączami (ZIP z siatkami); sprawdzone w symulatorze fizyki |
| L11 | Eksport FBX, VRML | SH | ✓ | Plik › Eksportuj: FBX (binarny 7.4, kolory jako materiały) i VRML |
| L12 | „Wyślij do slicera” | SC, MC | **✓** | zrobione 22.12 (etap 1) |
| L13 | Eksport 3MF jako projekt druku (stoły, ustawienia, kolory na sloty) | MC, KE | **✓** | zrobione 22.12 (etap 1): stół jako 3MF, kolory na sloty; ustawień druku nie zapisujemy |
| L14 | Konwersja STL → STEP jednym poleceniem | SC | ✓ | Plik › STL na STEP… |
| L15 | Zapis z podpisem cyfrowym / weryfikacja podpisu | SC | ✓ | Plik › Podpisz i zapisz… (ECDSA P-256, klucz zostaje na urządzeniu, podpisane też imię i data), Plik › Sprawdź podpis…, sprawdzenie przy otwarciu |
| L16 | Pakiet rysunków (wszystkie arkusze naraz, PDF + DXF) | MC | **✓** | sprawdzone 22.12: Drukuj / PDF wszystkie i DXF wszystkich w jednym .zip |
| L17 | Strona przeglądarki do udostępnienia (podgląd modelu w linku) | MC | ✓ | Plik › Eksportuj › Strona WWW (podgląd 3D): jeden plik .html, bez serwera |
| L18 | Odzyskiwanie po awarii z listą wersji do wyboru | SC | **✓** | zrobione 22.12: Plik › Przywróć wcześniejszą kopię (8 ostatnich stanów z autozapisu) |

### B. Szkic
| # | Funkcja | Kto | My | Uwagi |
|---|---|---|---|---|
| L19 | Okrąg styczny do 2 i do 3 elementów (w szkicu 3D) | SC | ✓ | Okrąg › Styczny do 2 (promień) / Styczny do 3 – wiązania Styczne |
| L20 | Linie konstrukcyjne: dwusieczna, styczna z punktu, wspólna styczna dwóch okręgów, pod kątem, równoległa/prostopadła przez punkt | SC | **✓** | zrobione 22.12: Linia › dwusieczna, równoległa / prostopadła / pod kątem przez punkt, styczna z punktu, styczna do dwóch okręgów (zewn. i krzyżowa) |
| L21 | Prostokąt od środka boku | SC | **✓** | zrobione 22.12; mała rzecz |
| L22 | Szczelina łukowa przez 3 punkty | SC | ✓ | Szczelina › Łukowa (3 punkty), z wiązaniami |
| L23 | Splajn: stopień 5, z węzłami, „w tolerancji” z punktów | SC | **✓** | zrobione 23.12: splajn z punktami kontrolnymi może mieć stopień 5 (przełącznik „Stopień 5 (gładszy)”, krzywizna zmienia się płynnie); „Mniej punktów (w tolerancji)” było; węzły ustawiane ręcznie – nie |
| L24 | Splajn: dodaj / usuń punkt, odwróć kierunek, uchwyty styczności | SC | **✓** | zrobione 23.12: dodaj / usuń punkt, odwróć kierunek; „Uchwyty kierunku” – kropka przy każdym punkcie, przeciągnięcie skręca krzywą i zmienia, jak mocno |
| L25 | Krzywa izoparametryczna ściany do szkicu | SC, MC | ✓ | Rzutuj › Krzywe ściany (przez kliknięty punkt) |
| L26 | Profil skrzydła (NACA) | SC | **✓** | zrobione 22.12; prosty generator |
| L27 | Przekrój siatki (STL) jako krzywe szkicu | SC, MC | ✓ | Rzutuj › Przekrój – bryła lub siatka przecięta płaszczyzną szkicu, linie/łuki/okręgi/splajny |
| L28 | Profil obrotowy (sylwetka bryły obrotowej) | SC | **✓** | zrobione 23.12: linia w szkicu › „Profil obrotowy wokół tej linii” – zasięg bryły wokół osi jako zamknięty kontur (np. walec → prostokąt) |
| L29 | „Luźne końce” – pokaż i zwiąż otwarte końce | SC | ✓ | Sprawdź szkic: czerwone znaczniki, zaznacz krzywe, Zamknij szczeliny |
| L30 | Okno „Sprawdź szkic”: stopnie swobody, co nie jest związane | SC | ✓ | Modyfikuj › Sprawdź szkic: swobodne sposoby zmiany, luźne krzywe (zaznaczane), otwarte końce |
| L31 | Wiązanie krzywizny (G2) między splajnami w szkicu | SC | **✓** | było (wiązanie Gładkie G2), 22.12 sprawdzone testem splajn–splajn |
| L32 | Pociągnięcia „pędzlem 3D” (odręczne notatki na modelu) | SC | ✓ | Więcej › Notatki odręczne (pióro, palec, mysz; kolory, gumka) |
| L33 | Przycinanie przeciągnięciem po ścieżce | SC | **✓** | sprawdzone 24.12: w szkicu 3D przytnij przeciągnięciem – pociągnięcie z wciśniętym przyciskiem, zaczęte na linii, ucina kawałek każdej linii, nad którą przejdzie, jedno Cofnij przywraca całość (3d.real krok 30.swipe); w 2D – „nożyczki” |
| L34 | Rzutowanie szkicu na powierzchnię zakrzywioną | SC, MC | **✓** | zrobione 23.12: krzywe › „Rzuć na bryłę” – wzdłuż normalnej szkicu na powierzchnię (też zakrzywioną), wynik to krzywe przestrzenne (ścieżka, prowadnica); owinięcie i wytłoczenie były |
| L35 | Kod QR w tekście szkicu | MC | **✓** | zrobione 22.12; prosty i lubiany przy druku |
| L36 | Bloki w szkicu (grupa krzywych wstawiana wiele razy) | MC | **✓** | zrobione 23.12: „Utwórz blok” z zaznaczonych krzywych, „Wstaw kopię” (z obrotem) dotknięciem, zmiana oryginału zmienia kopie, „Rozbij blok” |
| L37 | Szkic główny dla kilku komponentów | MC | **✓** | zrobione 23.12: Przeglądarka › szkic › „Komponenty z tego szkicu…” – każdy zamknięty kształt to bryła w osobnym komponencie, wszystkie idą za szkicem |
| L38 | Wydruk szablonu 1:1 ze szkicu | MC | **✓** | zrobione 22.12: Modyfikuj › Drukuj 1:1 (okno wydruku, skala 1:1, bez linii konstrukcyjnych) |
| L39 | Wiązanie wielokąta (pilnuje foremności po edycji) | SC | ✓ | Zachowaj foremność na karcie Wielokąta; Rozbij, zachowaj foremność |

### C. Bryły
| # | Funkcja | Kto | My | Uwagi |
|---|---|---|---|---|
| L40 | Zaokrąglenie / fazka wierzchołka | KE | **✓** | zrobione 22.12 (Narożnik, strzałki wzdłuż krawędzi) |
| L41 | Zamiana Zaokrąglenie ↔ Fazka w trakcie, bez utraty wyboru | KE | **✓** | zrobione 22.12 |
| L42 | Wypełnienie przestrzeni ograniczonej ścianami (boundary fill) | SC, MC | **✓** | zrobione 22.12 |
| L43 | Bryła otaczająca (prostopadłościan/walec wokół części) | SC, MC | **✓** | zrobione 22.12, z zapasem |
| L44 | Kopuła na ścianie | SC | **✓** | zrobione 22.12 |
| L45 | Żebro siatkowe (web) | SC, MC | **✓** | zrobione 22.12 (Żebra siatką) |
| L46 | Narożniki „psia kość” do frezowania | SC, MC | **✓** | zrobione 22.12 (szkic); ważne przy CNC i laserze |
| L47 | Wpust–występ (tab and slot) do składania płyt | SC | **✓** | zrobione 22.12; mamy wczepy prostokątne |
| L48 | Czop i gniazdo (mortise & tenon) | MC | **✓** | zrobione 22.12 (Złącze › Czop i gniazdo: na wylot lub nie, z ramionami, zaokrąglone końce, luz) |
| L49 | Cięcia nacinane do gięcia sklejki (kerf) | MC | **✓** | zrobione 22.12 (Zawias giętki › Nacięcia do gięcia: liczba i rozstaw z promienia i kąta) |
| L50 | Frez krawędzi (ogee, wklęsły – profil routera) | MC | **✓** | zrobione 22.12: zaokrąglający, wklęsły, fazka, ogee, wręg; krawędzie proste i okrągłe |
| L51 | Gięcie bryły wzdłuż osi (flex) | MC | **✓** | zrobione 23.12: Wygięcie – bryła wygięta o kąt wokół osi (cała długość), przez gęstą siatkę; wynik jest siatką w miejscu bryły (Cofnij przywraca oryginał) |
| L52 | Panelizacja (podział na płyty) | MC | **✓** | zrobione 22.12 (Panele: na arkusze, równe części, potem rozkrój) |
| L53 | Kieszeń na wkładkę (np. magnes, nakrętka) | MC | **✓** | zrobione 22.12: magnesy, nakrętki 6-kątne i kwadratowe, wsuw z boku |
| L54 | Siatka komórek (cell grid) jako cecha | SC, MC | **✓** | zrobione 23.12: w Wypełnieniu pręty sześcienne i pręty z przekątnymi (obok gyroidu, plastra, kratki); „Zrób z tego bryłę” – krata jako bryła modelu (siatka) |
| L55 | Wypełnij wnękę | MC | **✓** | zrobione 22.12 |
| L56 | Klon bryły (powiązana kopia) | MC | **✓** | zrobione 23.12: Klon – kopia budowana po tym, co później zrobisz z oryginałem (otwór wycięty później jest i w klonie); też w menu bryły |
| L57 | Wyrównaj (Align) bryłę do bryły | SC, MC | **✓** | zrobione 23.12: Wyrównaj do bryły – ściana jednej bryły przyłożona do ściany drugiej (do siebie albo w tę samą stronę), krok Przesuń |
| L58 | Przekształć ścianę (przesuń/obróć/skaluj samą ścianę) | SC | ✓ | Przesuń/obróć ścianę, Skaluj ścianę |

### D. Powierzchnie
| # | Funkcja | Kto | My | Uwagi |
|---|---|---|---|---|
| L59 | Powierzchnia brzegowa (boundary) z 3–4 krawędzi | SC | **✓** | zrobione 22.12 (płat Coonsa na 3 lub 4 krzywych/krawędziach); mamy też wypełnienie |
| L60 | Przejście powierzchni (blend) z ciągłością G1/G2 | SC | **✓** | zrobione 22.12 (między dwiema krawędziami, G1 lub G2, napięcie) |
| L61 | Dopasuj powierzchnię do krawędzi (match) | SC | **✓** | zrobione 22.12 (G0 lub G1 do ściany za krawędzią) |
| L62 | Powierzchnia środkowa (midsurface) | SC, MC | **✓** | zrobione 22.12 (grubość ścianki mierzona sama) |
| L63 | Morfowanie / wygładzanie (fair) powierzchni | SC | **✓** | zrobione 22.12 (wygładzanie z zachowaniem krawędzi; nierówności przed/po); morfowanie: dopasowanie (L61) |
| L64 | Przywróć przyciętą powierzchnię (untrim) | SC | **✓** | zrobione 22.12 |
| L65 | Odwróć normalną powierzchni | SC | **✓** | zrobione 22.12 |
| L66 | Fazka/zaokrąglenie między powierzchniami | SC | **✓** | zrobione 22.12 (zaokrąglenie na styku, zszywa powierzchnie) |

### E. Geometria konstrukcyjna
| # | Funkcja | Kto | My | Uwagi |
|---|---|---|---|---|
| L67 | Płaszczyzna styczna do walca/kuli | SC | **✓** | zrobione 22.12 |
| L68 | Płaszczyzna przez 2 krawędzie / przez oś i punkt / przez punkt prostopadle do linii | SC | **✓** | zrobione 22.12; razem 11 rodzajów |
| L69 | Punkty: na ścieżce, średnia punktów, krawędź∩płaszczyzna, 3 płaszczyzny, 2 krawędzie, środek okręgu/kuli | SC | **✓** | zrobione 22.12 (7 rodzajów; środek kuli: przez przyciąganie do środka ściany) |
| L70 | Oś przez 2 płaszczyzny i przez 2 punkty | SC | ✓ | |

### F. Blacha i tworzywa
| # | Funkcja | Kto | My | Uwagi |
|---|---|---|---|---|
| L71 | Przetłoczenie (bead) | SC | **✓** | zrobione 22.12: wzdłuż linii szkicu, zaokrąglone końce, blacha zachowuje grubość |
| L72 | Połączenie narożników blachy (corner join / relief) | SC | **✓** | zrobione 22.12: narożniki zamknięte dwóch kołnierzy 90° ze szczeliną; podcięcia przy skróconych |
| L73 | Wciskane elementy złączne (nakrętki/kołki w blachę) | SC | **✓** | zrobione 22.12: nakrętki, kołki, tuleje M2.5–M8, otwór montażowy, min. grubość blachy |
| L74 | Kołnierz po ścieżce | SC, FC | **✓** | zrobione 22.12 (Kołnierz po krawędziach: wokół obrzeża, narożniki ukosowane – do spawania, bez rozwinięcia) |
| L75 | Perforacja (otwory w siatce na blasze) | SC | **✓** | zrobione 22.12: okrągłe, kwadratowe, sześciokątne, podłużne; rzędy przesunięte, margines, obrót |
| L76 | Rozpoznaj blachę w zwykłej bryle | SC | **✓** | zrobione 22.12: grubość, gięcia, promienie, rozwinięcie i tabela gięć |
| L77 | Tabela gięcia (eksport) i biblioteka reguł blachy | SC, MC | **✓** | zrobione 22.12: tabela gięć CSV (naddatek, potrącenie), reguły materiałów w kołnierzu |
| L78 | Ponowne zagięcie (refold) i odgięcie części | SC, FC | **✓** | zrobione 23.12: Rozwinięcie › Zagnij ponownie (z blachy) i Zagnij ponownie ze szkicu rozwinięcia (pamięta gięcia); wynik jako siatka |
| L79 | Tworzywa: „Rest” (wybranie pod drugą część), reguły ścianek | SC | **✓** | zrobione 22.12 (Wybranie pod część z luzem); mamy słupek, zatrzask, wręg, analizę grubości ścianek |

### G. Złożenia i ruch
| # | Funkcja | Kto | My | Uwagi |
|---|---|---|---|---|
| L80 | Grupa sztywna | SC | **✓** | zrobione 22.12 (etap 9) |
| L81 | Przegub „jak zbudowane” (bez przesuwania części) | SC | **✓** | u nas każde złącze takie jest: części zostają tam, gdzie je zamodelowano |
| L82 | Zębatka–zębnik, krzywka jako przeguby z przełożeniem | SC | **✓** | zrobione 22.12: zębatka–zębnik ze średnicy podziałowej; krzywka i przełożenie były |
| L83 | Znajdź granice przegubu (do kolizji) | SC | **✓** | zrobione 22.12: jedno złącze albo wszystkie naraz |
| L84 | Wykres ruchu (położenie/prędkość w czasie) i ślad punktu | SC | **✓** | 22.12 ślad punktu i CSV; 23.12 Wykres ruchu na ekranie: szybkość albo X, Y, Z w czasie |
| L85 | Zestawy kontaktów (które części mogą się stykać) | SC, MC | **✓** | zrobione 22.12 |
| L86 | Symulacja fizyczna | KE, SC | **✓** | 22.12 Upuść luźne części; 23.12 „Niech spadną (odbicia)” – bryły sztywne: obroty, przewracanie, zderzenia części między sobą, tarcie i odbicia (suwaki), ruch na żywo, wynik jako kroki Przesuń (etap 22). Bez sił i sprężyn |
| L87 | Elastyczne podzespoły, pozy złożenia | MC | **✓** | 22.12 pozy z nazwą; 23.12 komponent sztywny (rusza się w całości, jego złącza trzymane) albo elastyczny – z menu komponentu |
| L88 | Edycja komponentu w miejscu, wyodrębnij do pliku | SC | **✓** | zrobione 23.12: menu komponentu (⋯) – Edytuj w miejscu (tylko on widoczny, nowe rzeczy trafiają do niego), Zapisz jako osobny projekt |
| L89 | Znajdź identyczne kopie | SC | **✓** | zrobione 22.12 |
| L90 | Nadpisanie masy komponentu | SC | **✓** | zrobione 22.12 (Właściwości fizyczne › Podaj masę) |
| L91 | Zapamiętaj / przywróć położenie | SC, MC | **✓** | zrobione 22.12: pozy z nazwą (Zapisz pozę, Przejdź do tej pozy) |

### H. Analiza
| # | Funkcja | Kto | My | Uwagi |
|---|---|---|---|---|
| L92 | Linie odbicia (mapa otoczenia) | SC, MC | **✓** | zrobione 22.12 (Wyświetlanie › Analiza › Linie odbicia) |
| L93 | Krzywe izoparametryczne na ścianach | SC, MC | **✓** | zrobione 22.12 (Więcej › Sprawdź) |
| L94 | Najmniejszy promień | SC, MC | **✓** | zrobione 22.12: wklęsły i wypukły, ściany ciaśniejsze niż frez na czerwono |
| L95 | Dostępność narzędzia (z których stron frez dojdzie) | SC, MC | **✓** | zrobione 22.12 (Analiza › Dostępność frezu: ±X/±Y/±Z lub dowolna z sześciu stron) |
| L96 | Sprawdzenie symetrii | MC | **✓** | zrobione 22.12: procent, różnice w kolorach |
| L97 | Analiza ciągłości krawędzi (G0/G1/G2 kolorami) | SC, MC | **✓** | zrobione 22.12 |
| L98 | Przegląd parametru (seria wariantów i porównanie) | SC | **✓** | zrobione 22.12: do 12 wartości, objętość, masa, wymiary, „Użyj” |
| L99 | Stosy otworów (otwory w osi przez kilka części) | SC | **✓** | zrobione 22.12: różne średnice zaznaczone |
| L100 | Sprawdź geometrię (błędy B-rep) | MC | **✓** | zrobione 22.12, z przejściem do „Napraw bryłę” |
| L101 | Okno porównania z drugim plikiem | KE | ✓ | Plik › Porównaj z plikiem… |

### I. Druk 3D i produkcja
| # | Funkcja | Kto | My | Uwagi |
|---|---|---|---|---|
| L102 | Kilka stołów drukarki w projekcie | KE, MC | **✓** | zrobione 22.12 (etap 1) |
| L103 | Malowanie ścian na kolory filamentów / regiony druku | MC | **✓** | zrobione 23.12: kolory ścian idą do 3MF jako malowanie trójkątów na sloty filamentu (paint_color / mmu_segmentation) |
| L104 | Wymuszenie i blokada podpór na wybranych ścianach | MC | **✓** | zrobione 22.12 (etap 1) |
| L105 | Ściana na stół (wybór ściany leżącej na stole) | SC, MC | **✓** | zrobione 22.12 (etap 1) |
| L106 | Analiza druku (nawisy, cienkie ścianki razem) | MC | **✓** | zrobione 23.12: Kontrola druku – nawisy, mosty, cienkie ścianki, styk ze stołem i czy się mieści, kolory na bryle |
| L107 | Dostrajanie pasowań drukowanych (wzorzec do wydruku) | MC | **✓** | zrobione 22.12 (Wzorzec pasowań) |
| L108 | Filament: warianty na drukarkę i dyszę | MC | ✓ | Ustawienia › Jednostki i siatka › Drukarka 3D: profile drukarka · dysza · filament |
| L109 | Toczenie na tokarce (CAM) | MC | **✓** | zrobione 22–23.12: zgrubne + wykańczające, czoło, gwint (G32, przejścia malejące), rowek, wytaczanie od otworu; bez geometrii płytki |
| L110 | Laser na ścianach zakrzywionych (walce, stożki) | MC | **✓** | zrobione 22.12 (obrotnica: SVG/DXF, pochylenie dla stożka) |
| L111 | Plasterkowanie na warstwy do lasera (section stack) | SC | **✓** | zrobione 22.12 (Warstwy: płaskie do wycięcia, potem rozkrój) |

### J. Elementy gotowe i generatory
| # | Funkcja | Kto | My | Uwagi |
|---|---|---|---|---|
| L112 | Koła cykloidalne, koronowe, latarniowe, tarcze hipocykloidalne | MC | **✓** | zrobione 22.12: przekładnia cykloidalna, koło latarniowe, koło koronowe |
| L113 | Łożyska do wydruku | MC | **✓** | zrobione 22.12 (kulkowe, drukowane złożone) |
| L114 | Wielowypusty na wałku | SC, MC | **✓** | zrobione 22.12 (ISO 14 i własne, z piastą) |
| L115 | Pojemniki i podstawy w systemie siatki 42 mm | MC | **✓** | zrobione 22.12 |
| L116 | Siłowniki pneumatyczne, profile aluminiowe, elementy z katalogów | MC, FC | **✓** | zrobione 23.12: profile rowkowe 20/30/40 (8 rozmiarów, kształt uproszczony), siłowniki ISO 15552 Ø32–100 z siłami; plus części znormalizowane |
| L117 | Konstrukcje drewniane (meble, szafki, ramy z bali) | MC | **✓** | zrobione 22–23.12: szafka z płyt z szufladami (prowadnice, lista formatek), przegrody pionowe, zawiasy puszkowe z otworami, lista okuć; rama z bali z wcięciami na narożach |
| L118 | Ramy: zaślepka, blacha montażowa, cięcie rury pod rurę z szablonem DXF | SC | **✓** | zrobione 23.12: zaślepki i blachy montażowe (z otworami) na wolnych końcach ramy, szablon cięcia rury pod rurę (DXF + szkic) |
| L119 | Paczki części do instalacji / biblioteka społeczności | FC, MC | ~ | Więcej › Dodatki: paczki poleceń i części z pliku; wspólnego katalogu w sieci brak |

### K. Wygląd, widok, render
| # | Funkcja | Kto | My | Uwagi |
|---|---|---|---|---|
| L120 | Kopiuj / wklej wygląd, „pędzel” wyglądu | SC | **✓** | zrobione 22.12 |
| L121 | Okluzja otoczenia (AO) w widoku | SC | **✓** | zrobione 22.12: Cieniowanie › Cienie w narożnikach |
| L122 | Podziałka (scale bar) w widoku | SC | **✓** | zrobione 22.12 |
| L123 | Kilka widoków naraz, połączone kamery | SC | ✓ | Cieniowanie › Widoki naraz (2 albo 4), poruszają się razem albo osobno |
| L124 | Render ze śledzeniem promieni | MC | **✓** | zrobione 23.12: Render › Śledzenie promieni – własny tracer ścieżek (BVH, odbicia, szkło z załamaniem, miękkie cienie, światło w zakamarkach) w wątkach roboczych; = P10 z listy renderu |
| L125 | Monitor wydajności (czas każdej cechy) | KE | **✓** | zrobione 22.12: Więcej › Sprawdź › Czas kroków |

### L. Praca, historia, ustawienia
| # | Funkcja | Kto | My | Uwagi |
|---|---|---|---|---|
| L126 | Foldery na osi czasu, zależności cechy | SC | **✓** | zrobione 23.12: Historia › prawy klik › Zależności – czego krok używa, co go używa, ile kroków dalej na nim stoi (podświetlone na liście) |
| L127 | Profile ustawień (zapisz/wczytaj zestaw) | SC | **✓** | zrobione 22.12: Ustawienia aplikacji › Projekt › Profile ustawień |
| L128 | Zgłoś problem z aplikacji | SH, SC | **✓** | jest: Więcej › Opinia – otwiera stronę zgłoszenia, wysyła tylko użytkownik |
| L129 | Kursy w aplikacji (kilka minut każdy) | SH | **✓** | zrobione 23.12: Więcej › Kursy – 5 krótkich lekcji (pudełko, wspornik z otworami, wazon, tarcza z szykiem, do drukarki); karta przechodzi dalej sama, gdy krok jest zrobiony |
| – | Serwer MCP / asystent AI, obliczenia w LAN, wtyczki WASM | wszyscy / KE / SC, SH | ~ | wtyczki: polecenia-skrypty w piaskownicy (Dodatki); MCP, LAN – DO-ZROBIENIA |

## 5. Kolejność wdrażania (moja propozycja)
1. Najpierw rzeczy małe i pewne: L21, L35, L26, L46, L47, L120, L122, L67, L44, L41, L89.
2. Średnie, bardzo przydatne: L40/P6, L102/P3, L115, L113, L114, L112, L104, L94, L92, L96, L27.
3. Duże: L1–L4 (.f3d i Parasolid – osobne etapy), P5 symulacja, P10 render, P8, P11, P12.

## 6. Uwagi
- Pełna lista poleceń SolidCraft (`docs/features.md`, 1282 wiersze) i MitCad (`app/COMMANDS*.md`) – do przejścia
  pozycja po pozycji z naszym spisem (TESTY-NARZEDZI.md); to druga część porównania.
- Propozycje dopisane do DO-ZROBIENIA.md, sekcja „Propozycje z porównania”.

## 7. Stan na 22.12.2026 (wieczór)

Z 129 pozycji listy: **30 mamy** (w tym L33, L58, L70, które okazały się już u nas), **43 częściowo** (w tym L1 – prawie całe), **56 brak**.
Od rana zrobione: L21, L26, L35, L41, L44, L46, L47, L67, L89, L120, L122, a L1 (pliki .f3d/.f3z) prawie w całości.
Etap 1 planu (PLAN-ETAPOW.md, druk 3D): L12, L13, L102, L104, L105.
Etap 2 planu (bryły): L40, L42, L43, L45, L53, L55.
Etap 3 planu (generatory do druku): L107, L112, L113, L114, L115.
Etap 4 planu (analiza): L92–L100.
Etap 6 planu (drewno, CNC, laser): L48, L49, L50, L52, L110, L111; częściowo L109, L117.
Etap 7 planu (blacha i tworzywa): L71–L77, L79; L78 nadal częściowo.
Etap 8 planu (powierzchnie i konstrukcja): L59–L66, L68, L69; L51 (gięcie bryły) przeniesione do DO-ZROBIENIA.
Etap 9 planu (złożenia i ruch): L80–L83, L85, L90, L91; częściowo L84, L86 (P7), L87; L88 bez zmian.
Etap 10 planu (widok, praca): L18, L121, L125, L127; L16 i L128 okazały się już u nas; L123, L124 przeniesione do DO-ZROBIENIA.
Etap 11 planu (pliki): L14, L101; częściowo L9 (bez .e57), L10 (URDF), L11 (VRML); L2–L8, FBX, MJCF/SDF w DO-ZROBIENIA.
Etap 14 planu (pliki 2): L6 (~), L8, L9, L10, L11, L15.
Etap 13 planu (widok, druk, udostępnianie): L123, L108, L32, L17.
Etap 15 planu (szkic 2): L23, L24, L28, L34, L36, L37.
Etap 16 planu (bryły i złożenia 2): L51, L54, L56, L57, L84, L86, L87, L88.
Etap 17 planu (produkcja i generatory 2): L78, L103, L106, L109, L116, L117, L118.
Etap 18 planu (praca i duże): L124, L126, L129; P14 dalej – importery jako moduły WebAssembly w paczkach dodatków; L2–L5, L7, P10, P13 w DO-ZROBIENIA.
Etap 12 planu (duże i sieciowe): wtyczki (P14) jako paczki poleceń-skryptów i części (L119) – Więcej › Dodatki; P10, P13, P4 w DO-ZROBIENIA.

| Grupa | ✓ mamy | ~ częściowo | ✗ brak |
|---|---|---|---|
| A. Otwieranie i zapis plików | 12 | 6 | 0 |
| B. Szkic | 21 | 0 | 0 |
| C. Bryły | 19 | 0 | 0 |
| D. Powierzchnie | 8 | 0 | 0 |
| E. Geometria konstrukcyjna | 4 | 0 | 0 |
| F. Blacha i tworzywa | 9 | 0 | 0 |
| G. Złożenia i ruch | 12 | 0 | 0 |
| H. Analiza | 10 | 0 | 0 |
| I. Druk 3D i produkcja | 10 | 0 | 0 |
| J. Elementy gotowe i generatory | 7 | 1 | 0 |
| K. Wygląd, widok, render | 6 | 0 | 0 |
| L. Praca, historia, ustawienia | 4 | 0 | 0 |
| **Razem** | **122** | **7** | **0** |

### Pliki .f3d / .f3z (L1) – co już wchodzi
- Bryły (dokładne, z blobów historii), komponenty na swoich miejscach, pakiety .f3z.
- Szkice z wiązaniami i wymiarami, teksty w szkicu (naszą czcionką), parametry jako zmienne.
- Oś czasu jako nasze kroki (gdy zbudowane bryły zgadzają się z plikiem; inaczej dokładne bryły pliku i komunikat
  z powodem): wyciągnięcie (dwie strony, odsunięty start, zbieżność, cienkie, ściana bryły), zaokrąglenie, fazka,
  obrót (też w obie strony), loft (linia środkowa, szyny, warunki styczności, zamknięty), przeciągnięcie, skorupa,
  przesunięcie/obrót, podział, usuwanie, łączenie, szyki kołowe i prostokątne (dwa kierunki, symetryczne,
  z pominiętymi), lustro (też z łączeniem), otwory, gwinty, płaszczyzny konstrukcyjne.
- Prawdziwe pliki z sieci: 5 z 7 jednoczęściowych odtworzonych krok po kroku (bryła = plik); lampa buduje się, ale
  inaczej niż w pliku; battery.f3d – brak punktu ściany w pliku.

### Brak (✗) – według grup
- brak

### Częściowo (~) – według grup
- **A. Otwieranie i zapis plików**: L1 `.f3d`/`.f3z` z historią, bez programu źródłowego, L2 Parasolid XT (bez zapisu), L3 `.prt`/`.par`/JT (nie sprawdzone na prawdziwych plikach), L4 `.shapr` (bez historii), L5 `.ipt`/`.iam` (bez historii), L7 `.rvt`/`.rfa` (siatki; bez dachów, otworów i rodzin bez zapisanej geometrii)
- **J. Elementy gotowe i generatory**: L119 Paczki części do instalacji / biblioteka społeczności

### Propozycja na następne kroki
1. Etap 21: L1 część 5. Etap 22: pełna symulacja fizyczna.
2. L119 wspólny katalog paczek; P10, P13 (DO-ZROBIENIA).
