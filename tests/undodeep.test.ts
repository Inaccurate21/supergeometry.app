// Run: npx tsx tests/undodeep.test.ts [fixture] - Undo pressed again and again goes back many saved versions at
// once, each from the versions the engine kept as built - none built again - while what those hold stays inside
// the room the page gives them.
//
// A project's first extrude changed 12 times over, each saved (every step after it built again each time). Then
// Undo ten times, one version at a time: no step built again, the same bodies each time as when that version was
// built (by volume). Redo all the way: the same. Then the room: twenty versions at the most; inside a small cap
// fewer, but never fewer than the four kept before there was a room (one past 900 MB); none past half the room
// left before a fresh engine, above those four; and over many more edits the engine's memory stays where it was.
import { check, done, health } from "./kit";
import { readFileSync } from "node:fs";
import { getOC } from "replicad";
import { debugBodies, keptVersions, rebuildStats, regenerate } from "../src/kernel/engine";
import { engineMB, fewestVersions, keepVersions, keepVersionsWithin, MOST_VERSIONS } from "../src/kernel/pastVersions";
import type { Feature } from "../src/doc/types";

const name = process.argv[2] ?? "desklamp-hand";
const j = JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"));
const A: Feature[] = Array.isArray(j) ? j : (j.doc?.features ?? j.features);
const k = A.findIndex((f) => f.type === "extrude");
const version = (i: number): Feature[] => {
  const out = structuredClone(A);
  (out[k] as { distance: number }).distance += i * 0.1;
  return out;
};
const volumes = () => [...debugBodies().values()].map((b) => +health(b).volume.toFixed(6)).join(",");
const build = async (i: number) => {
  const t = performance.now();
  const r = await regenerate(version(i), true);
  return { ms: Math.round(performance.now() - t), ran: rebuildStats.ran, errors: r.errors.length, v: volumes() };
};
const total = () => keptVersions().mb.reduce((a, b) => a + b, 0);
/** The kept versions, said shortly. */
const kept = () => {
  const { count, mb, ms } = keptVersions();
  return { count, mb: mb.map((x) => +x.toFixed(2)), ms: +ms.toFixed(2) };
};

// (A computer's room, as the page gives it.)
keepVersionsWithin(1200, 200);
const N = 12;
const made: { ms: number; v: string }[] = [];
for (let i = 0; i <= N; i++) {
  const b = await build(i);
  if (i > 0 && b.ran < 2) check(`edit ${i}: the steps after the changed one built again`, false, b);
  if (b.errors) check(`edit ${i}: built without errors`, false, b);
  made.push(b);
}
check("an edit builds every step after it (the time an Undo not kept would take)", made.slice(1).every((b) => b.ms > 0), made.map((b) => b.ms));
check(`${N} saved edits: all of them kept`, keptVersions().count === N, kept());

// Undo ten times, one at a time.
let slow = 0;
let wrong = 0;
let ran = 0;
const undoMs: number[] = [];
for (let i = N - 1; i >= N - 10; i--) {
  const b = await build(i);
  ran += b.ran;
  undoMs.push(b.ms);
  if (b.v !== made[i].v) wrong++;
  if (b.ms > Math.max(50, made[i].ms / 4)) slow++;
}
check("Undo ten times over: every version found as it was built, no step built again", ran === 0, { ran, undoMs });
check("... the same bodies each time as when that version was built", wrong === 0, { wrong });
check("... each answered at once (a quarter of an edit's time at most)", slow === 0, { undoMs, editMs: made.map((b) => b.ms) });
// Redo all the way.
ran = 0;
wrong = 0;
for (let i = N - 9; i <= N; i++) {
  const b = await build(i);
  ran += b.ran;
  if (b.v !== made[i].v) wrong++;
}
check("Redo all the way back: none built again, the same bodies", ran === 0 && wrong === 0, { ran, wrong });
check("the version undone to is not kept twice over (it is the project now)", keptVersions().count === N, kept());

// The room. More edits than versions kept: twenty at the most.
for (let i = N + 1; i <= MOST_VERSIONS + 6; i++) await build(i);
check(`twenty versions at the most`, keptVersions().count === MOST_VERSIONS, kept());
const each = keptVersions().mb[1];
check("what a version holds is worked out (more than nothing, less than a lot)", each > 0.05 && each < 50, kept().mb);
check("... and quickly", keptVersions().ms < 20, kept().ms);
// Never fewer than before there was a room: four up to 900 MB of the engine's memory, one past it.
check("the fewest kept: four up to 900 MB, one past it", fewestVersions(100) === 4 && fewestVersions(900) === 4 && fewestVersions(900.5) === 1 && fewestVersions(1200) === 1);
{
  // (Versions of one step each, nothing in them but the step: 16 kB.)
  const v = Array.from({ length: 6 }, () => [{}]);
  const n = (budget: number, fewest: number, most = MOST_VERSIONS) => keepVersions(v, [], () => undefined, budget, most, fewest).kept.length;
  check("no room: as many as the fewest, never none", n(0, 4) === 4 && n(0, 1) === 1 && n(0, 0) === 1, [n(0, 4), n(0, 1), n(0, 0)]);
  check("room for more: past the fewest while they fit, the most at the most", n(5 / 64 + 1e-9, 4) === 5 && n(5 / 64 + 1e-9, 1) === 5 && n(1, 4) === 6 && n(1, 4, 3) === 3, [n(5 / 64 + 1e-9, 4), n(5 / 64 + 1e-9, 1), n(1, 4), n(1, 4, 3)]);
  check("fewer there than the fewest: all of them", keepVersions(v.slice(0, 2), [], () => undefined, 0, MOST_VERSIONS, 4).kept.length === 2);
}
const floor = fewestVersions();
check("(the tests' engine is under 900 MB: four at the fewest)", floor === 4, engineMB());
// A small cap: as many as fit, and the fewest whatever they hold.
keepVersionsWithin(1200, each * 6.5);
await build(100);
check("a cap for six and a half: six kept", keptVersions().count === 6 && total() <= each * 6.5 + 1e-9, kept());
keepVersionsWithin(1200, each * 2.5);
await build(101);
check("a cap for two and a half: four kept all the same (as many as before there was a cap)", keptVersions().count === floor, kept());
keepVersionsWithin(1200, 0);
await build(102);
check("no room at all: four kept all the same", keptVersions().count === floor, kept());
// A fresh engine about to take over: the four all the same.
keepVersionsWithin(engineMB() + 1, 200);
await build(103);
check("a fresh engine about to take over, the engine under 900 MB: four kept all the same", engineMB() > 900 || keptVersions().count === floor, { kept: kept(), mb: engineMB() });
// Room before a fresh engine: half of it, at most, past the four.
keepVersionsWithin(engineMB() + each * 16, 200);
for (let i = 104; i < 114; i++) await build(i);
check("a fresh engine near: no more than half the room left before it, past the fewest", keptVersions().count >= floor && keptVersions().count <= 8 && (keptVersions().count === floor || total() <= (each * 16) / 2 + 1e-9), kept());

// Many edits, the most kept: the engine's memory stays where it was.
keepVersionsWithin(1200, 200);
const before = engineMB();
for (let i = 200; i < 240; i++) await build(i);
const after = engineMB();
check("forty more edits with twenty versions kept: the engine's memory stays within 150 MB of where it was", after - before < 150, { before, after, kept: keptVersions().count, mb: +total().toFixed(1) });
check("(the engine is the one the tests run on)", !!(getOC() as unknown as { wasmMemory?: unknown }).wasmMemory);
done();
