# Plan etapów (od 22.12.2026)

Zasada: robię etapy po kolei. Po każdym etapie: testy (jednostkowe z jądrem + w przeglądarce prawdziwym wejściem),
commit, krótki raport. Właściciel zatwierdza etap → następny. Wydanie tylko po osobnej zgodzie.
Numery L z PORÓWNANIE.md (sekcja 4 i 7), P z DO-ZROBIENIA.md.

## Etap 1 – druk 3D: slicer i stoły – ZROBIONY i ZATWIERDZONY 22.12
- P6 / L12 „Wyślij do slicera”: jedna lub kilka brył (zaznaczone albo wszystkie) jako 3MF:
  - Android: udostępnienie pliku do wybranej aplikacji slicera (systemowe „Otwórz w…”), zapamiętanie ostatniej;
  - komputer: pobranie pliku 3MF/STL od razu z nazwą projektu (przeglądarka nie może sama uruchomić programu –
    powiem to w oknie), w PWA „Otwórz za pomocą”, gdzie system na to pozwala.
  - Ustawienie: domyślny format – po decyzji właściciela STEP (domyślnie) albo 3MF, bez STL; jednostka, układ na stole.
- P5 / L102 / L13: kilka stołów drukarki zapisanych w projekcie, pakowanie 0/45/90°, kolory → sloty filamentu w 3MF.
- L105 ściana na stół, L104 wymuszenie/blokada podpór na ścianach (zapis w 3MF jako modyfikatory).

## Etap 2 – bryły, część 1 – ZROBIONY i ZATWIERDZONY 22.12
- L40 / P8 zaokrąglenie i fazka wierzchołka z uchwytami.
- L42 wypełnienie przestrzeni między ścianami, L43 bryła otaczająca (prostopadłościan/walec).
- L45 żebro siatkowe, L53 kieszeń na wkładkę (magnes, nakrętka), L55 wypełnij wnękę.

## Etap 3 – generatory do druku – ZROBIONY 22.12, ZATWIERDZONY 22.12
- L115 pojemniki i podstawy w siatce 42 mm, L113 łożyska do druku, L114 wielowypusty,
  L112 koła cykloidalne, koronowe, latarniowe, tarcze hipocykloidalne, L107 wzorzec pasowań do wydruku.

## Etap 4 – analiza – ZROBIONY 22.12 (czeka na zatwierdzenie; razem z nim: odbiornik Wi-Fi na laptopie – zrobiony)
- L94 najmniejszy promień, L92 linie odbicia, L96 sprawdzenie symetrii, L93 krzywe izoparametryczne,
  L97 ciągłość krawędzi kolorami, L99 stosy otworów, L95 dostępność frezu, L98 przegląd parametru, L100 sprawdź geometrię.

## Etap 5 – szkic
- L27 przekrój siatki (STL) jako szkic, L25 krzywa izoparametryczna do szkicu, L39 wiązanie wielokąta,
  L19, L20, L22–L24, L28–L31, L34, L36, L38 (dokończenie pozycji częściowych), L37 szkic główny dla komponentów,
  L32 notatki „pędzlem” na modelu (rysik).
- **Zakończony 22.12**: zrobione L27, L25, L39, L22, L29, L30, L19, L20, L31 (test), L38; częściowo L23 (mniej punktów
  w tolerancji), L24 (dodaj/usuń punkt, odwróć). Testy: meshSection, inspect, polygonRegular, arcSlot, sketchReport,
  tangentCircle, constructionLines, splineEdit, sketchPrint, sketchmore, przeglądarka sketch5 10/10.
  Większe pozycje przeniesione do DO-ZROBIENIA („Z etapu 5 – większe”): L28, L32, L34, L36, L37, splajn stopnia 5
  z węzłami (L23), uchwyty styczności (L24).

## Etap 6 – drewno, CNC, laser – ZROBIONY i ZATWIERDZONY 22.12
- L48 czop i gniazdo, L49 nacięcia do gięcia sklejki, L50 frez krawędzi, L52 panelizacja, L117 meble i szafki,
  L111 plasterkowanie na warstwy, L110 laser na walcach i stożkach, L109 toczenie (CAM).
