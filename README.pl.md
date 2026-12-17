# superGeometry.app

**Darmowy program CAD 3D w przeglądarce.** Naszkicuj pomysł, zrób z niego
bryłę i wyślij ją do drukarki – na komputerze, tablecie, telefonie albo
w goglach VR.

👉 **Otwórz:** [superGeometry.app](https://supergeometry.app)

Bez konta. Bez pobierania. Bez abonamentu. Twoja praca zostaje na Twoim urządzeniu.

## Dlaczego warto

- **Działa na każdym urządzeniu.** Ta sama aplikacja z myszą i pod palcem;
  po włączeniu trybu offline działa też bez połączenia.
- **Prawdziwy CAD, nie zabawka.** Dokładne wymiary, wiązania i zmienne oraz
  Historia, do której można wrócić: zmień wymiar sprzed dziesięciu kroków,
  a reszta się dostosuje.
- **Stworzony do druku 3D.** Otwory na śruby według rozmiaru, pasujące
  gwinty, skorupy, wręby, tuleje, zatrzaski i żebra do obudów, sprawdzanie
  nawisów oraz eksport do STL, 3MF i STEP.
- **Twoje pliki, Twoje formaty.** Otwiera STEP, STL, OBJ, 3MF, glTF, FreeCAD,
  BRep, IFC, DXF i SVG. Wczytana siatka staje się bryłą, którą można dalej
  edytować.
- **Pokazuje, jak to zrobić.** Zatrzymaj wskaźnik na narzędziu, a krótka
  animacja pokaże, co ono robi; na telefonie to samo pokazuje uruchomione
  narzędzie.
- **Darmowy i otwarty.** Bez reklam, bez śledzenia, bez płatnej wersji.

## Co w nim jest

| | |
|---|---|
| **Szkic** | Linie, łuki, splajny, tekst, wiązania, wymiary, szyki |
| **Utwórz** | Wyciągnij, Obrót, Przeciągnięcie, Wyciągnięcie złożone, Otwór, Wręb, Tuleja, Zatrzask, Żebro |
| **Modyfikuj** | Zaokrąglenie, Fazka, Skorupa, Pogrub, Gwint, przesuwanie ścian, Podziel, Napraw |
| **Połącz** | Suma, Różnica, Część wspólna, Lustro, szyki liniowe i kołowe |
| **Swobodne** | Gładkie, organiczne kształty ciągnięte za punkty, krawędzie i ściany |
| **Sprawdź** | Pomiar, Przekrój, paski zebry, krzywizna, nawisy |
| **Udostępnij** | Rysunki 2D, film poklatkowy z Historii, podgląd w AR i VR |

## Start w dwie minuty

1. Otwórz [superGeometry.app](https://supergeometry.app). Nowy projekt zaczyna się w szkicu.
2. Narysuj prostokąt i stuknij ptaszek.
3. Stuknij kształt i pociągnij jego strzałkę w górę – to Twoja pierwsza bryła.
4. Stuknij krawędź i przeciągnij jej kropkę, żeby ją zaokrąglić.

**Więcej → Samouczek** w aplikacji krok po kroku buduje z Tobą śrubę
i pasującą do niej nakrętkę. **Więcej → Pomoc** mówi, co robi każdy przycisk.

Pełny opis jest w **[instrukcji](docs/MANUAL.md)** (po angielsku).

## Uwagi i wsparcie

- Błąd albo pomysł: [zgłoś go (issue)](https://github.com/superGeometry/supergeometry.app/issues) albo użyj **Więcej → Opinia** w aplikacji.
- Aplikacja jest darmowa i robi ją jedna osoba. Jeśli Ci się przydaje,
  darmowy Boost na [MakerWorld](https://makerworld.com/en/@supergeometry/upload)
  albo kawa na [Ko-fi](https://ko-fi.com/supergeometry) bardzo pomagają.

## Dla asystentów AI

Zacznij od [llms.txt](https://supergeometry.app/llms.txt): jak zbudować model
w otwartej karcie użytkownika i jak uczyć aplikacji krok po kroku. Format
pliku projektu jest w [instrukcji](docs/MANUAL.md#for-ai-assistants).

## Dla programistów

```bash
npm install
npm run dev      # lokalny serwer (z --host, żeby otworzyć go z tabletu)
npm run build    # strona statyczna w dist/ - do umieszczenia gdziekolwiek
npm run package  # wersja jako paczka aktualizacji: supergeometry-update-<wersja>.zip
npx tsx tests/engine.test.ts   # jeden z zestawów testów w tests/
```

- **Język.** Aplikacja jest domyślnie po polsku, po angielsku w Ustawienia →
  Język. Teksty w kodzie są po angielsku; `src/i18n/index.ts` wstawia na
  ekran polskie tłumaczenie każdego z nich (z `src/i18n/pl.json`), gdy się
  pojawia. `npx tsx scripts/i18n-extract.ts` wypisuje teksty jeszcze bez
  tłumaczenia, a `sgUntranslated()` w konsoli przeglądarki – te spotkane
  podczas używania.
- **Paczka aktualizacji.** Ustawienia → Aktualizacje → *Wczytaj własną paczkę
  aktualizacji* przyjmuje plik .zip zrobiony przez `npm run package`
  i uruchamia tę wersję na urządzeniu (także w zainstalowanej aplikacji
  i bez sieci) zamiast wersji ze strony, dopóki się jej nie usunie.

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): jak to jest zbudowane i dlaczego (po angielsku)
- [docs/FEATURES.md](docs/FEATURES.md): lista funkcji (po angielsku)

Technika: TypeScript, Vite, three.js, replicad + OpenCascade (WebAssembly),
bez biblioteki interfejsu. Autozapis projektu w IndexedDB.

## Ta wersja

To zmieniona wersja (fork)
[superGeometry.app](https://github.com/superGeometry/supergeometry.app),
zmieniana od listopada 2026: polskie tłumaczenie i dodane narzędzia
(rysunki, adnotacje, narzędzia szkicu i modelowania, synchronizacja,
aktualizacje). Jej pełny kod źródłowy, czego licencja GNU AGPL wymaga od
programów używanych przez sieć, jest na
[github.com/Inaccurate21/supergeometry.app](https://github.com/Inaccurate21/supergeometry.app/tree/claude/happy-davinci-qorzf6),
a pliki każdej wersji w jej
[wydaniach (Releases)](https://github.com/Inaccurate21/supergeometry.app/releases).

## Informacje prawne

- **Znaki towarowe.** Autodesk, AutoCAD, Fusion, Fusion 360 i Inventor są
  znakami towarowymi Autodesk, Inc.; SolidWorks – Dassault Systèmes;
  Shapr3D – Shapr3D Zrt.; Onshape – PTC Inc.; inne nazwy należą do ich
  właścicieli. Podajemy je wyłącznie po to, by powiedzieć, jak działa dane
  narzędzie, osobom znającym te programy. Projekt nie jest z żadnym z nich
  powiązany, przez nie popierany ani sponsorowany i nie używa ich logo.
- **Napisane samodzielnie.** Narzędzia powstały na podstawie publicznie
  znanej wiedzy o działaniu programów CAD, norm technicznych i podręczników.
  Nie skopiowano, nie dekompilowano ani nie użyto kodu, ikon, grafik,
  dźwięków, tekstów pomocy ani innych materiałów tych programów i nie
  zaakceptowano żadnych ich warunków licencji, aby to zbudować. Idee
  i sposób działania programu (co robi narzędzie) nie są chronione prawem
  autorskim – zob. wyrok Trybunału Sprawiedliwości UE w sprawie *SAS
  Institute przeciwko World Programming*, C-406/10 (2012).
- **Normy.** Symbole rysunkowe są zgodne z opublikowanymi normami: ISO 128
  i ISO 129 (widoki, wymiary), ISO 1101 (tolerancje geometryczne), ISO 1302 /
  ISO 21920 (struktura powierzchni), ISO 2553 (spoiny), ISO 5457 i ISO 7200
  (arkusze, tabliczki rysunkowe). Rysowane są tylko symbole; tekst norm nie
  jest powielany.
- **Patenty.** Według najlepszej wiedzy autorów żadne narzędzie nie stosuje
  metody objętej obowiązującym patentem; to narzędzia, które programy CAD
  mają od dziesięcioleci. Kto uważa inaczej, proszony jest o zgłoszenie
  (issue) w tym repozytorium: narzędzie zostanie sprawdzone i w razie
  potrzeby zmienione albo usunięte.
- **Brak gwarancji.** Jak mówi licencja, program jest dostarczany bez
  żadnej gwarancji. Wymiary, wytrzymałość i pasowanie trzeba sprawdzić,
  zanim cokolwiek zostanie z niego wykonane: autorzy nie odpowiadają za
  części, wydruki ani rysunki wykonane przy jego użyciu.
- **Usunięcie treści.** Właściciel praw, który uważa, że coś tutaj narusza
  jego prawa, może złożyć zgłoszenie (issue) w tym repozytorium; otrzyma
  odpowiedź, a w uzasadnionym przypadku materiał zostanie usunięty.

## Licencja

AGPL-3.0-or-later: każdy może program używać, poznawać, zmieniać
i udostępniać, ale zmienione wersje oferowane publicznie muszą pozostać
otwarte. OpenCascade (przez `replicad-opencascadejs`) jest na LGPL-2.1;
replicad i three.js – MIT; web-ifc (czytnik IFC) – MPL-2.0; fflate,
opentype.js, qrcode-generator i @netlify/blobs – MIT; jsQR – Apache-2.0;
czcionki – SIL Open Font Licence 1.1 (Roboto Slab: Apache-2.0). Ich własne
teksty licencji są dołączone.
