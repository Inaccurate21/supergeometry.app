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
