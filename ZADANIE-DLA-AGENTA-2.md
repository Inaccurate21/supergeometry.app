# Zadanie dla agenta (2): punkty 28, 27, 26, 23

Przekazanie z 14.12.2026, ciąg dalszy po `ZADANIE-DLA-AGENTA.md`, czyli po wydaniu 1.10.38.0.
Zasady pracy, środowisko testowe i sposób testowania w prawdziwej przeglądarce są takie same jak tam: sekcje 0, 1 i 2 oraz `tests/browser/README.md`.
Gdy skończysz to zadanie, przejdź do **`ZADANIE-TESTY-NARZEDZI.md`**: testy wszystkich narzędzi w partiach po 50.

---

## 0. Najważniejsze zasady (skrót)

- **Język:** do właściciela piszemy **po polsku**. Kod, komentarze i teksty interfejsu są po angielsku, tłumaczenia trafiają do `src/i18n/pl.json`.
- **Gałąź:** `claude/happy-davinci-qorzf6`, push przez `git push -u origin claude/happy-davinci-qorzf6`.
- **Commity:**
  - stopka `Co-Authored-By: Claude <noreply@anthropic.com>` oraz `Claude-Session: …` (link Twojej sesji);
  - **bez nazw i identyfikatorów modeli** w commitach i plikach (prośba właściciela);
  - commit i push **po każdym punkcie** (28, 27, 26, 23 osobno), żeby praca nie przepadła przy przerwie.
- **Wydanie:** **NIE wydawaj** nowej wersji bez zgody właściciela. Na końcu zapytaj, czy wydać 1.10.39.0. Wpis „Co nowego” możesz przygotować w `src/ui/updates.ts`.
- **Notatki i nazwy:** w notatkach wydania nie wymieniamy nazw innych programów. Nie używamy logo ani znaków towarowych innych firm.
- **Testy:** każda nowa funkcja dostaje test tsx (`tests/*.test.ts`) **i** test realny w przeglądarce (`tests/browser/*.real.mjs`). Tam, gdzie ma to sens, także scenę przewodnika wideo (`src/ui/toolDemo.ts`).
- **Oszczędność:** kolejność jest od najmniejszego zadania. Jeśli zabraknie czasu lub kontekstu, zostaw stan w `DO-ZROBIENIA.md` („w toku: …, zrobione: …, następny krok: …”), zrób commit i push.

---

## 28. Polecenie ZOOMFACTOR w wierszu poleceń 2D (małe)

- **Co:** wpisanie `ZOOMFACTOR` (alias `ZF`) pyta o wartość 3–100 i ustawia to samo co suwak „Powiększenie na skok kółka” w Ustawieniach.
  - Ustawienie: `settings.value.zoomFactor`, domyślnie 50.
  - Zapis przez mechanizm ustawień, czyli tak, jak robi to suwak w `src/ui/panels.ts`.
- **Kod:**
  - polecenia: `src/draft2d/commands.ts` (`COMMANDS`, pomocnik `simple(...)` albo pełny `CommandDef` z pytaniem liczbowym);
  - kółko: `wheelRate()` w `src/view/input.ts`.
- **Gotowe, gdy:**
  - `ZOOMFACTOR` → wpis `20` → Enter zmienia skok kółka w 2D i w 3D;
  - suwak w Ustawieniach pokazuje 20;
  - po przeładowaniu strony wartość zostaje;
  - pytanie pokazuje bieżącą wartość jako domyślną (`<50>`).

## 27. Podpowiadanie poleceń w wierszu poleceń 2D (średnie)

