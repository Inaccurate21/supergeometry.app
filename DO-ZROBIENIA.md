# Do zrobienia (czeka na zgodę)

Lista zmian zgłoszonych przez właściciela. Zmieniamy dopiero po jego zgodzie.

## Uwagi właściciela 2026-12-25 (telefon)

- [x] Cofnij / ponów z powrotem nad dolnym paskiem przy rozmiarze interfejsu innym niż 100% (przyczyna: poz. 42 usunęła szerokość z ustawień strony). Test: phone-bars-strength krok 1. Do potwierdzenia na telefonie.
- [x] Górny pasek przesuwany palcem (kółkiem myszy też), nazwy w całości, bez skracania – zastępuje skracanie z poz. 42 (touch-01 poz. 42 zmieniona świadomie). Test: phone-bars-strength krok 2.
- [x] Przepływ przez część: wylot można wskazać kształtem szkicu albo stuknięciem w sam otwór (krawędź może mieć 0,5 mm); kilka otworów w jednej ścianie – każdy osobno. Testy: airflow-opening 3/3, holes.test 9/9, duct 29/29.
- [x] „Obliczanie…” wytrzymałości bez końca: cienkie ścianki liczone jako powłoki, rozkładem bezpośrednim (też w analizie naprężeń: 40 s → 3 s na modelu właściciela, ten sam wynik); pasek postępu, sekundy i Stop. Testy: phone-bars-strength krok 3, feashell 8/8, fea 10/10, strength 23/23.
- [x] Revit: Plik → Eksport → IFC (Revit) (IFC4: każda bryła osobnym elementem z nazwą, kolorem, materiałem i objętością). Zapisu .rfa/.rvt nie ma: nie znaleziono otwartego projektu, który tworzy taki plik od zera (są czytniki i narzędzia do podmiany fragmentów gotowego pliku). Schemat IFC4 sprawdzony walidatorem (0 uwag). Do potwierdzenia: otwarcie w Revicie (nie mam go tu). Testy: ifcwrite 17/17, ifc-export 4/4.
- [x] Import IFC: każdy element budynku osobną bryłą (nazwa, kolor, folder kondygnacji); wcześniej wszystko było jedną siatką, bez objętości, gdy elementy się stykały.
- [x] touch-01 poz. 2, 36, 39 i 48 (26.12): test dostosowany do przewijanego górnego paska (Twoja prośba z 25.12: pełne nazwy, pasek przesuwany palcem) – palec przesuwa pasek i dopiero wtedy dotyka „Więcej”; na telefonie pionowo, bokiem i na tablecie pionowo każdy przycisk da się dosięgnąć.
- [x] touch-01 poz. 3: podpisy dolnego paska ucięte na telefonach 360–390 px (Przekształć, Konstrukcja, Modyfikuj, Połącz, Utwórz); na telefonie właściciela całe. **Decyzja właściciela 26.12: nie skracać, zostaje jak jest** (krok 3 w touch-01 dalej to pokazuje – znane, nie blokuje wydania).

## Prośby właściciela 2026-12-26

- [x] Poz. 42: przy rozmiarze 110% skracać napisy (z „…”), nie zostawiać samych ikon. (Zastąpione 25.12 przewijaniem paska – wyżej.)
- [x] Struktury powierzchni do nakładania na bryłę lub wybrane ściany, ok. 150 do wyboru, z podglądem 3D: narzędzie „Struktura powierzchni” (Produkcja / Utwórz) – 160 wzorów w 12 grupach (radełka, żebra, fale, plastry, kwadraty, kropki, cegły, sploty, gwiazdy, natura, przemysłowe, szum), każdy z miniaturą; wyszukiwanie po nazwie; głębokość do 10 mm, rozmiar kafla, obrót, nałożenie od boków / dookoła osi / na kulę, odwrócenie, szczegółowość; podgląd na bryle na żywo; trafia do 3MF i STL (STEP zostaje gładki). Testy: tests/patterns.test.ts, tests/browser/texture-01.real.mjs.
- [ ] Zauważone przy testach: w oknie „Drukuj / Udostępnij” dłuższe nazwy („Wyślij do slicera”, „Stoły drukarki”) nachodzą na opis obok – do poprawy (wygląd, czeka na zgodę).
- [ ] Do rozważenia: struktura także na samej bryle (STEP), nie tylko w plikach do druku – dużo cięższe, czeka na decyzję.

## Prośby właściciela 2026-12-23

- [x] Ustawienia odbiornika i wysyłki do slicera (luz drukarki, STL, Wyślij do slicera, Komputer w tej sieci) we własnej zakładce: Ustawienia aplikacji › „Druk 3D” i koło zębate › „Druk 3D i slicer” (nie w Jednostkach i siatce) – wishes23 krok 3.
- [x] Wstęga: przy nowej wersji świeci „Aktualizuj” na górnym pasku, a nie „Więcej” (reguła wstęgi gasiła tło; „Aktualizuj” zostaje na pasku jako ostatni) – wishes23 krok 4.
- [x] Dwa razy wciśnięte kółko myszy = Dopasuj (jak F) – wishes23 krok 1.
- [x] Klawiatura numeryczna przy myszy: zostaje + opcja wyłączenia – wishes23 krok 2.
- [x] DWG (24.12): skojarzenie plików .dwg z aplikacją na Androidzie (APK 0.10.21.0 – typy DWG i rozszerzenie .dwg w „Otwórz za pomocą”); multiodnośniki (ramiona, załamanie, tekst albo blok); multilinie (każda linia jako polilinia, przesunięta wzdłuż ścięć); obrazy rastrowe – ramka w miejscu obrazu z nazwą jego pliku (sam obraz to osobny plik obok rysunku, w DWG go nie ma); arkusze (obszar papieru) – każdy arkusz z własną treścią jako blok o jego nazwie (krawędź papieru, ramki rzutni, tabelka, opisy), postawiony z prawej strony rysunku; arkusz z samymi rzutniami pominięty. Testy: dwg.test (110, w tym prawdziwy multiodnośnik i multilinia z przykładu LibreDWG), dwg.real 10/10.
  - [x] Obraz rastrowy: w trybie 2D „Otwórz DXF / DWG” pozwala zaznaczyć rysunek razem z plikami jego obrazów – obraz o tej samej nazwie pliku trafia w swoją ramkę (to samo miejsce i rozmiar; obrócony zostaje ramką) (24.12). Testy: dwg.test 112, dwg.real 10/10.
  - [x] Rzutnie arkusza pokazują model: to, co w całości mieści się w oknie rzutni, w jej skali i obrocie (jako blok wstawiony w ramkę); obiekty przecięte krawędzią okna pominięte (liczone w komunikacie); rzutnia z boku/izometryczna zostaje samą ramką; arkusz z samymi rzutniami jest teraz przenoszony, jeśli coś pokazują (24.12). Testy: dwg.test 117, dwg.real 10/10.
  - [x] Proste linie i polilinie przecinające okno rzutni są przycinane do jego krawędzi (24.12; dwg.test 119).
  - [x] Okręgi i łuki przecinające okno rzutni – przycinane do jego krawędzi jako łuki (24.12; dwg.test 119).
  - [x] Splajny, elipsy i polilinie z łukami przecięte oknem rzutni – przycinane jako polilinie wzdłuż nich (24.12; dwg.test 120). Przecięte kreskowania (obrysy przycięte, wzór zostaje na miejscu), wymiary, odnośniki, tabele i bloki (rozłożone na części, każda przycięta) oraz linie konstrukcyjne też są – 25.12; tekst na krawędzi jest cały, gdy zaczyna się w oknie albo jego środek w nim jest; pomijane tylko obrazy (dwg.test 140).
  - [x] Rzutnie ukośne (np. izometria) – rysunek pokazany tak, jak go widać z tego kierunku: linie i polilinie rzutowane, okręgi, łuki i elipsy jako elipsy (dokładnie, z osiami policzonymi z rzutu), potem przycięte do okna (24.12; dwg.test 124 – izometria sprawdzona z wartościami liczonymi ręcznie). Od 25.12 także teksty (ściśnięte i pochylone tak, jak widać płaszczyznę rysunku; w DXF współczynnik szerokości i pochylenie), kreskowania, wymiary i bloki; oraz widoki w perspektywie (wysokość widoku liczona w punkcie, na który patrzy – z opisu formatu, niesprawdzone na prawdziwym pliku z taką rzutnią). Rzutnia patrząca dokładnie wzdłuż rysunku – sama ramka; obrazy w widoku ukośnym pominięte (liczone).
- [x] Większy projekt .f3d (plik właściciela, 48 MB, NIE do repozytorium) – otwiera się tak, jak był zapisany, bez błędów i szybciej (sam plik bez zmian; zmienione tylko wczytywanie) – 52f2609d, fb950824, 6e0bb857, 8c9875ba:
  - Położenie: plik nie ma bloków historii (same .smb), więc czytnik nie wiedział, która bryła jest którego komponentu – wszystko lądowało „w miejscu”, kopie jedna na drugiej, ukryte pokazane. Teraz bryły stoją tam, gdzie stawiają je wystąpienia; widoczne są te same 4 co w podglądzie pliku (uchwyt, rurka PTFE, filament, czujnik), pozostałe 126 wczytane jako ukryte, na swoich miejscach (oko w Przeglądarce je pokazuje). Test: f3d.test (assembly-smb.f3d), f3d.real kroki 7–8.
  - Błędy: 702 ściany wyciągnięte z krzywej splajn były „wypełniane w poprzek krawędzi” (wolno i niedokładnie) – krzywa była brana poza swoim zakresem. Teraz 0 uwag do pliku. Test: f3dExtrusion.test.
  - Szybkość: ukryte bryły nie są rysowane, dopóki się ich nie pokaże (1,8 mln trójkątów rysowanych na nic). Pomiar w przeglądarce na tym pliku: wcześniej ponad 12 min, teraz ok. 104 s od wyboru pliku do narysowania widocznych części (sama budowa brył w jądrze to ok. 60 s – naprawy ścian, bez nich wyniki gorsze, sprawdzone).
  - Nazwy: części z pliku nie są tłumaczone („Pin” to nie „Kołek”), a bryły projektu z własną nazwą (Filament, Rurka PTFE) ją zachowują.
- [x] Kolory z .f3d (prośba 24.12): bryła dostaje kolor ze swojego wyglądu, a bez niego z materiału (stal, aluminium, plastik…); ściany pomalowane osobno – swój kolor na swojej ścianie. Plik właściciela: 130/130 brył z kolorem, 10 pomalowanych ścian „Silnika” odnalezionych. Testy: cargo test paint (czytnik), f3dPaint.test (ściany).
  - [x] Kolor nadany wystąpieniu komponentu, komponentowi albo całemu projektowi – nadpisuje kolory brył w nim (najbliższy wygrywa); kolory brył, gdy plik wczytuje się jako kroki – każda zbudowana bryła dostaje kolor bryły z pliku, którą jest (24.12). Testy: cargo test (over_tests), f3dPaint.test.
- [x] Oś czasu – opcja: Ustawienia aplikacji › Ekran › „Oś czasu u dołu” (domyślnie wyłączona). Kroki w rzędzie nad dolnym paskiem, klik otwiera krok, znacznik przeciągnięty wstecz = punkt zatrzymania z Historii – 8c9875ba, test timeline23 (5/5).

## Decyzje właściciela 2026-12-21 (sprawy z testów drugiej kolejki)

Zgoda na scalenie 0.7.22–0.7.25 (21.12) – scalone 21.12 (b6f3bb1f). Wydanie 1.10.43.0 – czeka na potwierdzenie.

- NIE: górny pasek na wąskim ekranie (poz. 2, 48), podpisy dolnego paska (poz. 3), link „Reddit” autora w Więcej (nie dodawać).
- TAK – do zrobienia:
  - [x] poz. 101 – rozmiar interfejsu > 100% na tablecie: przycisk „100%” poza Ustawieniami / ograniczenie do tego, co się mieści
  - [x] poz. 109 – „Pokaż zmienne” zapamiętywane
  - [x] poz. 158 – format stopni (minuty) WSZĘDZIE, gdzie pokazywane są kąty
  - [x] poz. 244 – sprężyna naciągowa: zamknięte zaczepy + test poprawności bryły
  - [x] poz. 252 – radełkowanie krzyżowe Ø 30 / skok 1,2: obejście błędu jądra + jasny komunikat
  - [x] poz. 223 – profil ramy „Angle” po polsku „Kątownik”
  - [x] S Pen – przycisk boczny przy dłoni na ekranie (ACTION_POINTER_DOWN) – od razu nowe APK
  - [x] poz. 133 – samo zaznaczanie nie zmienia szkicu (bez „Rectangle to lines”)
  - [x] poz. 258–261 – podsumowanie Frezowania i Lasera widoczne na stałe
  - [x] poz. 341 – kierunek kształtu zachowany przy przejściu na kartę dolnego paska
  - [x] poz. 366 – okno Tekstu nie zasłania dolnego paska
  - [x] poz. 371 – Punkty z listy: „Jako” jako wybór (Krzywa, Linie, Punkty)
  - [x] poz. 406 – Przesuń w szkicu: po „Z punktu” od razu „Do punktu”
  - [x] poz. 535 – 2D: historia poleceń nie zasłania przycisków pytania
  - [x] poz. 484 – 2D: „Zamknij” w Linii/Polilinii już po trzecim kliknięciu
  - [x] poz. 445 – „Grzebień krzywizny” świeci, gdy włączony
  - [x] poz. 325 – suwaki z „%” przyjmują procenty

## Z etapu 16 – większe (przeniesione 23.12)
- [x] Wygięcie: gięcie tylko odcinka bryły – zrobione 23.12 (etap 23: „Gięte od / do” w oknie, mm od początku bryły).
- [x] Wygięcie przy wybranej krawędzi – zrobione 23.12 (etap 23: dotknięta prosta krawędź bryły → „Wzdłuż: Przy zaznaczonej
      krawędzi”; linia gięcia wzdłuż niej, gięta strona ta, po której jest większość bryły; „Gięte od/do” liczone od krawędzi).
- [x] Wygięcie: wynik jako bryła dokładna – zrobione 23.12 (etap 23: „Wynik: Bryła dokładna” w oknie, domyślnie – wygięta
      siatka od razu zamieniana na bryłę z prawdziwych ścian: płaskie zostają płaskie, gięcie to prawdziwe walce; „Siatka” jak dawniej;
      gdy bryła się nie zamknie – wstawiona siatka z komunikatem).
- [x] Klon: przesunięcie klonu wpisywane w oknie – zrobione 23.12 (etap 23: okno Klon z X, Y, Z; klon przesuwa się przy wpisywaniu).
- [x] Symulacja: obroty i przewracanie się części, zderzenia części spadających jednocześnie – zrobione 23.12 (etap 22:
      „Niech spadną” liczy części jako bryły sztywne – obracają się, przewracają, odbijają, ślizgają, spadają na siebie;
      suwaki Odbicie i Tarcie).
- [x] Symulacja: gęstość materiału – zrobione 23.12 (etap 23: masa części z gęstości jej materiału albo z masy podanej
      ręcznie; części bez materiału – średnia pozostałych).
- [x] Symulacja: siły, sprężyny, silnik i złącza w trakcie spadania – zrobione 23.12 (etap 23: „Pchnięcie, sprężyna lub silnik…”
      w Złożeniach – stała siła w N, sprężyna N/mm do drugiej części lub punktu nad częścią, silnik °/s na zawiasie części lub
      wokół pionu; przełącznik „Zawiasy trzymają podczas spadania” – zawiasy i przeguby kulowe trzymają, część się na nich
      wychyla; masy w kg z gęstości materiału).
- [x] Symulacja, ograniczenia styku – zrobione 23.12 (etap 23: punktów styku tyle, ile trzeba – jeden co ok. 2 mm, 700–3000 na
      część; krok liczony też wg najcieńszej ścianki (mierzonej, nie z wymiarów pudełka) – kostka nie przelatuje przez ściankę 0,4 mm;
      przełącznik „Części w sobie na starcie: rozsuń” – rozsuwa je najkrótszą drogą przed spadaniem; suwak „Najdłuższy czas” 2–60 s).
      [x] 26.12: dwie części dokładnie w tym samym miejscu (ściany na ścianach) są już rozpoznawane jako „w sobie”
      (punkty powierzchni jednej, przesunięte trochę do środka, w większości wewnątrz drugiej); „rozsuń” wysuwa
      jedną wzdłuż osi, w której zachodzą na siebie najmniej. Test: rest23rigid 18/18 (dwie kostki w jednym miejscu:
      zgłoszone; z „rozsuń” – rozsunięte i leżą jedna na drugiej).
- [x] Komponent sztywny: blokada złączy w pozie złożenia (była od etapu 16: złącza trzymane w pozie z chwili ustawienia) i wybór na liście komponentów w Złożeniach – zrobione 23.12 (etap 23: „Komponenty” w Złożeniach, dotknięcie przełącza sztywny/elastyczny).
- [x] Edycja w miejscu: pozostałe bryły przygaszone zamiast ukrytych – zrobione 23.12 (etap 23: blade, nie do wskazania).
- [x] Edycja w miejscu: zapisany projekt połączony z komponentem – zrobione 23.12 (etap 23: „Zapisz jako projekt połączony” w menu komponentu: bryły zapisane jako osobny projekt i wstawione z powrotem jako komponent połączony; ⟳ przenosi zmiany z projektu; szkice zostają w tym projekcie).

## Z etapu 15 – większe (przeniesione 23.12)
- [x] Splajn: węzły ustawiane ręcznie i wymiar kąta/długości uchwytu – zrobione 23.12 (etap 23: „Węzły…” dla splajnu
      stopnia 5 z co najmniej 7 punktami; „Kąt uchwytu” i „Długość uchwytu” w oknie punktu z uchwytem – uchwyt trzyma je,
      gdy punkt się przesuwa).
- [x] Bloki: skala kopii i odbicie lustrzane – zrobione 23.12 (etap 23: „Skala kopii” i „Kopia odbita” przy wstawianiu;
      kopia dalej idzie za blokiem, w swojej skali i odbiciu).
- [x] Bloki: lista bloków szkicu – zrobione 23.12 (etap 23: „Bloki w tym szkicu” w oknie zaznaczonej krzywej/bloku: nazwa i liczba kopii, dotknięcie wybiera blok). Nie w osobnym oknie, tylko w oknie zaznaczenia.
- [x] Rzut na bryłę: wzdłuż wybranego kierunku i na najbliższy punkt – zrobione 23.12 (etap 23: „Rzut”: prostopadle
      do szkicu / wzdłuż X, Y, Z / do najbliższego punktu).
- [x] Rzut na bryłę: krzywa idąca za bryłą przy jej zmianie – zrobione 23.12 (etap 23: krzywa pamięta, skąd jest; po otwarciu szkicu liczona od nowa, gdy bryła się zmieniła, pod tym samym id; przycisk „Rzutuj ponownie na bryłę”).
- [x] Komponenty z jednego szkicu: osobna grubość dla każdego kształtu w oknie – zrobione 23.12 (etap 23: „Grubość, kształt N (pole)”, puste = wspólna).

## Z etapu 14 – większe (przeniesione 22.12)
- [x] .3dm z dokładnymi powierzchniami – zrobione w etapie 19 (czytnik MIT z MitCad w WebAssembly; plik z samymi
      siatkami dalej przez rhino3dm).
- [x] Gerber i modele 3D elementów KiCad – zrobione 23.12 (etap 23: po wstawieniu płytki okno „Płytka wstawiona”:
      „Modele 3D elementów…” – wybrane pliki .wrl/.step z biblioteki KiCad dopasowane po nazwie, ustawione jak w podglądzie 3D
      KiCad (przesunięcie, obrót, strona dolna odwrócona), bloki tych elementów usunięte; „Warstwy Gerber…” – miedź i opis
      strony górnej i dolnej malowane na płytce jako naklejka; makra apertur rysowane jako okrągłe pady).
- [x] Owalne otwory w .kicad_pcb jako fasolki – zrobione 23.12 (etap 23: fasolka obrócona z padem i elementem).
- [x] FBX: normalne i hierarchia komponentów – zrobione 23.12 (etap 23: normalne w każdym rogu trójkąta, gładkie na
      ścianie i ostre na krawędzi; bryły pod pustymi modelami komponentów, zagnieżdżonymi jak w Przeglądarce).
- [x] .e57: obrazy 2D ze skanera – zrobione 23.12 (etap 23: miniatury w oknie chmury punktów, dotknięcie zapisuje obraz JPEG/PNG).

## Z etapu 12 – większe (przeniesione 22.12)
- P10 obliczenia na komputerze w LAN: odbiornik (Go) musiałby mieć własne jądro geometrii (OCCT natywnie) i ten sam
  format zadań co silnik w przeglądarce – osobny duży projekt; najpierw zmierzyć, które zadania są za wolne.
- P13 serwer MCP / asystent z kluczem użytkownika: wymaga wysyłania modelu do zewnętrznej usługi (tylko po
  włączeniu przez użytkownika); dziś jest przycisk asystenta przeglądarkowego (rozszerzenie czyta stronę).
  Do zrobienia: serwer MCP w odbiorniku (stdio) z poleceniami „zbuduj krok”, „zmierz”, „eksportuj”.
- [x] P14 dalej: podpis paczki – zrobione 23.12: Więcej › Dodatki › „Podpisz paczkę…” zapisuje paczkę (.zip) z plikiem pack.sig (ECDSA P-256 kluczem tego urządzenia, ten sam co przy podpisie projektu; podpis obejmuje skrót SHA-256 każdego pliku paczki); przy instalacji podpis jest sprawdzany – na liście „✔ Podpisane: kto · klucz”, paczka bez podpisu „Bez podpisu” (z ostrzeżeniem), paczka zmieniona po podpisaniu (plik zmieniony, dodany, inne nazwisko) nie jest instalowana. Testy: tests/addons.test.ts 21/21, tests/browser/addons12.real.mjs krok 5.
- [x] L119 dalej: katalog paczek z adresu – zrobione 23.12: Więcej › Dodatki › „Paczki z katalogu…”: wpisany adres listy JSON ({name, packs:[{name, version, author, about, file, sha256?}]}) czytany dopiero wtedy; plik paczki względny do adresu katalogu lub pełny https; paczka pobierana dopiero po wybraniu i zgodzie („Pobierz i zainstaluj”), sprawdzana SHA-256 z katalogu i podpisem paczki; adresy zapamiętane. Uwaga: w wersji przeglądarkowej (nagłówek CSP na Netlify) da się czytać tylko z raw.githubusercontent.com i własnego adresu – szerzej wymagałoby zmiany CSP (do decyzji). Testy: tests/addons.test.ts 26/26, addons12.real krok 6.
- P4 dodatek do programu źródłowego plików .f3d (eksport biblioteki) – wymaga tego programu do prób.
- [x] Analiza przepływu powietrza (pomysł właściciela) – zrobione 23.12, opis niżej.

## Z etapu 11 – większe (przeniesione 22.12)
- L2–L5 – zrobione w etapie 19 (patrz niżej „Z etapu 19”).
- L7 .rvt – zrobione w etapie 20 (patrz niżej „Z etapu 20”).
- [x] L8 płytki .kicad_pcb / Gerber jako bryła 3D – zrobione (src/io/kicad.ts, gerber.ts; etap 23 – modele elementów, fasolki).
- [x] L9 czytnik .e57 – zrobiony (src/io/e57.ts). Duże chmury – zrobione 23.12: czytane są wszystkie punkty, w oknie chmury „Pokazane punkty”: 200 000 / 1 000 000 / 5 000 000 / Wszystkie (wybór zapamiętany; dopasowanie do brył zostaje po zmianie liczby). Testy: tests/files14.test.ts, files14.real krok 8 (300 000 punktów).
- [x] L10 MJCF i SDF obok URDF; L11 FBX – zrobione (src/io/robotFormats.ts, fbx.ts; etap 23 – normalne i hierarchia).
- [x] .f3d część 5 – zrobione w etapie 21.

## Z etapu 10 – większe (przeniesione 22.12)
- [x] L123 kilka widoków naraz – zrobione (Cieniowanie › Widoki naraz 1/2/4, „Widoki poruszają się razem”).
- [x] L124 / P12 render ze śledzeniem promieni – zrobione w etapie 18 (Render › Śledzenie promieni).
- [x] L129 więcej kursów – zrobione w etapie 18 (Więcej › Kursy).
- [x] L126 zależności kroku – zrobione w etapie 18 (Historia › prawy klik › Zależności).
- ~~Okluzja otoczenia przy przekroju i jaśniejsza siatka podłogi~~ — zrobione 23.12: cienie liczone z przeciętego modelu (przekrój wypełniony na głębokości płaszczyzny), obraz rysowany zwyczajnie (nakładki przekroju i siatka jak bez cieni), cienie nakładane na wierzch.

## Z etapu 9 – większe (przeniesione 22.12)
- [x] L84 wykres ruchu – zrobione w etapie 16 (wykres położenia/prędkości śladu).
- ~~L86 / P7 prawdziwa symulacja fizyczna (tarcie, odbicia, przechylanie)~~ – zrobione 23.12 (etap 22, „Niech spadną”);
  siły i sprężyny – w liście wyżej.
- [x] L87 podzespoły sztywne/elastyczne – zrobione w etapie 16 i 23 (patrz „Komponent sztywny” wyżej).
- [x] L88 edycja w miejscu i zapis do osobnego projektu – zrobione w etapie 23 (patrz „Edycja w miejscu” wyżej).

## Z etapu 8 – większe (przeniesione 22.12)
- [x] L51 gięcie bryły wzdłuż osi (flex) – zrobione: Wygięcie z wynikiem „Bryła dokładna” (etap 23, patrz wyżej).
- [x] Wygładzanie i dopasowanie powierzchni na ścianie przyciętej – zrobione 23.12: przełącznik „Zachowaj przycięty
      obrys i otwory” (włączony w nowych krokach) – obrys i otwory starej ściany przenoszone na nową powierzchnię tak, jak
      przesunęła się siatka punktów, i nowa ściana przycinana do nich; kroki zrobione wcześniej bez zmian (cały prostokąt).
      Gdy obrysu nie da się przenieść – komunikat i cała ściana. Testy: tests/retrim23.test.ts 10/10 (otwór po
      wygładzeniu 571,72 z 571,73 mm², otwór po dopasowaniu dalej 6 mm w rzucie, ściana w kształcie L 500 zamiast 600),
      surface8.real krok 6.
