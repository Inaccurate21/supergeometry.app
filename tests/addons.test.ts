// Add-on packs (src/io/addons.ts): a ZIP with pack.json, a lone script, a lone project; what is wrong said in words.
// And a pack's command run as a script (src/scripting/script.ts) makes the steps it describes.
import { zipSync, strToU8, strFromU8 } from "fflate";
import { fingerprint, signPack } from "../src/io/signing";
import { packFromCatalog, parseCatalog, parsePack } from "../src/io/addons";
import { runScript, scriptContext } from "../src/scripting/script";
import { emptyDoc } from "../src/doc/types";
import { check, done } from "./kit";

/** A check written condition first (as the checks here are). */
const ok = (cond: boolean, what: string) => check(what, cond);

const project = JSON.stringify({ ...emptyDoc(), name: "Pin", features: [{ id: "s1", name: "Sketch 1", type: "sketch", plane: { origin: [0, 0, 0], normal: [0, 0, 1], xDir: [1, 0, 0] }, entities: [] }] });
const bracket = `const s = sketch("XY"); s.rect(0, 0, 40, 20); extrude(s, 3);`;
const zip = (files: Record<string, string>) => zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));
const fails = async (name: string, bytes: Uint8Array, re: RegExp) => {
  try {
    await parsePack(name, bytes);
    return false;
  } catch (e) {
    return re.test((e as Error).message);
  }
};

const pack = await parsePack(
  "fittings.zip",
  zip({
    "pack.json": JSON.stringify({ name: "Shelf fittings", version: "1.2", author: "Me", commands: [{ name: "Bracket", sub: "an L", script: "bracket.js" }], parts: [{ name: "Pin Ø8", project: "parts/pin.super" }] }),
    "bracket.js": bracket,
    "parts/pin.super": project,
  }),
);
ok(pack.id === "shelf-fittings" && pack.name === "Shelf fittings" && pack.version === "1.2", `pack ${JSON.stringify([pack.id, pack.name, pack.version])}`);
ok(pack.commands.length === 1 && pack.commands[0].code === bracket && pack.commands[0].sub === "an L", "the command and its script");
ok(pack.parts.length === 1 && pack.parts[0].name === "Pin Ø8" && JSON.parse(pack.parts[0].project).name === "Pin", "the part and its project");

const inFolder = await parsePack("f.zip", zip({ "fittings/pack.json": JSON.stringify({ name: "In a folder", commands: [{ name: "B", script: "./b.js" }] }), "fittings/b.js": bracket }));
ok(inFolder.commands[0].code === bracket, "pack.json in the one folder the ZIP was made of");

const lone = await parsePack("Łącznik kątowy.js", strToU8(bracket));
ok(lone.id === "lacznik-katowy" && lone.commands[0].name === "Łącznik kątowy" && !lone.parts.length, `a lone script: ${lone.id}`);
const part = await parsePack("Pin.super", strToU8(project));
ok(part.parts.length === 1 && !part.commands.length, "a lone project");

ok(await fails("x.zip", zip({ "a.js": bracket }), /no pack\.json/), "no pack.json: said");
ok(await fails("x.zip", zip({ "pack.json": "{nope" }), /not valid JSON/), "bad JSON: said");
ok(await fails("x.zip", zip({ "pack.json": JSON.stringify({ commands: [] }) }), /no name/), "no name: said");
ok(await fails("x.zip", zip({ "pack.json": JSON.stringify({ name: "E" }) }), /no commands, parts or importers/), "empty: said");
ok(await fails("x.zip", zip({ "pack.json": JSON.stringify({ name: "M", commands: [{ name: "B", script: "missing.js" }] }) }), /B: missing\.js is not in the pack/), "a missing script: named");
ok(await fails("x.zip", zip({ "pack.json": JSON.stringify({ name: "P", parts: [{ name: "Bad", project: "p.super" }] }), "p.super": "not json" }), /^Bad:/), "a part that will not open: named");
ok(await fails("x.zip", strToU8("plain text"), /ZIP/), "not a ZIP: said");