- **Zakończony 22.12**: zrobione L48 (czop i gniazdo w Złączu), L49 (nacięcia do gięcia w Zawiasie giętkim), L117
  (szafka z płyt z listą formatek), L52 (panele na arkusze), L111 (warstwy, płaskie do wycięcia, z rozkrojem),
  L50 (frez krawędzi: 5 profili), L110 (laser z obrotnicą: SVG/DXF), L109 (toczenie: zgrubne, wykańczające, czoło,
  G-code). Testy: tenon, kerfbend, cabinet, bodycut, routeredge, rotarylaser, turning, przeglądarka wood6 8/8.
  Większe pozostałości w DO-ZROBIENIA („Z etapu 6 – większe”).

## Etap 7 – blacha i tworzywa – ZROBIONY 22.12 (właściciel zatwierdził z góry wszystkie etapy do końca)
- L71 przetłoczenie, L73 wciskane elementy, L74 kołnierz po ścieżce, L75 perforacja, L76 rozpoznaj blachę,
  L72, L77, L78, L79 (dokończenie).
- **Zakończony 22.12**: zrobione L71, L73, L74 (kołnierz po krawędziach, narożniki ukosowane), L75, L76 (z tabelą gięć),
  L72 (narożniki zamknięte), L77 (CSV + reguły materiałów), L79 (wybranie pod część). L78 zostaje częściowo
  (DO-ZROBIENIA). Testy: sheet7 24/24, przeglądarka sheet7 7/7; sheetmetal 30/30 bez zmian.

## Etap 8 – powierzchnie i geometria konstrukcyjna – ZROBIONY 22.12
- L59 powierzchnia brzegowa, L61 dopasuj do krawędzi, L62 powierzchnia środkowa, L63 wygładzanie, L64 untrim,
  L60, L65, L66, L68, L69 (dokończenie), L51 gięcie bryły (flex).
- **Zakończony 22.12**: zrobione L59–L66 (Modyfikuj › Powierzchnie), L68 (3 nowe płaszczyzny), L69 (Konstrukcja ›
  Punkt: 7 rodzajów). L51 gięcie bryły nie zrobione – jądro w przeglądarce nie ma zamiany bryły na NURBS potrzebnej
  do wygięcia (DO-ZROBIENIA). Testy: surface8 45/45, przeglądarka surface8 5/5; surfaces 10/10 bez zmian.

## Etap 9 – złożenia i ruch – ZROBIONY 22.12
- L80 grupa sztywna, L81 przegub „jak zbudowane”, L83 granice przegubu, L84 wykres ruchu i ślad punktu,
  L85 zestawy kontaktów, L87 elastyczne podzespoły i pozy, L90 nadpisanie masy, L82, L88, L91 (dokończenie).
- P7 / L86 symulacja fizyczna „na próbę”.
- **Zakończony 22.12**: w Złożeniach: Grupa sztywna, Znajdź granice (jednego złącza i wszystkich), Zębatka
  i zębnik, Ślad punktu (rysowany, długość, prędkość, CSV), Zestaw kontaktów, Zapisz pozę / Przejdź do tej pozy,
  Upuść luźne części (grawitacja na próbę, krok Przesuń). Właściwości fizyczne › Podaj masę. L81 było już takie.
  Częściowo: L84 (bez wykresu na ekranie), L86 (bez sił), L87 (bez elastycznych podzespołów), L88 bez zmian
  (DO-ZROBIENIA). Testy: assembly9 17/17, przeglądarka asm9 6/6; assemblytool, joints, jointsmore, motion
  i przeglądarka asm-render-16 (591–593) bez zmian.

## Etap 10 – widok, render, praca – ZROBIONY 22.12 (częściowo)
- L121 okluzja otoczenia, L123 kilka widoków, P12 / L124 render ze śledzeniem promieni, L125 czas każdej cechy,
  L126 foldery osi czasu, L127 profile ustawień, L129 kursy, L18 odzyskiwanie z listą wersji, L16 pakiet rysunków,
  L128 zgłoś problem (tylko na żądanie użytkownika, nic nie wysyła samo).
