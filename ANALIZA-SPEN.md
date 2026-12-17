# Czy wszystko zadziała z rysikiem S Pen – analiza (17.12.2026)

Analiza obejmuje kod aplikacji (`src/view/input.ts`, `src/penButton.ts`, `src/android.ts`) i aplikacji Android
(`android/src/app/supergeometry/android/MainActivity.java`, klasa `PenWebView`), a do tego testy z partii 2
(`tests/browser/pen-02.real.mjs`, pozycje 51–100 w `TESTY-2.md`). W testach rysik był prawdziwym zdarzeniem
przeglądarki („pen”). Przycisk boczny, unoszenie z aplikacji i S Pen z daleka (Air actions) podawano tak, jak podaje je
aplikacja Android (`sgPenButton`, `sgNativeHover`, `sgPenRemote`). Samego telefonu nie było.

## W skrócie

- **Rysowanie, zaznaczanie, odrzucanie dłoni, lupa i „tylko rysik”** działają i są sprawdzone testami. Jeden błąd
  znaleziony i poprawiony: w trybie „tylko rysik” stuknięcie palcem w puste miejsce wyłączało narzędzie rysowania (patrz
  niżej).
- **Przycisk boczny przy ekranie** (dotknięcie lub przeciąganie z wciśniętym przyciskiem, naciśnięcie nad ekranem)
  działa po stronie strony we wszystkich ustawieniach. Przeliczanie współrzędnych dla gęstości ekranu 2× jest poprawne.
- **S Pen z daleka** (1, 2 i 3 naciśnięcia, przytrzymanie, machnięcie, szybkość machnięcia) działa po stronie strony.
- Są **dwa główne ryzyka do sprawdzenia na urządzeniu** (bez poprawek w ciemno): dłoń położona przed rysikiem oraz skróty
  wysyłane jako klawisze, gdy aktywne jest pole tekstowe.

## Wynik testów

`tests/browser/pen-02.real.mjs`: 50 z 50 działa (pozycje 51–100 w `TESTY-2.md`): 48 od razu, 2 po poprawce opisanej niżej.
Uwaga do pozycji 81: „Gotowe (Enter)” w szkicu kończy rysowany kształt; sam szkic zamyka się przez Wyjdź.

## Jak to jest zbudowane

1. **Rysik dotyka ekranu bez przycisku.** WebView przekazuje to jako zwykłe zdarzenie wskaźnika „pen”. Aplikacja
   (`input.ts`) rozróżnia rysik, palec i mysz:
   - tolerancja stuknięcia: rysik 14 px, palec 10 px, mysz 4 px;
   - krótki poślizg końcówki nadal liczy się jako stuknięcie (do 600 ms i 45 px);
   - przeciągnięcie rysikiem po pustym miejscu robi zaznaczenie ramką, a palcem obraca widok.
2. **Odrzucanie dłoni.** Dopóki rysik dotyka ekranu, dotyk palca jest pomijany. Dłoń, która leżała już wcześniej, zostaje
   „puszczona”, gdy rysik dotknie ekranu albo zawiśnie nad nim, więc nie obraca widoku pod rysikiem.
3. **Przycisk boczny przy ekranie.** `PenWebView.dispatchTouchEvent` przejmuje dotknięcie rysika z wciśniętym
   przyciskiem (`BUTTON_STYLUS_PRIMARY` / `BUTTON_SECONDARY`) i nie oddaje go stronie. Wysyła za to `sgPenButton`
   (touch-down, touch-move, touch-up, touch-cancel). Strona (`penButton.ts`):
   - stuknięcie: robi to, co ustawiono (menu radialne, menu jak prawy klik, Cofnij, Ponów, Dopasuj, Krok wstecz,
     Gotowe, Zależnie od miejsca albo Nic);
   - przeciągnięcie dłuższe niż 8 px: udaje przeciąganie myszą (prawy przycisk obraca widok, środkowy go przesuwa).
4. **Przycisk nad ekranem.** `dispatchGenericMotionEvent` wykrywa zmianę stanu przycisku przy unoszeniu (hover-down,
   hover-up) i nadal przekazuje zdarzenie dalej, więc podświetlanie pod rysikiem działa jak wcześniej.
5. **Unoszenie.** `onHoverEvent` wysyła raz na klatkę `sgNativeHover`. Strona robi z tego ruch rysika
   (`pointermove` „pen”), więc ściana pod rysikiem się podświetla, nawet gdy WebView sam nie przekazuje unoszenia.
6. **S Pen z daleka.** Służy do tego Samsung SPen Remote SDK (`SpenUnitManager`):
   - przycisk: 1, 2 lub 3 naciśnięcia albo przytrzymanie (450 ms);
   - ruch (Air motion): machnięcie z przytrzymanym przyciskiem;
   - przez 400 ms po tym, jak rysik był przy ekranie, naciśnięcia z daleka są pomijane, żeby przycisk przy ekranie nie
     liczył się podwójnie.
