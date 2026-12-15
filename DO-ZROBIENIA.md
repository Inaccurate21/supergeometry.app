# Do zrobienia (czeka na zgodę)

Lista zmian zgłoszonych przez właściciela. Zmieniamy dopiero po jego zgodzie.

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
23. **ZROBIONE (czeka na sprawdzenie) - bez powierzchni swobodnych i gwintów; szczegóły w sekcji „Wykonane 2026-12-15”.** Zamiana siatki (STL/OBJ/3MF) na bryłę CAD: przenieść silnik mesh2cad z projektu Meshmelt (camchatt/meshmelt) do programu - przepisany na TypeScript, liczony w workerze OpenCascade.
    - Wolno brać tylko części z otwartą licencją: folder `mesh2cad/` (MIT, © 2026 gregfranco) i `recovery/thread_kernel.py` (Apache-2.0, z cq_warehouse). Teksty licencji i dane autorów są już w programie (13.12): plik THIRD-PARTY-NOTICES.md, folder licenses/ i koniec okna Więcej → O programie.
    - Reszty Meshmelt (interfejs, `converter_app`, pozostałe pliki `recovery/`) NIE kopiujemy - „wszelkie prawa zastrzeżone”; można się tylko wzorować na pomysłach, pisząc własny kod.
    - Śledzenie zmian autora: codziennie ok. 19:00 (czas polski), razem ze sprawdzaniem superGeometry, sprawdzane są nowe zmiany w `mesh2cad/` i `recovery/thread_kernel.py`; nowe pozycje dopisywane są tutaj i czekają na zgodę.
    - Ostatnio sprawdzony stan Meshmelt: 54d72db (2026-12-15, „RC26 preview”). Licencje bez zmian.
    - Zmiany 15.12 (9689633 → 54d72db), czekają na zgodę:
      - `mesh2cad/brep.py`: nowa naprawa przecinających się krawędzi przycięcia (`_crossing_trim_chains`, `_prepare_trim_support_edges`, `_source_uv_edge`, `_repair_trim_parameters`) - gdy dopasowane krawędzie dwóch ścian się krzyżują, rzutuje tylko dotknięte wierzchołki na prawdziwą powierzchnię i synchronizuje krzywe parametryczne wspólnej krawędzi. WARTO przenieść do `src/mesh2cad/brep.ts` (mniej ścian odrzucanych przy zszywaniu).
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

## Wykonane 2026-12-15 (punkty 28, 27, 26) - czeka na sprawdzenie i zgodę na wydanie 1.10.39.0

- **28** - `ZOOMFACTOR` (skrót `ZF`) w wierszu poleceń 2D: pyta o wartość 3–100 z bieżącą jako domyślną, zapisuje to samo ustawienie co suwak w Ustawieniach (działa od razu w 2D i 3D, zostaje po przeładowaniu). Test: `tests/browser/cmdline.real.mjs` (kroki 28.*).
- **27** - podpowiadanie w wierszu poleceń 2D: lista nad wierszem (obrazek, nazwa, skróty, nazwa po polsku), strzałki, Tab/Enter, klik, Esc zamyka listę bez anulowania narzędzia; opcje bieżącego pytania; ostatnio używane wyżej; strzałka w górę przy pustym wierszu przywraca wcześniej wpisane. Przy okazji: jedna litera po polsku wybiera opcję narzędzia, gdy jest jednoznaczna (`z` w Linii = Zamknij). Test: `tests/browser/cmdline.real.mjs` (kroki 27.*).
- **26** - DWG przez GNU LibreDWG (paczka npm `@mlightcad/libredwg-web` 0.9.11, GPL-3.0, bez zależności, aktualizowana w grudniu 2026 - gotowy build WebAssembly, więc własnego skryptu budowania nie trzeba). Czytnik (ok. 2 MB po kompresji) pobiera się dopiero przy pierwszym otwarciu rysunku. Jedna pozycja „Otwórz DXF / DWG” (Wstaw → Odniesienie, Wyjście, menu DXF na pasku; polecenia `DXFIN` i `DWGIN`); `Plik → Importuj plik…`, „Otwórz plik…” i plik upuszczony na okno przechodzą z plikiem `.dwg` do trybu 2D. Wczytywane: linie, polilinie z łukami, łuki, okręgi, elipsy, splajny, punkty, linie konstrukcyjne, teksty i teksty wielowierszowe (bez formatowania), wymiary (liniowe, dopasowane, promień, średnica, kątowe jako wymiar; pozostałe jako ich linie i tekst), kreskowania, wypełnienia, bloki i ich wstawienia (także w szyku i z atrybutami), tabele (jako blok), warstwy (nazwa, kolor, rodzaj linii, grubość, wł./wył., zamrożona, zablokowana, drukowana), kolory i grubości obiektów, jednostki pliku przeliczone na mm. Pomijane (wymienione w komunikacie według rodzaju): bryły 3D, regiony, powierzchnie, siatki, obrazy rastrowe, maski, rzutnie i obiekty z arkuszy, tolerancje geometryczne, multilinie, multiodnośniki. Uszkodzony plik daje komunikat. Przy okazji ten sam czytnik otwiera w 2D pliki DXF (wcześniej tylko krzywe na jednej warstwie), a zapis DXF zachowuje polskie litery i dokładne kolory - zapis i ponowne otwarcie dają ten sam rysunek. Testy: `tests/dwg.test.ts` (98 sprawdzeń), `tests/browser/dwg.real.mjs` (10 kroków, także na zbudowanej wersji). Licencja: `THIRD-PARTY-NOTICES.md`, `licenses/GPL-3.0.txt`. Pliki testowe z danych testowych LibreDWG (`tests/fixtures/dwg/README.md`): formaty 2000 i 2018.

