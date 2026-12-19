# Zadanie: druga kolejka testów (dotyk i telefon, S Pen, ustawienia, opcje narzędzi)

Zlecone 17.12.2026 po zakończeniu pierwszej kolejki (382 narzędzia, `TESTY-NARZEDZI.md`). Postęp: `TESTY-2.md`.

## Co sprawdzamy
1. **Telefon i dotyk** – aplikacja na ekranie telefonu (390×844, pionowo i poziomo) i tabletu (1280×800, 800×1280), obsługiwana palcem: paski, menu, okna, szkic, bryły, gesty (jeden, dwa, trzy palce, przytrzymanie, podwójne dotknięcie), klawiatura numeryczna, 2D i rysunek.
2. **S Pen** – rysik: dotyk rysikiem, unoszenie nad ekranem, odrzucanie dłoni, „rysuje tylko rysik”, lupa, przycisk boczny (przy ekranie i z daleka) z każdym ustawieniem. Do tego **analiza kodu** (`ANALIZA-SPEN.md`): czy wszystko powinno działać na prawdziwym Galaxy z S Penem, co jest ryzykiem, czego nie da się sprawdzić bez urządzenia.
3. **Ustawienia aplikacji** – każda opcja (Więcej › Ustawienia aplikacji i ustawienia rysunku pod kołem zębatym): czy działa, czy zostaje po ponownym uruchomieniu, czy jest po polsku.
4. **Opcje narzędzi (dogłębnie)** – w oknie każdego narzędzia każda opcja i wariant, nie tylko podstawowe użycie.

## Jak
- Partie po około 50 pozycji, jedna partia = jeden commit + push, wpis w `TESTY-2.md` (postęp + spis z wynikiem i uwagami).
- Testy realne w `tests/browser/` jak w pierwszej kolejce. Dotyk i rysik są prawdziwymi zdarzeniami przeglądarki (CDP `Input.dispatchTouchEvent`, `Input.dispatchMouseEvent` z `pointerType: "pen"`), przed każdym dotknięciem sprawdzane `elementFromPoint`. Stan aplikacji tylko czytany.
- Przycisk boczny S Pena przekazuje aplikacja Android (`android/`), nie przeglądarka: test podaje go tak, jak robi to aplikacja Android (`sgPenButton`, `sgPenRemote`) – to jedyne „wejście z urządzenia” podawane wprost; opisane przy pozycjach.
- Wynik: `działa`, `poprawione`, `nie działa`, `nie dotyczy`. Małe poprawki (≤ ~30 linii, jedno miejsce) od razu, z testem; większe i zmiany wyglądu do `DO-ZROBIENIA.md` (do decyzji właściciela).
- Zasady z `ZADANIE-TESTY-NARZEDZI.md` obowiązują: nic nie wysyłamy na zewnątrz, nie scalamy zmian autora oryginału, nie zmieniamy wyglądu „przy okazji”, nie przerabiamy istniejących testów, żeby przeszły. Bez wydania bez zgody właściciela.

## Przekazanie – na czym skończono i jak kontynuować (stan 19.12.2026, po partii 16 – kolejka zakończona)

**Zrobione:** partia 1 (1–50, `touch-01.real.mjs`), 2 (51–100, `pen-02.real.mjs` + `ANALIZA-SPEN.md`), 3 i 3b (101–168, ustawienia, `settings-03.real.mjs`, `settings-03b.real.mjs`), 4–6 (169–326, opcje narzędzi menu 3D, `options-04.real.mjs` z listą `option-items.json`; `SG_FROM`/`SG_TO`/`SG_ONLY`), 7 (327–378, szkic: warianty rysowania i wartości ich kart, tekst, spirala, punkty z listy, projekt, wymiary, `sketch-07.real.mjs`), 8 (379–425, szkic: narzędzia edycji i karty zaznaczenia, `sketch-08.real.mjs`), 9 (426–446, szkic: OSNAP i Widok szkicu, `sketch-09.real.mjs`), 10 (447–487, tryb 2D: polecenia rysowania i ich opcje, `2d-10.real.mjs`), 11 (488–518, tryb 2D: polecenia zmian i zapytań, `2d-11.real.mjs`), 12 (519–539, tryb 2D: pomoce i okna, `2d-12.real.mjs`), 13 (540–559, okna spod „Więcej” i paski boczne, `more-13.real.mjs`), 14 (560–581, arkusz Rysunków dogłębnie, `drawing-14.real.mjs`), 15 (582–590, paski boczne i panele w głąb, `rails-15.real.mjs`), 16 (591–597, Złożenia i Render w głąb, `asm-render-16.real.mjs`) – wyniki w `TESTY-2.md`. Ostatnie wydanie: 1.10.42.0; poprawki z partii 3–16 czekają na wydanie (partia 9 bez poprawek) (DO-ZROBIENIA, „Wykonane 2026-12-18”).