7. **Współrzędne.** Android podaje piksele fizyczne WebView. Strona mnoży je przez
   `visualViewport.width / szerokość WebView` i dodaje przesunięcie `visualViewport`. Powiększanie strony jest
   wyłączone (`user-scalable=no`), więc przesunięcie jest zawsze zerowe. Test 90 sprawdza gęstość 2×: menu otwiera się
   dokładnie pod rysikiem.

## Znaleziony i poprawiony błąd

- **Tryb „tylko rysik”: stuknięcie palcem w pusty szkic wyłączało Prostokąt, Linię i inne narzędzia rysowania.**
  - Następne stuknięcia rysikiem już nic nie rysowały, bo włączało się Zaznaczanie.
  - Komentarz w kodzie mówi, że narzędzie rysowania ma zostać.
  - Poprawka: `src/tools/sketch.ts`, `fingerTap`. Puste miejsce tylko odznacza to, co zaznaczone; narzędzie zostaje.
  - Test: pozycje 64–65.

## Ryzyka do sprawdzenia na telefonie (nie poprawiane w ciemno)

1. **Dłoń położona przed rysikiem, potem dotknięcie z przyciskiem.**
   - `dispatchTouchEvent` sprawdza tylko pierwszy wskaźnik (`getToolType(0)`) i tylko `ACTION_DOWN`.
   - Gdy dłoń leży już na ekranie, rysik jest drugim wskaźnikiem (`ACTION_POINTER_DOWN`). Przycisk nie zostanie wtedy
     wykryty i dotknięcie trafi na stronę jak zwykłe dotknięcie rysikiem: narysuje punkt albo zaznaczy.
   - Możliwa poprawka (do decyzji): sprawdzać typ narzędzia i przycisk wskaźnika z `getActionIndex()` także dla
     `ACTION_POINTER_DOWN`. To zmiana w aplikacji Android, więc wymaga nowego APK.
2. **Skróty „Dopasuj” (klawisz f), „Gotowe” (Enter) i „Krok wstecz” (Esc), gdy kursor stoi w polu tekstowym** (np.
   wpisywanie wymiaru).
   - Klawisz trafia do aktywnego pola, a nie do rysunku.
   - Esc i Enter zwykle i tak robią wtedy to, czego się chce (zamknięcie pola, zatwierdzenie wartości). „Dopasuj” może
     nic nie zrobić, bo skróty jednoliterowe są w polach tekstowych pomijane.
   - Do potwierdzenia na urządzeniu, czy to przeszkadza.
3. **Suwaki w ustawieniach przeciągane rysikiem** (np. szybkość machnięcia). W narzędziu testowym przeciągnięcie
   rysikiem nie przesuwa suwaka, także na pustej stronie, więc to ograniczenie testu, nie aplikacji. Stuknięcie w suwak
   działa. Na telefonie warto raz przeciągnąć suwak rysikiem.
4. **Przycisk wciśnięty dopiero w trakcie kreski.** Działa tylko wciśnięcie przed dotknięciem. Przycisk wciśnięty w
   trakcie rysowania nic nie robi, a kreska rysuje się dalej. Tak to zaprojektowano; warto tylko o tym wiedzieć.

## Czego nie da się sprawdzić bez urządzenia

- Czy dany model i wersja One UI podają przycisk jako `BUTTON_STYLUS_PRIMARY` (Note, Tab S) albo `BUTTON_SECONDARY`.
  Kod obsługuje oba.
- Czy unoszenie przychodzi przez `onHoverEvent` w tej wersji WebView. Jeśli nie, podświetlanie pod rysikiem nie zadziała,
  ale reszta tak.
- Czy SPen Remote SDK łączy się z rysikiem (Air actions muszą być włączone w ustawieniach telefonu, a rysik musi mieć
  Bluetooth, np. S Pen Pro albo S Pen z Tab S/Note).
- Rzeczywiste opóźnienia: próg 400 ms dla naciśnięć z daleka i 450 ms dla przytrzymania.
- Siła nacisku: aplikacja jej nie używa, więc nie ma tu czego sprawdzać.

Na telefonie właściciela warto przejść krótką listę:

1. Dotknięcie z przyciskiem otwiera menu radialne pod rysikiem.
2. Przeciągnięcie z przyciskiem obraca widok.
3. Naciśnięcie przycisku nad ekranem cofa.
4. Jedno, dwa i trzy naciśnięcia z daleka.
5. Dłoń położona na ekranie, a potem dotknięcie z przyciskiem (ryzyko 1).