- **Zakończony 22.12**: Cieniowanie › Cienie w narożnikach (okluzja otoczenia), Więcej › Sprawdź › Czas kroków,
  profile ustawień (Ustawienia aplikacji › Projekt), Plik › Przywróć wcześniejszą kopię (8 ostatnich stanów
  z autozapisu, otwiera się w nowej karcie). L16 (PDF i DXF wszystkich arkuszy) i L128 (Więcej › Opinia) już były.
  Nie zrobione: L123 kilka widoków naraz, L124 render ze śledzeniem promieni, L129 więcej kursów, L126 zależności
  cechy (DO-ZROBIENIA). Testy: view10 9/9, przeglądarka view10 4/4.

## Etap 11 – pliki – ZROBIONY 22.12 (częściowo)
- .f3d część 5 (lampa, szyki w szkicu jako zmienne, tekst po krzywej, komponenty przesunięte, otwory po krawędziach…).
- L2–L4 Parasolid XT (odczyt, potem zapis) i pliki, które go zawierają; L14 STL → STEP jednym poleceniem.
- P11 / L10–L11 eksport URDF, FBX, VRML; L6 .3dm, L8 płytki, L9 chmury punktów; L5, L7 – po sprawdzeniu licencji.
- P9 / L101 okno porównania drugiego pliku.
- Zakończony 22.12: eksport URDF (ZIP z siatkami, masy z materiałów, złącza ze złożenia) i VRML; chmura punktów
  (.xyz/.txt/.csv/.pts/.ply) z kolorami odchyłki, dopasowaniem do brył i CSV; Plik › STL na STEP…; Plik › Porównaj
  z plikiem…. Testy: files11 (29/29), przeglądarka files11 (5/5). Reszta (L2–L8, FBX, MJCF/SDF, .e57, .f3d cz. 5)
  w DO-ZROBIENIA.

## Etap 12 – duże i sieciowe – ZROBIONY 22.12 (częściowo)
- P10 obliczenia na komputerze w LAN, P13 serwer MCP / asystent z kluczem użytkownika, P14 wtyczki WASM, L119 paczki części.
- P4 dodatek do Fusiona (eksport biblioteki) – na końcu, wymaga Fusiona do prób.
- Na później (pomysł właściciela): analiza przepływu powietrza.
- Zakończony 22.12: Więcej › Dodatki – paczki (.zip z pack.json, pojedynczy .js albo .super) z poleceniami
  (skrypty w osobnym wątku, bez dostępu do strony i sieci; jedno Cofnij) i częściami (wstawiane jak projekt),
  zapamiętane na urządzeniu, do usunięcia. Testy: addons (14/14), przeglądarka addons12 (4/4). P10, P13, P4,
  wtyczki-importery WASM i wspólny katalog paczek w DO-ZROBIENIA.

## Wydanie 1.10.45.0 (22.12)
- Etapy 5–12, wysyłka do slicera z bryły, odbiornik 1.0.1; wydania v1.10.45.0 i odbiornik-1.0.1 na GitHubie.

## Plan dalszy (od 22.12 wieczorem): wszystko, co zostało w PORÓWNANIE (✗ i ~), po kolei, bez czekania na zgodę
Zgoda właściciela 22.12: „rozpisz etapy i rób po kolei, nie przestawaj, nie musisz mnie pytać”.

## Etap 13 – widok, druk, udostępnianie – ZROBIONY 22.12
- L123 kilka widoków naraz (2 albo 4), kamery połączone albo osobne.
- L108 warianty filamentu na drukarkę i dyszę (temperatura, przepływ, luz) w materiałach druku.
- L32 notatki odręczne „pędzlem” na modelu (rysowane na ścianach, zapisane w projekcie, do ukrycia/usunięcia).
- L17 podgląd do udostępnienia: jeden plik HTML z modelem i własną przeglądarką 3D (bez internetu, bez serwera).
- Zakończony 22.12: wszystkie cztery. Testy: view13 (13/13), przeglądarka view13 (4/4).