- **Co:** podczas pisania w `.d2-cmd-in` (wiersz poleceń na dolnym pasku) nad wierszem pojawia się lista pasujących poleceń, jak w programach CAD.
  - **Dopasowanie:** po nazwie polecenia i aliasach (np. `L` → LINE, `TR` → TRIM). Dokładny alias jest pierwszy, potem polecenia zaczynające się od wpisanego tekstu, a na końcu takie, które go zawierają.
  - **Wiersz listy:** ikona polecenia, nazwa (np. `TRIM`), aliasy szarym kolorem i polska nazwa (`tr(label)`).
  - **Wybór:** strzałki ↑/↓, Tab albo Enter wybiera, kliknięcie myszą też, Esc zamyka listę.
    - Enter bez ruszania strzałek wykonuje to, co wpisano, jeśli to dokładna nazwa lub alias. Jeśli nie, wykonuje pierwszą podpowiedź.
  - **Opcje bieżącego pytania:** gdy narzędzie pyta (np. „Następny punkt [Zamknij/Cofnij]”), lista podpowiada też te opcje. Wybór opcji działa jak kliknięcie jej przycisku.
  - **Historia:** ostatnio użyte polecenia są wyżej, gdy pasują tak samo dobrze. Przy pustym wierszu ↑ przegląda historię.
  - Lista nie zasłania pola wpisywania i mieści się na ekranie, także na telefonie.
- **Kod:**
  - `src/draft2d/workspace.ts`: `cmdIn` / `.d2-cmd`, `cmdPlace`, `enter(t)`, `.d2-cmd-log`;
  - polecenia i aliasy: `COMMANDS` + `MORE_COMMANDS` (`src/draft2d/more.ts`);
  - opcje pytania w `pending.prompt` (nawiasy kwadratowe) oraz przyciski `.d2-ask-btns`;
  - style w `src/style.css` (`.d2-cmd*`).
- **Gotowe, gdy (test realny):**
  - wpisuję `tr` i widzę TRIM na górze listy, Enter uruchamia Przytnij;
  - wpisuję `cir`, strzałką w dół wybieram drugą pozycję, Tab uruchamia ją;
  - w trakcie Linii wpisuję `z` i podpowiada „Zamknij”;
  - Esc zamyka listę bez anulowania narzędzia.

## 26. Otwieranie plików DWG przez LibreDWG (duże)

Właściciel zmienił 13.12 wcześniejszą zasadę „bez DWG”.

- **Biblioteka:** **LibreDWG** (projekt GNU, licencja GPLv3, zgodna z naszą AGPL v3) w wersji dla przeglądarki (WebAssembly).
  - Najpierw sprawdź, czy jest gotowa paczka npm z buildem wasm i aktywnym utrzymaniem (np. `@mlightcad/libredwg-web` lub podobna). Sprawdź licencję paczki i jej zależności.
  - Jeśli gotowej nie ma, zbuduj wasm z oficjalnych źródeł LibreDWG (emscripten) skryptem w `scripts/` i opisz to w `THIRD-PARTY-NOTICES.md`.
  - **Bez zamkniętych bibliotek** (żadnych firmowych SDK DWG). Bez logo i znaków towarowych innych programów.
- **Ładowanie:** biblioteka ładuje się **dopiero przy otwieraniu pliku DWG** (dynamiczny `import()`), żeby nie powiększać startu aplikacji. Pokaż postęp wczytywania.
- **Gdzie w programie:**
  - **Tryb 2D:** obok „Otwórz DXF” (`DXFIN`, `src/draft2d/commands.ts` ok. linii 2456, `dxfIn()` w `workspace.ts`) dodaj „Otwórz DWG” (`DWGIN`) w karcie Wstaw → Odniesienie i w Wyjście. Najprościej jedna pozycja „Otwórz DXF/DWG”, która rozpoznaje plik po zawartości i rozszerzeniu.
  - **3D / ogólne otwieranie plików:** `src/io/insert.ts` (lista rozszerzeń i limity `FILE_MAX`). Plik `.dwg` otwarty z menu Plik lub upuszczony przechodzi do trybu 2D z tym rysunkiem.
  - **Android:** rejestracja typu pliku tylko, jeśli bez zmian w `android/`. W przeciwnym razie zapisz to jako osobną propozycję, bo zmiana w `android/` wymaga przebudowy APK.
