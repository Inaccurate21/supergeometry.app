# Do zrobienia (czeka na zgodę)

Lista zmian zgłoszonych przez właściciela. Zmieniamy dopiero po jego zgodzie.

## Zgłoszone 2026-12-12 - ZROBIONE w 1.10.37.0 (wszystkie 22)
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
23. Zamiana siatki (STL/OBJ/3MF) na bryłę CAD: przenieść silnik mesh2cad z projektu Meshmelt (camchatt/meshmelt) do programu - przepisany na TypeScript, liczony w workerze OpenCascade.
    - Wolno brać tylko części z otwartą licencją: folder `mesh2cad/` (MIT, © 2026 gregfranco) i `recovery/thread_kernel.py` (Apache-2.0, z cq_warehouse). Teksty licencji i dane autorów są już w programie (13.12): plik THIRD-PARTY-NOTICES.md, folder licenses/ i koniec okna Więcej → O programie.
    - Reszty Meshmelt (interfejs, `converter_app`, pozostałe pliki `recovery/`) NIE kopiujemy - „wszelkie prawa zastrzeżone”; można się tylko wzorować na pomysłach, pisząc własny kod.
    - Śledzenie zmian autora: codziennie ok. 19:00 (czas polski), razem ze sprawdzaniem superGeometry, sprawdzane są nowe zmiany w `mesh2cad/` i `recovery/thread_kernel.py`; nowe pozycje dopisywane są tutaj i czekają na zgodę.
    - Ostatnio sprawdzony stan Meshmelt: 9689633 (2026-12-10, RC23).

## Zgłoszone 2026-12-13 (po wydaniu 1.10.37.0, test na PC)
24. Okienko warstw (2D): trzy kropki dalej nic nie robią; przycisk „Nowe” i inne opcje też nie działają, nie da się nawet zamknąć okienka. (Punkty 4 i 12 nie zadziałały u właściciela - sprawdzić w prawdziwej przeglądarce na PC, nie tylko w testach.)
25. 2D: Przesuń dalej nie bierze już zaznaczonych obiektów (punkt 1 nie zadziałał u właściciela, wersja 1.10.37.0 na PC).
26. Otwieranie plików DWG (właściciel 13.12 zmienił wcześniejszą zasadę „bez DWG”): przez otwartą bibliotekę LibreDWG (GNU, GPLv3 - zgodna z naszą AGPL v3) w wersji dla przeglądarki, ładowaną dopiero przy otwieraniu DWG; wczytanie do trybu 2D jak DXF; tylko odczyt (zapis zostaje w DXF); jasny komunikat, czego nie dało się wczytać. Licencję i autorów LibreDWG dopisać do THIRD-PARTY-NOTICES.md. Bez zamkniętych bibliotek i bez logo innych programów.
27. 2D, wiersz poleceń: podpowiadanie poleceń podczas pisania jak w programach CAD - lista pasujących poleceń i aliasów pod/nad wierszem (strzałki + Enter/Tab wybiera, klik też), także opcji bieżącego pytania.
28. 2D, wiersz poleceń: polecenie ZOOMFACTOR (ustawia powiększenie na skok kółka - to samo ustawienie co suwak w Ustawieniach) - wpisane teraz nie działa.

## Zgłoszone 2026-12-13 (wieczór)
29. 2D Przytnij jak w programach CAD (tryb szybki): BEZ wybierania krawędzi tnących i bez potwierdzania. Najechanie na fragment od razu pokazuje (czerwona przerywana), co zostanie ucięte - przecięcia liczone ze wszystkimi liniami (zwykłymi, przerywanymi, konstrukcyjnymi itd.); klik ucina. Do tego „nożyczki”: przeciągnięcie linii/ścieżki przez kilka fragmentów ucina wszystkie przecięte, z podglądem w trakcie. To samo dla Przedłuż (podgląd przedłużenia na zielono). Krawędzie tnące tylko jako opcja.
30. Szkic 3D, Przytnij: podświetlać fragment, który zostanie ucięty, zanim się kliknie (właściciel nie widzi podświetlenia - sprawdzić w przeglądarce na PC).
31. Koło skrótów (S) w szkicu nie daje się edytować (poza szkicem się da) - ma się dać edytować także w szkicu i dodawać narzędzia szkicu (np. Przytnij).
32. 2D Przedłuż w ogóle nie działa - naprawić (razem z punktem 29).
33. 2D Przerwij pyta o kąt - niepotrzebne; ma pytać tylko o obiekt i punkt(y) przerwania.
34. 2D Odsunięcie: prościej - zaznaczam linie (albo są już zaznaczone), wpisuję wartość, strona wynika z położenia kursora (podgląd na żywo), klik/Enter = OK. Bez kolejnych pytań „Przez punkt / Zachowaj / Anuluj” przy każdym użyciu.
35. Okienko z pytaniem przy narzędziach (pasek pytania 2D i podobne panele): może zostać jako podpowiedź, ale przebudować styl (mniejsze, nie zasłania, np. lekki pasek przy kursorze lub na dole) i NIE wymagać klikania „Gotowe” ani wybierania opcji, żeby narzędzie działało - wartości domyślne przyjmowane same, klikanie w rysunek i pisanie działa od razu, opcje tylko gdy ktoś chce.
36. 3D Przesuń: wartości w okienku (przesunięcie/kąt) mają się zmieniać na bieżąco podczas przeciągania uchwytu.

> Punkty 24, 25 i 29–36 przekazane innemu agentowi 14.12 – szczegóły, wskazówki do kodu i plan testów w ZADANIE-DLA-AGENTA.md.