## Etap 14 – pliki 2 – ZROBIONY 22.12
- L6 .3dm (biblioteka rhino3dm, MIT, wczytywana przy imporcie): siatki i bryły.
- L8 płytka .kicad_pcb jako bryła (obrys, grubość, otwory, pady).
- L15 podpis cyfrowy projektu (klucz na urządzeniu, sprawdzenie podpisu przy otwarciu).
- L9 .e57 (punkty z XML + bloki binarne), L10 MJCF i SDF, L11 FBX (wersja tekstowa).
- Zakończony 22.12: wszystkie sześć; .3dm jako siatki (rhino3dm nie siatkuje brył ani nie zapisuje STEP), FBX binarny
  (programy do animacji czytają go pewniej niż tekstowy). Sprawdzone także obcymi czytnikami (tylko lokalnie): MJCF w
  symulatorze fizyki, FBX w czytniku siatek, .e57 na przykładowych skanach biblioteki E57, .kicad_pcb na płytkach
  demonstracyjnych, .3dm na plikach przykładowych openNURBS (żaden z tych plików nie trafił do repozytorium).
  Testy: files14 (71/71), przeglądarka files14 (5/5).

## Etap 15 – szkic 2 – ZROBIONY 23.12
- L37 szkic główny dla kilku komponentów (wiele brył z jednego szkicu, szkic w złożeniu).
- L36 bloki w szkicu (wstawienie wiele razy, edycja raz), L34 rzut na powierzchnię zakrzywioną,
  L23/L24 splajn stopnia 5 i uchwyty styczności, L28 profil obrotowy.

## Etap 16 – bryły i złożenia 2 – ZROBIONY 23.12
- L51 gięcie bryły (jeśli jądro pozwoli: przez siatkę i odbudowę), L56 klon bryły, L57 wyrównaj bryłę do bryły,
  L54 siatka komórek jako cecha.
- L84 wykres ruchu, L86 symulacja fizyczna (ciała sztywne), L87 elastyczne podzespoły, L88 edycja w miejscu.

## Etap 17 – produkcja i generatory 2 – ZROBIONY 23.12
- L78 odgięcie/zagięcie, L103 malowanie ścian, L106 analiza druku razem, L109 toczenie (gwint, rowki),
  L116 elementy z katalogów, L117 ramy z bali, L118 zaślepki i cięcie rur.

## Etap 18 – praca i duże – ZROBIONY 23.12 (L2–L5, L7, P10, P13 – patrz DO-ZROBIENIA)
- L126 zależności cech, L129 więcej kursów, L124 render ze śledzeniem promieni, P10/P13/P14 – co się da.
- L2–L4 Parasolid XT tekstowy (.x_t) – próba własnego czytnika; L3 (.sldprt, .prt, .par, JT), L5 (.ipt/.iam),
  L7 (.rvt) – formaty zamknięte: tylko jeśli znajdzie się otwarta biblioteka o zgodnej licencji.

## Etap 19 – formaty CAD z czytnikami MIT (zlecone 23.12) – ZROBIONY 23.12
- Odkryte 23.12: MitCad (MIT) ma własne czytniki napisane od zera: Parasolid XT (.x_t/.x_b), .sldprt/.sldasm,
  .ipt/.iam, .3dm (dokładne powierzchnie), .rvt/.rfa. Przenoszę je do WebAssembly obok czytnika .f3d.
- XT, .sldprt/.sldasm (bryły i położenie komponentów), .ipt/.iam (bryły i wystąpienia), .3dm jako bryły dokładne
  (siatki tylko jako zapas).
- Zrobione: moduł sg_cad.wasm (wasm/f3d/sg-cad); XT binarny i tekstowy (tekstowy dopisany u nas), .sldprt, .sldasm
  i .iam w .zip z częściami, .ipt, .3dm dokładnie; XT szukany też w .prt/.par/.psm/JT/.shapr. Testy: cad19.test
  (46), przeglądarka cad19 (6/6); files14 dalej 5/5.