- **Co wczytać** (zamiana obiektów DWG na nasze `Ent2D`, tak jak robi to import DXF w `src/io/dxf.ts`, `primDXF`):
  - linie, polilinie (LWPOLYLINE, POLYLINE z wybrzuszeniami), łuki, okręgi, elipsy, splajny i punkty;
  - teksty (TEXT, MTEXT – bez zaawansowanego formatowania), wymiary (jako wymiar, a jeśli się nie da – jako ich linie i tekst), kreskowania, wstawienia bloków (INSERT z blokami);
  - warstwy (nazwa, kolor, rodzaj linii, wł./wył.), kolory obiektów i rodzaje linii (ciągła/przerywana);
  - jednostki rysunku (`$INSUNITS`) przeliczone na mm.
- **Ograniczenia:**
  - **tylko odczyt**, zapis zostaje w DXF;
  - po wczytaniu pokaż jasny komunikat, czego nie udało się wczytać (np. „Pominięto: 3 bloki dynamiczne, 2 obrazy rastrowe”);
  - uszkodzony albo nieobsługiwany plik daje komunikat, a nie biały ekran.
- **Licencja:** dopisz LibreDWG (autorzy: projekt GNU LibreDWG / Free Software Foundation, licencja GPLv3, link do źródeł) do `THIRD-PARTY-NOTICES.md` i pełny tekst GPLv3 do `licenses/`. To jest pokazywane w Więcej → O programie.
- **Pliki testowe:**
  - użyj małych, wolnych od praw plików DWG (np. z przykładów LibreDWG, sprawdź ich licencję) w `tests/fixtures/dwg/`;
  - co najmniej jeden starszy format (R2000) i jeden nowszy (R2018), jeśli dostępne.
- **Gotowe, gdy:**
  - otwieram przykładowy DWG z menu i rysunek pojawia się w 2D z poprawnymi warstwami, kolorami i wymiarami w mm;
  - zoom „do zakresu” pokazuje całość;
  - pojawia się komunikat o pominiętych obiektach;
  - zapis do DXF i ponowne otwarcie dają ten sam rysunek;
  - test tsx sprawdza zamianę na `Ent2D` (liczba i rodzaje obiektów), a test realny – otwarcie pliku przez okno wyboru (`page.setInputFiles`) i zrzut.

## 23. Zamiana siatki na bryłę – przeniesienie silnika mesh2cad (największe)

- **Skąd:** projekt Meshmelt (`https://github.com/camchatt/meshmelt`), **tylko** folder `mesh2cad/` (licencja MIT, © 2026 gregfranco) i `recovery/thread_kernel.py` (Apache-2.0, z cq_warehouse, © 2021 Gumyr).
  - Reszty Meshmelt (interfejs, `converter_app`, pozostałe pliki `recovery/`) **nie wolno kopiować**, bo jest „wszelkie prawa zastrzeżone”. Wolno się najwyżej wzorować na pomysłach, pisząc własny kod.
  - Dane autorów i licencje są już w `THIRD-PARTY-NOTICES.md` i `licenses/`. Po przeniesieniu popraw tam zdanie „being brought in” na opis gotowej funkcji.
  - Ostatnio sprawdzony stan Meshmelt jest w punkcie 23 `DO-ZROBIENIA.md` (commit 9689633, RC23). Przenoś z tego stanu, chyba że codzienne sprawdzanie dopisało nowszy.
- **Co to robi:** z siatki trójkątów (STL/OBJ/3MF) odtwarza gładką, edytowalną bryłę.
  - Dzieli siatkę na obszary (`segment.py`).
  - Dopasowuje do nich płaszczyzny, walce, stożki, kule, tory i powierzchnie swobodne (`fit.py`, `freeform.py`).
  - Liczy krawędzie z przecięć (`intersections.py`) i składa bryłę B-rep (`brep.py`).
  - W sumie to ok. 4100 linii Pythona (`brep.py` 1778, `fit.py` 808, `segment.py` 762, `freeform.py` 413, `intersections.py` 135, `shared_stock.py` 119, `__main__.py` 131).
