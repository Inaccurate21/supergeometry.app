# Zadanie: porównanie z innymi programami (zlecone 19.12.2026)

**Kiedy:** dopiero gdy w poniedziałek 21.12 będą skończone testy (TESTY-2.md) i scalenie zmian autora, a wydanie zrobione lub odłożone za zgodą właściciela.

**Co:** sprawdzić DOKŁADNIE, co mają te programy, a czego nie ma nasz fork superGeometry:
- **Kerno** – https://mycad.space/ , kod: https://github.com/jessegyger/kerno . Szczególnie jego **most do pobierania projektów z Fusiona** – właściciel chce mieć sposób na przeniesienie takich projektów do formatu superGeometry.
- **Solidcraft**
- **MITCad**
- **FluidCAD**
- **ShapeCraft**

(Dla czterech ostatnich najpierw ustalić, gdzie są – strona, repozytorium – i czy to na pewno te programy; w razie wątpliwości zapytać właściciela.)

**Jak:**
1. Dla każdego: lista funkcji (szkic, bryły, złożenia, rysunek, import/eksport, UI, dotyk/rysik, chmura/synchronizacja, skrypty) – ze strony, dokumentacji i kodu, jeśli jest otwarty.
2. Porównanie z naszymi narzędziami (spis z TESTY-NARZEDZI.md i TESTY-2.md) – tabela: funkcja / kto ma / my mamy? / ocena przydatności.
3. Most z Fusiona (Kerno): jak działa (API/dodatek, format pośredni, co przenosi – szkice, historia, bryły), licencja kodu, czy da się zrobić po swojemu do formatu superGeometry.
4. Wynik: `PORÓWNANIE.md` po polsku + propozycje do `DO-ZROBIENIA.md` (sekcja „Propozycje z porównania”). **Nic nie wdrażać bez zgody właściciela.**

**Zasady:** sprawdzić licencję każdego repozytorium przed czymkolwiek – kod przenosić tylko z licencją, która na to pozwala (z notą w THIRD-PARTY-NOTICES.md), inaczej wyłącznie pomysł, napisany od nowa. Bez rzeczy opatentowanych, bez znaków towarowych; w notatkach do wydań nie wymieniamy nazw innych programów. Strony/repozytoria spoza listy dozwolonych hostów sieci – w razie blokady poprosić właściciela o dodanie hosta.