- [x] Wybieranie z głębią – zrobione 23.12: w samym wybieraniu widoku (dla wszystkich narzędzi, nie tylko Zaznacz)
      punkt lub krzywa szkicu za ścianą bryły nie jest brana, a krawędź bryły bliżej niż krzywa wygrywa (także gdy
      promień biegnie dokładnie wzdłuż krawędzi i nie trafia w żadną ścianę). Szkic edytowany i „Zaznaczaj na wylot”
      – jak dawniej. Test: tests/browser/pick23.real.mjs 2/2 (krok 2 – Środek obrotu – przed poprawką brał linię za
      bryłą, z = 0).
- Test mutacji (mutate.test.ts, „valve”): sprawdzone 23.12 – wartości null dają już komunikat (TypeError widać tylko
  w konsoli); zostało jedno zgłoszenie „SLOW”: krok Zastąp ścianę starszej wersji z odwróconym kierunkiem ściany bierze
  górną ścianę i przesuwa ją przez dno – jądro liczy to ~30 s i odmawia. Szybka odmowa („za daleko, przez drugą stronę”)
  jest od wersji 3 kroku; w starszych krokach zmieniłaby wynik zapisanych projektów, więc zostawione.

## Z etapu 7 – większe (przeniesione 22.12)
- [x] L78 Zagnij ponownie – zrobione w etapie 17, bryła dokładna w etapie 23 (patrz „Z etapu 17”).
- [x] Kołnierz po krawędziach z podcięciami narożnymi zamiast ukosu – zrobione 23.12 (etap 23: Kołnierz po krawędziach ›
      Narożniki: Na ukos / Podcięcia narożne; przy podcięciach każda prosta krawędź dostaje własny kołnierz, krótszy
      o podcięcie przy każdym narożniku, z wcięciem na głębokość gięcia – blacha się rozwija (Rozpoznaj blachę: 4 gięcia,
      rozwinięcie); przy okazji naprawione: w zwykłym Kołnierzu podcięcia dwóch krawędzi przy wspólnym narożniku odcinały
      narożnik, a krok zostawiał ten kawałek zamiast blachy – teraz kawałek jest usuwany; testy
      tests/flangerelief.test.ts 9/9, sheet7.real nr 9). Krawędzie łukowe tylko na ukos.
- [x] Przetłoczenia: kształt trapezowy, żaluzja i wgłębienie punktowe – zrobione 23.12 (etap 23: Przetłoczenie › Kształt:
      Zaokrąglone / Trapezowe (płaski wierzch, kąt ścianki) / Wgłębienie punktowe (kopułka w punkcie lub w środku okręgu) /
      Żaluzja (pasek obok prostej linii nacięty i podniesiony, otwarty wzdłuż dalszego boku, ścianki na końcach); testy
      tests/bead23.test.ts 15/15, sheet7.real nr 8). Żaluzja ma końce jako płaskie ścianki (nie wytłoczone łukowo).
- [x] Elementy wciskane: długości z szeregu i gwint kosmetyczny – zrobione 23.12 (etap 23: Długość (z szeregu) –
      lista długości kołków i tulei dla każdego rozmiaru (typowy szereg, bez nazwy producenta) albo Własna długość;
      długość spoza szeregu jest zgłaszana razem z szeregiem; zmiana rozmiaru bierze najbliższą długość; gwint kołka,
      nakrętki i tulei rysowany jako gwint kosmetyczny (linia nawinięta ze skokiem ISO, cienka linia na rysunku); testy
      tests/pressin23.test.ts 12/12, sheet7.real nr 10). Tabela konkretnego producenta – świadomie nie (bez nazw firm).
- [x] Reguły ścianek tworzyw jako jedno sprawdzenie – zrobione 23.12 (etap 23: Kontrola formowania, w grupie Forma i w
      Utwórz: ścianka nominalna (taką ma większość powierzchni albo wpisana), grubsze niż 1,25 ścianki na czerwono, cieńsze niż
      pół ścianki na pomarańczowo, żebra od 60% do 90% ścianki na żółto, ściany z pochyleniem mniejszym niż zadane wzdłuż
      kierunku wyjmowania na niebiesko; grubość mierzona pod środkiem każdego trójkąta, także pochylonymi promieniami, żeby
      wierzch żebra nie liczył się jako gruby; testy tests/mouldcheck.test.ts 8/8, production17.real nr 11). Żebro poznawane
      tylko po grubości – ścianka cieńsza od nominalnej też jest zaznaczana na żółto.

## Z etapu 6 – większe (przeniesione 22.12, do zrobienia w osobnych krokach)
- [x] Panele: złącza między panelami – zrobione 23.12 (etap 23: „Złącza na cięciach”: Samo cięcie / Jaskółcze ogony
      (puzzle) – ogony pierwszego panelu wchodzą w następny, materiał przeniesiony, nic nie ginie / Otwory na kołki
      w obu panelach; co ok. 300 mm wzdłuż cięcia, z dala od jego końców; szyjka ogona / średnica kołka do wpisania;
      uwagi kroku łączone „; ” i tłumaczone po kawałku; testy tests/paneljoints23.test.ts 10/10, production17.real
      nr 15). Łączniki metalowe (np. mimośrodowe) – jako otwory na kołki tej samej osi.
- [x] Warstwy: otwory pozycjonujące i numery – zrobione 23.12 (etap 23: „Otwory na kołki przez wszystkie warstwy”
      i „Średnica kołka” – otwory w tych samych miejscach w każdej warstwie, tylko tam, gdzie są wszystkie warstwy,
      z dala od krawędzi; „Numer na każdej warstwie” – numer grawerowany na wierzchu cyframi siedmiosegmentowymi
      (własne kształty, bez czcionki), tam gdzie jest miejsce, z dala od otworów; testy tests/layers23.test.ts 11/11,
      production17.real nr 14).
- [x] Frez krawędzi: narożniki wklęsłe, obejście po całym obwodzie, krawędzie krzywe – zrobione 23.12 (etap 23:
      „Dookoła całego obrysu (od pierwszej krawędzi)” – frez obchodzi całą pętlę ściany, po której się prowadzi;
      w narożniku zewnętrznym cięcie biegnie dalej w powietrze (jak frez na łożysku), w wewnętrznym zatrzymuje się,
      a gdy krawędź za narożnikiem też jest frezowana – oba cięcia spotykają się na dwusiecznej (na ukos); to samo
      dla krawędzi wybranych pojedynczo; łuki i inne krzywe – profil prowadzony wzdłuż krzywej, pionowo do ściany;
      testy tests/routeredge23.test.ts 11/11, routeredge 12/12, wood6.real nr 9). Promień frezu w narożniku
      wewnętrznym (pozostały zaokrąglony materiał) – świadomie jako ukos.
- [x] Szafka: szuflady, przegrody pionowe, okucia, ramy z bali – zrobione (szuflady z prowadnicami i rama z bali
      w etapie 17; 23.12 etap 23: „Przegrody pionowe (półki w każdej komorze)” – komory równej szerokości, półki
      w każdej; „Zawiasy puszkowe” – puszka Ø35 × 12,5 w drzwiach 22,5 od krawędzi zawiasowej, 100 od góry i dołu
      (3 przy drzwiach > 900, 4 przy > 1600), dwa otwory Ø5 prowadnika w boku (37 i 69 od frontu); lista okuć
      (zawiasy, pary prowadnic z długością) w panelu i uwagach; testy tests/cabinet23.test.ts 18/18, cabinet 10/10,
      wood6.real nr 10).
- [x] Lista formatek szafki w rozkroju – zrobione 23.12 (etap 23: przycisk „Gotowe, rozłóż formatki na arkuszach”
      w szafce – rozkrój otwiera się od razu z jej płytami na pełnym arkuszu 2800 × 2070 (rozmiar tylko dla tego
      rozkroju, ustawienia lasera zostają); „Materiał (każdy na osobnych arkuszach)” – płyty 18 mm i plecy 3 mm
      układane osobno; drzwi wycinane po zewnętrznej ścianie (puszki zawiasów nieprzelotowe); przy okazji naprawione:
      podsumowanie rozkroju nie było tłumaczone (kilka linii w jednej notce); testy tests/cabinet23.test.ts 20/20,
      wood6.real nr 11).
- [x] Toczenie: wytaczanie, gwinty, rowki, promień płytki, podcięcia – zrobione (wytaczanie, gwint zewnętrzny i rowki
      z etapu 17; 23.12 etap 23: promień naroża płytki – przejście wykańczające liczone dla umownego wierzchołka, fazka
      45° o 0,586 R dalej w osi Z, naroże wewnętrzne dokładnie, zewnętrzne po łuku; gwint w otworze z głębokością ISO
      0,5413 × skok i dojazdem wewnątrz otworu; testy tests/turning23.test.ts 15/15, production17.real nr 12). Podcięcie
      to rowek przy odsadzeniu (Rowek z tego samego panelu).
- [x] Laser obrotowy: zapis z tym, co narysowano na ścianie (tekst owinięty) – zrobione 23.12: w panelu wybór
      „Również narysowane dookoła (szkic, owinięty)” – szkic na płaszczyźnie wzdłuż osi walca (np. tekst) trafia do
      podglądu i do SVG/DXF tam, gdzie położyłoby go Owinięcie (długość łuku = szerokość szkicu, ta sama strona i
      zwrot), bez wycinania go w bryle. Testy: tests/rotarywrap23.test.ts 6/6 (zgodność z rowkiem z Owinięcia),
      wood6.real krok 12. Na stożku – zrobione 24.12 (razem z Owinięciem na stożku): szkic kładziony tak, jak stożek
      się rozwija na płasko (długości i kąty zachowane), wypukły i wklęsły, a laser obrotowy rysuje go tam, gdzie
      Owinięcie (zgodność z wklęsłym kwadratem z Owinięcia co do 0,000001 rad). Testy: tests/wrapcone24.test.ts 14/14,
      tests/wrap.test.ts 68/68 (dwa sprawdzenia zmienione celowo: stożek był odrzucany, teraz owija się).

## Z etapu 5 – większe (przeniesione 22.12, do zrobienia w osobnych krokach)

Wszystkie zrobione w etapie 15 (23.12) – opis w PORÓWNANIE.md; to, czego tam jeszcze brakuje, jest w listach „Z etapu 15” wyżej.

- [x] L28 profil obrotowy – połowa przekroju bryły obrotowej na płaszczyźnie przez oś (dziś: Przekrój daje cały).
- [x] L32 notatki „pędzlem” na modelu (rysik): pociągnięcia rzutowane na bryły, zapisywane w projekcie, do ukrycia.
- [x] L34 rzutowanie szkicu na powierzchnię zakrzywioną (krzywe 3D na ścianie, wzdłuż normalnej szkicu).
- [x] L36 bloki w szkicu (definicja + wstawienia, zmiana definicji zmienia wszystkie).
- [x] L37 szkic główny dla kilku komponentów (szkielet).
- [x] L23 splajn stopnia 5 z węzłami; L24 uchwyty styczności na końcach splajnu.

## Zmiany autora czekające na scalenie (od 0.7.27)

Scalać dopiero za zgodą właściciela (nasze zostaje, autora dokładamy).

- [x] **24.12 – 0.7.27** (6 commitów, `0f473291..c6f7bcbc` autora; sprawdzone 25.12) – **SCALONE 25.12 za zgodą użytkownika**:
  - **Szkic wymiarowany od krawędzi ściany**: linia, punkt albo środek okręgu + krawędź bryły → okienko z odległością, która
    trzyma się także po zmianie bryły; równoległe, prostopadłe, styczne itd. też działają z krawędzią.
  - **Szyk liniowy wzdłuż linii szkicu** (np. w dół po pochyłej ścianie), idzie za linią, gdy ją obrócić.
  - **Linia**: „2 punkty” i „Od środka” w jednym przycisku; każdy szkic zaczyna od „2 punkty”.
  - Poprawki: Szyk / Lustro wybrane przed stuknięciem małego otworu powtarza otwór, nie bryłę (szkic nad nim już nie
    zabiera stuknięcia); odległość między dwiema długimi liniami (od ok. 100 mm) nie jest już odrzucana.
  - Próbne scalenie: konflikty w 5 plikach – package.json (numery wersji), src/ui/updates.ts (lista zmian),
    src/doc/types.ts (nasz szyk z listy punktów obok jego szyku po linii), src/tools/select.ts (nasz filtr wyboru),
    src/tools/sketch.ts (2 miejsca: nasze uchwyty splajnu i filtr przy zaznaczaniu). Wszystkie do połączenia: nasze
    zostaje, jego dokładamy. Reszta (engine.ts, ops.ts, slots.ts, constraints.ts, sentence.ts, help.ts) łączy się sama.
- **22.12 (wieczór) – wersja dalej 0.7.26** (1 commit, `0f473291` autora): **Skorupa trzyma grubość aż do otwartego końca** –
  przejście z otwartymi końcami (np. przejściówka kwadrat → koło) miało ściankę za grubą przy szerokim końcu i za cienką przy
  wąskim; teraz ścianka pochyla się razem z bokiem aż do otworu. Istniejące skorupy bez zmian (nowa wersja kroku).
  Pliki: src/doc/types.ts, src/kernel/engine.ts (+142), src/ui/updates.ts, tests/ductadapter.test.ts, nowy tests/shellopenend.test.ts.
  **SCALONE 23.12 za zgodą właściciela** (commit db049f2d): konflikt tylko w src/ui/updates.ts – nasza lista, linia autora
  dopisana w tym samym bloku i przetłumaczona. Testy shellopenend 8/8, ductadapter 16/16, shell, shellrim, shellwalls, gridshell – przechodzą.

## Zmiany autora – SCALONE 22.12 (0.7.26, po etapie 5)

Decyzja właściciela 22.12: scalić po etapie 5. Przy scalaniu: okno „Wszystkie zmienne” autora jest w src/ui/allVariablesWindow.ts (nasza lista zmiennych zostaje w variablesWindow.ts); ustawienia druku autora nazwane printWallLoops / printInfillPct (nasze printWalls / printInfill to masa wydruku); kolor Wytrzymałości w shaderze to rodzaj 7 (3–6 to nasze analizy); 3MF łączy nasze sloty filamentu i podpory z ułożeniem i ustawieniami druku autora w jednym model_settings.config; nasze stoły drukarki zostają, „Rozłóż części” działa poza stołem.

- **22.12 – 0.7.26 + drugi zestaw tego dnia** (39 commitów, `85964cc4..9a48f212` autora): **Wytrzymałość** – jak część ugina się pod obciążeniem i gdzie jest najbardziej obciążona (wynik nie zasłania już list Sposób/Tworzywo); **suwaki dla zmiennych**, okno Zmiennych otwiera się zawsze, jedna lista zmienia nazwy, wartości i usuwa; szkice przycinane na wymiar do lasera; Drukuj/Udostępnij mówi, jak części pasują, a 3MF może nieść ustawienia druku; asystent może sprawdzić zbudowaną część (pasowania, cienkie ścianki, najlepsze ustawienie, obraz z czterech stron); cięcia i łączenia z kulami, stożkami i ukośnymi walcami częściej wychodzą poprawnie; kawałki po cięciu zostają całe, połączone i z nazwami (też w szykach – krok na jednej kopii zostaje na niej); rysunek: „2/3” na arkuszu, przekrój mówi, której bryły nie przeciął, wymiar czerwienieje, gdy nie pasuje do modelu; szkic: wpisana liczba jest używana, krzywa trzymana na obu końcach, zmiana liczby boków wielokąta lub obrót kształtu zachowuje połączenia, usunięta kopia szyku zostaje usunięta, szyk elipsy obraca się z nią, zaokrąglona krawędź rzutowana z boku jest linią; tekst w szkicu działa po nieudanym wczytaniu czcionki; bardzo duże SVG; odległość otworu od krawędzi idzie za zmienną; Usuń bierze wszystkie wybrane płaszczyzny/osie; osie i długie krawędzie stukane w perspektywie; swobodna forma (kopia ze skalą osobna, symetria i zmienne w kopii, pytanie przy zamykaniu strony, komunikat przy łączeniu); Napraw zachowuje pustkę siatki; drugie okno nie przywraca starego projektu; czytelniejsze okna (wszystkie zmienne, granice, Enter na Anuluj). **Konflikty przy próbnym scaleniu (21 plików)**: package.json, src/app.ts, src/bim/drawing.ts, src/bim/drawingSheet.ts, src/doc/insertProject.ts, src/io/threemf.ts, src/kernel/client.ts, engine.ts, protocol.ts, worker.ts, src/settings.ts, src/tools/placedOp.ts, src/tools/sketch.ts, src/ui/help.ts, icons.ts, panels.ts, updates.ts, variablesWindow.ts, src/view/analysis.ts. Uwaga: autor ma własną analizę wytrzymałości i okno zmiennych – do połączenia z naszymi (src/analysis/fea.ts, src/ui/variablesWindow.ts, src/view/analysis.ts z etapu 4).

## Zmiany autora – SCALONE 21.12 (0.7.22–0.7.25, commit b6f3bb1f)

Właściciel chce wszystko, jak zaproponowano (nasze zostaje, autora dokładamy). Codzienne sprawdzenie dopisuje tu każdy nowy dzień. Przed wydaniem 1.10.43.0 – krótkie potwierdzenie.

- **18.12 – 0.7.22** (53 commity, `0dd1bc45..7c91693b` autora): silnik na maks. 4 wątkach; sprzątanie pamięci silnika (zaokrąglenia, pomiar, krzywe); szybkie zaokrąglenia na krzywych bryłach; tekst w szkicu obracany i edytowalny; luz gwintu (pole „Clearance”); pomiar: nachodzenie brył, promień kuli/stożka/torusa; żebro i przeciągnięcie po zamkniętym splajnie; poprawki loftu, Owinięcia, Wypełnij do płaszczyzny; szkic: Przytnij bez resztek, zaokrąglony prostokąt trzyma wymiary, cofanie zaokrąglenia stuknięciem; menu Więcej nie zamyka się po przełączniku; offline pobiera tylko potrzebny plik silnika; kroki w wersji 5. Konflikty (14 plików): sketch.ts (11), textLayout.ts (4), engine.ts (3), client.ts (2), protocol.ts (2), text.ts (2), measure.ts (2), worker.ts, ops.ts, help.ts, offline.ts, updates.ts, vite.config.ts, package.json.
- **19.12 – 0.7.23** (wypchnięte po sprawdzeniu 19.12, więc dopisane 20.12): obsługa w przeglądarce gogli VR – stabilny obrót widoku, kostka widoku stukana kontrolerem, przyciski lewej krawędzi, Izoluj/Przekrój/Pomiar w goglach; boole na bryłach z krzywymi ścianami szybsze.
- **20.12 – 0.7.24** (razem z 0.7.23: 68 commitów, `7c91693b..7255b80c` autora): **Lot** (W A S D, Shift+F, przycisk pod kostką widoku, prędkość z pada/gogli, włączany w Ustawienia › Sterowanie); środek obrotu przyciąga do początku układu i narożników, czerwona większa kropka początku; **linia rysowana od środka** (z wieloma poprawkami: zmienne, kąt, podział na pół); prostokąt/łuk/splajn od początku układu trzyma się go przy zmianie wymiaru; podpowiedź szkicu mówi, co zaznaczone i co zrobi następne stuknięcie; wiązania nie są proponowane, gdy nic nie dają; boss i otwór startują z rozmiarem pasującym do ściany; komunikaty dla żebra/przeciągnięcia z wyłączonym szkicem i dla szyku z błędnego kroku; kroki pisane przez asystenta numerowane i nazywane jak narzędzia; tekst owinięty na słupku poprawiony; w Więcej wpis „Reddit” (do decyzji – link na zewnątrz). Konflikty po dołożeniu (16 plików): sketch.ts (21), app.ts (3), engine.ts (3), textLayout.ts (4), client.ts, protocol.ts, text.ts, measure.ts (po 2), constraints.ts, worker.ts, ops.ts, help.ts, offline.ts, updates.ts, vite.config.ts, package.json.
- **21.12 – 0.7.25** (62 commity, `7255b80c..85964cc4` autora; razem czeka 183): Podziel bryłę wzdłuż linii szkicu (też całą elipsą, linie zatrzymują się na innych); Rzutuj jako krawędź na krzywą ścianę + Pogrub łata; szyk/lustro wybrane przed stuknięciem otworu powtarza otwór; narzędzie czekające na ścianę bierze ścianę pod palcem; Wyciągnij „Wszystkie kształty” odświeża podgląd; śruba w nakrętce/otworze gwintowanym trafia w gwint; projekty wstawiane: zachowują cięcia, kopie połączone i swobodną formę, zmiana jednej części nie przebudowuje innych; import: STEP (kolory części, z samych trójkątów jako bryła, głęboko zagnieżdżone, ucięty plik), 3MF, glTF, SVG z jednostkami, puste STL; okrągły otwór w rysunku i DXF jako prawdziwy okrąg; mniej zużycia pamięci przy zaznaczaniu i przebudowie; jaśniejsze komunikaty (odsunięcie, warga/żebro, wyłączone kroki, przemianowane kroki); Ctrl+1…7 na francuskiej klawiaturze.