// Signed packs (P14): a pack.sig over every file; checked when installed, a pack changed after signing refused.
{
  const keys = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"])) as CryptoKeyPair;
  const files = new Map<string, Uint8Array>(
    Object.entries({ "pack.json": JSON.stringify({ name: "Signed fittings", commands: [{ name: "B", script: "b.js" }] }), "b.js": bracket }).map(([k, v]) => [k, strToU8(v)]),
  );
  const sig = await signPack(files, keys, "Kuba", "2026-12-23T10:00:00Z");
  const withSig = (extra: Record<string, string> = {}, sigText = sig) => zip({ "pack.json": strFromU8(files.get("pack.json")!), "b.js": bracket, "pack.sig": sigText, ...extra });
  const good = await parsePack("s.zip", withSig());
  const fp = await fingerprint(JSON.parse(sig).key);
  ok(good.signed?.by === "Kuba" && good.signed.fingerprint === fp && /^[0-9A-F]{4}( [0-9A-F]{4}){3}$/.test(fp), `signed: ${JSON.stringify(good.signed)}`);
  ok(!pack.signed, "a pack without pack.sig: not signed");
  const changed = zip({ "pack.json": strFromU8(files.get("pack.json")!), "b.js": bracket + "\n// one more line", "pack.sig": sig });
  ok(await fails("s.zip", changed, /changed after it was signed/), "a script changed after signing: refused");
  ok(await fails("s.zip", withSig({ "extra.js": "1" }), /changed after it was signed/), "a file added after signing: refused");
  ok(await fails("s.zip", withSig({}, "{broken"), /signature is damaged/), "a damaged pack.sig: refused");
  const other = JSON.stringify({ ...JSON.parse(sig), by: "Someone else" });
  ok(await fails("s.zip", withSig({}, other), /changed after it was signed/), "the signer's name changed: refused");
  const folder = await parsePack("f.zip", zip({ "p/pack.json": strFromU8(files.get("pack.json")!), "p/b.js": bracket, "p/pack.sig": await signPack(new Map([["p/pack.json", files.get("pack.json")!], ["p/b.js", files.get("b.js")!]]), keys, "Kuba") }));
  ok(folder.signed?.by === "Kuba", "signed in the pack's folder");
}

// A catalogue of packs (L119): read from its address, files relative to it, only web addresses; a pack checked by its SHA-256.
{
  const c = parseCatalog(JSON.stringify({ name: "Okucia", packs: [{ name: "A", version: "1", file: "a.zip" }, { name: "B", file: "https://other.example/b.zip" }, { name: "Bad", file: "javascript:alert(1)" }, { name: "NoFile" }, { file: "x.zip" }] }), "https://raw.githubusercontent.com/me/packs/main/catalogue.json");
  ok(c.name === "Okucia" && c.packs.length === 2 && c.packs[0].url === "https://raw.githubusercontent.com/me/packs/main/a.zip" && c.packs[1].url === "https://other.example/b.zip", `catalogue: ${JSON.stringify(c.packs.map((p) => p.url))}`);
  let said = "";
  try { parseCatalog("{nope", "https://x.example/c.json"); } catch (e) { said = (e as Error).message; }
  ok(/not valid JSON/.test(said), `bad JSON: ${said}`);
  try { parseCatalog(JSON.stringify({ packs: [{ name: "Bad", file: "data:text/plain,x" }] }), "https://x.example/c.json"); said = ""; } catch (e) { said = (e as Error).message; }
  ok(/lists no packs/.test(said), `only data: addresses: ${said}`);
  const bytes = zip({ "pack.json": JSON.stringify({ name: "From the list", commands: [{ name: "B", script: "b.js" }] }), "b.js": bracket });
  const sha = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((x) => x.toString(16).padStart(2, "0")).join("");
  const asked: string[] = [];
  const get = async (u: string) => (asked.push(u), bytes);
  const p = await packFromCatalog({ name: "From the list", url: "https://x.example/p/from.zip", sha256: sha }, get);
  ok(p.name === "From the list" && asked[0] === "https://x.example/p/from.zip", `fetched ${asked.join(", ")}: ${p.name}`);
  try { await packFromCatalog({ name: "X", url: "https://x.example/p/from.zip", sha256: "0".repeat(64) }, get); said = ""; } catch (e) { said = (e as Error).message; }
  ok(/SHA-256 differs/.test(said), `a different file than listed: ${said}`);
}

const r = runScript(pack.commands[0].code, scriptContext(emptyDoc(), [], {}));
ok(r.features.filter((f) => f.type === "extrude").length === 1 && r.features.some((f) => f.type === "sketch"), `the command's steps: ${r.features.map((f) => f.type).join(", ")}`);

done();