## Etap 20 – .rvt/.rfa – ZROBIONY 23.12
- Kondygnacje jako foldery, elementy jako bryły (geometria z pliku, zapas: pudełko), materiały jako kolory.
- Zrobione: czytnik .rvt/.rfa/.rte/.rft w sg_cad.wasm; element = siatka w mm z geometrii, którą plik przechowuje
  (B-rep z pliku → trójkąty) albo z siatki zapisanej w rekordzie; gdy pliku brak geometrii – ściany i stropy
  budowane z wymiarów (linia, grubość typu, wysokość; strop z obrysu z otworami); kolor z materiału warstwy typu;
  nazwa „kondygnacja / Rodzina:Typ:id”, folder na kondygnację; pominięte (typy, opisy widoków, elementy znane
  tylko z obrysu) policzone w komunikacie. Testy: rvt20.test (21), przeglądarka rvt20 (4/4).

## Etap 21 – .f3d część 5 – ZROBIONY 23.12 (w zakresie, jaki dało się sprawdzić)
- Pozostałe kroki osi czasu (lista w DO-ZROBIENIA, P3 część 5), sprawdzane na zbiorze plików z sieci (lokalnie).
- Zbiór: 9 prawdziwych plików .f3d (reszta pobranych to wskaźniki LFS). Odtwarzane krok po kroku: cube20,
  cube20_fillet, cube30, cylinder, battery_3s_18650_pack (3 bryły); dwa złożenia wymagają paczki .f3z.
- Zrobione: loft pierścieni z pliku jest pełny (nowa opcja loftu `filled`); test f3d21 (3/3).
- Nie zrobione, bo żaden dostępny plik tego nie ma (bez próbki nie da się sprawdzić, jak plik to zapisuje): szyki
  w szkicu z liczbą jako zmienną, tekst po krzywej, wymiary do geometrii rzutowanej, otwory po krawędziach,
  pogłębienie ≠ 90°, gwint na części długości, przeciągnięcie z szyną/zbieżnością. battery.f3d: oś czasu zaczyna się
  od cięć ścian, zanim powstanie bryła – plik daje swoje dokładne bryły.

## Etap 22 – symulacja fizyczna do końca – ZROBIONY 23.12
- Złożenia › „Niech spadną (odbicia)”: każda luźna część to bryła sztywna z własnej siatki (dziury i wnęki też, nie
  otoczka) – masa, środek masy i bezwładność z objętości; obraca się, przewraca, odbija, ślizga, spada na inne części
  i na podłogę. Części trzymane złączem i część nieruchoma stoją, ale inne na nie spadają. Suwaki Odbicie i Tarcie.
  Ruch pokazany na żywo, potem jeden krok Przesuń (z obrotem) na każdą część, która się ruszyła; Cofnij wraca.
- Silnik: impulsy sekwencyjne z przeniesieniem z kroku na krok (stos się uspokaja), krok 1/240 s (krótszy przy
  szybkim ruchu), styk w ~700 punktach powierzchni każdej części, normalna ściany (nie skos do krawędzi).
- Testy: tests/rigid22.test.ts (18: masa, płaski upadek, sześcian za krawędzią spada i leży, ćwierć za krawędzią
  zostaje, deska przechylona w obie strony, stos, pudełko do kubka, tarcie na pochylni, wysokość odbić, części
  w sobie, klocek na klocku bez pełzania), tests/browser/rigid22.real.mjs (3: przewrócenie z obrotem 90°, Cofnij,
  klocek zostaje na górze), bodies16 krok 5 dalej przechodzi.
- Nie zrobione (w DO-ZROBIENIA): siły i sprężyny, silnik, złącza w trakcie spadania, gęstość z materiału.

## Etap 23 i dalej – reszta DO-ZROBIENIA, po kolei

## Równolegle, bez osobnego etapu
- Kolejka testów 2 (telefon i dotyk), testy przeglądarkowe 101/371/372 do dostosowania, 119 do zbadania.
- Netlify: po odblokowaniu kredytów (~24.12) – przypomnę.
- Rzeczy, których świadomie nie robię: L15 podpis cyfrowy i L17 strona do udostępniania (wymagają serwera/kluczy) –
  chyba że właściciel zechce.
