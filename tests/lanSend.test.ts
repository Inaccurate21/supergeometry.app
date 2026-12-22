// Send to slicer › the computer in this network (src/io/lanSend.ts) against the real receiver (receiver/, built here
// with Go), run on this machine on a spare port: nothing leaves it.
// - pairing text: read as the receiver writes it; junk refused;
// - a file sealed here is taken by the receiver and saved under its name; a second one keeps the first;
// - the same body sent again, and one sealed with another key: refused;
// - a name with folders is cut to the file's own name;
// - the computer for the download: by the browser's description.
//   npx tsx tests/lanSend.test.ts

import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { desktopOS, keepReceiver, lanRequest, parsePair, sealFile, sendToComputer } from "../src/io/lanSend";
import { check, done } from "./kit";

const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};

const dir = mkdtempSync(join(tmpdir(), "sg-receiver-"));
const bin = join(dir, "odbiornik");
execFileSync("go", ["build", "-o", bin, "."], { cwd: new URL("../receiver/", import.meta.url).pathname, stdio: "inherit" });
const PORT = 47811;
const proc = spawn(bin, ["--background", "--no-install", "--config", join(dir, "cfg"), "--port", String(PORT)], { stdio: "ignore" });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

try {
  let up = false;
  for (let i = 0; i < 50 && !up; i++) {
    await sleep(100);
    up = (await lanRequest(`http://127.0.0.1:${PORT}/v1/hello`, null)).status === 200;
  }
  check("the receiver answers on this machine", up);
  const folder = join(dir, "files");
  const set = await fetch(`http://127.0.0.1:${PORT}/v1/settings`, { method: "POST", body: JSON.stringify({ folder, open: false }) });
  check("its settings: the folder, not opened (here)", set.ok);
  const pair = (await (await fetch(`http://127.0.0.1:${PORT}/v1/pair`)).json()) as { text: string };
  const r = parsePair(pair.text);
  check("its pairing text is read", !!r && r.port === PORT && r.key.length === 43, pair.text.replace(/\|[^|]+$/, "|…"));
  check("junk is not a pairing", !parsePair("SGR1|zz|a|1|1.2.3.4|short") && !parsePair("https://example.com") && !parsePair(""));
  keepReceiver(r!);

  const step = new TextEncoder().encode("ISO-10303-21;\nDATA;\nENDSEC;\nEND-ISO-10303-21;\n");
  const a = await sendToComputer(new Blob([step]), "Wspornik półki.step");
  const b = await sendToComputer(new Blob([step]), "Wspornik półki.step");
  const files = readdirSync(folder).sort();
  check("two files sent: both kept, the second under a new name", a.saved === "Wspornik półki.step" && b.saved === "Wspornik półki (2).step" && files.join(",") === "Wspornik półki (2).step,Wspornik półki.step", files.join(","));
  check("the file arrives as it was", readFileSync(join(folder, a.saved)).equals(Buffer.from(step)));

  const body = await sealFile(r!.key, "x.3mf", new Uint8Array([1, 2, 3]));
  const once = await lanRequest(`http://127.0.0.1:${PORT}/v1/file`, body);
  const twice = await lanRequest(`http://127.0.0.1:${PORT}/v1/file`, body);
  check("the same body twice: taken once", once.status === 200 && twice.status === 400, `${once.status} ${twice.status}`);
  const other = await sealFile("A".repeat(43), "y.step", new Uint8Array([1]));
  const wrong = await lanRequest(`http://127.0.0.1:${PORT}/v1/file`, other);
  check("sealed with another key: refused", wrong.status === 401, String(wrong.status));
  const sly = await sendToComputer(new Blob([step]), "../../evil.step");
  check("a name with folders: only the file's own name", sly.saved === "evil.step" && readdirSync(folder).includes("evil.step"), sly.saved);
  let refused = "";
  try {
    await sendToComputer(new Blob([step]), "run.bat");
  } catch (err) {
    refused = (err as Error).message;
  }
  check("not a slicer's file: refused", /only \.step/.test(refused), refused);

  keepReceiver({ ...r!, port: 47899, last: undefined, addresses: [] });
  let none = "";
  try {
    await sendToComputer(new Blob([step]), "a.step");
  } catch (err) {
    none = (err as Error).message;
  }
  check("not reached: says so", /did not answer/.test(none), none);

  check("the computer for the download", desktopOS({ userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" }) === "windows" && desktopOS({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", maxTouchPoints: 0 }) === "macos-apple" && desktopOS({ userAgent: "Mozilla/5.0 (X11; Linux x86_64)" }) === "linux" && desktopOS({ userAgent: "Mozilla/5.0 (Linux; Android 14; SM-S918B)" }) === null && desktopOS({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", maxTouchPoints: 5 }) === null);
} finally {
  proc.kill();
}
done();