## Zgłoszone 2026-12-12 - ZROBIONE w 1.10.37.0 (wszystkie 22)
> Sprawdzone ponownie 14.12 w prawdziwej przeglądarce (`tests/browser/recheck-1-22.real.mjs`). W 1.10.37.0 naprawdę nie działały punkty 1, 2, 4, 8, 11, 12, 13, 17 i 22 - poprawione w 1.10.38.0, czekają na sprawdzenie (szczegóły niżej, w sekcji „Ponowne sprawdzenie 1–22").
1. 2D: po zaznaczeniu obiektów i wybraniu Przesuń trzeba zaznaczać jeszcze raz - ma od razu brać zaznaczone.
2. Zaokrąglenie: domyślnie jedna krawędź, z opcją „wszystkie krawędzie”.
3. Warstwy: nazwy w okienku warstw są po angielsku, a na liście we wstążce po polsku - ma być po polsku wszędzie.
4. Okienko warstw: trzy kropki w prawym górnym rogu nic nie robią.
5. 2D: linie konstrukcyjne jak w szkicu 3D - pomarańczowe, z opcją rysowania od razu konstrukcyjnej albo zamiany zwykłej linii na konstrukcyjną.
6. Ustawienie współczynnika powiększania kółkiem (jak ZOOMFACTOR) - w 2D i w widoku 3D.
7. 2D: przywrócić wiersz poleceń, przypięty do dolnego paska; nieaktywny, dopóki się w niego nie kliknie, żeby pisać.
8. 2D: ustawienia narzędzi (np. Kreskowanie - wzór) z podglądem; gotowe kreskowanie ma się dać edytować po zaznaczeniu.
9. 2D: wybór rodzaju narzędzia jak w programach CAD - np. Okrąg z listą odmian (środek-promień, 2 punkty, 3 punkty, styczne...) albo wybór odmiany po najechaniu na narzędzie.
10. 2D: Właściwości zaznaczonego obiektu jak w programach CAD - np. odnośnik z opisem: wielkość i rodzaj strzałki, kolor itd. do zmiany PO ZAZNACZENIU (teraz tylko jako ustawienia dla następnych, gdy nic nie zaznaczone).
11. 2D: więcej opcji chmurki rewizyjnej.
12. 2D: przyciski w przesuwanych okienkach czasem nie reagują na kliknięcie.
13. 2D: wymiarowanie bez pytania o kąt i bez wpisywania długości - wymiar ma wynikać z tego, co się wskaże (linia, okrąg, dwa punkty), jak w programach CAD.
14. 2D: szybkie mierzenie jak QUICKMEASURE w programach CAD (pokazuje odległości/wymiary pod kursorem); obecne „Zapytania” poprawić - bez ciągłych pytań o kąty.
15. 2D (i ogólnie przy wpisywaniu): po wpisaniu długości NIE przełączać samemu na kąt - przejście do kąta tylko ręcznie klawiszem TAB.
16. 2D: kropka-wskaźnik przy kursorze, gdy wybrane jest narzędzie (jak w 3D).
17. Przycinanie (2D i 3D): wyróżnić dokładnie ten fragment, który zostanie ucięty, zanim się kliknie.
18. 2D: podświetlanie obiektów pod kursorem także przy wybranym narzędziu (jak bez narzędzia).
19. 2D: karta „Wstaw” na wstążce z jej narzędziami (bloki, obrazy, odnośniki zewnętrzne itd.).
20. 2D: więcej narzędzi pomiarowych (szybki pomiar, odległość, promień, kąt, pole) - powiązane z punktem 14.
21. Profile/style: własne czcionki opisowe (style tekstu) i zapamiętywane style wymiarów.
22. 2D: dodaj/usuń linię odniesienia w odnośniku wielokrotnym (add/remove leader); Grupa z opcjami (grupuj, rozgrupuj, dodaj/usuń z grupy, nazwa, wybieranie grupy).

## Zgłoszone 2026-12-13
23. **ZROBIONE (czeka na sprawdzenie) - razem z powierzchniami swobodnymi (15.12 wieczorem); gwinty dołożone 16.12 (własny algorytm). Szczegóły w sekcji „Wykonane 2026-12-15”.** Zamiana siatki (STL/OBJ/3MF) na bryłę CAD: przenieść silnik mesh2cad z projektu Meshmelt (camchatt/meshmelt) do programu - przepisany na TypeScript, liczony w workerze OpenCascade.
    - Wolno brać tylko części z otwartą licencją: folder `mesh2cad/` (MIT, © 2026 gregfranco) i `recovery/thread_kernel.py` (Apache-2.0, z cq_warehouse). Teksty licencji i dane autorów są już w programie (13.12): plik THIRD-PARTY-NOTICES.md, folder licenses/ i koniec okna Więcej → O programie.
    - Reszty Meshmelt (interfejs, `converter_app`, pozostałe pliki `recovery/`) NIE kopiujemy - „wszelkie prawa zastrzeżone”; można się tylko wzorować na pomysłach, pisząc własny kod.
    - Śledzenie zmian autora: codziennie ok. 19:00 (czas polski), razem ze sprawdzaniem superGeometry, sprawdzane są nowe zmiany w `mesh2cad/` i `recovery/thread_kernel.py`; nowe pozycje dopisywane są tutaj i czekają na zgodę.
    - Ostatnio sprawdzony stan Meshmelt: 81c9564 (2026-12-30; od 54d72db z 15.12 w kodzie bez zmian, nic do przeniesienia).
    - Licencje (30.12): doszedł plik `MESHMELT-FREE-USE-v0.3.md` – własna licencja autora na zastrzeżoną część Meshmelt. Obejmuje tylko wydania z wypełnionym „Schedule A” (w repozytorium go nie ma) i zabrania wyjmowania silnika do innych programów bez umowy. Nas nie zmienia: punkt 6 zostawia mesh2cad na MIT, a pliki LICENSE.md, LICENSES/ i recovery/ są bez zmian. Zasada zostaje: tylko `mesh2cad/` i `recovery/thread_kernel.py`.
    - Zmiany 15.12 (9689633 → 54d72db), przeniesione 15.12 (9103bdd6):
      - `mesh2cad/brep.py`: nowa naprawa przecinających się krawędzi przycięcia (`_crossing_trim_chains`, `_prepare_trim_support_edges`, `_source_uv_edge`, `_repair_trim_parameters`) - gdy dopasowane krawędzie dwóch ścian się krzyżują, rzutuje tylko dotknięte wierzchołki na prawdziwą powierzchnię i synchronizuje krzywe parametryczne wspólnej krawędzi. Jest w `src/mesh2cad/brep.ts` (mniej ścian odrzucanych przy zszywaniu).
      - `mesh2cad/segment.py`: plik przeformatowany; merytorycznie USUNIĘTO raportowanie postępu i podawanie gotowych punktów do dopasowań (wygląda na podgląd zbudowany ze starszego kodu). NIE przenosić - nasz `segment.ts` ma własny postęp i anulowanie.

## Zgłoszone 2026-12-13 (po wydaniu 1.10.37.0, test na PC)
24. **ZROBIONE (czeka na sprawdzenie).** Okienko warstw (2D): trzy kropki dalej nic nie robią; przycisk „Nowe” i inne opcje też nie działają, nie da się nawet zamknąć okienka. (Punkty 4 i 12 nie zadziałały u właściciela - sprawdzić w prawdziwej przeglądarce na PC, nie tylko w testach.)
25. **ZROBIONE (czeka na sprawdzenie).** 2D: Przesuń dalej nie bierze już zaznaczonych obiektów (punkt 1 nie zadziałał u właściciela, wersja 1.10.37.0 na PC).
26. **ZROBIONE (czeka na sprawdzenie).** Otwieranie plików DWG (właściciel 13.12 zmienił wcześniejszą zasadę „bez DWG”): przez otwartą bibliotekę LibreDWG (GNU, GPLv3 - zgodna z naszą AGPL v3) w wersji dla przeglądarki, ładowaną dopiero przy otwieraniu DWG; wczytanie do trybu 2D jak DXF; tylko odczyt (zapis zostaje w DXF); jasny komunikat, czego nie dało się wczytać. Licencję i autorów LibreDWG dopisać do THIRD-PARTY-NOTICES.md. Bez zamkniętych bibliotek i bez logo innych programów.
27. **ZROBIONE (czeka na sprawdzenie).** 2D, wiersz poleceń: podpowiadanie poleceń podczas pisania jak w programach CAD - lista pasujących poleceń i aliasów pod/nad wierszem (strzałki + Enter/Tab wybiera, klik też), także opcji bieżącego pytania.
28. **ZROBIONE (czeka na sprawdzenie).** 2D, wiersz poleceń: polecenie ZOOMFACTOR (ustawia powiększenie na skok kółka - to samo ustawienie co suwak w Ustawieniach) - wpisane teraz nie działa.

## Zgłoszone 2026-12-13 (wieczór)
29. **ZROBIONE (czeka na sprawdzenie).** 2D Przytnij jak w programach CAD (tryb szybki): BEZ wybierania krawędzi tnących i bez potwierdzania. Najechanie na fragment od razu pokazuje (czerwona przerywana), co zostanie ucięte - przecięcia liczone ze wszystkimi liniami (zwykłymi, przerywanymi, konstrukcyjnymi itd.); klik ucina. Do tego „nożyczki”: przeciągnięcie linii/ścieżki przez kilka fragmentów ucina wszystkie przecięte, z podglądem w trakcie. To samo dla Przedłuż (podgląd przedłużenia na zielono). Krawędzie tnące tylko jako opcja.
30. **ZROBIONE (czeka na sprawdzenie).** Szkic 3D, Przytnij: podświetlać fragment, który zostanie ucięty, zanim się kliknie (właściciel nie widzi podświetlenia - sprawdzić w przeglądarce na PC).
31. **ZROBIONE (czeka na sprawdzenie).** Koło skrótów (S) w szkicu nie daje się edytować (poza szkicem się da) - ma się dać edytować także w szkicu i dodawać narzędzia szkicu (np. Przytnij).
32. **ZROBIONE (czeka na sprawdzenie).** 2D Przedłuż w ogóle nie działa - naprawić (razem z punktem 29).
33. **ZROBIONE (czeka na sprawdzenie).** 2D Przerwij pyta o kąt - niepotrzebne; ma pytać tylko o obiekt i punkt(y) przerwania.
34. **ZROBIONE (czeka na sprawdzenie).** 2D Odsunięcie: prościej - zaznaczam linie (albo są już zaznaczone), wpisuję wartość, strona wynika z położenia kursora (podgląd na żywo), klik/Enter = OK. Bez kolejnych pytań „Przez punkt / Zachowaj / Anuluj” przy każdym użyciu.
35. **ZROBIONE (czeka na sprawdzenie).** Okienko z pytaniem przy narzędziach (pasek pytania 2D i podobne panele): może zostać jako podpowiedź, ale przebudować styl (mniejsze, nie zasłania, np. lekki pasek przy kursorze lub na dole) i NIE wymagać klikania „Gotowe” ani wybierania opcji, żeby narzędzie działało - wartości domyślne przyjmowane same, klikanie w rysunek i pisanie działa od razu, opcje tylko gdy ktoś chce.
36. **ZROBIONE (czeka na sprawdzenie).** 3D Przesuń: wartości w okienku (przesunięcie/kąt) mają się zmieniać na bieżąco podczas przeciągania uchwytu.

> Punkty 24, 25 i 29–36 przekazane innemu agentowi 14.12 – szczegóły, wskazówki do kodu i plan testów w ZADANIE-DLA-AGENTA.md.

## Wykonane 2026-12-14 (punkty 24, 25, 29–36) - WYDANE w 1.10.38.0 (14.12, za zgodą właściciela); czeka na sprawdzenie przez właściciela

Wszystko sprawdzone prawdziwą myszą i klawiaturą w Chromium 1600×900 (skrypty w `tests/browser/`, opis w `tests/browser/README.md`), na serwerze deweloperskim i na zbudowanej wersji (`npm run build`). Oba testy 2D (okienka, narzędzia) przechodzą też w Firefoksie. Ten sam test puszczony na kodzie sprzed zmian pokazuje, co nie działało - w obu przeglądarkach tak samo.

- **24** - przyczyna: pływające okienko przy każdym naciśnięciu było wyjmowane ze strony i wkładane z powrotem („na wierzch"), a przeglądarka nie daje kliknięcia przyciskowi, który w międzyczasie zniknął ze strony. Testy klikające przez `el.click()` tego nie widziały. Teraz okienko idzie na wierzch bez przekładania, a zawartość palet nie jest przebudowywana pod wciśniętym przyciskiem (to było „czasem nie reagują" z punktu 12: pierwsze kliknięcie po wpisaniu wartości przepadało). Pływające okienko warstw jest też szersze - ostatni przełącznik („drukowana") był ucięty za krawędzią. Przed: 24 z 51 kroków, po: 51 z 51.
- **25** - zaznaczenie było brane (od razu pytał o punkt bazowy), ale po kliknięciu punktu docelowego obiekty nie przesuwały się: narzędzie czekało jeszcze na wpisanie długości. Teraz Przesuń, Kopiuj, Obróć i Lustro kończą się kliknięciem miejsca. Lustro nie pyta już „Usunąć oryginały?" (opcja E przed drugim punktem).
- **29, 32** - Przytnij i Przedłuż bez wybierania krawędzi: fragment pod kursorem czerwony przerywany (przedłużenie zielone), klik wykonuje, narzędzie zostaje; „nożyczki" (przeciągnięcie przez kilka fragmentów) tną lub przedłużają wszystkie naraz (jeden krok Cofnij); Shift albo litera E/T przełącza Przytnij ↔ Przedłuż; linia bez przecięć znika cała; „Krawędzie tnące" zostają jako opcja (C). Krawędzią tnącą jest każda linia (także przerywana i konstrukcyjna), łuk, okrąg, polilinia - nie teksty, wymiary i kreskowania.
- **30** - podgląd był rysowany, ale jako linia grubości 1 piksela pod grubym podświetleniem całej linii - nie było go widać. Teraz gruby, czerwony, przerywany, nad linią.
- **31** - koło w szkicu ma własny, edytowalny zestaw (ołówek na środku albo przytrzymanie narzędzia; „+" pokazuje wszystkie narzędzia szkicu). Zapamiętywane osobno od koła modelu (nowe ustawienie `radialSketch`, domyślnie puste = narzędzia szkicu jak dotąd).
- **33** - Przerwij: tylko obiekt i punkt(y), bez pól długości/kąta; fragment do usunięcia pokazany na czerwono. Przerwij w punkcie: obiekt i jeden punkt.
- **34** - Odsunięcie: linie (zaznaczone wcześniej albo klikane, Enter kończy wybór) → pole odległości od razu aktywne z ostatnią wartością zaznaczoną (pierwszy raz 5) → podgląd po stronie kursora → klik albo Enter → narzędzie zostaje. „Przez punkt" (T) i „Obie strony" (B) jako opcje.
- **35** - pytanie narzędzia to lekki, półprzezroczysty pasek nad dolnym paskiem; kliknięcie w niego trafia w rysunek, niczego nie trzeba na nim klikać, przy opcjach widać literę skrótu. Prawy przycisk = Enter. 14 narzędzi z listy przechodzi bez jednego kliknięcia w pasek.
- **36** - okienko „Przesuń / kopiuj" dla brył działało na żywo; nie działało to samo okienko **w szkicu** (pola stały na 0 także po puszczeniu). Teraz odległości i kąt idą za uchwytem, zostają na wartości końcowej, a wpisana liczba oznacza całe przesunięcie. W okienku dla brył poprawione gubienie pierwszego kliknięcia po wpisaniu wartości.

### Ponowne sprawdzenie 1–22 (wydanie 1.10.37.0)
Działały bez zmian: 3, 5, 6, 7, 9, 10, 14, 15, 16, 18, 19, 20, 21. Poprawione przy okazji (czekają na sprawdzenie):
- **1** = 25, **4** i **12** = 24, **17** = 29/30.
- **2** - opcja „Najbliższa krawędź" działała dopiero od drugiego stuknięcia: stuknięcie w ścianę, którym zaczyna się zaokrąglanie, brało wszystkie cztery krawędzie. Do tego po wybraniu „Wszystkie krawędzie" pasek dalej pokazywał „Najbliższa krawędź".
- **8** - kreskowania ze wzorem nie dało się zaznaczyć kliknięciem w środek (tylko po obrysie, który pokrywa się z kształtem); we Właściwościach wiersze nazywały się „Skaluj" i „Szyk" zamiast „Skala wzoru" i „Wzór kreskowania".
- **11** - chmurka „po narożnikach" zatrzymywała się po dwóch punktach (otwierało się pole rozmiaru, którego nie dało się zatwierdzić).
- **13** - kliknięcie w środek linii (albo punkt ćwiartkowy okręgu) dawało punkt zamiast wymiaru obiektu; wymiar liniowy postawiony z boku środka linii pokazywał „0".
- **20** - wyniki pomiaru promienia, kąta i sumy długości były po angielsku.
- **22** - „usuń z grupy" usuwało całą grupę (kliknięcie jednego obiektu zaznaczało wszystkie); komunikaty grup po angielsku.
- Dodatkowo: wpisanie litery opcji i Enter wybierało czasem inną opcję (po polsku kilka nazw zaczyna się tą samą literą) - teraz pierwsza jest ta, którą wybiera litera.

## Zgłoszone 2026-12-16 - WYDANE w 1.10.39.0
37. **ZROBIONE (czeka na sprawdzenie).** Lewy pasek (Izoluj, Pomiar, Wymiary, Przekrój, Filtr, Kalkulator) przy otwartej Przeglądarce stał obok jej listy, na rysunku, i nie dało się go schować. Teraz stoi pod listą Przeglądarki, przy lewej krawędzi (nie przykryty i nie na wierzchu listy); obok listy tylko wtedy, gdy pod nią brakuje miejsca w oknie. Po zamknięciu Przeglądarki wraca na swoje miejsce. Test: `tests/browser/leftrail.real.mjs`.

## Wykonane 2026-12-15 i 16 (punkty 28, 27, 26, 23, 37) - WYDANE w 1.10.39.0 (16.12, za zgodą właściciela); czeka na sprawdzenie przez właściciela

- **28** - `ZOOMFACTOR` (skrót `ZF`) w wierszu poleceń 2D: pyta o wartość 3–100 z bieżącą jako domyślną, zapisuje to samo ustawienie co suwak w Ustawieniach (działa od razu w 2D i 3D, zostaje po przeładowaniu). Test: `tests/browser/cmdline.real.mjs` (kroki 28.*).
- **27** - podpowiadanie w wierszu poleceń 2D: lista nad wierszem (obrazek, nazwa, skróty, nazwa po polsku), strzałki, Tab/Enter, klik, Esc zamyka listę bez anulowania narzędzia; opcje bieżącego pytania; ostatnio używane wyżej; strzałka w górę przy pustym wierszu przywraca wcześniej wpisane. Przy okazji: jedna litera po polsku wybiera opcję narzędzia, gdy jest jednoznaczna (`z` w Linii = Zamknij). Test: `tests/browser/cmdline.real.mjs` (kroki 27.*).
- **26** - DWG przez GNU LibreDWG (paczka npm `@mlightcad/libredwg-web` 0.9.11, GPL-3.0, bez zależności, aktualizowana w grudniu 2026 - gotowy build WebAssembly, więc własnego skryptu budowania nie trzeba). Czytnik (ok. 2 MB po kompresji) pobiera się dopiero przy pierwszym otwarciu rysunku. Jedna pozycja „Otwórz DXF / DWG” (Wstaw → Odniesienie, Wyjście, menu DXF na pasku; polecenia `DXFIN` i `DWGIN`); `Plik → Importuj plik…`, „Otwórz plik…” i plik upuszczony na okno przechodzą z plikiem `.dwg` do trybu 2D. Wczytywane: linie, polilinie z łukami, łuki, okręgi, elipsy, splajny, punkty, linie konstrukcyjne, teksty i teksty wielowierszowe (bez formatowania), wymiary (liniowe, dopasowane, promień, średnica, kątowe jako wymiar; pozostałe jako ich linie i tekst), kreskowania, wypełnienia, bloki i ich wstawienia (także w szyku i z atrybutami), tabele (jako blok), warstwy (nazwa, kolor, rodzaj linii, grubość, wł./wył., zamrożona, zablokowana, drukowana), kolory i grubości obiektów, jednostki pliku przeliczone na mm. Pomijane (wymienione w komunikacie według rodzaju): bryły 3D, regiony, powierzchnie, siatki, obrazy rastrowe, maski, rzutnie i obiekty z arkuszy, tolerancje geometryczne, multilinie, multiodnośniki. Uszkodzony plik daje komunikat. Przy okazji ten sam czytnik otwiera w 2D pliki DXF (wcześniej tylko krzywe na jednej warstwie), a zapis DXF zachowuje polskie litery i dokładne kolory - zapis i ponowne otwarcie dają ten sam rysunek. Testy: `tests/dwg.test.ts` (98 sprawdzeń), `tests/browser/dwg.real.mjs` (10 kroków, także na zbudowanej wersji). Licencja: `THIRD-PARTY-NOTICES.md`, `licenses/GPL-3.0.txt`. Pliki testowe z danych testowych LibreDWG (`tests/fixtures/dwg/README.md`): formaty 2000 i 2018.

- **23 - Siatka na bryłę: zrobione (czeka na sprawdzenie); powierzchnie swobodne dołożone 15.12 wieczorem, gwinty 16.12 (niżej).**
  - **Gwinty (16.12) - własny algorytm, kod z `thread_kernel.py` nie użyty:** `src/mesh2cad/thread.ts`. Gwint szukany po kierunkach ścian siatki: na powierzchni śrubowej normalne trójkątów układają się w liniowy kompleks prostych - z dopasowania wychodzi oś, skok i kierunek (prawy/lewy); skok doprecyzowany po fazie wzdłuż linii śrubowej, przyciągnięty do tabeli (M, MF, UNC, UNF, G, NPT). Gwint zewnętrzny jest wycinany z siatki (cięcie przy odsadzeniu, czystym przekroju trzpienia albo na wolnym końcu, otwory zamknięte), reszta zamieniana na bryłę, w miejsce gwintu wstawiany gładki walec średnicy nominalnej, a po kroku importu dodawany **krok Gwint** programu, który nacina gwint ponownie (w tym samym kroku Cofnij). Karta mówi „1 gwint znaleziony, nacięty ponownie krokiem Gwint: M10 × 1.5” i że objętość podana jest przed nacięciem. Gwinty w otworach są wykrywane, ale zostają jak w siatce (karta mówi dlaczego).
    - **Wynik:** śruba M10×1,5 ze STL eksportu programu (44 888 trójkątów): wcześniej ok. 6 minut i ok. 22,5 tys. płaskich trójkątów w bryle; teraz 0,45 s (w przeglądarce 4,8 s z wczytaniem jądra), 9 ścian płaskich + 1 walec + krok Gwint, objętość po nacięciu równa śrubie (3531,70 wobec 3531,69 mm³). Lewy M10×1 tak samo.
    - **Testy:** `tests/meshthread.test.ts` 17/17 (wykrycie, oś, głębokość, cięcie, bryła, raport, ponowne nacięcie i objętość, gwint lewy drobnozwojny, części bez gwintu nietknięte, gwint w nakrętce zostawiony z powodem), test realny `tests/browser/meshthread.real.mjs` 3/3 (import STL → Siatka na bryłę → krok Gwint → Cofnij przywraca siatkę bez kroku Gwint), plik `tests/fixtures/mesh/screw-m10.stl`.
  - **Powierzchnie swobodne (15.12, wieczór):** `src/mesh2cad/freeform.ts` - przeniesione `freeform.py`: płat rozkładany na płaszczyznę (odwzorowanie konforemne metodą najmniejszych kwadratów, liczone gradientami sprzężonymi), dopasowanie bikubicznej powierzchni B-spline z wygładzaniem, dzielenie płata na pół, gdy się nie mieści w tolerancji. W `brep.ts` obsługa ścian B-spline (powierzchnia jądra, dopuszczalna odchyłka krawędzi, pole na powierzchni, luźniejsza tolerancja krawędzi z cofnięciem najluźniejszych ścian, gdy bryła się nie zamyka); w `convert.ts` dwa przebiegi jak w oryginale (przed budową oraz drugi dla ścian, których nie dało się zbudować) i ponowna budowa ze ścisłą regułą, gdy bryła się nie zamyka. Karta mówi „N ścian swobodnych”.
    - **Porównanie z oryginałem** (Meshmelt 9689633 uruchomiony w Pythonie na tej samej siatce): pudełko z gładkim wybrzuszeniem 24×24 - oryginał 6 B-spline + 284 płaskie + 15 torusów, 0 trójkątów; u nas 6 + 285 + 15, 0 trójkątów, objętość jak siatka (różnica 3·10⁻⁵). Siatka 48×48: oryginał 27 ścian i 2 obszary trójkątów, objętość +0,16 %; u nas tyle samo obszarów trójkątów, objętość +0,19 %.
    - **Płyta z wszystkimi krawędziami zaokrąglonymi** (dawna „znana słabość”): teraz **0 trójkątów** (było 4888) - kliny przy biegunach narożników to 8 ścian swobodnych; zamknięta, objętość zgodna z częścią do 10⁻⁵.
    - **Testy:** `tests/meshfreeform.test.ts` 12/12 (nowy), `tests/meshtosolid.test.ts` 24/24 (dwa sprawdzenia poprawione: etap „freeform” na liście etapów, płyta z zaokrągleniami bez trójkątów), `mesh2cad` 84, `mesh2cadbrep` 43, `kernelplus` 18; testy realne `tests/browser/meshsolid.real.mjs` 6/6 i nowy `tests/browser/meshfreeform.real.mjs` 2/2 (plik `tests/fixtures/mesh/bump-box.stl`).
    - **Słabość jak w oryginale:** na rzadkiej siatce gładkiego kształtu część płata zostaje dużą liczbą małych płaskich ścian (na wybrzuszeniu 24×24: 285) - tak samo robi oryginał; bryła jest zamknięta i poprawna.
  - **Co działa:** bryła wstawiona z pliku siatki (STL, a także OBJ, 3MF, glTF - program i tak zamienia je na siatkę) → zaznaczyć bryłę → **Modyfikuj → Napraw → Siatka na bryłę** (albo „Więcej” przy zaznaczonej bryle). Karta: tolerancja (0 = automatyczna) i „Utwórz bryłę”; u góry ekranu postęp w procentach z nazwą etapu, potem wynik: ściany według rodzaju (płaskie, walce, stożki, kule, torusy), czy bryła zamknięta, największe odchylenie od siatki, objętość bryły i siatki. Bryła zastępuje siatkę w jej kroku Historii; **Cofnij przywraca siatkę**. „Anuluj” (albo Esc) przerywa liczenie od razu.
  - **Warunek „gotowe, gdy” spełniony:** płyta 60 × 40 × 12 z otworem i czterema zaokrąglonymi krawędziami, zapisana jako STL eksportem programu (2032 trójkąty), wraca jako bryła: 6 ścian płaskich + 5 walców (otwór i 4 zaokrąglenia), zamknięta i poprawna, objętość różni się o 1·10⁻⁸ (wymagane < 0,5 %). W przeglądarce trwa ok. 4 s (z wczytaniem jądra), a strona w tym czasie rysuje bez przerw (najdłuższa przerwa między klatkami 33 ms).
  - **Kod:** `src/mesh2cad/` - `linalg.ts`, `fit.ts`, `mesh.ts`, `segment.ts`, `boundary.ts`, `couple.ts` (część obliczeniowa), `brep.ts` (składanie bryły: klasa `Builder` z `brep.py` - krawędzie wspólne jako linie, okręgi i krzywe; ściany na prawdziwych powierzchniach; zszywanie; ściany, których nie da się zbudować, zostają płaskimi trójkątami, żeby bryła się zamknęła), `intersections.ts` (krawędź przecięcia dwóch walców z jądra), `distance.ts` (odległość punktu od siatki - drzewo zamiast biblioteki igl), `convert.ts` (całość: trójkąty → tekst bryły + raport), `worker.ts` i `client.ts` (własny wątek z żądaniem `meshToSolid`, postęp, anulowanie), `src/tools/meshSolidTool.ts` (narzędzie i karta), scena przewodnika wideo `meshSolid`, cel w wyszukiwarce „Siatka (STL, skan) zamieniona na bryłę”.
  - **Jądro geometrii:** własny build OpenCascade (`kernel-build/`, workflow `.github/workflows/kernel-build.yml`, wynik w `vendor/replicad-opencascadejs/`, czwarty build, 23,1 MB). Dopisane klasy oraz mała funkcja pomocnicza w C++ (`kernel-build/wrappers/mesh2cad-tools.cpp`: łagodna naprawa drutów ściany bez ruszania krawędzi wspólnych - ustawień tych nie da się przełączyć z JavaScriptu).
  - **Testy:** `tests/mesh2cad.test.ts` 84 (część obliczeniowa), `tests/mesh2cadbrep.test.ts` 39 (kostka, walec, kostka z otworem obrócona w przestrzeni, płyta z zaokrągleniami, stożek, kula, torus, część toczona, kopuła - każda: zamknięta poprawna bryła, właściwe rodzaje ścian, objętość), `tests/meshtosolid.test.ts` 20 (całość na pliku STL z eksportu programu, postęp, anulowanie, siatka niezamknięta, teksty po polsku), `tests/kernelplus.test.ts` 18 (nowe klasy jądra), test realny `tests/browser/meshsolid.real.mjs` 6/6 (import STL → Siatka na bryłę → wynik, płynność strony, Cofnij, Anuluj).
  - **Odstępstwa od oryginału (świadome):**
    - liczenie we **własnym wątku** z własną kopią jądra, nie w wątku silnika programu: „Anuluj” kończy wątek natychmiast, a przebudowa modelu nie czeka w kolejce za długim liczeniem;
    - oryginał zapisuje bryłę do pliku STEP i czyta ją z powrotem, żeby ją ocenić; tu oceniana jest bryła w pamięci (poprawność, brak otwartych krawędzi, jest bryłą);
    - **tolerancja domyślna jest automatyczna** (silnik dobiera ją z siatki, najwyżej 1e-4 × rozmiar), a nie sztywno 1e-4 × rozmiar: przy sztywnej wartości, większej niż strzałka pasków siatki, zaokrąglenia czyta się jako płaskie paski (sprawdzone: tolerancja 0,02 mm na tej samej płycie daje 510 płaskich ścian zamiast 11). Własną wartość można wpisać w karcie;
    - poprawka względem oryginału w śledzeniu granic: limit 64 trójkątów wokół wierzchołka gubił płaskie denka triangulowane wachlarzem (94 trójkąty z jednego wierzchołka) - limit zniesiony.
  - **Nie przeniesione (do decyzji właściciela, czy robić):**
    - ~~powierzchnie swobodne~~ - przeniesione 15.12 wieczorem (wyżej);
    - ~~gwinty~~ - zrobione 16.12 własnym algorytmem (wyżej);
    - Meshmelt ma nowszy stan (54d72db, RC26 z 15.12); przeniesiony jest stan 9689633 i naprawa krzyżujących się krawędzi z 54d72db (9103bdd6).
  - **Sprawdzone dodatkowo na częściach z programu (STL z eksportu):** płyta z występem (7 płaskich + walec), otwór z zaokrąglonym brzegiem (zaokrąglenie jako ściana torusa, 32,8 tys. trójkątów, 0,9 s) - bez żadnych trójkątów w wyniku, objętość zgodna do 10⁻⁸.
  - **Narożniki kuliste – ZROBIONE 26.12:** wąskie kliny przy biegunie idą do kuli, na której leżą (gdy nie odstają od niej bardziej niż jej własne trójkąty): płyta, sztabka i kostka z wszystkimi krawędziami zaokrąglonymi wychodzą jako 12 walców, 8 kul i 6 płaszczyzn, bez gładkich łat i płaskich trójkątów; kostka z promieniem 8 mm w 3 s zamiast 40 s; kula ścięta płasko dalej ma płaską ścianę. `src/mesh2cad/segment.ts` (absorbWedges), `tests/meshtosolid.test.ts`. Stary opis: płyta z **wszystkimi** krawędziami zaokrąglonymi (34,3 tys. trójkątów, 6,8 s) wychodzi jako zamknięta bryła o właściwej objętości (różnica 9·10⁻⁷), z 12 walcami i narożnikami na prawdziwych kulach, ale przy „biegunie” każdego narożnika (tam siatka z eksportu jest wachlarzem bardzo wąskich trójkątów) zostaje 7 wąskich obszarów jako płaskie trójkąty - razem 4888 z 34 348 trójkątów. Silnik uznaje te wąskie kliny za płaskie i nie dołącza ich do kuli; w oryginale takie miejsca przejmuje część „powierzchnie swobodne”, której tu nie ma. Do decyzji: przenieść `freeform.py`, sprawdzić nowszy stan Meshmelt (RC26) albo dopisać własną regułę dołączania takich klinów do sąsiedniej kuli.
  - **Ograniczenia zauważone przy pracy:** siatka musi być zamknięta (z dziurami - komunikat „najpierw ją napraw”); czas rośnie z liczbą trójkątów (zmierzone w node: część toczona 1,1 tys. trójkątów 0,3 s, 4,3 tys. 0,7 s, 8,6 tys. 1,1 s; siatek rzeźbionych z dziesiątkami tysięcy trójkątów nie mierzono); pełny zestaw testów tsx na czwartym buildzie jądra (15.12, po wszystkich zmianach punktu 23): 386 skryptów, 385 przechodzi; jedyny niezaliczony to `mouse` (znany próg szybkości 30 s, tu 51 s). `deps` i `planetary` przy czterech testach naraz nie zmieściły się w 25 minutach - puszczone osobno przechodzą (`planetary` 260/260).

- **Pełny zestaw testów 16.12 (po punktach 23, 26–28 i 37):** 390 z 392 skryptów przechodzi. Dwa zgłaszają tylko przekroczony limit czasu na tym obciążonym komputerze (`enclosuretools`, `mouse`: „w 30 s” - zajęło 43–53 s); na kodzie bez dzisiejszych zmian wynik jest ten sam. Testy realne nowych funkcji: meshsolid 6/6, meshfreeform 2/2, meshthread 3/3, cmdline 15/15, dwg 10/10, leftrail 2/2, partia 1 testów narzędzi 50/50. `tsc` bez błędów.

## Wykonane 2026-12-18/19 (testy 2, partie 3–16 - ustawienia, opcje narzędzi, szkic, tryb 2D, okna „Więcej”, Rysunki, paski boczne, Złożenia i Render) - NIE wydane
- **Mysz w Ustawieniach aplikacji** (testy 2, poz. 110): wybrany układ myszy („Mysz jak w…”) zapisywał się, ale w oknie Ustawień aplikacji dalej świecił poprzedni (z jego opisem) - lista odświeżała tylko okienko koła zębatego. `src/ui/panels.ts`.
- **Lista skrótów klawiszowych** (poz. 120): „Ctrl (or Alt) + 1” i „Ctrl (or Alt) + 2 … 7” zostawały po angielsku (tekst klawiszy nie jest tłumaczony). Słowa przy klawiszach są teraz po polsku: „Ctrl (lub Alt) + 1”. `src/ui/commands.ts`.
- **Własne skróty** (poz. 121): miejsca poleceń w menu były po angielsku („Create › Press Pull”), a wyszukiwanie szukało tylko po angielskich nazwach (wpisanie „Skrypt” nie znajdowało Skryptów); wiersz w Mysz mówił „1 changed”. `src/ui/keysWindow.ts`, `pl.json`.
- **Drobne napisy po angielsku w ustawieniach** (poz. 129, 151, 167): „Edytuj moje narzędzia na kole… (groups)”, opis „STL: zachowane trójkąty” („Fewer triangles…”) i opis Wyglądu na pierwszej stronie koła zębatego („Orthographic · no grid”). `pl.json`, `src/ui/panels.ts`.
- Testy: `tests/browser/settings-03.real.mjs` (partia 3, poz. 101–150) i `tests/browser/settings-03b.real.mjs` (partia 3b, poz. 151–168), `TESTY-2.md`.
- **Radełkowanie krzyżowe znikało przy niektórych skokach** (testy 2, poz. 252): przy skoku 2,25 i 2,5 mm (Ø 20) wychodziła „bryła” o zerowej objętości, bez słowa. Teraz, jak przy innych nieudanych rozmiarach, radełkowanie robi się proste z uwagą „nie dało się zrobić krzyżowego”. `src/kernel/engine.ts`, test w `tests/generators.test.ts`.
- **Zaokrąglenie zmienne: „Koniec radius”** (poz. 205) – pół po angielsku; teraz „Promień końcowy” (i szerokości). **Ramka: profil „I-beam”** (poz. 223) – teraz „Dwuteownik”. `pl.json`.
- **Ramka: stuknięta krawędź bryły była po cichu pomijana** (poz. 223), choć podpowiedź pola mówi „krzywe lub krawędzie”; teraz komunikat, że ramka powstaje z linii szkicu (jak przy Żebrze). `src/tools/sheetOps.ts`.
- Testy: `tests/browser/options-04.real.mjs` (partie 4–5, poz. 169–268), spis `tests/browser/tool-options-inventory.mjs`.
- **Elipsa przez końce osi albo w prostokącie zaczęta w początku układu przeskakiwała środkiem do (0, 0)** (testy 2, poz. 347–348): pierwszy punkt (koniec osi, narożnik) był przypinany jak środek. Teraz tylko elipsa rysowana od środka ma przypięty środek. `src/tools/sketch.ts`.
- **Nazwy wariantów Łuku i Projektu na dolnym pasku** (poz. 335, 373–374): w miejscu krótkiej nazwy stał opis – „początek, koniec, potem narożnik, do którego zmierzają” zamiast „Krzywa stożkowa”, „krawędzie i krzywe, które dotkniesz” zamiast „Rzutuj krawędzie”, podobnie Sylwetka. `src/tools/sketch.ts`.
- **Liczba wpisana na karcie dolnego paska zostawiała minus wartości, która tylko pokazywała położenie kursora** (poz. 342): Kąt 30 wpisany przy pokazanym −131° dawał −30° (prostokąt z 3 punktów szedł w dół). Pole paska działa teraz jak pole w oknie narzędzia. `src/ui/sentence.ts`.
- **Krzywa z równania: komunikaty o złym wzorze po angielsku** (poz. 339): „t to can't be read”, „… at 5: …” – teraz po polsku („t do: nie da się tego odczytać”, „…, znak 5: …”). `src/tools/sketch.ts`, `src/sketch/equation.ts`, `pl.json`.
- **Tekst wzdłuż krzywej: wybór strony nazywał się „Bok”** (poz. 366) – jak bok wielokąta; teraz „Strona krzywej”. `src/tools/sketch.ts`, `pl.json`.
- Testy: `tests/browser/options-04.real.mjs` (partia 6, poz. 269–326), `tests/browser/sketch-07.real.mjs` (partia 7, poz. 327–378), spis `tests/browser/sketch-options-inventory.mjs`.
- **„Szyk” zamiast „Wzór”** (poz. 382 i 251): wybór wzoru w Szkic › Wypełnij wzorem i w Utwórz › Radełkowanie miał angielską nazwę „Pattern”, którą tłumaczenie oddaje jako szyk kopii; teraz każdy ma własną nazwę – „Wzór”. `src/tools/sketch.ts`, `src/tools/generatorOps.ts`, `pl.json`.
- Testy: `tests/browser/sketch-08.real.mjs` (partia 8, poz. 379–425).
- Testy: `tests/browser/sketch-09.real.mjs` (partia 9, poz. 426–446: OSNAP i Widok szkicu – bez usterek).
- **2D › Tekst: wyrównanie w pytaniu po angielsku** (poz. 474): „Punkt początkowy (left, 2.5)” – teraz „(do lewej, 2.5)” itd. `pl.json`.
- **2D › Cofnij zaraz po kliknięciu punktu zabierało dwa punkty** (poz. 484, 486): kliknięty punkt, który niczego nie łapie, zostaje „próbny” (z polami Długość/Kąt); Cofnij w tej chwili odrzucało go i jeszcze cofało punkt poprzedni. Teraz cofa tylko kliknięty. `src/draft2d/workspace.ts`.
- Testy: `tests/browser/2d-10.real.mjs` (partia 10, poz. 447–487).
- **2D › Szyk: pytania o obracanie elementów po angielsku** (poz. 505–506): „Rotate the items as they go round? <Yes>” i „Turn the items with the path? <Yes>” – teraz po polsku. `pl.json`.
- Testy: `tests/browser/2d-11.real.mjs` (partia 11, poz. 488–518).
- **Okno z wartością do wpisania otwierało się z kursorem przed wartością** (poz. 526): np. 2D › ⚙ › Odstęp siatki: wpisane 5 przy 10 dawało 510 (bez słowa). Dotyczy każdego okna aplikacji z polem – teraz wartość pierwszego pola jest zaznaczona i wpisana ją zastępuje (jak w polach wymiarów). `src/ui/ui.ts`.
- **2D: liczba obiektów zawsze „obiekty”** (poz. 532): „Kontury - 0 obiekty”, „1 obiekty” w podpowiedzi warstwy, oknie bloku i nagłówku zaznaczenia; teraz „0 obiektów”, „1 obiekt”, „2 obiekty”. `src/draft2d/workspace.ts`, `pl.json`.
- Testy: `tests/browser/2d-12.real.mjs` (partia 12, poz. 519–539).
- **Właściwości fizyczne nie widziały nadanego materiału** (poz. 540): okno liczyło się raz przy otwarciu; materiał nadany przy otwartym oknie nie pojawiał się (dalej „brak”). Teraz okno odświeża się po nadaniu (i zdjęciu) materiału. `src/ui/inspectWindow.ts`, `src/bim/bimTool.ts`.
- **Render po angielsku** (poz. 546): jakości („Good (48 passes)”; „Draft” brzmiało jak narzędzie Pochylenie), „A4 landscape”, „Off” przy głębi ostrości, nazwy brył na karcie Wygląd („Body 1”), nazwy nowych ujęć („Shot 1”) i ujęć standardowych („Back”, „Isometric from behind”). `src/tools/renderTool.ts`, `pl.json`.
- **Nazwy domyślne po angielsku** (poz. 549): nowa konfiguracja „Configuration 1”, wersja „Version 1”, skrypt „My script” – teraz „Konfiguracja 1”, „Wersja 1”, „Mój skrypt”. `src/ui/configWindow.ts`, `variablesWindow.ts`, `versionsWindow.ts`, `scriptsWindow.ts`.
- Testy: `tests/browser/more-13.real.mjs` (partia 13, poz. 540–559).
- **Rysunki: dwuklik nic nie otwierał** (poz. 569–570): podpowiedź arkusza mówi „Kliknij dwukrotnie tekst, aby go edytować”, ale dwuklik na wymiarze, notatce, odnośniku, symbolu i chmurce nic nie robił – pierwsze naciśnięcie przerysowywało arkusz i przeglądarka nie składała dwukliku. Teraz drugie szybkie naciśnięcie w tym samym miejscu (po zwykłym kliknięciu, nie po przeciągnięciu) otwiera edycję. `src/bim/drawing.ts`.
- **Rysunki: okna symboli bez fokusu** (poz. 575): Baza, Ramka tolerancji, Symbol spoiny, Chropowatość – wpisana litera, Enter i Esc nie działały, dopóki nie kliknięto w pole. `src/bim/drawing.ts`.
- **Escape przy otwartej liście** (poz. 561, 572): we Właściwościach rysunku i w oknach symboli Esc nie zamykał listy (trafiał do arkusza; lista zasłaniała przyciski okna). `src/bim/drawing.ts`.
- **„Inna wysokość…” z listy** (poz. 561): fokus wracał na przycisk listy – wpisana liczba przepadała, Enter otwierał listę ponownie. `src/ui/selectMenu.ts`.
- **Enter w polach tekstowych** (poz. 568): pola tekstowe aplikacji przyjmowały wartość dopiero po wyjściu z pola (np. „Odległość” wymiaru: 15 i Enter nic nie robiły); teraz Enter zatwierdza, jak w zwykłym polu. `src/ui/textField.ts`.
- **Wysokość tekstu wymiaru gabarytowego** (poz. 568) ginęła (z listy i z okna „Tekst i tolerancja”). `src/bim/drawing.ts`, `src/doc/types.ts`.
- **„Dodaj strzałkę” / „Wyrównaj odnośniki” zostawały uzbrojone** po wybraniu innego narzędzia (poz. 571) – późniejsze kliknięcie dodawało strzałkę do tamtego odnośnika. `src/bim/drawing.ts`.
- **„DXF wszystkich” po angielsku** (poz. 565): „Untitled - drawings.zip” → „Bez nazwy - rysunki.zip”; format daty po polsku (RRRR-MM-DD). `src/bim/drawing.ts`, `pl.json`.
- Testy: `tests/browser/drawing-14.real.mjs` (partia 14, poz. 560–581).
- **Nazwy plików eksportu po angielsku** (poz. 582): jedna bryła eksportowana jako „Body 1.stl/.step/.3mf/.glb/.usdz” → „Bryła 1.stl” itd. (także w .zip „Każda bryła osobno”). `src/doc/exportName.ts`, `src/app.ts`; w `tests/exportname.test.ts` jedno oczekiwanie zmienione na nazwę w języku aplikacji (jak sąsiednie „Untitled”).
- **Kalkulator** (poz. 584): po otwarciu Historii okno schodziło pod dolną krawędź ekranu (Historii nie dało się zamknąć) – teraz podsuwa się w górę (`src/ui/calculator.ts`); „Wstaw” nie działał z wartością wpisywaną w dolnym pasku (pole zamykało się przy pierwszym klawiszu kalkulatora) – teraz pole zostaje otwarte (`src/ui/sentence.ts`).
- **Lista „Widoki” przy kostce** (poz. 590): widok z tyłu nazywał się „Wstecz” (jak przycisk powrotu) – teraz „Tył”, jak na kostce. `src/ui/panels.ts`.
- Testy: `tests/browser/rails-15.real.mjs` (partia 15, poz. 582–590).
- **Złożenia po angielsku** (poz. 591): karta złącza „Joint 1: Body 1 and Body 2”, lista „Złącze 1 · Ball” → „Złącze 1: Bryła 1 i Bryła 2”, „Złącze 1 · Kuliste”, komunikat „Złącze „Suwak”: Bryła 1 i Bryła 2”. `src/assembly/assemblyTool.ts`.
- **Zapisane widoki w Przeglądarce** (poz. 594): „Zapisz bieżący widok” numerował po liczbie widoków – po usunięciu jednego następny dostawał nazwę istniejącego (a kosz usuwa wszystkie widoki o tej nazwie); teraz pierwsza wolna nazwa. `src/app.ts`.
- **Render** (poz. 594–597): ujęcie „Z zapisanych widoków” nazwane „View 1” → „Widok 1”; lista „Widok standardowy” wraca do „Dodaj widok standardowy…” (ponowny wybór tego samego widoku nic nie dawał); pliki „Untitled - View.png”, „Untitled - renders.zip”, „Untitled - turntable.zip” z „frame 001.png” → „Bez nazwy - Widok.png”, „Bez nazwy - rendery.zip”, „Bez nazwy - obrotnica.zip” z „klatka 001.png”; „4 obrazy co 90°” (było „4 obrazów”). `src/tools/renderTool.ts`, `pl.json`.
- Testy: `tests/browser/asm-render-16.real.mjs` (partia 16, poz. 591–597).

## Wykonane 2026-12-17 (po wydaniu 1.10.41.0) - WYDANE w 1.10.42.0
- **Okno „O aplikacji" po polsku** (testy narzędzi, pozycja 382): przy języku polskim pokazuje `README.pl.md` i `THIRD-PARTY-NOTICES.pl.md` (tłumaczenia; teksty licencji MIT i Apache zostają w oryginale). README na GitHubie i angielska wersja aplikacji bez zmian. Test: `tests/browser/tools-08.real.mjs` (382).
- **Okno przesuwane za sam napis tytułu** (testy 2, poz. 43): chwycenie okna (np. Ustawienia aplikacji) za tekst tytułu nie ruszało go - ani myszą, ani palcem; działało tylko za pusty kawałek paska. Poprawione w `src/ui/winMove.ts`.
- **Powiększanie okna palcem za dolny róg** (poz. 44): przeglądarka przejmowała dotyk po kilku pikselach i okno rosło o ok. 10 px. Poprawione w `src/ui/winResize.ts` (dotyk w dolnym rogu nie przesuwa strony).
- **Klawiatura numeryczna na telefonie trzymanym bokiem** (poz. 38): była stawiana u góry ekranu, na polu, do którego się pisze. Teraz staje obok pola, gdy nad i pod nim nie ma miejsca. `src/ui/numpad.ts`.
- **Przekrój na telefonie: palec na grocie strzałki obracał przekrój zamiast go przesuwać** (poz. 29): przy oddalonym widoku łukowe strzałki obrotu przechodzą piksel–dwa od grotu i wygrywały. Teraz dotknięcie w promieniu 8 px od grotu bierze prostą strzałkę. `src/tools/section.ts`.
- Testy: `tests/browser/touch-01.real.mjs` (partia 1 drugiej kolejki, `TESTY-2.md`).
- **Tryb „tylko rysik”: stuknięcie palcem w pusty szkic wyłączało narzędzie rysowania** (testy 2, poz. 64–65): po stuknięciu palcem Prostokąt, Linia i inne narzędzia przechodziły na Zaznaczanie, więc następne stuknięcia rysikiem nic nie rysowały. Teraz puste miejsce tylko odznacza; narzędzie zostaje. `src/tools/sketch.ts` (`fingerTap`). Test: `tests/browser/pen-02.real.mjs`.

## Propozycje 2026-12-18 z testów ustawień (partie 3 i 3b drugiej kolejki) - do decyzji właściciela
**Rozstrzygnięte 21.12** – decyzje i stan w sekcji „Decyzje właściciela 2026-12-21” na górze pliku (wszystkie „TAK” zrobione; „NIE” zostawione). Ponownie sprawdzone 23.12.

- **Rozmiar interfejsu powyżej 100% na tablecie** (poz. 101): przy 110% na tablecie 1280 px strona ma ok. 1164 px szerokości i górny pasek wychodzi poza ekran - Historia i Więcej są niedostępne, a Więcej to jedyna droga do Ustawień aplikacji, więc rozmiaru nie da się palcem cofnąć (trzeba wyczyścić dane strony). To ta sama sprawa co szerokość paska na telefonie (poz. 2 i 48). Propozycje: pasek górny, który się mieści (chowanie mniej ważnych przycisków pod „⋯”), albo co najmniej przycisk „100%” poza Ustawieniami (np. w menu koła zębatego), albo ograniczenie powiększenia do tego, co się mieści.
- [x] (zrobione 21.12, commit 9c7035b0 – stan zapamiętany; sprawdzone 23.12, settings-03.real nr 109) **„Pokaż zmienne” nie zostaje po ponownym uruchomieniu** (poz. 109): przełącznik w Ustawieniach aplikacji › Ekran włącza znaczniki zmiennych, ale to stan sesji (ten sam co Więcej › Zmienne) - po ponownym otwarciu jest wyłączony; bez zmiennych w projekcie nic też nie pokazuje. Propozycja: zapamiętywać go jak inne ustawienia albo przenieść go z Ustawień aplikacji do okna Zmiennych.
- [x] (zrobione, commit 188f6dbc – minuty w pomiarze, wymiarach, suwakach, polach, przekroju, rysunkach; sprawdzone 23.12, tests/units.test.ts) **„Format stopni” (Dziesiętny / Minuty) nic nie zmienia** (poz. 158): wybór się zapisuje i zostaje, ale żadne miejsce programu go nie czyta - kąty są zawsze dziesiętne (np. Analiza pochylenia pokazuje „1.5°” także przy „Minuty (27° 15′)”). Do zrobienia: formatowanie kątów wszędzie, gdzie są pokazywane (wymiary, pola, suwaki, pomiar) - więcej niż drobna poprawka; albo usunąć tę opcję.
- **Zauważone przy pisaniu testu (poz. 133), do sprawdzenia**: stuknięcie palcem tuż przy dolnej krawędzi prostopadłościanu zamieniło prostokąt jego szkicu na cztery linie (operacja „Rectangle to lines” w historii cofania). W widoku nic się nie zmienia, a pierwsze Cofnij po tym cofa tylko tę zamianę - wygląda, jakby Cofnij nic nie zrobiło. Do decyzji, czy samo zaznaczanie (bez edycji szkicu) powinno zmieniać szkic.

## Propozycje z porównania (21.12.2026, PORÓWNANIE.md) – ZATWIERDZONE 22.12 („to co napisałeś już chcę”), wdrażać po kolei; pełna lista L1–L129 w PORÓWNANIE.md, część 2
- [x] **P1** Otwieranie plików .f3d/.f3z – etap 1: same bryły. Zrobione 22.12: czytnik MIT (MitCad, biblioteki Rust) zbudowany do WASM (`wasm/f3d/`, `src/io/f3d/sg_f3d.wasm`), bryły budowane w OCCT w silniku (`src/kernel/f3dBuild.ts`), Plik › Wstaw plik przyjmuje .f3d i .f3z (paczka: bryły każdego projektu, nazwane po nim). Bierze bieżące bryły z blobów historii (.smbh) aktywnego zasobu projektu; wcześniejsze stany (.smb) i inne zasoby pomija; bryły ukryte odsiewa po siatkach wyświetlania, gdy plik je ma. Testy: `tests/f3d.test.ts` (9/9), `tests/browser/f3d.real.mjs` (4/4) na własnym pliku `tests/fixtures/f3d/shapes.f3d/.f3z` (z generatora `wasm/f3d/sg-f3d/examples/fixture.rs`). Na prawdziwych plikach z sieci (nie w repo, AGPL): kostki, zaokrąglenie, walec – objętość co do tysięcznej z ich STEP; lampa 0,017% różnicy (ściana odsunięta).
  - [x] Położenie komponentów (22.12): czytnik odczytuje też projekt (biblioteki MIT `dump`, `f3d-decode`, `f3d-names`, `f3d-design`), więc każdy komponent stoi tam, gdzie stawia go każde jego wystąpienie (ostatnie położenie po złączach), komponent użyty kilka razy wchodzi kilka razy, bryły nazywane po komponencie. Ukryte bryły (żarówka bryły, folder Bryły komponentu, ukryte wystąpienie) są pomijane – plik z baterią daje teraz 1 bryłę. Paczka .f3z: projekt wstawiony do innego stoi tam, gdzie go postawiono. Projekt z komponentami z innych plików, których nie ma w pliku: komunikat, żeby zapisać go jako .f3z. Test na własnym pliku `tests/fixtures/f3d/assembly.f3d` (14/14 jednostkowe, 5/5 w przeglądarce). Na prawdziwej paczce z sieci (ramię robota z chwytakiem, 58 brył) części łączą się w całość, chwytak siedzi na końcu ramienia – nie ma do niej pliku STEP, więc to sprawdzenie na oko po pudełkach.
  - [x] Różnica 0,017% na ścianie odsuniętej – WYJAŚNIONE I SPRAWDZONE 24.12: nasza ściana odsunięta jest dokładna (każdy punkt 1 mm od loftu z błędem 1,7·10⁻¹⁴ mm), przybliżony był wzorzec STEP (jego ściana to dopasowany B-splajn: średnio 1 µm, najwięcej 5,4 µm od dokładnej). Pola płaskich ścian u nas bliżej dokładnych niż w STEP (50,149 / 29,712 przy dokładnych 50,291 / 29,740; STEP 50,783 / 29,769). Jedyne, co nie jest matematycznie dokładne, to krawędzie przecięcia zapisane w samym pliku (do 5 µm – tolerancja programu, który plik zapisał); zostawione, bo to geometria pliku. Test: tests/f3dOffset.test.ts (z F3D_LAMP – próbka na licencji AGPL, nie w repozytorium). Dalej w tym punkcie: moduł WASM urósł do 3,2 MB (830 KB po kompresji) – wczytywany tylko przy imporcie .f3d; wystąpienia z wzorów (szyk komponentów) sprawdzić na pliku, który je ma.
- [x] **P2** .f3d – etap 2: szkice z wiązaniami i wymiarami oraz parametry jako nasze zmienne (22.12). Szkice wchodzą jako nasze szkice na swoich płaszczyznach (także na płaszczyznach przesuniętych, na ścianach i w komponentach – tam, gdzie stoi pierwsze wystąpienie komponentu), przed bryłami pliku, w tej samej grupie; szkic ukryty w pliku jest ukryty, pusty pominięty. Krzywe: linie, łuki, okręgi, elipsy i ich części, splajny (przez punkty; splajn po punktach kontrolnych i stożkowe – dopasowane przez punkty wzdłuż nich), punkty, linie konstrukcyjne. Wiązania: zbieżne, poziome, pionowe, równoległe, prostopadłe, współliniowe, równe, styczne, współśrodkowe, środek, symetria, odsunięcie, punkty i krzywe zablokowane. Wymiary: długość, odległość, wzdłuż X/Y (przez linię konstrukcyjną, gdy punkty nie są końcami jednej linii), od linii, promień, średnica, kąt, półosie elipsy; ze wzorem, gdy wzór używa parametru. Parametry użytkownika i parametry modelu, których używają wzory, wchodzą jako zmienne (zmienna o tej samej nazwie z inną wartością: zostaje nasza, komunikat). Czego nie mamy tak samo (np. tekst w szkicu, wymiar między okręgami współśrodkowymi, szyki), jest pomijane i liczone w komunikacie. Na plikach z sieci szkice po wstawieniu są spełnione bez żadnego przesunięcia (rozwiązanie niczego nie rusza). Testy: `tests/f3dSketch.test.ts` 27/27, krok 6 w `f3d.real.mjs`, własny plik `tests/fixtures/f3d/sketch.f3d`.
  - [x] P3, część 1 (22.12): kroki osi czasu jako nasze kroki. Pojedynczy projekt bez komponentów, którego każdy krok znamy, wchodzi jako szkice + wyciągnięcia (nowa bryła, dodaj, wytnij, część wspólna; odległość w jedną stronę lub symetrycznie, przez wszystko) + zaokrąglenia o stałym promieniu (fazowanie równe – do sprawdzenia na pliku), z wzorami z parametrów (np. wysokość = zmienna). Najpierw budujemy te kroki i porównujemy każdą bryłę z dokładną bryłą z pliku (objętość i wymiary); gdy się nie zgadza albo jest krok, którego nie mamy – wchodzą dokładne bryły jak dotąd, a komunikat mówi dlaczego (np. „Loft1”). Płaszczyzny konstrukcyjne pomijane (szkice i tak stoją na swoich miejscach). Sprawdzone na prawdziwym pliku z sieci (kostka z zaokrągleniem: kroki Szkic, Wyciągnięcie, Zaokrąglenie; objętość 7934,395 mm³ jak w pliku) – pliku nie dodaję do repo (licencja). Testy: `tests/f3dSteps.test.ts` 13/13 (kroki zbudowane naszym silnikiem).
  - [x] P3, część 2 (22.12): wyciągnięcie ściany bryły (ścianę odnajduję na zbudowanych już krokach po punkcie i kierunku z pliku – nowe zapytanie silnika `facesAt`), skorupa (otwierane ściany tak samo; grubość wewnątrz), przesunięcie/obrót brył (macierz z pliku → przesunięcie + obrót wokół osi; odbicie i skala odrzucane), obrót profilu (oś: linia szkicu – śledzona – albo oś X/Y/Z; kąt z parametru), loft (przekroje wskazane pętlami – czytnik podaje je teraz także dla przekrojów loftu), kroki za znacznikiem osi czasu pomijane z komunikatem. Bryły wskazuję po kroku, który je zrobił (`producer` z pliku). Testy: `tests/f3dSteps.test.ts` 23/23 (każdy rodzaj zbudowany naszym silnikiem i zmierzony). Na prawdziwych plikach: paczka 3 ogniw z zaokrągleniami – 15 kroków, bryły zgodne z plikiem; lampa dochodzi do skorupy (po lofcie nasza bryła nie ma ściany w miejscu z pliku – wchodzą dokładne bryły); bateria 9V ma ściany „spoza stanu historii” – dokładne bryły.
  - [x] P3, część 3 (22.12): wyciągnięcie ze zbieżnością (kąt pliku → nasze pochylenie), w dwie strony o różnych odległościach (jako start z odsunięciem + jedna odległość), z odsuniętym początkiem, cienkie (ścianka wewnątrz/na zewnątrz/środkiem); podział bryły płaszczyzną, usuwanie bryły, łączenie brył (dodaj/odejmij/część wspólna, z zachowaniem narzędzi); szyk kołowy i prostokątny (jeden kierunek) brył i operacji; lustro brył i operacji. Nowa bryła z kilku osobnych kształtów = kilka brył (jak w pliku). Powody odrzucenia kroków mają polskie tłumaczenia. Testy: `tests/f3dSteps.test.ts` 32/32 (każdy rodzaj zbudowany i zmierzony). Założenia do sprawdzenia na prawdziwym pliku: znak kąta zbieżności, która strona to „Side1” ścianki cienkiej, kolejność kawałków po podziale – przy złym założeniu porównanie z plikiem nie przejdzie i wejdą dokładne bryły.
  - [x] Część 4 (22.12): szyk prostokątny w dwóch kierunkach, symetryczny i z pominiętymi kopiami (silnik: szyk operacji z listy miejsc); lustro z łączeniem brył; obrót symetryczny i w dwie strony; zbieżność przy wyciągnięciu symetrycznym; przeciągnięcie po linii szkicu (ze skrętem); otwory (zwykły, pogłębiony walcowo i stożkowo 90°, z gwintem); gwinty (rysowane i modelowane, na całej długości); loft z linią środkową lub szynami i z warunkiem stycznym / gładkim na końcach, loft zamknięty; płaszczyzny konstrukcyjne z osi czasu jako płaszczyzny podziału i lustra; projekty z komponentami, gdy każdy jest raz i tam, gdzie powstał; teksty w szkicu (naszą czcionką); ściana podana punktem poza nią (środek pierścienia) – znajdowana po płaszczyźnie, gdy jest jedna.
  - [ ] Dalej (P3, część 5): lampa – ZROBIONE 23.12 (etap 21): loft pierścieni z pliku jest pełny (powłoka po nim otwiera ścianę w środku „otworu”), u nas teraz też – 36 699 zamiast 42 142 mm³ przy 33 986 w pliku; reszta różnicy: zaokrąglenie 2 mm na ściance 1,25 mm (jądro go nie robi) i szew powierzchni loftu w pliku nie leży na prostej (punkt krawędzi w połowie wysokości na r 36 mm zamiast 41) – plik daje swoje dokładne bryły; szyki w szkicu z liczbą jako zmienną – ZROBIONE 24.12 (szyk kołowy i w jednym kierunku jako nasz szyk szkicu: kopie z pliku powiązane z oryginałami, liczba za zmienną; szyk w dwóch kierunkach albo z pominiętymi kopiami zostaje kopiami; f3dSketch.test 33/33); tekst wzdłuż krzywej – ZROBIONE 24.12 (wzdłuż linii, łuku, okręgu – od miejsca startu w pliku i w jego kierunku – i splajnu, na krzywej albo pod nią; f3dSketch.test 36/36); wymiary do geometrii rzutowanej z brył; otwory z położeniem po krawędziach – ZROBIONE 24.12 (otwór trzymany od dwóch prostych krawędzi ściany, odległości z formułą z pliku; f3dSteps.test 47/47), stożek pogłębienia inny niż 90° – ZROBIONE 24.12 (kąt z pliku, np. 82°; f3dSteps.test 45/45); gwint na części długości – ZROBIONE 25.12 (nasz gwint ma długość, odsunięcie i koniec, od którego się liczy – w oknie gwintu też; z pliku czytane threadLength/threadOffset/threadLocation; który koniec plik nazywa „high” – przyjęty nasz, bez próbki do sprawdzenia; threadpart.test 7/7, f3dSteps 50/50, przeglądarka thread25); przeciągnięcie na części ścieżki – ZROBIONE 24.12 (nowa opcja silnika: tylko część ścieżki od strony profilu; sweeploftopts.test 77, f3dSteps.test 48); przeciągnięcie ze zbieżnością – ZROBIONE 24.12 dla okręgu stojącego na końcu ścieżki (zbieżność = równomierne powiększanie, nasza skala końca; objętość stożka ściętego zgodna; f3dSteps.test 49); zbieżność innego kształtu – ZROBIONE 25.12 (nowa opcja silnika i okna przeciągnięcia „Zbieżność wzdłuż ścieżki”: obrys odsunięty równo wzdłuż ścieżki, ostre narożniki zostają ostre, otwory się zwężają; dowolny kształt, także na łuku; objętość zgodna z całką co do 0,1%; z pliku jako nasza zbieżność; sweeptaper.test 7/7, f3dSteps 51/51, przeglądarka sweeptaper); przeciągnięcie z szyną – ZROBIONE 25.12 (nowa opcja silnika i okna przeciągnięcia „Szyna prowadząca”: profil rośnie i maleje równo we wszystkie strony, by sięgać szyny – jego rozmiar w każdym miejscu to odległość szyny w płaszczyźnie prostopadłej do ścieżki; stożek, walec, prostokąt, ćwiartka torusa i „beczka” z łukowej szyny zgodne z rachunkiem co do 0,3%; z pliku: szyna przy skalowaniu „scale”, rozciąganie w jedną stronę odmawiane – bez próbki z szyną; sweeprail.test 8/8, f3dSteps 53/53, przeglądarka sweeptaper 2/2); komponenty przesunięte lub użyte kilka razy – czeka na próbkę (24.12 przejrzane wszystkie dostępne pliki: plik właściciela nie ma osi czasu, robot_assembly/full_assembly mają przesunięte wystąpienia, ale komponenty to inne projekty spoza pliku – bez własnych kroków; taki plik otwiera się poprawnie jako dokładne bryły z pliku); wymiary do geometrii rzutowanej – czeka na próbkę (w żadnym z 9 plików ze szkicami nie ma pominiętego wymiaru); przegląd przebudowy 24.12: cylinder, cube20, cube30, cube20_fillet, battery_3s_18650_pack – bryły zgodne z plikiem co do objętości; lamp_cone – znana różnica (wyżej); battery.f3d – pierwszy krok wycina z bryły sprzed osi czasu (plik nie zapisuje, jak ją zrobiono), więc słusznie wchodzi jako dokładne bryły z pliku.
  - [x] Część 6 (26.12): reszta rodzajów kroków. **Główne znalezisko:** każda fazka i każde wyciągnięcie „przez wszystko” albo symetryczne odrzucało dotąd historię całego pliku – czytnik podaje je pod innymi nazwami, niż czekaliśmy; teraz wchodzą. Nowe: wyciągnięcie do ściany / płaszczyzny / punktu z odsunięciem, początek od ściany lub płaszczyzny, dwie strony z własnym końcem i pochyleniem, zbieżność przez wszystko; zaokrąglenie zmienne (początek/koniec), cięciwą, pełne, G2, krawędzie podane ścianą i na kilku bryłach; fazka z dwóch odległości i z kątem; obrót częścią wspólną; wyrównanie jako przesunięcie; ściana skorupy na zewnątrz (nowe w jądrze); otwór do płaszczyzny; podział bryłą, ścianami i kilkoma płaszczyznami; szyk kołowy symetryczny i z pominiętymi kopiami, szyk po ścieżce; przeciągnięcie i rura po krawędziach bryły; prostopadłościan, walec, kula, torus, sprężyna, rura, pochylenie, skala, usunięcie / odsunięcie / przesunięcie / zamiana ściany, kopia bryły, wytłoczenie na płaskiej ścianie. Gdzie plik czegoś nie mówi wprost, próbowane są kolejne możliwości, aż objętość i obrys zgodzą się z dokładną bryłą z pliku; inaczej wchodzi dokładna bryła. Testy: f3dMore.test 44/44 (objętości liczone ze wzorów), f3dSteps 53/53, przeglądarka f3d.real 8/8. Sprawdzone na opisie danych z czytnika, nie na prawdziwych plikach z tymi krokami (jest tu tylko jeden plik próbny).
  - [x] Część 7 (25.12, od 1.10.49): **zaokrąglenie zmienne z promieniami pośrednimi i asymetryczne** – wchodzą z pliku jako kroki, a karta Zaokrąglenia ma je dla każdego: Zmienny → „Dodaj promień pośredni” (miejsce w % krawędzi i promień), Rodzaj → „Asymetryczne” (osobna odległość na każdej ściance, Zamień strony). Asymetryczne: proste krawędzie między płaskimi ściankami i okrągłe krawędzie walców. Testy: `filletvar`, `f3dMore`, `tests/browser/filletkinds.real.mjs`.
  - [x] Część 8 (25.12): **sprężyna stożkowa, płaska spirala i przekrój trójkątny/kwadratowy, rura kwadratowa i trójkątna,
    pochylenie w obie strony od płaszczyzny (także z płaskim narzędziem podziału)** – wchodzą z pliku jako kroki i są dla
    każdego: Obrót → „Rozszerza się o”, Rura → „Przekrój” (i obrót przekroju), Pochylenie → „W obie strony od płaszczyzny”.
    Czego plik nie mówi (w którą stronę stożek, bok czy wysokość trójkąta), dobierane jest tak, by zgadzała się bryła.
    Testy: f3dMore 56/56, revflare 6/6, draftpipe 12/12 (objętości liczone ręcznie; bez prawdziwego pliku z tymi krokami).
  - [x] Część 9 (25.12): **zamiana ściany na krzywą, wytłoczenie na walcu lub stożku i przesunięte/obrócone na ścianie, szyk po
    ścieżce obracany razem z nią (także po zamkniętej i w obie strony), szyk ścian, lustro i skala zapisane jako przesunięcie,
    gwint modelowany w otworze, skorupa w obie strony**. Dla każdego w programie: Skorupa → „Ścianki” (wewnątrz / na zewnątrz /
    po obu stronach), Zastąp ścianę → można wskazać ścianę krzywą. Przy okazji: gwintowane otwory z nowszych plików wchodziły jako
    gładkie (czytnik podaje gwint pod inną nazwą, niż czekaliśmy) – teraz jako otwory z gwintem. Testy: f3dMore 72/72,
    f3dSteps 53/53, przeglądarka shellreplace 3/3, coilpipedraft 4/4. Dane kroków opisane ręcznie, bez prawdziwych plików.
  - [ ] Dalej wchodzą jako dokładne bryły, bez kroku: pochylenie z krzywą linią podziału; wytłoczenie i wyciągnięcie tekstu
    (plik używa swojej czcionki – kształt liter nie byłby ten sam); skala w jedną stronę zapisana jako przesunięcie; gwint
    stożkowy; kroki siatek i blachy; komponent użyty kilka razy (czeka na plik z takim krokiem).
- [x] **P3** .f3d – etap 3: oś czasu jako nasze cechy, bryła z pliku jako zapas tam, gdzie krok się nie da odtworzyć (części 1–4 zrobione 22.12; dalsze drobniejsze kroki – część 5 wyżej).
- [ ] **P4** Własny dodatek do Fusiona (dla mających Fusiona): masowy eksport biblioteki z chmury i osi czasu do naszego formatu.
- [x] **P5** Wiele stołów drukarki zapisanych w projekcie, pakowanie 0/45/90°, kolory → sloty filamentu w 3MF (etap 1, 22.12 – opis w „Wdrożone” niżej).
- [x] **P6** „Wyślij do slicera” (Android: udostępnij plik 3MF do aplikacji slicera; komputer: pobranie z otwarciem) (etap 1, 22.12 – opis w „Wdrożone” niżej).
- [x] **P7** Symulacja fizyczna „na próbę”: ciała sztywne, zderzenia, tarcie, odbicia (etap 22, 23.12); silnik, siły i sprężyny (etap 23). 24.12: **Potrząśnij stołem** (wzdłuż X, Y albo góra–dół, jak daleko / jak często / jak długo – liczone dokładnie w układzie stołu; próg poślizgu A·ω² = μ·g i podskoku A·ω² = g zgodne z fizyką), **guma/TPU** (części z materiału elastycznego – TPU, guma, silikon – odbijają się i trzymają mocniej: odbicie 0,75, tarcie 1; między dwiema częściami tarcie √(μa·μb)), **dźwięk uderzeń** (przełącznik, domyślnie wyłączony; stuk tym głośniejszy, im mocniejsze uderzenie, tworzony w programie, bez plików). Testy: rigidshake.test 10/10, rigid22.real 6/6 (nowy krok 6), rigid22 18/18, rest23rigid 15/15. Naprężenia na czerwono są w osobnej Wytrzymałości (MES), nie w symulacji ruchu.
- [x] **P8** Zaokrąglenie/fazka wierzchołka (narożnika) z uchwytami odsunięcia. Zrobione 22.12 (etap 2, Narożnik).
- [x] **P9** Okno porównania drugiego pliku obok modelu, z pomiarem (etap 11, 22.12: Plik › Porównaj z plikiem…).
- [ ] **P10** Obliczenia ciężkie na komputerze w sieci LAN (telefon/tablet rysuje, komputer liczy).
- [x] **P11** Eksport URDF; eksport FBX/VRML (etap 11, 22.12: URDF i VRML; FBX w „Z etapu 11”).
- [x] **P12** Render ze śledzeniem promieni – zrobione 23.12 (Render › Śledzenie promieni, L124).
- [ ] **P13** Serwer MCP / agent AI z własnym kluczem użytkownika (wysyła dane tylko po włączeniu przez użytkownika).
- [x] **P14** Wtyczki (polecenia, importery) zamknięte w WASM. Etap 12 (22.12): polecenia jako skrypty w piaskownicy w paczkach (Więcej › Dodatki); etap 18 (23.12): importery jako moduły WebAssembly (bez żadnych importów, w osobnym wątku, z limitem czasu) – przykład w examples/addons/tri-importer. Zostaje: podpis paczki.

## Propozycje 2026-12-18 z testów opcji narzędzi (partie 4–5 drugiej kolejki) - do decyzji właściciela
**Rozstrzygnięte 21.12** – decyzje i stan w sekcji „Decyzje właściciela 2026-12-21” na górze pliku (wszystkie „TAK” zrobione; „NIE” zostawione). Ponownie sprawdzone 23.12.

- [x] (zrobione, commit 0cdf3b67 – zaczepy wygięte w zwój; sprawdzone 23.12, tests/springgen.test.ts 20/20 z kontrolą poprawności) **Sprężyna naciągowa daje wadliwą bryłę** (poz. 244): kontrola silnika: niepoprawna, 2 otwarte krawędzie (sprawdzone też wprost w silniku: Ø 12, drut 1,5, 6 i 10 zwojów). Ściskana i skrętna są poprawne. Zaczepy są przeciągane innym sposobem (`sweepRound` w `src/kernel/engine.ts`, z zaokrąglaniem narożników ścieżki) – prawdopodobnie końce drutu nie są zamknięte. Test `tests/springgen.test.ts` sprawdza tylko wymiary – warto dopisać sprawdzenie poprawności.
- [x] (zrobione, commit 12362d7d; sprawdzone 23.12, tests/generators.test.ts 21/21) **Radełkowanie krzyżowe Ø 30 przy skoku 1,2 mm wywraca silnik geometrii** (poz. 252): BindingError wewnątrz jądra („Expected null or instance of Geom2d_Curve, got an instance of gp_Pnt”), silnik trzeba uruchomić od nowa, a komunikat mówi „zmień wartości (za duże albo za małe?)”, choć wartości są zwykłe. Ø 20, 25, 40 i skok 1,5 przy Ø 30 działają. Odtworzone poza przeglądarką, tak samo na oryginalnym jądrze z npm – to nie skutek własnego builda jądra.
- [x] (zrobione 21.12/23.12 – podsumowanie w małym oknie z boku; sprawdzone 23.12, airflow23.real krok 5) **Podsumowania Frezowania 2.5D i Lasera / rozkroju są niewidoczne** (poz. 258–261): liczba kieszeni i przejść, długość cięcia, czas, ile części na ilu arkuszach – narzędzia wpisują je w tekst podpowiedzi, który program domyślnie ukrywa (podpowiedzi pokazuje teraz przewodnik wideo). Na ekranie widać tylko podgląd ścieżek i pola. Propozycja: pokazywać to podsumowanie na stałe (jak wynik w Siatka na bryłę) albo w oknie podglądu.
- **Ramka › Profil: „Kąt”** (poz. 223): angielskie „Angle” (kątownik) tłumaczy się jak kąt; potrzebna osobna nazwa po angielsku dla profilu (np. „Angle (L)”), żeby po polsku było „Kątownik”.

## Propozycje 2026-12-18 z testów opcji (partia 6), szkicu (partie 7–9) i trybu 2D (partie 10–12) - do decyzji właściciela
**Rozstrzygnięte 21.12** – decyzje i stan w sekcji „Decyzje właściciela 2026-12-21” na górze pliku (wszystkie „TAK” zrobione; „NIE” zostawione). Ponownie sprawdzone 23.12.

- **Kierunek kształtu po wpisaniu wymiarów na karcie dolnego paska** (poz. 341): prostokąt z przekątnej, okrąg z 2 punktów, oś elipsy idą w stronę ostatniego położenia kursora na widoku – a w drodze do karty kursor przechodzi pod punkt początkowy, więc kształt odwraca się w dół, w stronę karty. Z klawiatury (liczba, Tab, liczba, Enter przy kursorze) jest dobrze. Propozycja: przy przejściu na kartę zachować kierunek sprzed zjazdu kursora (albo dać na karcie wybór kierunku).
- **Okno Tekstu zasłania dolny pasek** (poz. 366): po „Wzdłuż krzywej…” okno rośnie o trzy wiersze i zachodzi na dolny pasek, zakrywając jego słowa (Odstęp od krzywej, Przesunięcie wzdłuż). Można je wpisać w oknie, ale pasek jest wtedy nieczytelny. Propozycja: okno nie schodzi niżej niż górna krawędź paska.
- **Punkty z listy: pole „Jako”** (poz. 371): zwykłe pole tekstowe z angielskim „curve” na start; przyjmuje curve / lines / points (oraz „linie”, „punkty”, a wszystko inne jako krzywą). Propozycja: wybór z listy (Krzywa, Linie, Punkty).
- **Przesuń/obróć w szkicu: „Z punktu”, potem „Do punktu”** (poz. 406): gdy okno Przesuń / kopiuj jest w trybie „Swobodnie”, punkt stuknięty po „Z punktu” staje się tylko punktem chwytu i narzędzie nie przechodzi samo do „Do punktu” (trzeba stuknąć to słowo). Na dolnym pasku oba pola stoją obok siebie jak kolejne kroki. Propozycja: po „Z punktu” od razu czekać na „Do punktu” (jak w trybie „Z punktu do punktu”).
- **2D: lista historii poleceń zasłania przyciski pytania** (poz. 535): po wpisaniu polecenia w linii poleceń otwiera się nad nią lista tego, co wpisano, i zakrywa lewą część paska pytania – przyciski opcji (np. „Nazwa N” przy Przenieś na warstwę) są pod nią niewidoczne i nie do kliknięcia; zostaje klawisz opcji. Propozycja: lista nad paskiem pytania albo zamykana, gdy polecenie zada pytanie.
- **2D › Linia i Polilinia: „Zamknij” zaraz po trzecim kliknięciu** (poz. 484): trzeci kliknięty punkt jest jeszcze „próbny”, więc odcinki liczą się dwa dopiero po następnym kliknięciu albo Enterze – a Enter kończy linię. Zamknięcie trójkąta wymaga kliknięcia w pierwszy punkt. Propozycja: liczyć punkt próbny przy pokazywaniu „Zamknij” (wybór go zatwierdza i zamyka).
- **Szkic › „Grzebień krzywizny” nie świeci, gdy jest włączony** (poz. 445): przycisk na końcu dolnego paska wygląda tak samo przy włączonym i wyłączonym grzebieniu – stan widać tylko po samym grzebieniu (przy kilku krzywych łatwo go przeoczyć). Propozycja: podświetlenie jak przy innych przełącznikach.
- **Swobodna forma › Połącz: „Rozmiar 100%”** (poz. 325): słowo pokazuje procent, a pole wpisu przyjmuje ułamek (0,5 = połowa); wpisane „50” nic nie zmienia. Propozycja: pole suwaka z procentami pokazuje i przyjmuje procenty (dotyczy też innych suwaków z „%”).

## Propozycje 2026-12-17 z testów S Pen (partia 2 drugiej kolejki) - do decyzji właściciela
**Rozstrzygnięte 21.12** – decyzje i stan w sekcji „Decyzje właściciela 2026-12-21” na górze pliku (wszystkie „TAK” zrobione; „NIE” zostawione). Ponownie sprawdzone 23.12.

- **Przycisk boczny, gdy dłoń leży już na ekranie** (`ANALIZA-SPEN.md`, ryzyko 1): aplikacja Android sprawdza przycisk tylko przy pierwszym dotyku (`ACTION_DOWN`, wskaźnik 0). Gdy najpierw leży dłoń, dotknięcie rysikiem z przyciskiem trafia na stronę jak zwykłe dotknięcie. Poprawka w `MainActivity.java` (sprawdzać też `ACTION_POINTER_DOWN`); wymaga nowego APK. Najpierw warto sprawdzić na telefonie.

## Propozycje 2026-12-17 z testów dotyku i telefonu (partia 1 drugiej kolejki) - do decyzji właściciela
**Rozstrzygnięte 21.12** – decyzje i stan w sekcji „Decyzje właściciela 2026-12-21” na górze pliku (wszystkie „TAK” zrobione; „NIE” zostawione). Ponownie sprawdzone 23.12.

- **Górny pasek na wąskich ekranach** (poz. 2 i 48) - *zależy od szerokości ekranu*. Na telefonie właściciela (strona ma tam ok. 550 px szerokości) mieści się cały - zrzut z 17.12. Sprawdzone z czcionką Roboto (jak na Androidzie): pasek mieści się od ok. 540 px szerokości strony; przy 360–520 px „Więcej” (a poniżej 412 px także „Historia”) jest poza ekranem, a wtedy menu Więcej (Ustawienia aplikacji, O aplikacji, Aktualizacja) jest nieosiągalne. Dotyczy telefonów, które pokazują stronę na 360–430 px (wiele telefonów przy domyślnym powiększeniu ekranu, iPhone 390–430 px), i tabletu pionowo 800 px (o 1 px). Do decyzji, czy w ogóle robić; jeśli tak: na wąskim ekranie same ikony zamiast napisów (polecane) albo chowanie nadmiaru do „Więcej”.
- ~~**Rozmiar interfejsu 110% na tablecie 1280 px**~~ (poz. 42) – zrobione 26.12 (decyzja: skracać teksty, bez samych ikon): strona przy większym rozmiarze ma szerokość ekranu podzieloną przez rozmiar (była tylko powiększana i jej prawy brzeg wypadał poza ekran); gdy brak miejsca, najpierw zwęża się nazwa projektu, potem napisy przycisków dostają „…”.
- **Pełne testy przed 1.10.48.0** (26.12): 528 testów jednostkowych; po powtórkach nie mieszczą się w limicie czasu tylko `mouse`, `mutate` (jeden krok 32–39 s), `enclosure` (10,7 s przy progu 10) i `shellwalls` (60 s) – `enclosure` i `shellwalls` tak samo na kodzie 1.10.47.0. Błędnych wyników brak.
- **Testy czasowe na tej maszynie** (26.12): `mouse.test` – skorupa myszy 51–60 s przy progu 30 s; tak samo na wersji z 21.11, więc to wolniejsza maszyna, nie zmiana w aplikacji. W długich przebiegach w przeglądarce (drawing-14 poz. 581, options-04 poz. 201) pojedyncze pozycje stają po ~40 min jednej sesji, a uruchomione osobno przechodzą od razu. Sprawdzone 25.12: aplikacja nie zwalnia (setki powtórzeń: krok modelu 174 → 172 ms, szkic, menu, obracanie widoku – czasy stałe, bez przyrostu elementów); znaleziony i usunięty wyciek pamięci – każde zamknięte Rysunki zostawiały 38 nasłuchów i 149 elementów, a każde wyjście z trybu 2D 245 i 655 (leftover.real). Drugą przyczyną są same testy: uchwyty Playwrighta (`waitForSelector`) trzymają elementy strony.
- **Podpisy dolnego paska na telefonie pionowo** (poz. 3): z Roboto całe od 412 px szerokości strony (u właściciela w porządku); ucięte przy 360–390 px (Przekształć, Konstrukcja, Modyfikuj, Połącz, Utwórz). Do decyzji jak wyżej.
- **Drobne napisy**: szybki przycisk „Wyciągnij” ma ucięty podpis; na liście Utwórz „Przeciągnięcie” łamie się w środku słowa („Przeciągnięci e”); podpowiedź po wyjściu ze szkicu każe dotknąć kształtu, choć jest już zaznaczony.
- **Okna z prawego paska (Cieniowanie, koło zębate)** zamykają się tylko ich własnym przyciskiem, nie dotknięciem obok (tak zrobione celowo). Na telefonie okno koła zębatego zasłania prawie cały rysunek - warto rozważyć zamykanie dotknięciem obok na telefonie.

## Propozycje (nie robione - do decyzji właściciela)
- **DWG na Androidzie**: skojarzenie plików `.dwg` z aplikacją wymaga zmiany w `android/` (manifest) i przebudowy APK - nie robione. W aplikacji plik DWG można otworzyć przez Plik → Importuj plik.
- **DWG: multiodnośniki, multilinie, tolerancje geometryczne, obrazy rastrowe** nie są wczytywane (są liczone w komunikacie). Multiodnośnik dałoby się zamienić na nasz odnośnik z tekstem.
- **DWG: arkusze (obszar papieru)** nie są wczytywane - tylko obszar modelu.
- **„Otwórz plik…” w przeglądarkach z własnym oknem wyboru pliku** (Chrome, Edge) nie dało się sprawdzić testem realnym (okno systemowe); ta sama droga jest sprawdzona przez Plik → Importuj plik.
- [x] (23.12: zostaje, z opcją Ustawienia › Ekran › „Klawiatura numeryczna także przy myszy”; wishes23.real krok 2) **Klawiatura numeryczna na ekranie przy myszy**: przy każdym polu rozmiaru (także na PC) otwiera się klawiatura numeryczna i potrafi zasłonić rysunek albo paletę. Propozycja: na komputerze z myszą domyślnie wyłączona (Ustawienia → Ekran → „Klawiatura numeryczna na ekranie").
- (Właściciel 23.12: na razie zostaje tak jak jest.) **Narzędzia rysunkowe zostają włączone po narysowaniu** (jak w szkicu 3D): żeby coś zaznaczyć, trzeba najpierw nacisnąć Esc - kliknięcie obiektu zaczyna nowy kształt. To może wyglądać jak „nie da się zaznaczyć". Propozycja: po zakończeniu kształtu klawiszem Enter/prawym przyciskiem odkładać narzędzie, albo pozwolić zaznaczać ramką, gdy narzędzie czeka na pierwszy punkt.
- [x] (25.12: ten sam przebieg co Odsunięcie – linie, Enter, odległość w polu przy wskaźniku; draft2dcmd, tools-06 poz. 294 zmienione celowo) **Odsuń na obie strony** (osobne narzędzie pod ▾) pyta jeszcze po staremu o odległość - ujednolicić z nowym Odsunięciem.
- [x] (25.12: obrazki mają 74 narzędzia, w widoku z góry; bez obrazka zostają warstwy, pomiary jednym kliknięciem, pliki i ustawienia; `src/draft2d/demos.ts`, tooldemo.test) **Przewodnik wideo w 2D**: sceny mają teraz Przytnij, Przedłuż i Odsunięcie; pozostałe narzędzia 2D mają tylko podpowiedź tekstową.
- [x] (25.12: liczniki wracają razem z krzywymi przy Cofnij i Ponów; 3d.real krok 36.sketch.undo) **Okienko Przesuń w szkicu po Cofnij**: liczniki przesunięcia liczą od nowa (od zera), bo nie wiadomo, ile z dotychczasowej drogi cofnięto.
- [x] (25.12: ✎ albo przytrzymanie narzędzia – edycja jak w 3D, zapamiętana na urządzeniu; 2d-wheel.real) **Koło skrótów w trybie 2D** (S) pokazuje ulubione albo stały zestaw - nie ma edycji na kole jak w 3D i w szkicu.
- [x] (25.12, także w zapisanym pliku SVG i DXF: wszystkie podpisy arkusza po polsku, `sheetpl.test`; wcześniej plik miał je po angielsku) **Podpisy arkusza w plikach**.
- [x] (25.12: tabelka i okno rysunku, wydruk, właściwości i wstawianie bloku – „Skala"; reszta była poprawiona wcześniej) **Etykiety po polsku**: „Scale" i „Pattern" tłumaczą się jako „Skaluj" i „Szyk" wszędzie, gdzie są rzeczownikiem; poprawione tylko przy kreskowaniu - warto przejrzeć pozostałe miejsca.
- **Testy realne 3D w drugiej przeglądarce**: testy 2D przechodzą w Chromium i w Firefoksie (`SG_BROWSER=firefox`); test 3D czyta kolory z obrazu i jest dostrojony tylko do Chromium. Nie sprawdzano Safari ani ekranów dotykowych. Zwykły Firefox: `SG_FIREFOX=<ścieżka> node tests/browser/X.real.mjs` – 13 testów 3D i plików przechodzi; testy rysowania 2D do 0,01 mm nie mają tam sensu (sterownik podaje tylko całe piksele).
- **Testy automatyczne zgłaszające błąd na tym komputerze - żaden nie pochodzi z tych zmian** (pełny zestaw 14.12: 377 z 381 skryptów przechodzi; silnik geometrii nie był ruszany):
  - `ribbontabs` („the ribbon is flush with the top and both sides") - test szuka w `style.css` tekstu z końcem linii `\n`; kopia robocza w Windows ma `\r\n` (git `autocrlf`). Z końcami linii jak w repozytorium przechodzi (216/0), na kodzie sprzed zmian zachowuje się tak samo. Propozycja: czytać plik z `.replace(/\r\n/g, "\n")`.
  - `mouse` („the shell in under 30 s") - próg szybkości, jak uprzedza ZADANIE-DLA-AGENTA.md (tu 51 s).
  - `mutate` (jedno „SLOW": zmiana w kroku 71 zaworu liczy się 36 s) - identycznie na kodzie sprzed zmian (35 s).
  - `simmechanism` („120 teeth on the driven gear") - próg 30 s: 31,8 s przy czterech testach naraz, 29,9 s na kodzie sprzed zmian puszczonym osobno.

> 14.12: punkty 23, 26, 27, 28 przekazane agentowi – ZADANIE-DLA-AGENTA-2.md; potem testy wszystkich narzędzi partiami po 50 – ZADANIE-TESTY-NARZEDZI.md (postęp w TESTY-NARZEDZI.md).

## Bez nazw innych programów w ustawieniach myszy (właściciel 24.12: „Tak”)
- [x] Ustawienia › Sterowanie › Mysz: układy przycisków nazwane „Układ 1…7” z opisem, co robią przyciski (np. „Układ 2:
      Shift + środkowy obraca, środkowy przesuwa”), nagłówek „Przyciski myszy”; pomoc „Poruszanie się” bez listy
      programów. Działanie układów bez zmian (zapisane ustawienie to dalej ten sam identyfikator). Testy:
      mousepresets 13/13, settings-03 poz. 110–117 8/8 (zmienione celowo: szukały nazw programów).

## Testy w przeglądarce po poprawkach 21.12 (22.12.2026)
- Wyniki: settings-03b 18/18; 2d-10 41/41; 2d-12 21/21; sketch-08 47/47; settings-03 47/51; sketch-07 49/52; sketch-09 13/21.
- Ponownie 24.12 (całe pliki): settings-03 51/51, sketch-09 21/21, sketch-07 52/53 – brakujący krok (poz. 361, komunikat
  o zakresie pół po angielsku) poprawiony i sprawdzony osobno, 3d.real 19/19.
- Naprawione od razu: nagłówek listy w szkicu po angielsku („DRAW › LINE”, poz. 427–437) oraz opis lotu ze skrótem w ustawieniach myszy (poz. 110, 121). Po poprawce przechodzą.
- Testy do dostosowania do zatwierdzonych zmian z 21.12 (to nie są błędy aplikacji) – dostosowane 24.12:
  - poz. 101: na tablecie „+” jest odrzucany z komunikatem (pasek górny by się nie zmieścił) – test sprawdza teraz
    100% i komunikat oraz to, że cały pasek jest na ekranie. Przechodzi.
  - poz. 371, 372: „Jako” to rząd przycisków (Krzywa/Linie/Punkty) – test naciska przycisk. Przechodzą.
- poz. 119 (Powiększenie na skok kółka) – przyczyna znaleziona 24.12: suwak leży niżej niż dolna krawędź okna
  ustawień (lista się przewija), a test klikał w to miejsce – trafiał w tło za oknem, co zamyka ustawienia. Błąd
  testu: teraz najpierw przewija listę kółkiem myszy. Przechodzi (jeden skok ×0,97 przy 10, ×0,75 przy 95, zostaje).
- Środowisko testu, nie aplikacja: poz. 367 szuka czcionki pod ścieżką z Windows (C:/Windows/Fonts/arial.ttf). – poprawione 24.12: test bierze czcionkę, która jest na danym komputerze (Windows, Linux albo Mac). Przechodzi.

## Wdrożone z listy porównania (do listy zmian następnego wydania)
- L115 Pojemnik w siatce i Podstawa siatki (Utwórz, rząd Produkcja): system przechowywania w siatce 42 mm – pojemnik (pola w obie strony, wysokość w jednostkach po 7 mm, ścianka, dno, przegródki, krawędź do piętrowania, magnesy pod stopkami) i podstawa z gniazdami (otwarta albo z dnem i magnesami). Testy: tests/gridbin.test.ts (13/13), tests/browser/gridbin.real.mjs (3/3).
- L107 Wzorzec pasowań (Utwórz, rząd Produkcja): kołek i listwa z otworami coraz luźniejszymi od nacięcia (okrągłe albo kwadratowe); najciaśniejszy otwór, w który kołek wchodzi swobodnie, to luz drukarki. Testy: gridbin.test.ts, gridbin.real.mjs nr 3.
- L113 Łożysko do druku (Utwórz, rząd Mechanika): łożysko kulkowe drukowane od razu złożone – dwa pierścienie z rowkami i kulki z luzem; liczba kulek sama albo wpisana. Testy: tests/bearingSpline.test.ts (7/7), tests/browser/bearing.real.mjs (2/2).
- L114 Wałek wielowypustowy (Utwórz, rząd Mechanika): wypusty o bokach prostych, lekka seria ISO 14 albo własne wymiary, piasta obok z luzem. Testy: bearingSpline.test.ts, bearing.real.mjs nr 2.
- L112 Przekładnia cykloidalna, Koło latarniowe, Koło koronowe (Utwórz, rząd Mechanika): tarcza cykloidalna z luzem, otworem na mimośród i otworami wyjściowymi oraz obudowa z wieńcem sworzni; zębnik ze sworzni i koło o zębach wyciętych tam, gdzie przechodzą sworznie; kołki na tarczy i zębnik latarniowy w poprzek. Części nie nachodzą na siebie (sprawdzone w testach); za wysokie kołki – komunikat. Testy: tests/cycloLantern.test.ts (11/11), tests/browser/gears3c.real.mjs (3/3).
- L40 / P8 Narożnik (Modyfikuj › Narożnik, też z menu wierzchołka): róg, w którym spotykają się trzy proste krawędzie, zaokrąglony kulą albo ścięty; strzałka wzdłuż każdej krawędzi do przeciągnięcia, przy fazce osobna odległość na każdej krawędzi. Testy: tests/corner.test.ts (13/13), tests/browser/corner.real.mjs (3/3).
- L43 Bryła otaczająca (Utwórz › Bryła otaczająca): prostopadłościan albo walec (oś X/Y/Z) wokół wskazanych brył, z zapasem, jako osobna bryła. Testy: corner.test.ts, corner.real.mjs nr 3.
- L53 Kieszeń na wkładkę (Utwórz › Kieszeń na wkładkę, w rzędzie Obudowa): magnes (5×2 do 20×3), nakrętka sześciokątna (M2–M10) albo kwadratowa (M3–M8) albo własny rozmiar; luz, głębokość, obrót, wsuw z boku i otwór na śrubę; stawiana i przesuwana jak otwór. Testy: tests/pocket.test.ts (8/8), tests/browser/pocket.real.mjs (3/3).
- L55 Wypełnij wnękę (Modyfikuj › Wypełnij wnękę): kliknięta ściana kieszeni albo otworu – wnęka wypełniona do ściany, w której się otwiera. Testy: pocket.test.ts, pocket.real.mjs nr 3.
- L42 Wypełnienie przestrzeni (Utwórz › Wypełnienie przestrzeni): przestrzeń zamknięta ze wszystkich stron przez wskazane bryły (ścianki, dno, pokrywa) jako osobna bryła; gdy przestrzeń jest otwarta – komunikat. Testy: tests/boundaryRibs.test.ts (6/6), tests/browser/boundary.real.mjs (2/2).
- L45 Żebra siatką (Utwórz › Żebra siatką, w rzędzie Obudowa): żebra w obie strony albo w jedną na płaskiej ścianie (dno pudełka), odstęp, grubość, wysokość, obrót; docięte do ściany. Testy: boundaryRibs.test.ts, boundary.real.mjs nr 1.
- L35 Kod QR w szkicu (Rysuj › Kod QR): tekst lub link (także z polskimi literami) jako zamknięte obrysy do wyciągnięcia lub wycięcia; rozmiar, środek, korekcja błędów. Testy: tests/qrsketch.test.ts (10/10), tests/browser/compare-01.real.mjs L35, L36.
- L26 Profil skrzydła (Rysuj › Profil skrzydła): przekrój według czterocyfrowego kodu (0012, 2412…), cięciwa, kąt, krawędź natarcia; jedna zamknięta krzywa do wyciągnięcia. Testy: tests/airfoil.test.ts (8/8), compare-01 L26.
- L120 Kopiuj wygląd / Wklej wygląd (menu bryły › Więcej): kolor, przezroczystość, materiał i wygląd w renderze z jednej bryły na zaznaczone. Testy: tests/lookcopy.test.ts (5/5), compare-01 L120.
- L122 Podziałka (Ustawienia › Wygląd › Podziałka, domyślnie wyłączona): pasek okrągłej długości (1, 2, 5 × 10ⁿ w jednostce projektu) w prawym dolnym rogu widoku, zmienia się przy zbliżaniu. Testy: tests/scalebar.test.ts (8/8), compare-01 L122.
- L21 Prostokąt › Od środka boku: pierwsze kliknięcie to środek boku, drugie narożnik boku naprzeciwko; szerokość i wysokość można wpisać. Uwaga: prostokąt ma teraz 4 sposoby, więc na pasku narzędzia są pod jednym przyciskiem z listą (tak aplikacja pokazuje więcej niż 3 sposoby). Test: sketch-07 nr 2021; pomocnik testów menu() otwiera tę listę jak człowiek.
- L46 Psia kość (Szkic › Modyfikuj › Zaokrąglenie › Psia kość (pod frez)): w narożniku wewnętrznym okrągłe podcięcie o promieniu frezu, przechodzące przez dawny narożnik – kwadratowa część wchodzi do frezowanej kieszeni. Promień frezu zapamiętany. Testy: tests/dogbone.test.ts (8/8), sketch-08 nr 2046.
- L47 Wpust i występ (Utwórz › Połączenie na wczepy / jaskółczy ogon › Rodzaj: Wpust i występ): płyta z występami (liczba, szerokość) przez drugą płytę – ta dostaje zamknięte szczeliny, z luzem. Testy: tests/tabslot.test.ts (8/8, objętości z jądra), compare-01 L47.
- L67 Płaszczyzna styczna (Konstrukcja › Płaszczyzna › Styczna): dotyka wałka, otworu lub kuli w klikniętym miejscu; punkt i kierunek liczone dokładnie z powierzchni, nie z siatki trójkątów. Testy: tests/tangentplane.test.ts (7/7), compare-01 L67.
- L89 Identyczne bryły (Więcej › Sprawdź › Identyczne bryły): grupy brył o tej samej objętości, polu i momentach bezwładności – ta sama część, jakkolwiek ustawiona czy obrócona; kliknięcie grupy ją zaznacza. Testy: tests/samebodies.test.ts (3/3), compare-01 L89.
- L41 Zaokrąglenie ↔ Fazowanie w trakcie (pierwsza pozycja karty: KRAWĘDŹ Zaokrąglenie/Fazowanie): zmiana rodzaju bez utraty zaznaczonych krawędzi (wcześniej tylko przeciągnięciem przez krawędź). Test: tools-02 nr 2041.
- L44 Kopuła (Modyfikuj › Kopuła): płaska ściana dowolnego kształtu podniesiona w kopułę o zadanej wysokości (boki jak ćwiartka elipsy, na okrągłej ścianie o wysokości = promień dokładnie pół kuli); ujemna wysokość wciska wgłębienie. Testy: tests/dome.test.ts (5/5), compare-01 L44.
- L12 / P6 Wyślij do slicera (Plik › Wyślij do slicera; Więcej › Drukuj / Udostępnij; narzędzie na pasek): zaznaczone bryły (albo wszystkie widoczne) jako STEP (domyślnie – dokładny model) albo 3MF; STL nie jest oferowany (decyzja właściciela 22.12: „nie chcę i nie akceptuję STL, chcę STP, ewentualnie 3MF”; zapamiętany wybór STL zamienia się na STEP). Stół drukarki idzie zawsze jako 3MF (bryły rozłożone, sloty, znaczniki podpór). W aplikacji na Androida plik idzie do listy aplikacji (także tych, które tylko otwierają pliki), a wybrana jest zapamiętana – następny plik idzie prosto do niej; w przeglądarce arkusz udostępniania, a gdzie go nie ma – pobranie z komunikatem, żeby otworzyć plik w slicerze. Ustawienia (koło zębate › Jednostki i siatka, część Drukarka 3D): plik STEP/3MF, „pytaj o aplikację za każdym razem”, zapomnij aplikację. APK przebudowany (0.10.20.0: własny dostawca plików tylko do odczytu, zapamiętanie wybranej aplikacji). Testy: tests/slicer.test.ts (8/8), tests/browser/slicer.real.mjs (4/4; Android z podstawionym mostkiem).
- L102 / L13 / P5 Stoły drukarki (Utwórz › Stoły drukarki; Więcej › Drukuj / Udostępnij › Stoły drukarki): kilka stołów zapisanych w projekcie (rozmiar, odstęp, obracanie: nie / 0°-90° / 0°-45°-90°); bryły kładzione na stół i rozkładane bez nakładania – to, co się nie mieści, trafia na następny stół (nowy, gdy trzeba), za duże są wymienione; podgląd stołu w rogu. Stół zapisany jako 3MF albo wysłany do slicera – bryły tam, gdzie je rozłożono, na Z 0. Każdy kolor ma slot filamentu (ustawiany ręcznie albo kolejno), zapisany w 3MF w dwóch plikach ustawień, które czytają slicery (także przy zwykłym eksporcie 3MF, gdy kolorów jest kilka). Testy: tests/printBeds.test.ts, tests/browser/printbeds.real.mjs (4/4).
- L105 Ściana na stół (Utwórz › Ściana na stół): stuknięta płaska ściana kładzie się na stole – bryła obrócona i postawiona na Z 0 (krok Przesuń, cofany). Testy: tests/printBeds.test.ts (obrót), tests/browser/printfaces.real.mjs krok 1.
- L104 Znaczniki podpór (Utwórz › Znaczniki podpór): stukane ściany „podpory tu” (zielone) albo „bez podpór” (czerwone), zapisane w projekcie; w 3MF trójkąty tych ścian są pomalowane tak, jak malują je slicery (zamiast modyfikatorów – malowanie jest dokładniejsze i slicery je czytają). Bryła z teksturą lub wypełnieniem ma inne trójkąty – jej znaczniki nie są wtedy zapisywane. Testy: tests/printBeds.test.ts, tests/browser/printfaces.real.mjs krok 2.
- Etap 4 – analiza (Więcej › Sprawdź; okno nad modelem, wynik rysowany na modelu, znika po zamknięciu):
  L94 Najmniejszy promień (wklęsły i wypukły każdej bryły; wpisany promień frezu – ściany ciaśniejsze na czerwono, mieszczące się na zielono; stuknięcie zaznacza czerwone ściany),
  L97 Ciągłość krawędzi (krawędzie: czerwone załamanie G0, żółte styczne G1, zielone gładkie G2; liczby, zaznaczanie),
  L99 Stosy otworów (otwory w jednej osi przez kilka brył, średnice i długości; różne średnice na czerwono, oś narysowana),
  L96 Sprawdzenie symetrii (bryła z odbiciem w płaszczyźnie przez środek ⊥ X/Y/Z: procent, objętości różnic na czerwono i niebiesko),
  L100 Sprawdź geometrię (kontrola jądra, błędne ściany/krawędzie, szczeliny, krawędzie z >2 ścianami, kilka brył w jednej, krótkie krawędzie, luźna tolerancja, wywinięcie; przycisk Napraw bryłę),
  L93 Krzywe izoparametryczne (linie u/v na ścianach, liczba, też płaskie),
  L98 Przegląd parametru (zmienna od–do, do 12 wartości: objętość, masa, wymiary; „Użyj” ustawia wartość; projekt się nie zmienia),
  oraz w Wyświetlanie › Analiza: L92 Linie odbicia (lampy studia odbite w powierzchni) i L95 Dostępność frezu (z ±X/±Y/±Z albo z dowolnej z sześciu stron: zielone dostępne, czerwone zasłonięte lub odwrócone).
  Testy: tests/inspect.test.ts (21/21), tests/reach.test.ts (7/7), tests/browser/analysis4.real.mjs (8/8; projekt testowy tests/fixtures/analysis4.super z make-analysis4.ts).
- Etap 17 – produkcja i generatory 2: L106 Kontrola druku (Produkcja › Kontrola druku: nawisy, mosty, cienkie ścianki, styk ze stołem, kolory na bryle),
  L109 Toczenie z gwintem (G32), rowkiem i wytaczaniem, L103 kolory ścian jako malowanie w 3MF, L78 Zagnij ponownie (z Rozwinięcia i ze szkicu),
  L118 zaślepki / blachy montażowe ramy i Szablon cięcia rury (DXF), L117 szuflady w szafce i Rama z bali, L116 Profil rowkowy i Siłownik pneumatyczny.
  Testy: tests/production17.test.ts (85/85), tests/browser/production17.real.mjs (10/10).
- Etap 18 – praca i duże: L126 Zależności kroku (Historia › prawy klik › Zależności: czego używa, co go używa, co dalej na nim stoi),
  L129 Więcej › Kursy (5 krótkich lekcji, karta przechodzi dalej sama), L124 Render › Śledzenie promieni (odbicia, szkło,
  miękkie cienie; w wątkach roboczych), P14 importery w paczkach dodatków jako moduły WebAssembly (Wstaw › Plik czyta nimi
  nowe rodzaje plików). Testy: tests/work18.test.ts (44/44), tests/browser/work18.real.mjs (4/4).
- 25.12 – eksport XT: Plik › Eksportuj › XT (.x_t) i XT (binarny) (.x_b): bryły dokładne w kolorach; przy okazji
  czytnik XT/.f3d/.sldprt/.ipt/.3dm: bryła z wnęką jedna (nie dwie), cała kula/torus bez krawędzi z objętością.
  Testy: tests/xtwrite.test.ts (56/56), tests/browser/xt-export.real.mjs (5/5).

## Znalezione przy testach etapu 4 (22.12) – do sprawdzenia, nie związane z analizą
- [x] tests/browser/tools-03.real.mjs nr 148 (Szkic › Łuk › Krzywa stożkowa) – sprawdzone 23.12: to test był nieaktualny (sposób łuku nazywa się teraz „Krzywa stożkowa”, zmiana z partii 6–7 testów 2); test poprawiony, przechodzi.
- tests/browser/more-13.real.mjs nr 544 i 552: pobrania mają w teście nazwę „download” – znane zachowanie przeglądarki testowej na 127.0.0.1, nie błąd aplikacji.

## Zgłoszone 2026-12-22: wysyłka z telefonu do slicera na laptopie przez Wi-Fi – ZATWIERDZONE 22.12, zrobione (czeka na wydanie plików odbiornika)
Pytanie właściciela: czy telefon w tej samej sieci Wi-Fi może wysłać bryłę STEP z aplikacji tak, żeby na laptopie sam uruchomił się slicer z tym plikiem.
Odpowiedź: tak, ale strona w przeglądarce na laptopie nie może sama uruchomić innego programu, więc na laptopie musi działać mały odbiornik:
- [x] **Odbiornik na laptopie** (`receiver/`, Go; instalowany z aplikacji na laptopie: zębatka › Jednostki i siatka › Komputer w tej sieci › Ustaw… › Pobierz; kopiuje się do folderu użytkownika, startuje z systemem, strona z QR na http://127.0.0.1:47800/) (jeden mały program, Windows / Linux / macOS, uruchamiany raz, może startować z systemem): nasłuchuje tylko w sieci domowej, pokazuje kod QR z adresem i jednorazowym kluczem parowania; odebrany plik STEP (albo 3MF) zapisuje w wybranym folderze i otwiera wybranym slicerem (wskazany program albo ten, który system ma przypisany do .step).
- [x] **W aplikacji** (`src/io/lanSend.ts`, `src/ui/receiverWindow.ts`, APK: `lanRequest`/`lanFind`): Plik › Wyślij do slicera › „Na komputer w tej sieci” – sparowanie skanem QR, potem jedno kliknięcie; plik szyfrowany kluczem z parowania; gdy laptop nie odpowiada – komunikat i zapis pliku jak teraz.
- Ograniczenie: działa z aplikacji na Androida (APK). Strona otwarta w przeglądarce telefonu nie może połączyć się z adresem w sieci domowej (blokada przeglądarek), więc tam zostaje udostępnienie / pobranie pliku albo synchronizacja projektów.
- Nic nie idzie przez internet – tylko sieć domowa.
- [x] **Wydane 22.12 razem z 1.10.44.0** (wydania `v1.10.44.0` i `odbiornik-1.0.0` na GitHubie): pliki odbiornika (`bash receiver/build.sh` → `receiver/dist/`) jako wydanie GitHub `odbiornik-1.0.0` – przyciski „Pobierz” w aplikacji prowadzą tam; nowe APK z mostkiem sieciowym.

## Pomysł właściciela na później (22.12.2026): analiza przepływu powietrza (aerodynamika)
- Obok analizy nacisku (siła na powierzchnię) dodać analizę strumienia powietrza opływającego bryłę: linie prądu, ciśnienie na ścianach kolorami, opór i siła nośna (np. dla profilu skrzydła z L26, śmigła, obudowy z wentylatorem).
- Na później – nie wdrażać przed małymi pozycjami z listy i plikami .f3d. Przed startem: rozpoznać otwarte solvery na licencji zgodnej z naszą (bez patentów), sprawdzić, co da się policzyć w przeglądarce i na telefonie.
- [x] **Zrobione 23.12 (etap 23): „Przepływ powietrza” (BETA)** – bryła › Więcej › Przepływ (i szukanie po celu: „opór powietrza”, „tunel”, „wiatr”).
  Własny solver siatkowy Boltzmanna D3Q19 (BGK + Smagorinsky, bez cudzego kodu) w osobnym wątku: kierunek wiatru (±X/±Y/±Z),
  prędkość w m/s, siatka zgrubna/średnia/dokładna. Wynik: współczynnik oporu Cd i siła oporu w N, siły w poprzek (nośna),
  pole czołowe, liczba Reynoldsa; ciśnienie na bryłach kolorami (czerwony naciska, niebieski ssie) i linie prądu powietrza.
  Wyniki w małym oknie z boku (pasek podpowiedzi pokazuje dziś tylko ostrzeżenia – przy okazji to samo okno dostała
  analiza naprężeń, której liczby wcześniej nie były widoczne). Poprawione też ogólnie: dolny pasek-zdanie gubił
  linie-notatki narzędzi (Orientacja druku, Porównaj, Laser, Frezowanie, Kontrola formy, Grzebień krzywizny…) –
  teraz stoją w tym samym małym oknie z boku i znikają z narzędziem (krok 4 testu `airflow23`). Testy: `tests/airflow.test.ts` (sześcian Cd ≈ 1,85,
  płyta w poprzek vs wzdłuż, płyta pod kątem dociskana w dół, linie prądu), `tests/browser/airflow23.real.mjs` 3/3.
  - Świadome uproszczenia: to przybliżenie – zgrubna siatka (do 104×52×52), mała liczba Reynoldsa (setki, a nie
    dziesiątki tysięcy jak w realnym wietrze), boki tunelu okresowe, bryła jako sześcianiki siatki (schodki). Dobre do
    porównywania kształtów między sobą, nie do liczb na certyfikat. Do zrobienia kiedyś: siatka zagęszczana przy bryle,
    model turbulencji dla dużych Re, obracające się śmigło/wentylator.
- [x] **Zrobione 24.12 (prośba właściciela „All three stages”): przepływ powietrza – trzy etapy** (BETA, to samo narzędzie,
  na górze wybór „Opływ brył” / „Przez część”).
  1. **Przez część** (`src/analysis/duct.ts`): stukasz ściany otworów jako *Wloty*, *Wyloty* albo *Otwarte do otoczenia*
     (pierścień na końcu rury też – liczy się obrys ściany); powietrze wpuszczane z prędkością (m/s) albo wydatkiem (m³/h).
     Powietrze na zewnątrz części jest odcinane, liczy się tylko w środku. Wynik: prędkość i wydatek w każdym otworze
     (do środka / na zewnątrz), spadek ciśnienia wlot → wylot w Pa, gdzie powietrze jest najszybsze („tu się dławi”),
     linie prądu od wlotów, ciśnienie na ściankach kolorami. Nieprzypięty otwór, przez który powietrze by uciekło, jest
     wykrywany i nazwany w komunikacie.
  2. **Wentylator**: stukasz ścianę otworu, w którym siedzi (środek i średnica z obrysu, można wpisać swoją), jego
     krzywa: wydajność bez oporu (m³/h) i ciśnienie przy zamkniętym wylocie (Pa), przełącznik „wydmuchuje”. Wynik: punkt
     pracy (m³/h i Pa) tam, gdzie krzywa wentylatora spotyka opór części; otwory liczą się wtedy jako otwarte.
  3. **Dokładniej i wygodniej**: wiatr pod dowolnym kątem (kąt natarcia i skręt w bok; karta podaje wtedy siłę nośną
     i boczną), ściany w miejscu powierzchni zamiast schodków z sześcianików (interpolowane odbicie), gęstsza siatka przy
     bryłach (podsiatka 2× drobniejsza karmiona wynikiem tunelu), „Prawdziwe powietrze” (lepkość dla prawdziwej liczby
     Reynoldsa + model wirów Smagorinsky’ego + uregulowane zderzenia – stabilne przy Re ~10 000), pola uśredniane po
     ostatniej ćwiartce kroków, dym – drobinki płynące z powietrzem (animacja).
  Testy na przypadkach o znanym wyniku: `tests/duct.test.ts` 17/17 – rura kwadratowa w przepływie laminarnym vs wzór
  (f·Re = 56,91): **2,1%**; rura okrągła vs Hagen–Poiseuille: **3,7%** ze ścianami w miejscu powierzchni (10,4% na
  schodkach); kryza: tyle samo wychodzi, co wchodzi, najszybciej w otworze; brak wylotu i dziura w boku wykryte;
  wentylator w rurze pracuje w **0,50** wydajności swobodnej tam, gdzie krzywe się przecinają (oczekiwane 0,5).
  `tests/airflow3.test.ts` 18/18 – kąt wiatru: sześcian przy wietrze skręconym o 90° = wiatr wzdłuż +Y (Cd 2,158 = 2,158),
  płyta pochylona = wiatr skręcony (te same siły), płyta ±10° unoszona i dociskana symetrycznie; gęstsza siatka przy
  bryle zamyka 79% różnicy między grubą siatką a całym tunelem w tej gęstości (Cd 2,95 → 2,31, drobny tunel 2,13);
  prawdziwe powietrze: Cd sześcianu 1,67 (gęste powietrze 1,85). `tests/airflow.test.ts` 16/16 bez zmian,
  `tests/browser/airflow24.real.mjs` 5/5 (tuleja: wlot/wylot, dym, wentylator, kąt natarcia, gęstsza siatka),
  `airflow23.real` 5/5.
  - **Dopracowane 25.12 (prośba „popracuj jeszcze nad tym, postaraj się to dopiąć”):**
    - gęstsza siatka przy bryle: ciśnienie przed czołem **1,54 wobec 1,49** w całym drobnym tunelu (było 2,0) i Cd
      **2,21 wobec 2,13** (zamyka 91% różnicy, było 79%). Przyczyny: podsiatka zaczynała się zbyt blisko przed bryłą
      (teraz od wlotu tunelu), poziom ciśnienia brany z Bernoulliego, a dwie skrajne warstwy podsiatki (karmione z tunelu,
      w narożniku przy wylocie odczyt był zawyżony) biorą ciśnienie z najbliższej komórki w środku. Test zaostrzony:
      co najmniej 85% różnicy i 6%, ciśnienie przed czołem w 8% od drobnego tunelu.
    - **znaleziony i naprawiony błąd**: przy „Prawdziwym powietrzu” (uregulowane zderzenia) wentylator pchał tylko połową
      siły – zderzenie gubiło połowę pędu od siły. Nowy test: rura pchana siłą w każdej komórce vs Hagen–Poiseuille,
      zwykłe i uregulowane zderzenia zgodne co do 1% (wcześniej uregulowane o ~45% wolniej).
  - Uczciwie o tym, czego nie dopiąłem (do zrobienia kiedyś):
    - [x] **tarcie o ścianki (funkcja ścianowa) – zrobione 25.12 w przepływie przez części** (czwarta wersja): odbicie od
      ścianki oddaje swoje tarcie wzdłuż ścianki, a komórkę przy ściance hamuje naprężenie z prawa ściany (warstwa lepka,
      potem logarytmiczna), odczytane z prędkości komórki dalej od ścianki. W tej komórce podmieniana jest tylko część
      ścinająca naprężenia, a długość wirów rośnie od ścianki (κ·y, najwyżej 0,07 szerokości). Rura okresowa vs Blasius
      (Re 10 000): −25% / −1% / +12% przy 6 / 10 / 16 komórkach na średnicę. Prawdziwa rura z wlotem i wylotem
      (test w duct.test): −8% przy 8,6 komórki na średnicę i +3% przy 11,4; bez funkcji ścianowej wynik był 5–6 razy
      za duży. W oknie przepływu przez części widać, czy w poprzek otworu jest co najmniej 8 komórek.
    - [x] tunel wokół brył z funkcją ścianową (26.12, „Prawdziwe powietrze” ją włącza): wcześniejszy wzrost oporu
      (Cd 1,87 zamiast 1,68) brał się nie z tarcia, tylko z modelu wirów długością mieszania, który zastępował
      model Smagorinsky’ego w całym tunelu. Teraz prawo ściany działa tylko przy ściankach, a wiry zostają jak bez
      niego; w pęcherzach oderwania (powietrze przy ściance płynie pod wiatr) zostaje zwykłe odbicie. Sprawdzone
      (airflow3.test): tarcie płyty (różnica płyty 60 i 30 komórek) 0,156 – między Blasiusem 0,087 a płytą
      turbulentną 0,202; zwykłe odbicie dawało 0,594, czyli trzy razy za dużo. Sześcian: Cd 1,55 zamiast 1,68
      (prawdziwy ~1,05 w otwartym powietrzu, więcej przy 11% zasłonięcia tunelu). Kula Re 13 000: 1,06 zamiast 1,11.
      Gęstsza siatka przy bryłach też z prawem ściany: sześcian 1,57 zamiast 1,89 (siatka 24).
      Zostaje: przy siatce 40 i gęstszej przy bryłach wynik skacze (1,02 przy 1,22 bez prawa) – na grubych
      siatkach to wciąż szacunek. (26.12 sprawdzone, sześcian n=40, prawdziwe powietrze: zgrubna siatka 1,278;
      gęstsza z prawem ściany 1,017; gęstsza z prawem i ściankami tam, gdzie powierzchnia – 0,975; gęstsza bez
      prawa 1,212. Ścianki „tam, gdzie powierzchnia” nie są lekarstwem – skok bierze się z prawa ściany na
      drobniejszej siatce; zostaje jako szacunek, opisany w oknie.)
    - [x] cienkie ścianki (26.12, model właściciela: skrzynka z powłoką 0,5 mm, pół metra): przepływ „Przez część”
      kończył się „powietrze ucieka inną drogą” (żadna kostka siatki ~25 mm nie miała środka w ściance), a opływ
      „bryły za cienkie dla tej siatki”. Teraz każda kostka, przez którą przechodzi ścianka, jest ścianką (otwory
      wybrane zostają otwarte); w oknie uwaga, że przejścia są do kostki węższe. Testy: duct.test (kanał 0,5 mm
      na siatce 12,5 mm – tyle samo wylatuje, ile wlatuje), thinair.test, thinwalls.real nr 4.
    - [x] animacje (26.12): „Płynące linie” – po liniach prądu biegną jaśniejsze impulsy z prędkością powietrza
      (zagęszczają się, gdzie zwalnia); dym barwiony prędkością jak linie. Analiza naprężeń i Wytrzymałość:
      „Animuj obciążenie” – bryła ugina się i wraca, kolory rosną z obciążeniem.
    - Cd sześcianu przy prawdziwym powietrzu 1,67 na siatce 8 sześcianików na bryłę (prawdziwy ~1,05 w otwartej
      przestrzeni, tu 11% tunelu zasłonięte) – na grubej siatce to nadal szacunek.
    - [x] **wirujące łopatki wentylatora – zrobione 25.12**: pole „obroty łopatek” (i kierunek). Łopatki oprócz pchania
      skręcają powietrze według równania Eulera dla maszyn wirnikowych (r·c_θ = Δp/(ρω), tak samo na każdym promieniu;
      w środku piasta 25% średnicy). W oknie widać prędkość wiru za wentylatorem. Test: tuż za wentylatorem 2% od
      Eulera, przeciwny kierunek daje wir w drugą stronę, a wir słabnie dalej w rurze. To model tarczy z wirem, nie
      kształt łopatek – kąt i profil łopatek nie są brane pod uwagę. Przy gęstym powietrzu wir od razu się wytraca
      i zabiera przepływ (okno to mówi).
    - [x] **wentylator z łopatek – zrobione 25.12**: drugi sposób podania wentylatora – liczba łopatek, kąt na końcu
      (bliżej środka bardziej stromy, jak śmigło o stałym skoku), szerokość, piasta, obroty i kierunek. Każda komórka
      tarczy dostaje siłę nośną i opór przekroju łopatki (cienki profil 2πα do przeciągnięcia przy 12°, dalej płaska
      płyta) od prędkości względnej powietrza; zawsze z prawdziwym powietrzem. Test: prawa podobieństwa wentylatorów –
      2× obroty → przepływ ×1,98, ciśnienie ×3,99; 3 łopatki dają mniej niż 5; łopatki płasko nie pchają. Model
      tarczy z elementów łopatek, nie kształt 3D łopatki.
      Wzajemny wpływ łopatek i straty na końcach – zrobione 26.12 (wydane w 1.10.50.0): siła nośna łopatki w rzędzie z dokładnego
      wzoru dla płaskich płytek (sprawdzony rachunkiem na wirach: różnica poniżej 1%), na końcach ubytek Prandtla, gdy
      wokół jest miejsce; ściana tuż przy końcach go znosi (szczeliny węższej niż komórka siatki nie widać). 4× więcej
      łopatek → ciśnienie ×2,1, a nie ×4. blades.test 12/12, duct.test 29/29.

## Z etapu 17 (23.12.2026) – świadome uproszczenia
- [x] Zagnij ponownie (L78): wynik jako bryła dokładna – zrobione 23.12 (etap 23: płyta cięta wzdłuż linii pasa gięcia,
  potem zamieniana na bryłę z prawdziwych ścian – płaskie części to płaszczyzny, każde gięcie dwa walce; gdy się nie
  uda – siatka z komunikatem; testy tests/refoldexact.test.ts, production17.real nr 3). Pełne odgięcie/zagięcie części
  blaszanej na drzewie cech – później. (26.12: do decyzji właściciela, jak ma wyglądać w historii – para kroków
  „Rozegnij” i „Zagnij” z cięciami pomiędzy, czy jeden krok z cięciami w rozwinięciu; obecnie: Rozwinięcie › Do
  szkicu, cięcia w szkicu, Zagnij ponownie – bryła dokładna, ale niepowiązana z bryłą wyjściową.)
- Profile rowkowe (L116): kształt rowka uproszczony (36 punktów dla 2020), wymiary zewnętrzne i rozstaw rowków
  zgodne z serią; nie odwzorowuje konkretnego producenta. [x] Siłowniki ISO 6432 (mini, Ø8–25) – dodane 23.12
  (etap 23: wybór Normy w Siłowniku pneumatycznym; okrągła rura, gwintowany czop z przodu, tłoczysko; tłoczysko, jego
  gwint i gwint czopa wg normy, długości typowe; skok do 500 mm; testy tests/minicyl.test.ts 9/9, production17.real nr 13).
- [x] Toczenie (L109): promień naroża płytki i gwint w otworze – zrobione 23.12 (patrz etap 6, Toczenie).
- [x] Kontrola druku (L106) z przekrojów warstw – zrobione 23.12 (etap 23): część cięta na warstwy jak w slicerze
  (wysokość warstwy do ustawienia, najwyżej 160 przekrojów), każdy przekrój na drobnej siatce; za cienkie jest to, czego
  nie obejmie ścieżka o szerokości najcieńszej ścianki (otwarcie morfologiczne), z podaną szerokością; kawałek warstwy
  bez niczego pod spodem = „zaczyna się w powietrzu” (z wysokością i polem). Liczone w osobnym wątku, warstwy
  takie same jak poprzednia nie są liczone drugi raz. Testy: tests/layers.test.ts 9/9, production17.real nr 1 i 16.
  [x] 26.12: duże części (ponad ~120 mm, komórka siatki większa niż 1/8 ścianki): każde cienkie miejsce znalezione na
  grubej siatce jest sprawdzane drugi raz na siatce 1/8 ścianki wokół niego – szerokość z dokładnością do 1/8 ścianki,
  a miejsca, które na grubej siatce tylko wyglądały na cienkie, odpadają. Test layers 10/10: blok 300 mm (komórka
  0,5 mm) – żeberko 0,4 mm zmierzone jako 0,35, żeberko 0,9 mm nie zgłoszone; 70 ms.

## Z etapu 20 (23.12.2026) – .rvt/.rfa: co zostało
- [x] 26.12: **reguły sprawdzone przez autorów czytnika na prawdziwych projektach** (opis: wasm/f3d/crates/rvt/README.md)
  zamiast naszych wcześniejszych założeń „bez prawdziwej próbki” – jeśli wpis niżej mówi inaczej, obowiązuje ten:
  - ściany: profil edytowany (obrys z otworami), połączenia trzech i więcej ścian (na styk i na ukos);
  - ściany kurtynowe: słupki brzegowe, o nierównych szerokościach, narożne (prostokątny i z dwóch ramion), końce na ukos,
    słupek wygięty w płaszczyźnie ściany;
  - poręcze: zaokrąglone narożniki (też wznoszące się), wszystkie pętle ścieżki, wolne końce pionowo;
  - schody: przód stopnicy na linii podstopnicy, podstopnica za nim o nosek; ostatnia podstopnica do spodu stopnicy nad
    nią; podstopnice pochylone; profil noska z przodu stopnic; stopnica na górze biegu; bieg monolityczny – spód
    o głębokość konstrukcji pod linią przez dolne końce podstopnic (dotąd o jedną podstopnicę za wysoko, czyli bieg był
    za cienki: w curved.rvt 23,29 ft³ zamiast 37,32); bieg kręcony – tył stopnicy równoległy do następnej linii;
  - spocznik z biegów: grubość ich stopnicy, krawędź przedłużona pod pierwszą podstopnicę biegu, który z niego wychodzi;
  - schody powtórzone na kolejnych kondygnacjach: biegi, spoczniki, poręcze i ich wsporniki na każdej z nich; wsporniki
    ze starszego układu poręczy pomijane;
  - listwy ścian połączone ze sobą – na ukos w dwusiecznej; krawędź stropu po tej stronie, po której leży jej obrys;
  - każdy element jedną bryłą (też z dwóch kawałków – dotąd taka krawędź stropu wchodziła bez objętości).
  Nowe pliki próbne walls.rvt i stairs.rvt (z naszego generatora): rvtWalls.test 25/25, rvtStairs.test 20/20, rvt20.test
  70/70 (liczby schodów zmienione celowo, jak wyżej), cad19 50/50, przeglądarka rvt20 8/8. **Nadal nie sprawdzone na
  prawdziwym pliku .rvt.**
  **Ściany łukowe w narożnikach – ZROBIONE** (26.12, dalszy ciąg: na styk, na ukos i dwie łukowe ze sobą; reguły jak
  dla prostych, bez prawdziwego pliku do porównania; `tests/rvtWalls.test.ts`). **Słupki okrągłe i szyny
  po łuku ściany – ZROBIONE** (26.12: promień z prostopadłościanu obrysu w pliku, wynik sprawdzany z obrysem; gdy się nie
  zgadza – pominięte z komunikatem). **Noski wzdłuż boków stopnic – ZROBIONE** dla biegów z samych stopnic. Zostaje:
  „ucięcie prosto” trzech ścian; słupki okrągłe wygięte;
  noski w biegach zabiegowych, boczne przy podstopnicach, przy pochylonych podstopnicach i na krawędzi spocznika; listwa cięta
  innym elementem. Każde z komunikatem w konsoli.
- [x] 26.12: **połączenia ścian prostych** wg pliku (lista ścian przy końcu i rodzaj połączenia): na styk – ściana
  wymieniona pierwsza biegnie do dalszej ściany drugiej, druga kończy się na bliższej; ściana kończąca się na boku
  innej – do jej bliższej ściany; na ukos (mitre) – cięcie przez punkty, gdzie spotykają się ściany wewnętrzne
  i zewnętrzne (też przy różnych grubościach i kątach). „Ucięcie prosto” i połączenia trzech i więcej ścian – prosto
  jak dotąd (z komunikatem). Ściany łukowe – nadal końce proste. Domek z testów: narożnik bez wcięcia i nakładki
  (101,25 + 58,75 ft³ = 160 jak przedtem). W curved.rvt nowe: narożnik na ukos pod 60° (każda ściana 50 ft³,
  narożniki cięcia co do 0,01 mm) i ściana dochodząca do boku innej (28,75 ft³). rvt20.test 45/45, przeglądarka
  rvt20 5/5, cad19 50/50. (Kodowanie rodzajów 0 na styk / 1 ukos / 2 prosto – przyjęte bez prawdziwej próbki.)
- [x] 24.12: **otwory drzwi, okien i otwory-elementy wycinane w ścianach prostych** (pętle cięcia typu drzwi/okna
  prostopadłe do ściany, prostokąty i obrysy otworów), **góra ściany dociągnięta pod dach lub strop**, do którego jest
  przypięta (dolne płaszczyzny dachu), **dachy z obrysu** (obrys między dolnymi i górnymi płaszczyznami spadków – jak
  w czytniku MitCad). Sprawdzone na domku z testów: ściana szczytowa 58,5 ft³ (z drzwiami 3×7 ft wyciętymi, szczyt
  13 ft), dach dwuspadowy 77·√5 ft³, narożniki co do 0,01 mm; okno, którego typ nie ma pętli cięcia, zgłoszone
  z powodem. rvt20.test 29/29, cad19 50/50.
- [x] 25.12: **otwory w ścianach łukowych** (drzwi, okna i otwory-elementy: ściana rozwinięta wzdłuż łuku, otwory
  wycięte w rozwinięciu, zgięta z powrotem w paski co ≤5°; cięcie wzdłuż promienia; góra dociągana pod dach/strop też
  dla ściany łukowej). Nowy plik próbny curved.rvt (domek z półokrągłą ścianą o promieniu 10 ft i drzwiami 3×7 ft
  pośrodku – z naszego generatora, MIT): objętość 146,47 ft³ wobec 146,66 z rachunku (−0,12% przez cięciwy pasków),
  siatka zamknięta, w miejscu drzwi pusto, nad nimi ściana. rvt20.test 33/33, cad19 50/50.
- [x] 25.12: **przypięcie dołu ściany** do stropu, płyty lub sufitu: ściana stoi na jego górze (jej góra zostaje,
  gdzie była); przypięcie dołu do dachu lub płaszczyzny – komunikat. W curved.rvt podest 10×5 ft (góra 2 ft) i ściana
  na nim: 40 ft³ (2–10 ft), co do 1e-5. rvt20.test 35/35, przeglądarka rvt20 5/5.
- [x] 25.12: **cięcie geometrią pustki** (void) typu drzwi/okna, gdy typ nie ma pętli cięcia: bryła pustki ustawiona jak
  wstawienie, jej obrys widziany prostopadle do ściany wycięty – o ile jest graniastosłupem prostopadłym do ściany
  i przechodzi przez całą jej grubość (inaczej komunikat z powodem: nie przechodzi na wylot / nie jest prostopadła /
  ma otwór w środku). Generator plików próbnych umie teraz zapisać bryłę B-rep (prostopadłościan) jako pustkę typu.
  W curved.rvt okno 3×3 ft z samej pustki: ściana 45,5 ft³ co do 1e-5, narożniki otworu co do 0,01 mm; wnęka
  płytsza niż ściana – zostawiona z komunikatem. rvt20.test 38/38, cad19 50/50, przeglądarka rvt20 5/5.
  (Własne testy czytnika w Rust nie kompilują się – brak paczki mitcad_test_time z repozytorium czytnika; tak było
  wcześniej.)
- [x] 25.12: **dachy wyciągane** (extrusion roof): otwarty profil w pionowej płaszczyźnie pogrubiony o grubość typu pod
  nim – prostopadle do profilu, połączenia na ukos, końce prostopadłe – i wyciągnięty między zakresami wzdłuż normalnej,
  na tę stronę, po której leży zapisany obrys elementu (jak w opisie czytnika). Założenie bez prawdziwej próbki: grubość
  liczona prostopadle do profilu (nie pionowo). W curved.rvt dach dwuspadowy 10 ft szeroki, 8 ft długi: 43,7214 ft³
  zgodnie z rachunkiem co do 1e-5, obrys po właściwej stronie. Profil nie w jednej pionowej płaszczyźnie albo z pionowym
  odcinkiem – komunikat. rvt20.test 40/40, przeglądarka rvt20 5/5, cad19 50/50.
- [x] 26.12: **schody bez zapisanej geometrii** budowane z wymiarów: bieg prosty między liniami pierwszej i ostatniej
  podstopnicy (podstopnice równe, głębokości stopni z pliku, gdy sumują się do długości biegu); typ monolityczny – obrys
  stopni do spodu równoległego do linii noska, głębokość konstrukcyjna pod nią (prostopadle), ucięty na poziomie dołu
  biegu; inaczej stopnice (z noskiem nad podstopnicą niżej) i podstopnice (na stopnicy niżej albo za nią) jako jedna
  bryła; spocznik – obrys od góry w dół o grubość jego typu. Sam element schodów – liczony jako „zbudowane przez biegi
  i spoczniki”. W curved.rvt: schody w U (bieg, spocznik, bieg; biegi po 23,286 ft³, spocznik 32 ft³) i schody ze
  stopnic i podstopnic (2,52 ft³) – zgodnie z rachunkiem. Komunikat w aplikacji: „ściany, stropy, dachy i schody
  zbudowane z wymiarów”. rvt20.test 51/51, przeglądarka rvt20 5/5, cad19 50/50.
  Przyjęte bez prawdziwej próbki: wysokości biegu od poziomu elementu, linia podstopnicy = jej przód.
- [x] 26.12: **poręcze (pochwyty, poręcze górne) bez zapisanej geometrii**: profil rodziny profilu (własny poręczy albo
  jej typu; obrys z otworami) przeciągnięty wzdłuż jej ścieżki 3D – oś x profilu w poprzek w lewo, początek profilu na
  ścieżce, na załamaniach cięcie na ukos w płaszczyźnie dwusiecznej, końce zamknięte (ścieżka zamknięta – bez końców).
  W curved.rvt poręcz z rury prostokątnej z otworem wzdłuż schodów, spocznika i za róg: pole profilu × długość ścieżki
  co do 5e-5. Komunikat: „ściany, stropy, dachy, schody i poręcze zbudowane z wymiarów”. rvt20.test 54/54, przeglądarka
  5/5, cad19 50/50. Przyjęte bez prawdziwej próbki: położenie profilu względem ścieżki (początek na ścieżce, oś y do
  góry); ścieżka z kilku pętli – budowana pierwsza (komunikat); łączenie zaokrąglone z typu – na razie na ukos.
- [x] 26.12: **ściany kurtynowe – słupki, rygle i panele bez zapisanej geometrii** (wystąpienia rodzin z własnym
  symbolem): słupek/rygiel – profil prostokątny (szerokości po obu stronach ścieżki, grubość wzdłuż normalnej wokół
  odsunięcia) wzdłuż ścieżki; panel – obrys komórki na jej płaszczyźnie, grubość wokół odsunięcia (pusty panel – nic);
  położone przez wystąpienie. W curved.rvt: panel 4 × 6 ft, słupek i rygiel (ten drugi obrócony przez wystąpienie) –
  objętości i położenia zgodne. Komunikat po wstawieniu teraz ogólny: „elementy zbudowane z wymiarów”. rvt20.test
  58/58, przeglądarka 5/5, cad19 50/50. Która strona dostaje pierwszą szerokość – przyjęte bez prawdziwej próbki.
  [x] 26.12 (dalej): słupki z **własnym profilem** (typ rodziny profilu: x profilu w poprzek ścieżki, y wzdłuż
  normalnej, wokół odsunięcia) i **końce przycinane do sąsiada** (flaga 1: koniec na boku sąsiada od strony słupka,
  szerokość sąsiada z jego typu). W curved.rvt: słupek z profilu rury 0,15 ft³ i rygiel przycięty do słupka przy
  x = 124 (3,9 ft, 0,312 ft³). Zostaje z komunikatem: profile okrągłe i narożne, ścieżki łukowe (jedna zapisana
  normalna nie mówi, jak profil obraca się wzdłuż łuku – bez próbki byłoby to zgadywanie), końce na ukos (flaga 2) –
  zostają proste.
- [x] 26.12: **listwy ścian i krawędzie stropów (gzymsy, rynny) bez zapisanej geometrii**: profil rodziny profilu
  (listwy – z jej ustawień, krawędzi stropu – z typu) przeciągnięty wzdłuż każdej jej ścieżki jak poręcz (cięcie na
  ukos na załamaniach, końce zamknięte, pętla zamknięta bez końców). Oś x profilu w poprzek w lewo od ścieżki, y do
  góry; przesunięcia krawędzi stropu (w poprzek, w górę) z parametrów; listwa na stronie 1 – lustrzanie w prawo,
  odwrócona – w dół; odwrócona krawędź stropu – lustrzanie w poprzek. W curved.rvt: listwa za róg (0,618 ft³)
  i krawędź stropu wzdłuż odcinka i kwadratu (9,2 ft³) – zgodnie z rachunkiem co do 5e-5. rvt20.test 61/61,
  przeglądarka rvt20 5/5, cad19 50/50. Przyjęte bez prawdziwej próbki: która strona ścieżki jest „lewa” dla krawędzi
  stropu i co lustrzy jej odwrócenie. Połączenia listew ze sobą i cięcia innymi elementami – jeszcze nie (końce proste,
  z komunikatem).
  [x] 26.12 (dalej): **powroty na końcach listew**: ścieżka skręca na końcu o kąt powrotu w stronę ściany (przeciwną
  do profilu) i biegnie dalej o jego długość, z cięciem na ukos w narożniku; powrót bez długości zamyka narożnik –
  koniec ścięty na ukos tak, jak by to zrobił skręt. W curved.rvt: listwa 4 ft z powrotem 90° bez długości na początku
  i 90° × 0,5 ft na końcu – 0,297 ft³ zgodnie z rachunkiem. Przyjęte bez prawdziwej próbki: kąt w radianach, skręt
  w stronę ściany.
- [x] 26.12: **biegi spiralne** bez zapisanej geometrii: środek, promienie wewnętrzny i zewnętrzny oraz linie
  podstopnic z pliku (każda podstopnica pod kątem środka swojej linii; gdy linii jest inna liczba niż podstopnic – równo
  między pierwszą a ostatnią, z komunikatem). Bok biegu jak w biegu prostym (stopnie, spód monolityczny albo stopnice
  i podstopnice), mierzony wzdłuż linii środkowej (połowa między promieniami), zgięty wokół środka – powierzchnie
  krzywe w kawałkach co ≤5°, wznoszące się ściany w czterech trójkątach wokół środka (sam przekątny trójkąt dawał 1%
  za dużo). W curved.rvt: schody spiralne 180°, 7 podstopnic, promienie 1 i 4 ft – 18,0095 ft³ zgodnie z rachunkiem
  co do 5e-5, siatka zamknięta. rvt20.test 63/63, przeglądarka rvt20 5/5, cad19 50/50. Przyjęte bez prawdziwej próbki:
  spód monolityczny równoległy do linii noska na linii środkowej; stopnie równe (głębokości z pliku dotyczą prostej).
- [x] 26.12: **biegi zabiegowe** (linie podstopnic nie wszystkie równoległe; czytnik podaje teraz linie wszystkich
  podstopnic biegu): każdy stopień to czworobok między jego linią a następną, wysokości równe; typ monolityczny –
  każdy stopień blokiem od stopnicy w dół o głębokość konstrukcji pod stopnicą niżej (spód schodkowy); inaczej
  stopnice i podstopnice z typu. Bryła składana z komórek planu z różnymi wysokościami – zamknięta bez szczelin.
  W curved.rvt: bieg 5 podstopnic, dwie równoległe i trzy rozchodzące się – 11,7 ft³ zgodnie z rachunkiem.
  rvt20.test 70/70, przeglądarka rvt20 5/5, cad19 50/50.
- Nie do zrobienia bez prawdziwej próbki: **policzki i belki schodów** – czytnik zna tylko ich typy (nazwy) i bieg,
  do którego należą; pól z wymiarami i przebiegiem w zapisanych formatach nie ma, więc ich kształt byłby zgadywany.
  **Tralki i słupki balustrad** oraz same rodziny (meble, drzwi, okna) – geometria rodziny nie jest w pliku projektu,
  gdy nie została zapisana; liczone jako „znane tylko jako prostopadłościan obrysu”.
- [x] 26.12: **formy rodziny z pliku .rfa** (wyciągnięcie, połączenie kształtów, przeciągnięcie, połączenie po ścieżce, obrót – pełny
  albo o kąt) wchodzą jako nasze szkice i kroki, które można dalej zmieniać; pustki są wycinane z brył, które spotykają.
  Każda forma liczy się tylko wtedy, gdy zbudowana bryła zgadza się z obrysem z pliku (0,5 mm); inaczej wchodzi kształt
  zapisany w pliku, a gdy go nie ma – komunikat, ile pominięto. Czego nie wiadomo z publicznych źródeł: jak plik nazywa
  własne pola form (czy to pustka, kąty) – szukane po nazwach w schemacie zapisanym w pliku; gdy żadna nie pasuje, forma
  wchodzi jako bryła i jest o tym komunikat. rvtForms.test 36/36, przeglądarka rvt20 nr 6. **Sprawdzone na pliku
  próbnym napisanym przez nas, nie na prawdziwej rodzinie** (brak próbki na wolnej licencji).
- Elementy przychodzą jako siatki z zaokrąglonymi ścianami (nie bryły dokładne); linki do innych plików .rvt: **ZROBIONE** – projekt spakowany w .zip z plikami, które dołącza, wchodzi w całości, każdy na swoim miejscu i w swoim folderze; sam projekt mówi, czego mu brakuje.
- **Siatka cięta na trójkąty węższe niż dokładność pliku dawała ściankę o zerowym polu** (raz tak, raz nie, zależnie od kolejności trójkątów): taki trójkąt idzie teraz do sąsiedniej płaskiej ścianki. Dotyczy każdego STL. `src/kernel/meshRound.ts`, `tests/meshround.test.ts`.
- Sprawdzone tylko na plikach próbnych z testów czytnika (prawdziwych plików .rvt brak na wolnej licencji do testów).

## Z etapu 19 (23.12.2026) – inne pliki CAD: co zostało
- [x] (25.12) XT: zapis (.x_t i .x_b) – Plik → Eksportuj → XT / XT (binarny). Bryły dokładne: płaszczyzny, walce,
  stożki, kule, torusy wprost; powierzchnie B-spline, obrotowe (dokładnie, jako B-spline) i wyciągnięte (dokładnie,
  z biegunów krzywej); krawędzie: odcinki, okręgi, elipsy, B-spline (Béziery dokładnie jako B-spline); każde ciało
  osobnym ciałem pliku z kolorem; wnęki (kilka powłok). Szwy i krawędzie zdegenerowane pomijane (plik ich nie ma).
  Sprawdzone tylko naszym czytnikiem XT (zapis → odczyt: te same objętości do 1e-5): czy otworzą go inne programy –
  niesprawdzone (brak ich tutaj). Inne powierzchnie (np. odsunięte) – przybliżone siatką punktów do 0,001 mm (ta
  ścieżka nie ma testu: nie udało się tu zbudować takiej bryły). Przy okazji poprawione w czytniku: bryła z wnęką
  wchodziła jako pełna (wnęka była drugą bryłą), ściana bez pętli (cała kula, torus) dawała ciało bez objętości.
- XT: pliki sprzed wersji 13 (ok. 2000 r., bez opisu schematu w pliku) – komunikat; postać tekstowa: pola użytkownika
  czytane przy każdym węźle (tak czyta się do końca prawdziwy plik z nimi). (26.12: bez prawdziwego pliku sprzed v13
  na wolnej licencji nie da się odtworzyć ich wbudowanego schematu – czeka na próbkę.)
- .prt (NX) / .par / .psm (Solid Edge) / JT / .shapr: szukamy danych XT w środku (wprost, w strumieniach plików
  złożonych, spakowanych zlib, w .zip) – sprawdzone tylko na naszych plikach próbnych; prawdziwe pliki tych programów
  mogą trzymać bryły inaczej (np. w partycjach z deltami, w SQLite podzielone na strony) – wtedy komunikat. Bez
  historii, złożeń i kolorów z tych programów. (26.12: dalej czeka na prawdziwe pliki – bez nich każda zmiana byłaby
  zgadywaniem formatu.)
- .ipt/.iam i .sldprt/.sldasm: bez historii (same bryły i rozmieszczenie); części złożenia trzeba dać w .zip razem
  ze złożeniem; komponenty „wirtualne” (zapisane w złożeniu) pominięte z komunikatem.
- [x] Bloki/komponenty wstawione z nierównym rozciągnięciem (inna skala w każdą stronę, także ukośnie i ze
  ścięciem) – już nie pomijane: obrót tak, by kierunki rozciągnięcia leżały wzdłuż X/Y/Z (dokładnie), rozciągnięcie
  ściana po ścianie (jak „Skaluj X/Y/Z”: płaskie zostają płaskie, krzywe dopasowane na nowo – walec staje się
  eliptyczny), obrót i przesunięcie na miejsce (dokładnie). Dotyczy plików XT/.sldasm/.iam/.3dm i .f3d. Komunikat
  zostaje tylko, gdy rozciągnięcie się nie uda. tests/stretchPlace.test.ts 8/8 – zrobione 23.12.

## Z etapu 18 (23.12.2026) – czego nie zrobiłem i dlaczego
- L2–L5: zrobione w etapie 19 (czytniki MIT z MitCad). L7 .rvt – etap 20 (zrobione).
- P10 obliczenia na komputerze w LAN, P13 serwer MCP w odbiorniku: wymagają nowej wersji odbiornika (wydanie do
  zatwierdzenia) i łącza odbiornik ↔ otwarta aplikacja – bez zmian, opis w „Z etapu 12”.
- Śledzenie promieni (L124): [x] głębia ostrości (cienka soczewka: ten sam otwór i płaszczyzna ostrości co w zwykłym
  renderze; tests/trace2.test.ts) i [x] linie krawędzi w stylach „Zdjęcie z krawędziami” / „Ilustracja techniczna”
  (rysowane jak w zwykłym renderze na wyniku śledzenia; work18.real nr 5) – zrobione 23.12. [x] Kolory ścian i
  naklejki w obu renderach (zwykłym i śledzonym): naklejka ma przezroczystość z obrazka, połysk bryły pod nią i nie
  rzuca własnego cienia (work18.real nr 6, tests/trace2.test.ts) – zrobione 23.12. Punkt zamknięty.
- Kursy (L129): karta prowadzi i sprawdza wynik, ale nie blokuje innych stuknięć (jak samouczek ze śrubą) – celowo.
- Testy w Node: dodana zależność deweloperska wabt (Apache-2.0) do budowania przykładowego modułu .wat → .wasm.

## Pomysł właściciela (26.12): bryła naciska na bryłę
- [x] Wariant obciążenia w Wytrzymałości i Analizie naprężeń (26.12, wydane w 1.10.50.0): „Obciążenie od” → „Bryła, która
  naciska”. Wybiera się bryłę naciskającą (gdy są tylko dwie, program bierze drugą sam) i miejsce: tak jak stoi albo
  wskazane na części. Jak mocno: własny ciężar (materiał bryły lub wpisane kg; grawitacja Ziemi, Księżyca, Marsa,
  własna), siła w N, upadek (wysokość wzięta z projektu lub wpisana), uderzenie (prędkość). Miejsce styku ze spotkania
  brył; nacisk nierówny, gdy bryła wystaje; ostrzeżenie, gdy by się przewróciła albo stoi na pochyłości. Uderzenie z
  energii: im sztywniejsza część, tym większa siła; bez strat, więc z zapasem. Bryła naciskająca rysowana
  przezroczysta, w animacji spada, naciska i odbija. Zwykły sposób zostaje. Sprawdzone: 50 N klockiem na belce 0,320 mm
  (wzór 0,324), upadek 30 mm 32,8 N (rachunek 32,5). press.test, pressing.real nr 1–3 (nr 3 telefon).
- [x] Przy okazji: w Wytrzymałości z wynikiem na ekranie stuknięcie w część brało złą ścianę albo żadną (numer
  trójkąta z gęstszej, wygiętej siatki) – brana jest ściana samej bryły.
- [ ] Bryła naciskająca liczona jest jako twarda, a część liniowo: bez wgnieceń, tarcia i ponownych uderzeń. W
  Analizie naprężeń przy zwykłym obciążeniu ugięcie dużej płaskiej ściany widać tylko w jej narożach (gęstsza siatka
  rysowania jest tylko z bryłą naciskającą) – zmiana wyglądu, do decyzji.

## Analiza naprężeń – cienkie ścianki (26.12)
- [x] Ścianki cieńsze niż dwie kostki (powłoka, blacha, cienka rura) liczone jako powłoka z trójkątów płytowych
  (rozciąganie + zginanie cienkiej płyty), a nie z kostek – wcześniej skrzynka 0,5 mm kończyła się „Przytrzymaj co
  najmniej jedną ścianę” (żadna kostka nie trafiała w ściankę). Sprawdzone: wspornik 100 × 20 × 0,5 – ugięcie 2% od
  teorii belki, naprężenie przy utwierdzeniu 4%, rozciąganie 2%; skrzynka 400 × 600 × 250 rozwiązana w sekundę;
  model właściciela (~7 tys. trójkątów) ok. 50 s. Testy feashell.test, thinwalls.real nr 2–3.
- [x] Część mieszana (26.12, wydane w 1.10.50.0): cienkie ścianki jako powłoka w środku ich grubości, grube miejsca kostkami,
  połączone (ścianka na krawędzi trzyma się kostek przesuwem i obrotem) – w obu narzędziach (Analiza naprężeń,
  Wytrzymałość, także wydruk z wypełnieniem). feamixed.test 11/11: płytka 1 mm z bloku −2,5% od teorii belki, z
  połowy wysokości bloku −2,8%, blok na końcu trzymanej płytki −1,4%, słupek na płytce +2,6%, obudowa 1,5 mm z blokiem
  w rogu −5,7% wobec 337 tys. kostek po 0,5 mm (6 minut; tu ok. 10 s). Gdy podział się nie składa, liczą same kostki, jak dotąd.
- Zostaje: w czystej powłoce bierze się jedną stronę ścianki (środek o pół grubości obok – przy 0,5 mm bez znaczenia);
  obciążenia jako siła rozłożona po węzłach; naprężenie tuż przy styku ścianki z blokiem to szacunek.
- [x] Wstaw › Projekt przyjmuje pliki „….super.json” (tak zapisuje telefon) – wcześniej „aplikacja nie czyta tego
  rodzaju pliku” (thinwalls.real nr 1).

## Uwagi właściciela z telefonu (25.12): Przeglądarka, materiały, przepływ, wyjaśnienia – zrobione (wydane w 1.10.49.0)
- [x] Panel Przeglądarki po otwarciu aplikacji taki, jak był zostawiony (otwarty albo zamknięty; także gdy zamknęło go
  narzędzie lub menu na telefonie). phone-analyses.real nr 1.
- [x] Wytrzymałość i Analiza naprężeń: wspólna lista materiałów – 25 stali i żeliw, inne metale, 28 rodzajów drewna,
  tworzywa lite, kompozyty, beton, szkło, kamień, materiały projektu; tworzywa z drukarki jak dotąd. Najpierw „Rodzaj”,
  potem „Materiał”; bryła z nadanym materiałem zaczyna od niego. Drewno wzdłuż włókien, kruche materiały z ostrzeżeniem.
  Do biblioteki doszło 30 materiałów (m.in. S275, S460, S690QL, stale na śruby, sprężynowa, 316L, duplex, modrzew, dąb).
  stuff.test, phone-analyses.real nr 2.
- [x] Postęp (pasek, %, sekundy, Stop) na ekranie bez otwierania menu – przepływ i analiza naprężeń, jak w Wytrzymałości.
- [x] Przepływ: powietrze śledzone za wylotem w otoczeniu (blisko / 2 × / 4 × / 8 × długość części), prędkości strugi w
  odległościach i gdzie spada do połowy; za bryłami w tunelu +4/+8 długości; przekrój pokolorowany prędkością, liczba
  linii, temperatura powietrza, tempo i ilość dymu, dłuższe liczenie, „Czerwony to”, Dopasuj z powietrzem. ductroom.test
  (pęd strugi stały do 8%, porywa powietrze z otoczenia), phone-analyses.real nr 3.
- [x] Przy okazji: liczenie przepływu kilka razy szybsze (krok w wektorach WASM; airspeed.test), a wylot węższy od wlotu
  daje sensowny wynik (wcześniej wychodziły bzdury albo brak liczb).
- [x] „Co to znaczy?” – okno z wyjaśnieniami i rysunkami (unieruchomienie, naciskane, obciążenie, współczynnik
  bezpieczeństwa, wloty, wyloty…) i karta podpowiedzi, co stuknąć; × wyłącza ją na stałe.
- [x] Struga „zatrzymuje się na niewidocznej ścianie” za wylotem (26.12, uwaga właściciela z telefonu, po 1.10.50.0): przy
  „Najdalej” kostki sięgające końca były prawie tak duże jak otwór, dotykały jego krawędzi i zamykały go. Teraz powietrze
  za wylotem liczone jest w dwóch częściach: blisko (8 szerokości wylotu) drobno, dalej grubiej, z obszarem idącym za
  kierunkiem strugi; koniec liczenia, gdy przepływ się ustali. Dym jest wypuszczany także wzdłuż całej strugi (kropki
  z wlotu ginęły po 14 s), a impulsy na liniach idą dalej bez skoku. Model właściciela, 6,8 m: linie do końca, 0,45 m/s
  (przedtem 0,001); prosty kanał: na 5/10/15/20 średnicach 0,99/0,53/0,41/0,32 prędkości wylotu (wzór swobodnej strugi
  1,00/0,63/0,42/0,32). Płaski wylot na grubej siatce: 0,55–0,75 wzoru – szacunek. „Prawdziwe powietrze” nie zmienia już
  liczenia strugi za wylotem (na tak dużych kostkach struga się trzęsła), tylko przepływ w części.
- [x] Zadany wydatek (26.12, po 1.10.50.0): przy 800 m³/h wynik podawał 681, bo kostki na brzegu wlotu wpadały w ściankę.
  Teraz wchodzi dokładnie tyle, ile zadano (prędkości i spadek ciśnienia przeliczone).
- [x] Spadek ciśnienia na wąskim wylocie (26.12, wydane w 1.10.50.0): struga za ostrą krawędzią jeszcze się zwęża i tam ginie
  większość ciśnienia, a liczenie kończyło się w samym wylocie. Teraz przy wylocie węższym niż 0,6 wlotu (lub
  wentylatora) liczy się razem z częścią kawałek otoczenia za nim (2 szerokości dalej, 1,5 na boki). Wobec wzoru na
  ostrą krawędź (Cd 0,61): otwór 9,6 kostki −31% → −4% (prawdziwe powietrze −35% → +4%), otwór 4,8 kostki −56% → −43%
  (prawdziwe −51% → −18%), 9 kostek przy 1/16 pola −38% → −13%. duct.test. Czas liczenia do 1,5 raza dłuższy.

## Przepływ powietrza: szybkość, dokładność, wygląd (26.12, prośba właściciela) – zrobione (wydane w 1.10.52.0)
- [x] **Karta graficzna i rdzenie** (`latticeGpu.ts`, `latticeParts.ts`, `latticeWorker.ts`, `latticeFast.ts`): „Obliczane na” – samo wybiera
  (karta graficzna, a gdy jej nie ma: rdzenie), karta, kilka rdzeni, jeden rdzeń; zapamiętane; wynik mówi, na czym i ile sekund.
  Rdzenie: wynik ten sam co do bitu, tutaj 1,6–2 × szybciej na 4 rdzeniach. Karta: ten sam wynik w granicach pojedynczej precyzji.
  **Szybkości na prawdziwej karcie i na telefonie nie dało się tu zmierzyć** (jest tylko karta udawana przez procesor) – do sprawdzenia u właściciela.
  Na telefonie: Chrome na Androidzie 12+ albo aplikacja z WebView 146+; inaczej rdzenie.
- [x] **Dokładność opływu** (`airTunnel.ts`): szerszy tunel (blokada najwyżej ok. 7% dla kostki, było 11%), ścianki tam, gdzie powierzchnia,
  dłuższe uśrednianie, pole z prawdziwego obrysu. Pomiar przy 10 m/s, 50 mm (60 tys. / 180 tys. / 600 tys. sześcianików; prawda):
  płytka 1,65 / 1,38 / 1,21 (1,17); kula 0,73 / 0,57 / 0,39 (0,47); kostka 0,91 / 1,15 / 0,89 (1,05); półkula 0,97 / 0,77 / 0,65 (0,42).
- [x] **Margines ±** przy oporze, sile, spadku ciśnienia i wentylatorze: liczone dwa razy, na rzadszej i gęstszej siatce. Kryza w kanale:
  błąd do 90% przy 3–5 sześcianikach w otworze, 5% przy 8 – margines to obejmuje.
- [x] Prawdziwe powietrze włączone od początku; siatka „bardzo gęsta” (dla karty graficznej).
- [x] „Gęstsza siatka przy bryłach” usunięta z ustawień: brała prędkości z rzadkiej siatki i zniekształcała ciśnienie za bryłą (płytka 0,69 zamiast 1,17);
  zastępują ją gęstsze siatki całego tunelu. (`nestedWork` zostaje w kodzie z testami.)
- [x] **Wygląd** (`airShow.ts`): miękki dym, smugi z ogonem albo drobinki, kolor według prędkości albo jeden; linie jako gładkie wstęgi ze światłem
  biegnącym z powietrzem; przekrój z płynnymi kolorami. Wybór zapamiętany.
- [ ] Opływowe kształty (półkula, kropla) wciąż z oporem za dużym: warstwa przy ścianie jest cieńsza niż sześcianik. Prawdziwa poprawa: siatka
  gęstsza przy bryle, sprzężona w obie strony. Duża praca.
- [ ] Wąskie otwory: szerokość zaokrągla się do całych sześcianików. Próba ścianek „tam, gdzie powierzchnia” razem z prawem ściany w kanale przeciekała (16%), odrzucona.