- **Jak przenieść:**
  - przepisz na TypeScript do `src/mesh2cad/` (osobne pliki jak w oryginale), z nagłówkiem w każdym pliku: „Port of mesh2cad (MIT, © 2026 gregfranco) – see THIRD-PARTY-NOTICES.md”;
  - zależności Pythona trzeba zastąpić:
    - `numpy`: zwykłe tablice / `Float64Array`;
    - `scipy.optimize.least_squares`: własny Levenberg–Marquardt;
    - `scipy.sparse` + `lsqr`: własny rzadki CG / LSQR;
    - `connected_components`: BFS / union-find;
    - `scipy.interpolate.BSpline`: powierzchnie B-spline z OpenCascade;
    - `trimesh`: nasz import siatek z `src/io/insert.ts`;
  - część geometryczną (OCP w Pythonie) wykonuj w **workerze OpenCascade**, którego program już używa (`src/kernel/engine.ts`, `protocol.ts`, `client.ts`). Dodaj nowe żądanie, np. `"meshToSolid"`, z postępem i możliwością przerwania;
  - ciężkie liczenie (segmentacja, dopasowania) też poza głównym wątkiem, żeby interfejs nie zamarzał.
- **W programie:**
  - narzędzie „Siatka na bryłę” (np. w karcie Bryła albo przy imporcie STL/OBJ/3MF: pytanie „Zamienić na bryłę?”);
  - panel z tolerancją dopasowania (domyślnie jak w oryginale, `1e-4 × rozmiar`), postępem i wynikiem: ile ścian i jakich rodzajów, czy bryła jest zamknięta, największe odchylenie od siatki;
  - wynik to zwykła bryła programu (dalsze operacje, eksport STEP). Gdy się nie uda, siatka zostaje bez zmian, a komunikat mówi dlaczego;
  - opis w przewodniku wideo (scena) i cel w wyszukiwarce narzędzi po zastosowaniu (`src/ui/purposes.ts`, np. „zamień STL na bryłę”).
- **Gwinty** (`thread_kernel.py`, Apache-2.0): opcjonalnie, jako druga faza. Rozpoznany gwint odtwarzany jako prawdziwy gwint śrubowy. Zachowaj notę o modyfikacjach (Apache-2.0 tego wymaga).
- **Plan pracy** (dzielić na commity; to zadanie może zająć kilka sesji):
  1. Segmentacja + dopasowanie płaszczyzn i walców + składanie prostych brył (kostka, kostka z otworem). Test.
  2. Stożki, kule, tory, zaokrąglenia. Test.
  3. Powierzchnie swobodne (B-spline). Test.
  4. Interfejs, postęp, przerywanie, scena przewodnika, test realny.
  5. (opcjonalnie) Gwinty.
  - Po każdym etapie: commit + push + krótki stan w `DO-ZROBIENIA.md`.
- **Pliki testowe:**
  - siatki w `tests/fixtures/mesh/` – najlepiej generowane przez nasz program (eksport STL własnych brył: kostka, walec, kostka z otworem i zaokrągleniami, kula);
  - przykładowych siatek z Meshmelt używaj tylko, jeśli ich licencja (`fixtures/mesh_recovery/` w Meshmelt) na to pozwala.
- **Gotowe, gdy:**
  - STL kostki z otworem i zaokrągleniami wyeksportowany z programu zamienia się z powrotem w bryłę z płaskimi ścianami, walcem otworu i zaokrągleniami jako prawdziwymi powierzchniami (nie trójkątami);
  - bryła jest zamknięta i poprawna;
  - objętość różni się od oryginału < 0,5 %;
  - działa w przeglądarce na PC i nie zamraża interfejsu;
  - testy tsx (liczba i rodzaje ścian, objętość, zamknięcie) i test realny (import STL → Siatka na bryłę → zrzut) przechodzą.

---

## Na koniec

1. Pełny zestaw testów tsx (`npx tsx tests/<plik>.test.ts`, po 3–4 naraz) i `npx tsc --noEmit -p .`. Uruchom też testy realne nowych funkcji.
2. W `DO-ZROBIENIA.md` przy punktach 23, 26, 27, 28 dopisz stan: „ZROBIONE (czeka na sprawdzenie)” albo „w toku – …”.
3. Raport po polsku dla właściciela: co działa, czego nie udało się zrobić i dlaczego, zrzuty. Pytanie, czy wydać 1.10.39.0.
4. Potem przejdź do `ZADANIE-TESTY-NARZEDZI.md`.