- **23 - Siatka na bryłę: zrobione (czeka na sprawdzenie); nie przeniesione: powierzchnie swobodne i gwinty.**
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
    - **powierzchnie swobodne** (`freeform.py`, 413 linii: rozwinięcie płata na płaszczyznę i dopasowanie powierzchni B-spline) - obszary, do których nie pasuje płaszczyzna, walec, stożek, kula ani torus, zostają w bryle jako **płaskie trójkąty** (to tryb `--no-freeform` oryginału); karta mówi, ile takich obszarów zostało;
    - **gwinty** (`recovery/thread_kernel.py`, faza 5 - w zadaniu opcjonalna);
    - Meshmelt ma nowszy stan (54d72db, RC26 z 15.12) - nie użyty, przeniesiony jest stan 9689633.
  - **Sprawdzone dodatkowo na częściach z programu (STL z eksportu):** płyta z występem (7 płaskich + walec), otwór z zaokrąglonym brzegiem (zaokrąglenie jako ściana torusa, 32,8 tys. trójkątów, 0,9 s) - bez żadnych trójkątów w wyniku, objętość zgodna do 10⁻⁸.
  - **Znana słabość - narożniki kuliste:** płyta z **wszystkimi** krawędziami zaokrąglonymi (34,3 tys. trójkątów, 6,8 s) wychodzi jako zamknięta bryła o właściwej objętości (różnica 9·10⁻⁷), z 12 walcami i narożnikami na prawdziwych kulach, ale przy „biegunie” każdego narożnika (tam siatka z eksportu jest wachlarzem bardzo wąskich trójkątów) zostaje 7 wąskich obszarów jako płaskie trójkąty - razem 4888 z 34 348 trójkątów. Silnik uznaje te wąskie kliny za płaskie i nie dołącza ich do kuli; w oryginale takie miejsca przejmuje część „powierzchnie swobodne”, której tu nie ma. Do decyzji: przenieść `freeform.py`, sprawdzić nowszy stan Meshmelt (RC26) albo dopisać własną regułę dołączania takich klinów do sąsiedniej kuli.
  - **Ograniczenia zauważone przy pracy:** siatka musi być zamknięta (z dziurami - komunikat „najpierw ją napraw”); czas rośnie z liczbą trójkątów (zmierzone w node: część toczona 1,1 tys. trójkątów 0,3 s, 4,3 tys. 0,7 s, 8,6 tys. 1,1 s; siatek rzeźbionych z dziesiątkami tysięcy trójkątów nie mierzono); pełny zestaw testów tsx na czwartym buildzie jądra (15.12, po wszystkich zmianach punktu 23): 386 skryptów, 385 przechodzi; jedyny niezaliczony to `mouse` (znany próg szybkości 30 s, tu 51 s). `deps` i `planetary` przy czterech testach naraz nie zmieściły się w 25 minutach - puszczone osobno przechodzą (`planetary` 260/260).