**Druga kolejka zakończona (19.12.2026): wszystkie cztery części – telefon i dotyk (partia 1), S Pen (2), ustawienia (3, 3b), opcje narzędzi dogłębnie (4–16: menu 3D, szkic, tryb 2D, okna spod „Więcej”, arkusz Rysunków, paski boczne, Złożenia i Render).** Pozycje 1–597 w `TESTY-2.md`. Wzory testów na przyszłość: `more-13.real.mjs` (`walk()` – przejście po oknie), `drawing-14.real.mjs` (`walkMenu()` – każde podmenu prawego przycisku), `rails-15.real.mjs` i `asm-render-16.real.mjs` (skutek przełączników, pliki z pobrania, ZIP czytany z nagłówków). Lekcje z partii 14–16: Playwright porównuje `hasText` z tekstem bez odstępów między elementami („Kolor10›”) – wzorce bez `\s` na końcu; słowa dolnego paska są pisane wielkimi literami tylko stylem – wzorce z flagą `i`; Escape przy wyłączonym narzędziu zamyka cały rysunek; środek ściany to osobny punkt przyciągania – klikać obok; render „Szybki podgląd” HD trwa w teście do ~1,5 min.

### Partia 3 – jak była robiona (wzór dla następnych)

1. Serwer: `npx vite --host 127.0.0.1 --port 5179` w tle (testy używają `http://127.0.0.1:5179/`, zmiana przez `SG_URL`).
2. Spis ustawień: `node tests/browser/settings-inventory.mjs` → `test-shots/settings-inventory.json` (każdy wiersz Więcej › Ustawienia aplikacji, każda podstrona ›, ustawienia rysunku pod kołem zębatym; rodzaj: przełącznik, wybór, przyciski w rzędzie, suwak, strona, przycisk).
3. Z spisu ułożyć ok. 50 pozycji (101–150; jeśli ustawień jest więcej – partia 3b 151–…). Dla każdej opcji: (a) zmiana działa (widać skutek w aplikacji – czytać stan, nie wywoływać funkcji), (b) zostaje po przeładowaniu strony, (c) tekst po polsku (bez angielskich słów; nazwy własne jak „S Pen” wyłączone).
4. Nowy plik `tests/browser/settings-03.real.mjs` na wzór `pen-02.real.mjs` (pozycje `item(nr, opis, fn)`, `SG_ONLY=` do wybranych). Można sterować myszą (ustawienia to nie dotyk) – `lib.mjs` `click`, `drag`; tam gdzie ustawienie dotyczy dotyku/rysika – `touch.mjs`.
5. Na koniec: dopisać tabelę „Partia 3” i wiersz postępu w `TESTY-2.md`, poprawki do „Wykonane … NIE wydane” w `DO-ZROBIENIA.md`, większe sprawy do „Propozycje”. Commit + push na `claude/happy-davinci-qorzf6`. Pełne testy jednostkowe (bez wolnych: deps, planetary, simenclosure, simmechanism, mutate, constraintmatrix). **Wydanie tylko po pytaniu właściciela.**

