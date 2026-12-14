# Zadanie dla agenta: poprawki 24, 25, 29–36 + pełne testy w prawdziwej przeglądarce

Przekazanie pracy z 14.12.2026. Właściciel projektu oddaje to zadanie innemu agentowi. Poprzedni agent będzie tylko **sprawdzał** wynik.
Pełna lista zgłoszeń jest w `DO-ZROBIENIA.md`. Ten plik mówi, **co** zrobić, **gdzie** w kodzie i **jak** to sprawdzić.

---

## 0. Zasady (obowiązują bezwzględnie)

- **Język**
  - Do właściciela piszemy **zawsze po polsku**.
  - Kod, komentarze i teksty w interfejsie są po angielsku. Tłumaczenia trafiają do `src/i18n/pl.json`, obsługuje je `tr()`.
- **Gałąź:** `claude/happy-davinci-qorzf6`. Push: `git push -u origin claude/happy-davinci-qorzf6`. Nie pushuj na inne gałęzie.
- **Stopka commita** (dokładnie tak):
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_016dDMVt9SkXurSqo5uHvRSF
  ```
  Jeśli Twoja sesja dostała własną stopkę, użyj swojej.
- **Identyfikatory modeli:** nigdy nie wpisuj ich do commitów ani do plików.
- **Wydanie:** NIE wydawaj nowej wersji (1.10.38.0) i NIE scalaj niczego z autorem bez zgody właściciela. Na końcu zapytaj.
- **Licencje i nazwy:**
  - Żadnych rzeczy chronionych patentami: generative design, synchronous technology.
  - Własne nazwy i własne algorytmy. W notatkach wydania nie wymieniamy nazw innych programów.
- **Zakres:** zmieniamy tylko to, co jest na liście poniżej. Nowe pomysły zapisz w `DO-ZROBIENIA.md` jako propozycje.
- **Nowe funkcje:** właściciel chce do nich testy i, tam gdzie ma to sens, scenę przewodnika wideo (`src/ui/toolDemo.ts`).
- **Pamięć użytkownika:** jeśli dopisujesz wartość do pamięci użytkownika (localStorage), sprawdź, że ma rozsądny domyślny stan.

## 1. Dlaczego „testy przechodziły, a u właściciela nie działa”

Wcześniejsze testy przeglądarkowe klikały przyciski przez `page.evaluate(() => el.click())`. To **nie jest** prawdziwe kliknięcie:

- omija sprawdzanie, czy element jest widoczny i nie jest przykryty, np. przez `.d2-ws`, okienko, pasek albo `pointer-events`;
- omija zdarzenia `pointerdown` i `pointerup`, które w aplikacji często „połykają” kliknięcia, np. przy przesuwaniu okien albo przez `stopPropagation`;
- nie przechodzi przez fokus i klawiaturę tak, jak robi to człowiek.

**Od teraz testy realne robimy tylko przez:**

- `page.mouse.move/down/up/click(x, y)`, `page.locator(...).click()` (bez `force: true`) i `page.keyboard.type/press`;
- współrzędne z `boundingBox()`; przed kliknięciem sprawdź `document.elementFromPoint(x, y)`, czy pod punktem naprawdę jest ten przycisk;
- ocenę skutku **na ekranie**: zrzut i stan DOM lub rysunku po akcji. Nie wywołuj funkcji programu bezpośrednio.

## 2. Środowisko testowe

- **Serwer:** `npm run build` i potem `npx vite preview --port 5179 --host`. Można też `npm run dev -- --port 5179`.
- **Przeglądarka:** Chromium i Playwright są zainstalowane. `require('playwright')` działa, `chromium.launch()` nie potrzebuje opcji.
- **Okno:** jak PC, `viewport: { width: 1600, height: 900 }`, mysz, bez dotyku.
- **Start aplikacji:**
  1. Zamknij ekran startowy i pytanie o samouczek (Esc albo przycisk „Nie/Później”) prawdziwym kliknięciem.
  2. Tryb 2D: przycisk `.mode-2d` przy nazwie projektu.
  3. Obszar rysunku 2D to `svg.d2-svg`. Wiersz poleceń: `.d2-cmd-in` (najpierw kliknij w niego). Pasek pytania: `.d2-ask`.
- **Zrzuty:** zapisuj do `test-shots/` (nie commituj ich; dopisz folder do `.gitignore`, jeśli trzeba). Do raportu wybierz najważniejsze.
- **Błędy strony:** łap `page.on('pageerror')` i `console.error`. Każdy błąd w konsoli to błąd do zgłoszenia.
- **Skrypty testów realnych:** umieść w `tests/browser/` jako pliki `*.real.mjs`. Uruchamia się je ręcznie przez `node`, a nie w zestawie tsx. Dzięki temu da się je powtórzyć.

## 3. Poprawki do zrobienia

Numery są takie same jak w `DO-ZROBIENIA.md`. Wskazówki do kodu podają miejsca startowe, a nie gotowe rozwiązanie.

### 24. Okienko warstw 2D – nie działa ⋯, „Nowe”, inne opcje ani zamknięcie
- **Kod:**
  - `src/draft2d/workspace.ts`: `renderLayers()` (około linii 2890). Przyciski `New` (`newLayer`) i `⋯` (`layerMore(e.clientX, e.clientY)`).
  - Okienko to odpinana paleta (`makePal`, `edgeOf`, przesuwanie za tytuł). `src/ui/winResize.ts` obsługuje zmianę rozmiaru.
- **Podejrzenie:** `pointerdown` palety (przesuwanie lub zmiana rozmiaru) przechwytuje wskaźnik (`setPointerCapture`) albo robi `preventDefault`/`stopPropagation`, więc `click` nie dochodzi do przycisków. Możliwe też, że okienko jest przykryte warstwą o wyższym `z-index`.
- **Gotowe, gdy:** prawdziwe kliknięcie myszą (1600×900) w każdy przycisk okienka warstw działa:
  - „Nowe” dodaje warstwę;
  - ⋯ otwiera menu i każda pozycja menu działa;
  - przełączniki przy warstwie (widoczność, blokada, kolor) działają;
  - „×” zamyka okienko.
- To samo sprawdź w palecie Właściwości i w każdym innym przesuwanym okienku 2D (to był punkt 12).

### 25. 2D Przesuń nie bierze zaznaczonych obiektów
- **Kod:**
  - `src/draft2d/commands.ts`: `MOVECOPY` (`const MOVE = MOVECOPY("MOVE", ["M"], "Move", false)`, około linii 1101).
  - Wybór obiektów jest w pytaniach „objects” (`askers.ts`) i w `workspace.ts`, gdzie trzeba przekazać bieżące zaznaczenie.
- **Gotowe, gdy:**
  - zaznaczam ramką lub kliknięciem kilka obiektów, potem klikam przycisk Przesuń na wstążce i od razu pyta o punkt bazowy, bez ponownego zaznaczania;
  - to samo przy wpisaniu `M` w wiersz poleceń;
  - to samo dla Kopiuj, Obróć, Skaluj, Lustro, Usuń.

### 29. 2D Przytnij (i Przedłuż) w trybie szybkim, jak w programach CAD
- **Kod:**
  - `src/draft2d/commands.ts`: `TRIMEXT` (około linii 1260), `TRIM` i `EXTEND`;
  - `src/draft2d/ops.ts`: `trimmedPart(e, cutters, q, blocks)`;
  - podgląd pick w `workspace.ts` (`pick` z opcją `preview`).
- **Ma działać tak:**
  1. Uruchamiam Przytnij. NIE pyta o krawędzie tnące i nic nie trzeba potwierdzać. Krawędziami tnącymi są **wszystkie** obiekty rysunku: zwykłe, przerywane, konstrukcyjne, łuki, okręgi i polilinie.
  2. Najeżdżam na fragment linii. Fragment między najbliższymi przecięciami robi się czerwony i przerywany.
  3. Klikam. Fragment znika. Narzędzie zostaje włączone, więc mogę ciąć dalej. Esc albo Enter kończy.
  4. „Nożyczki”: wciskam mysz w pustym miejscu i przeciągam. Rysuje się linia cięcia, a wszystkie przecięte nią fragmenty od razu podświetlają się na czerwono. Po puszczeniu myszy wszystkie znikają.
  5. Shift+klik albo opcja w pasku przełącza na Przedłuż i z powrotem, jak w programach CAD.
  6. Fragment bez przecięć: cała linia znika (ucinamy całość).
  7. Opcja „Krawędzie tnące” zostaje dostępna, ale nie jest domyślna.
- **Przedłuż (EXTEND) ma działać lustrzanie:** najechanie na koniec linii pokazuje na zielono przedłużenie do najbliższego obiektu, a klik przedłuża. Przy „nożyczkach” przedłużają się wszystkie przecięte linie.
- Cofnij (Ctrl+Z) cofa każde cięcie osobno.

### 30. Szkic 3D – Przytnij ma podświetlać fragment przed kliknięciem
- **Kod:** `src/tools/sketch.ts`, `previewTrim(c)` wołane z `previewJoin` (dodane w 1.10.37.0). U właściciela podświetlenia nie widać.
- **Sprawdź, czy:**
  - podgląd w ogóle się rysuje, czyli czy jest dodawany do sceny i czy przechodzi test głębi, kolor i grubość;
  - działa przy ruchu myszy bez wciśniętego przycisku (hover), a nie tylko podczas przeciągania;
  - zachowanie jest takie samo jak w punkcie 29: czerwony fragment do ucięcia, klik ucina, narzędzie zostaje.

### 31. Koło skrótów (S) – edycja także w szkicu i narzędzia szkicu na kole
- **Kod:** `src/app.ts` `openRadialAt` (około linii 1083). Poza trybem zaznaczania (`!inSelect`, np. w szkicu) koło dostaje `currentTools()` bez `this.radialOwn()`, więc nie ma edycji (✎, przytrzymanie).
- **Do zrobienia:** w szkicu koło ma być osobnym, własnym zestawem (np. `RadialOwn` z kluczem „sketch”), edytowalnym tak samo jak poza szkicem. Lista do dodania ma zawierać narzędzia szkicu: Przytnij, Przedłuż, Odsuń, Zaokrąglij, Linia, Okrąg, Prostokąt, Wymiar i inne.
- **Gotowe, gdy:** w szkicu wciskam S, edytuję koło (dodaję Przytnij), zamykam i otwieram ponownie: Przytnij jest na kole i działa.

### 32. 2D Przedłuż w ogóle nie działa
Naprawić razem z punktem 29 i sprawdzić osobno na kilku przypadkach: linia do linii, linia do łuku, łuk do linii.

### 33. 2D Przerwij pyta o kąt – niepotrzebne
- **Kod:** `src/draft2d/commands.ts`: `BREAK` (około linii 1461) i `BREAKATPOINT`.
- **Prawdopodobna przyczyna:** pytanie o punkt idzie przez pola długość/kąt (`dyn`). Takie punkty mają mieć `free: true` (opcja Ask z 1.10.37.0: bez pól długości/kąta i bez „tent”).
- **Gotowe, gdy:** Przerwij pyta tylko o obiekt i punkt(y) przerwania, bez pola kąta. Przerwij w punkcie pyta o obiekt i jeden punkt.

### 34. 2D Odsunięcie – prościej
- **Kod:** `src/draft2d/commands.ts`: `OFFSET` (około linii 1207). Dziś pyta „Odległość odsunięcia <5>” z przyciskami „Przez punkt / Zachowaj 5 / Anuluj”.
- **Ma działać tak:**
  1. Jeśli coś jest zaznaczone, odsuwamy to. Jeśli nie, klikam linie, a Enter kończy wybór.
  2. Pole odległości jest od razu aktywne z ostatnią wartością zaznaczoną. Mogę wpisać nową albo zostawić.
  3. Strona wynika z położenia kursora i jest podgląd na żywo.
  4. Klik albo Enter zatwierdza.
  5. Narzędzie zostaje włączone dla następnych linii z tą samą odległością.
  6. Nie ma żadnych przycisków do klikania przy każdym użyciu. Opcje „Przez punkt” i „Obie strony” są dostępne w wierszu poleceń albo pod strzałką odmian.

### 35. Okienko z pytaniem przy narzędziach – przebudowa
- **Kod:** `src/draft2d/workspace.ts`: `askBar` (`.d2-ask`, `.d2-ask-text`, `.d2-ask-hint`, `.d2-ask-btns`, około linii 290 i 537); style w `src/style.css` (`.d2-ask*`). Podobne panele w 3D (`ui.panel` z przyciskami Gotowe) sprawdź pod kątem tego samego problemu.
- **Ma być tak:**
  - podpowiedź zostaje, ale lżejsza: mały pasek przy kursorze albo nad dolnym paskiem, półprzezroczysty, nie zasłania rysunku i nie przechwytuje kliknięć poza swoimi przyciskami;
  - **nigdy** nie trzeba klikać „Gotowe” ani wybierać opcji, żeby narzędzie zaczęło działać: wartość domyślna jest przyjmowana sama, klik w rysunek i pisanie działają od razu, a Enter albo prawy przycisk zatwierdza;
  - opcje są jako małe przyciski lub skróty literowe, tylko dla chętnych.
- **Gotowe, gdy:** przejście przez Linię, Okrąg, Prostokąt, Przytnij, Odsuń, Przesuń, Kopiuj, Obróć, Skaluj, Lustro, Zaokrąglij, Fazuj, Kreskuj i Wymiar nie wymaga ani jednego kliknięcia w okienko pytania.

### 36. 3D Przesuń – wartości w okienku na żywo
- **Kod:** `src/tools/bodyMoveWindow.ts` (`BodyMoveWindow`, pola `.sk-move-num`); `TransformOp` w `src/tools/ops.ts` (uchwyty, przeciąganie).
- **Gotowe, gdy:** podczas przeciągania strzałki lub pierścienia uchwytu pola X/Y/Z, odległości i kąta w okienku zmieniają się na bieżąco, w każdej klatce lub co kilkadziesiąt ms. Po puszczeniu pokazują wartość końcową. Pole, w którym właśnie piszę, nie jest nadpisywane.

## 4. Testy – co i jak sprawdzić

Wszystko **realnie** (sekcja 1), w oknie 1600×900. Każdy punkt ma swój krok w `tests/browser/*.real.mjs`, zrzut i wynik: **działa / nie działa / poprawione**.

### 4a. Nowe poprawki
Punkty 24, 25, 29–36 według kryteriów „Gotowe, gdy” powyżej.

### 4b. Ponowne sprawdzenie wydania 1.10.37.0
Punkty 1–22 z `DO-ZROBIENIA.md`, sekcja „Zgłoszone 2026-12-12”. Krótko, co kliknąć i czego oczekiwać:

| Nr | Co sprawdzić (realnie) |
|---|---|
| 1 | Zaznacz obiekty, potem Przesuń: od razu pyta o punkt bazowy (= punkt 25) |
| 2 | 3D: Zaokrąglenie, stuknięcie w ścianę dodaje najbliższą krawędź. Panel „Stuknięcie w ścianę: Wszystkie krawędzie” dodaje wszystkie. Wybór jest zapamiętany |
| 3 | Nazwy warstw po polsku w okienku warstw i na liście we wstążce |
| 4 | ⋯ w okienku warstw otwiera menu (= punkt 24) |
| 5 | Linie konstrukcyjne: pomarańczowe i przerywane. Polecenie/przycisk „Konstrukcyjne”: rysowanie od razu i zamiana zaznaczonych |
| 6 | Ustawienia → „Powiększenie na skok kółka”: zmiana suwaka zmienia skok kółka w 2D i 3D |
| 7 | Wiersz poleceń na dolnym pasku: nieaktywny do kliknięcia. Po kliknięciu wpisz `L`, Enter, punkty `0,0`, `100,0`: linia powstaje. Przełącznik w menu pomocy chowa i pokazuje wiersz |
| 8 | Kreskowanie: panel z podglądem wzorów, skala i kąt. Zaznaczenie gotowego kreskowania pozwala je zmienić we Właściwościach |
| 9 | Strzałka ▾ przy Okręgu (i Łuku, Prostokącie…) pokazuje odmiany. Wybór działa i zostaje na przycisku |
| 10 | Zaznaczony odnośnik lub wymiar: we Właściwościach zmiana wielkości i rodzaju strzałki, czcionki i koloru działa na zaznaczonym obiekcie |
| 11 | Chmurka: opcje narożniki, odręczna, okrągła, wokół obiektu, długość łuku, odwrócona |
| 12 | Każdy przycisk w każdym przesuwanym okienku 2D reaguje na pierwsze kliknięcie |
| 13 | Wymiar: klik w linię daje jej długość, klik w okrąg daje średnicę/promień, dwa punkty dają odległość. Bez pytania o kąt i długość |
| 14 | Szybki pomiar: wartości pod kursorem, bez pytań o kąty |
| 15 | Po wpisaniu długości kursor NIE przechodzi sam do kąta. Przejście tylko klawiszem Tab |
| 16 | Kropka przy kursorze, gdy wybrane jest narzędzie |
| 17 | Przytnij: podgląd fragmentu przed kliknięciem, w 2D i 3D (= punkty 29 i 30) |
| 18 | Podświetlanie obiektów pod kursorem także przy wybranym narzędziu |
| 19 | Karta „Wstaw” na wstążce z blokami, obrazem, DXF, tabelą, tekstem |
| 20 | Pomiary: promień, kąt, suma długości, odległość, pole |
| 21 | Własna czcionka (dodanie pliku .ttf) działa w tekście. Zapis i wybór stylu wymiarów |
| 22 | Odnośnik wielokrotny: dodaj i usuń strzałkę. Grupa: grupuj, rozgrupuj, dodaj/usuń z grupy, nazwa, wybieralna |

### 4c. Zestaw automatyczny
Po testach realnych uruchom wszystkie `tests/*.test.ts`. To osobne skrypty tsx, nie vitest.

- Polecenie: `npx tsx tests/<nazwa>.test.ts`. Najlepiej po 3–4 naraz (`xargs -P4`).
- Część plików nie wypisuje podsumowania. Sprawdzaj linie zaczynające się od `FAIL` i kod wyjścia.
- Znane: `mouse.test.ts` („shell in under 30 s”) na wolnej maszynie trwa 40–50 s. To próg szybkości, nie błąd.
- `npx tsc --noEmit -p .` musi przejść bez błędów.

## 5. Po pracy

1. Dopisz nowe teksty do `src/i18n/pl.json` (indent 1, `ensure_ascii=False`, bez zmiany kolejności istniejących kluczy).
   - Klucze pytań 2D zapisuj **bez** części w `[nawiasach]`, bo `trPrompt` je obcina.
2. W `DO-ZROBIENIA.md` oznacz zrobione punkty, np. „ZROBIONE (czeka na sprawdzenie)”.
3. Przygotuj wpis „Co nowego” dla 1.10.38.0 w `src/ui/updates.ts` (nasz wpis z polem `version` na górze, po angielsku, z tłumaczeniami w `pl.json`). Bez nazw innych programów. **Nie wydawaj**: podbicie `appVersion`, paczkę i gałąź `updates` zrobi poprzedni agent po zgodzie właściciela.
4. Commit i push na `claude/happy-davinci-qorzf6`.
5. Raport po polsku dla właściciela:
   - tabela punktów 1–22 i 24–36 z wynikiem;
   - lista zmienionych plików;
   - wyniki testów automatycznych;
   - ścieżki do skryptów `tests/browser/*.real.mjs`;
   - najważniejsze zrzuty.

## 6. Czego NIE ruszać
- Punkty 23 (mesh2cad), 26 (DWG), 27 (podpowiedzi poleceń), 28 (ZOOMFACTOR): poza tym zadaniem.
- Scalanie z autorem oryginału, wydania, gałąź `updates`, Netlify (zablokowany do około 24.12).
- Codzienne sprawdzanie zmian u autora i w Meshmelt (19:00) robi poprzedni agent.
