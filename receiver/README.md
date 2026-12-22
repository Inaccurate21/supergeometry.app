# superGeometry – odbiornik

Mały program na komputer (Windows, macOS, Linux): odbiera pliki STEP / 3MF wysłane z aplikacji na telefonie
w tej samej sieci Wi-Fi i otwiera je w slicerze. Nic nie idzie przez internet.

- Instalacja: z aplikacji na komputerze – zębatka › Jednostki i siatka › Komputer w tej sieci › Ustaw… › Pobierz.
  Program kopiuje się do folderu użytkownika, uruchamia razem z systemem i pokazuje swoją stronę
  (http://127.0.0.1:47800/, tylko z tego komputera) z kodem QR do sparowania telefonu.
- Protokół: `proto.go` (AES-256-GCM, klucz 32 bajty z kodu QR, ochrona przed powtórzeniem). Ta sama
  logika po stronie aplikacji: `src/io/lanSend.ts`; w aplikacji Android żądanie wysyła sama aplikacja
  (`MainActivity.lanRequest`, tylko adresy sieci domowej).
- Budowa: `bash receiver/build.sh` → `receiver/dist/` (pliki do wydania na GitHubie jako `odbiornik-<wersja>`).
- Testy: `cd receiver && go test ./...`, `npx tsx tests/lanSend.test.ts`, `node tests/browser/receiver.real.mjs`.

Biblioteki: github.com/skip2/go-qrcode (MIT, © 2014 Tom Harwood) – kod QR na stronie odbiornika.