### Czego się nauczyliśmy w partiach 1–3 (oszczędza czas)
- Animowany start (`#sg-splash`) zasłania × okna startowego przez ok. 1,2 s po wczytaniu: przed kliknięciem poczekać, aż zniknie (kliknięcie w niego tylko go kończy).
- Pola tekstowe aplikacji to edytowalne `span` (`[role="textbox"]`), nie `<input>`: wpisywać po kliknięciu, czytać `innerText`.
- Komunikaty (`sg.state().toasts`) są w źródłowej angielskiej wersji – to, co widzi człowiek (po polsku), czytać z `#toast`.
- Sprawdzanie angielskich słów: granice słów z literami Unicode (`(?<!\p{L})…(?!\p{L})`, flaga `u`), inaczej „przeglą-darkę” daje „dark”.
- Zapis pliku przez aplikację w Chromium idzie przez systemowe okno „Zapisz jako”: w teście usunąć `showSaveFilePicker` (init strony), wtedy jest zwykłe pobieranie.
- Puste miejsce do stuknięcia na tablecie wybierać z dala od bryły (rzut jej narożników + margines): stuknięcie w dolną krawędź prostopadłościanu zamienia prostokąt jego szkicu na linie (krok w historii cofania).
- Rozmiar interfejsu ≠ 100%: `touch.mjs` sprawdza położenie względem ekranu przy 100% – na powiększonej stronie dotykać według `visualViewport.width`.
- Okno ustawień przewija się wewnątrz: przed dotknięciem wiersza przewinąć jego pojemnik, aż element cały widoczny (`reach()` w `pen-02.real.mjs`), inaczej „covered by dialog-back”.
- Po nieudanej pozycji zamknąć `.app-settings` (w `catch` w `item()`), inaczej kolejne pozycje padają łańcuchowo. `SG_SHOT_DIR=` zapisuje `fail-<nr>.png`.
- Pozycje zależą od stanu poprzednich – uruchamianie samego podzbioru przez `SG_ONLY` może dawać fałszywe błędy; ostateczny wynik zawsze z pełnego przebiegu.
- Ustawienia zostają w `localStorage` – przed partią i po niej przywrócić domyślne (przeładowanie z czystym profilem przeglądarki), żeby testy jednej opcji nie psuły następnych.
- Szkic w widoku z góry otwiera się od razu na ścianie (bez wyboru XY); Enter kończy rysowaną linię, nie szkic (szkic zamyka Wyjdź albo ✓ `button.sn-done`, gdy nic nie narysowano). Próbne szkice cofać (`#undo-btn`), bo zasłaniają ścianę.
- Rysik przez CDP nie przesuwa `<input type=range>` (ograniczenie narzędzia, nie aplikacji) – suwaki ustawiać myszą/palcem albo dotknięciem w miejsce na suwaku.
- `touch.mjs` `openTouch` wstrzykuje czcionkę Roboto (jak na telefonie właściciela); `o.font === false` wyłącza.
- Testy szybkości `mouse` (próg 30 s) i `dragspeed` (ok. 24 ms przy progu 20 ms, regresja u autora od 0.7.21) nie przechodzą na tej maszynie – znane, nie naprawiać.
- Nie zmieniać plików `src/` (ani `pl.json`) w czasie testu w przeglądarce: serwer Vite przeładowuje stronę i test pada („Execution context was destroyed”). Poprawki wprowadzać między przebiegami.
- Szkic: przy domyślnym przybliżeniu siatka przyciąga co 5 mm – klikać w wielokrotności 5. Stan szkicu czytać z `window.sg.app.tool` (`entities`, `plane`, `pts`, `locks`); `sg.step(editing)` jest puste, dopóki szkic nie ma kroku w historii.
- Wartości, które „podążają” za kursorem (Długość, Kąt przy rysowaniu): przed kliknięciem słowa karty najpierw przesunąć kursor na dolny pasek – w drodze przez widok wartość zmienia szerokość i słowa się przesuwają (kliknięcie trafia w sąsiada). Kierunek kształtu bierze się z położenia kursora: gdy ma znaczenie, wpisywać z klawiatury przy kursorze (liczba, Tab, liczba, Enter).
- Okno narzędzia (np. Tekstu) może zasłonić słowa dolnego paska – wpisać w polu okna (Enter w oknie = Gotowe).
- Tryb 2D: kliknięcie w miejscu, które niczego nie łapie, zostawia punkt „próbny” (pola Długość/Kąt z fokusem) – następne kliknięcie albo Enter go zatwierdza; Enter w trakcie kończy jednak linię/polilinię, więc w środku kształtu zatwierdzać następnym kliknięciem. Pole wymiaru przy punkcie próbnym zasłania bliskie punkty – klikać w odstępach ok. 40 mm. Współrzędne („15,10”) wpisywać w linii poleceń (`.d2-cmd-in`), nie przy kursorze (tam trafiają do pola Długość). Kliknięty punkt łapie śledzenie biegunowe (30°) i nie trafia dokładnie w liczby całkowite – dokładne wymiary wpisywać.
- Tryb 2D: po wpisaniu polecenia w linii poleceń lista historii zasłania przyciski pytania – opcję wybierać jej klawiszem wpisanym w linii poleceń. Okno Drukuj ma klasę `plot-win`, okno OSNAP to kafelki (przyciski z nazwą trybu), menu ⚙ to `#ctx-menu button.ctx-row`.
- Silnik opcji (`options-04.real.mjs`): `SETUP[narzędzie]` – `picks` (także `slotN`: N-te słowo-pole karty), `afterChoice` (wskazania po wyborze opcji), `shape` (nadanie kształtu przed ✓), `numbers` (wartości do wpisania, klucz po angielsku), `optionValues`; `EXPECT`/`EXPECTN`/`NOTHING` – słuszne odmowy.
- `/t2b.log` w katalogu głównym kontenera – zostawić.
