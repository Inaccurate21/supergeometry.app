// Add-on packs (src/io/addons.ts): a ZIP with pack.json, a lone script, a lone project; what is wrong said in words.
// And a pack's command run as a script (src/scripting/script.ts) makes the steps it describes.
import { zipSync, strToU8 } from "fflate";
import { parsePack } from "../src/io/addons";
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

const r = runScript(pack.commands[0].code, scriptContext(emptyDoc(), [], {}));
ok(r.features.filter((f) => f.type === "extrude").length === 1 && r.features.some((f) => f.type === "sketch"), `the command's steps: ${r.features.map((f) => f.type).join(", ")}`);

done();
