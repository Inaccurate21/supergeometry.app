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

## Przekazanie – na czym skończono i jak kontynuować (stan 18.12.2026, po partii 3)

**Zrobione:** partia 1 (1–50, `touch-01.real.mjs`), partia 2 (51–100, `pen-02.real.mjs` + `ANALIZA-SPEN.md`), partia 3 (101–150, ustawienia aplikacji, `settings-03.real.mjs`) i 3b (151–168, ustawienia pod kołem zębatym, `settings-03b.real.mjs`) – wyniki w `TESTY-2.md`. Ostatnie wydanie: 1.10.42.0; poprawki z partii 3 czekają na wydanie (DO-ZROBIENIA, „Wykonane 2026-12-18”).

**Następna: partia 4 – opcje narzędzi, dogłębnie, pozycje od 169.** Spis: `node tests/browser/tool-options-inventory.mjs` → `test-shots/tool-options-inventory.json` (każde narzędzie menu 3D otwarte na prostopadłościanie: wybory z opcjami, przełączniki, liczby, okna dialogowe).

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
- `/t2b.log` w katalogu głównym kontenera – zostawić.