## Propozycje (nie robione - do decyzji właściciela)
- **DWG na Androidzie**: skojarzenie plików `.dwg` z aplikacją wymaga zmiany w `android/` (manifest) i przebudowy APK - nie robione. W aplikacji plik DWG można otworzyć przez Plik → Importuj plik.
- **DWG: multiodnośniki, multilinie, tolerancje geometryczne, obrazy rastrowe** nie są wczytywane (są liczone w komunikacie). Multiodnośnik dałoby się zamienić na nasz odnośnik z tekstem.
- **DWG: arkusze (obszar papieru)** nie są wczytywane - tylko obszar modelu.
- **„Otwórz plik…” w przeglądarkach z własnym oknem wyboru pliku** (Chrome, Edge) nie dało się sprawdzić testem realnym (okno systemowe); ta sama droga jest sprawdzona przez Plik → Importuj plik.
- **Klawiatura numeryczna na ekranie przy myszy**: przy każdym polu rozmiaru (także na PC) otwiera się klawiatura numeryczna i potrafi zasłonić rysunek albo paletę. Propozycja: na komputerze z myszą domyślnie wyłączona (Ustawienia → Ekran → „Klawiatura numeryczna na ekranie").
- **Narzędzia rysunkowe zostają włączone po narysowaniu** (jak w szkicu 3D): żeby coś zaznaczyć, trzeba najpierw nacisnąć Esc - kliknięcie obiektu zaczyna nowy kształt. To może wyglądać jak „nie da się zaznaczyć". Propozycja: po zakończeniu kształtu klawiszem Enter/prawym przyciskiem odkładać narzędzie, albo pozwolić zaznaczać ramką, gdy narzędzie czeka na pierwszy punkt.
- **Odsuń na obie strony** (osobne narzędzie pod ▾) pyta jeszcze po staremu o odległość - ujednolicić z nowym Odsunięciem.
- **Przewodnik wideo w 2D**: sceny mają teraz Przytnij, Przedłuż i Odsunięcie; pozostałe narzędzia 2D mają tylko podpowiedź tekstową.
- **Okienko Przesuń w szkicu po Cofnij**: liczniki przesunięcia liczą od nowa (od zera), bo nie wiadomo, ile z dotychczasowej drogi cofnięto.
- **Koło skrótów w trybie 2D** (S) pokazuje ulubione albo stały zestaw - nie ma edycji na kole jak w 3D i w szkicu.
- **Etykiety po polsku**: „Scale" i „Pattern" tłumaczą się jako „Skaluj" i „Szyk" wszędzie, gdzie są rzeczownikiem; poprawione tylko przy kreskowaniu - warto przejrzeć pozostałe miejsca.
- **Testy realne 3D w drugiej przeglądarce**: testy 2D przechodzą w Chromium i w Firefoksie (`SG_BROWSER=firefox`); test 3D czyta kolory z obrazu i jest dostrojony tylko do Chromium. Nie sprawdzano Safari ani ekranów dotykowych.
- **Testy automatyczne zgłaszające błąd na tym komputerze - żaden nie pochodzi z tych zmian** (pełny zestaw 14.12: 377 z 381 skryptów przechodzi; silnik geometrii nie był ruszany):
  - `ribbontabs` („the ribbon is flush with the top and both sides") - test szuka w `style.css` tekstu z końcem linii `\n`; kopia robocza w Windows ma `\r\n` (git `autocrlf`). Z końcami linii jak w repozytorium przechodzi (216/0), na kodzie sprzed zmian zachowuje się tak samo. Propozycja: czytać plik z `.replace(/\r\n/g, "\n")`.
  - `mouse` („the shell in under 30 s") - próg szybkości, jak uprzedza ZADANIE-DLA-AGENTA.md (tu 51 s).
  - `mutate` (jedno „SLOW": zmiana w kroku 71 zaworu liczy się 36 s) - identycznie na kodzie sprzed zmian (35 s).
  - `simmechanism` („120 teeth on the driven gear") - próg 30 s: 31,8 s przy czterech testach naraz, 29,9 s na kodzie sprzed zmian puszczonym osobno.

> 14.12: punkty 23, 26, 27, 28 przekazane agentowi – ZADANIE-DLA-AGENTA-2.md; potem testy wszystkich narzędzi partiami po 50 – ZADANIE-TESTY-NARZEDZI.md (postęp w TESTY-NARZEDZI.md).
