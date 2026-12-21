// Run: npx tsx tests/gridshell.test.ts
// Shell held to volumes worked out by hand: a block, a cylinder and an L with
// different faces open - and parts where two faces are closer together than
// two walls, so their walls run into each other (a hole near a side, a pocket
// near a side, two holes side by side). Those came out wrong without a word:
// a pocket's walls left out (the pocket a window into the hollow), the tube
// round a hole cut a wall and a half short of the opening, a broken shell
// "repaired" a sixth too light. Where it can't be built, it says so.
import { block, circle, cylinder, done, extrude, poly, rect, sketch, XY, XZ } from "./kit";
import { arrangement, regionRef } from "../src/sketch/regions";
import { build as buildNow, edgeRefs, faceRef, near, say } from "./grid";
import { after as afterNow, bodies } from "./kit";
import { makeBox, measureArea, measureVolume } from "replicad";
import type { Feature, SketchEntity } from "../src/doc/types";
// Its steps are built as steps made before a body's separate pieces became bodies of their own: what is measured
// here is one body, pieces and all (tests/apartbodies.test.ts has the pieces as bodies).
const build = ((fs: any, ...rest: any[]) => (buildNow as any)(fs.map((f: any) => (typeof f.gen === "number" ? f : { ...f, gen: 8 })), ...rest)) as typeof buildNow;
const after = ((fs: any, ...rest: any[]) => (afterNow as any)(fs.map((f: any) => (typeof f.gen === "number" ? f : { ...f, gen: 8 })), ...rest)) as typeof afterNow;

const shell = (body: string, faces: any[], thickness: number): Feature => ({ id: "S", name: "S", type: "shell", body, faces, thickness }) as Feature;
const told = (g: Awaited<ReturnType<typeof build>>, body = "A") => `${g.errors.join(" | ")} ${g.unsound} got ${g.vol[body]?.toFixed(2)}`;
const sound = (g: Awaited<ReturnType<typeof build>>) => !g.errors.length && !g.unsound.length;

// ------------------------------------------------------------ plain shapes
{
  const W = 40, D = 30, H = 20;
  const A = block("A", W, D, H);
  for (const t of [0.5, 2, 5, 9, 9.99]) {
    await build(A);
    const top = faceRef("A", (n) => n[2] > 0.99);
    const side = faceRef("A", (n) => n[0] > 0.99);
    const bottom = faceRef("A", (n) => n[2] < -0.99);
    const cases: [string, any[], number][] = [
      ["its top open", [top], W * D * H - (W - 2 * t) * (D - 2 * t) * (H - t)],
      ["top and bottom open (a tube)", [top, bottom], W * D * H - (W - 2 * t) * (D - 2 * t) * H],
      ["its top and a side open", [top, side], W * D * H - (W - t) * (D - 2 * t) * (H - t)],
      ["sealed (no face open)", [], W * D * H - (W - 2 * t) * (D - 2 * t) * (H - 2 * t)],
    ];
    for (const [name, faces, v] of cases) {
      const g = await build([...A, shell("A", faces, t)]);
      say(sound(g) && near(g.vol.A, v, 2e-4), `a block shelled ${t}, ${name}`, `${told(g)} want ${v.toFixed(2)}`);
    }
  }
  const C = cylinder("C", 15, 30);
  for (const t of [1, 5, 14]) {
    await build(C);
    const g = await build([...C, shell("C", [faceRef("C", (n) => n[2] > 0.99)], t)]);
    const v = Math.PI * (225 * 30 - (15 - t) ** 2 * (30 - t));
    say(sound(g) && near(g.vol.C, v, 3e-4), `a cylinder shelled ${t}, its top open`, `${told(g, "C")} want ${v.toFixed(2)}`);
  }
  // An L: the wall is as thick at its inside corner as anywhere (the hollow's corner there is round).
  const sL = sketch("s", XY(), [poly("p", [[0, 0], [40, 0], [40, 15], [15, 15], [15, 40], [0, 40]])]);
  const L = [sL, extrude("L", sL, 10)];
  for (const t of [1, 3, 7]) {
    await build(L);
    const g = await build([...L, shell("L", [faceRef("L", (n) => n[2] > 0.99)], t)]);
    const v = 9750 - ((15 - 2 * t) * (65 - 2 * t) + (1 - Math.PI / 4) * t * t) * (10 - t);
    say(sound(g) && near(g.vol.L, v, 3e-4), `an L shelled ${t}, its top open`, `${told(g, "L")} want ${v.toFixed(2)}`);
  }
}

// ------------------------------------------------------------ faces closer together than two walls
const A = block("A", 40, 30, 20);
const cutIn = (id: string, es: SketchEntity[], depth: number): Feature[] => {
  const s = sketch(`${id}-s`, XY(20), es);
  return [s, extrude(id, s, -depth, "cut", { target: "A" })];
};
/** The part of a disc of radius r beyond a line d from its middle. */
const beyond = (r: number, d: number) => (d >= r ? 0 : r * r * Math.acos(d / r) - d * Math.sqrt(r * r - d * d));
/** What two discs of radius r, d apart, cover together. */
const twoDiscs = (r: number, d: number) => 2 * Math.PI * r * r - (d >= 2 * r ? 0 : 2 * r * r * Math.acos(d / (2 * r)) - (d / 2) * Math.sqrt(4 * r * r - d * d));
/** The hollow of the block with its bottom open, before what stands in it is taken out: its footprint and height. */
const room = (t: number) => ({ area: (40 - 2 * t) * (30 - 2 * t), high: 20 - t });

const close: [string, Feature[], (t: number) => number | null][] = [
  // name, the steps, the shell's volume with the bottom open (null: see below)
  [
    "a hole 2 mm from a side",
    cutIn("h", [circle("c", 5, 15, 3)], 20),
    // The tube round the hole (3 + t), less what of it is in the side wall already.
    (t) => 24000 - 9 * Math.PI * 20 - (room(t).area - (Math.PI * (3 + t) ** 2 - beyond(3 + t, 5 - t))) * room(t).high,
  ],
  [
    "a hole half a millimetre from a side",
    cutIn("h", [circle("c", 3.5, 15, 3)], 20),
    (t) => 24000 - 9 * Math.PI * 20 - (room(t).area - (Math.PI * (3 + t) ** 2 - beyond(3 + t, 3.5 - t))) * room(t).high,
  ],
  [
    "two holes 1.5 mm apart",
    [...cutIn("h", [circle("c", 15, 15, 3)], 20), ...cutIn("g", [circle("c", 22.5, 15, 3)], 20)],
    (t) => 24000 - 18 * Math.PI * 20 - (room(t).area - twoDiscs(3 + t, 7.5)) * room(t).high,
  ],
  [
    "a pocket 2 mm from a side",
    cutIn("h", [rect("r", 2, 10, 12, 20)], 8),
    // Half a millimetre: clear of the side, its edges round (worked out by hand). Thicker, its wall
    // and the side's are one, and the hollow's inside corners come out sharp: the pocket grown by t,
    // as far as it is inside the room - x from t to 12 + t, y from 10 - t to 20 + t, z from 12 - t up.
    (t) => (t < 1 ? 2109.5 : 23200 - (room(t).area * room(t).high - 12 * (10 + 2 * t) * 8)),
  ],
  [
    "a hole 1.7 mm from a pocket",
    [...cutIn("h", [circle("c", 20, 15, 5)], 20), ...cutIn("p", [rect("r", 26, 5, 36, 12)], 8)],
    // Half a millimetre: walls round both, clear of each other (worked out by hand). At 1 and 1.5 the
    // hole's tube and the pocket's walls run into each other: the tube (5 + t), the pocket grown by t
    // (corners sharp), less what the two share - the corner of the grown pocket inside the tube, 8 high.
    (t) => {
      if (t === 0.5) return 2368.2;
      if (t > 2) return null;
      const [r, a, b] = [5 + t, 6 - t, 3 - t];
      const F = (u: number) => (u / 2) * Math.sqrt(r * r - u * u) + ((r * r) / 2) * Math.asin(u / r);
      const u1 = Math.sqrt(r * r - a * a);
      const shared = u1 > b ? F(u1) - F(b) - a * (u1 - b) : 0;
      const hollow = room(t).area * room(t).high - Math.PI * r * r * room(t).high - (10 + 2 * t) * (7 + 2 * t) * 8 + shared * 8;
      return 24000 - 25 * Math.PI * 20 - 560 - hollow;
    },
  ],
];
for (const [name, extra, right] of close) {
  const fs = [...A, ...extra];
  for (const t of [0.5, 1, 1.5, 2.5]) {
    const pre = await build(fs);
    const bottom = faceRef("A", (n) => n[2] < -0.99);
    const g = await build([...fs, shell("A", [bottom], t)]);
    const want = right(t);
    if (name.startsWith("a hole 1.7")) {
      if (t === 0.5) say(sound(g) && near(g.vol.A, 2368.2, 2e-4), `${name}, shelled ${t}: walls round both`, `${told(g)} want 2368.2`);
      // (Between one wall and two apart: the whole part offset inward fails there - it is put together from the hole and the pocket, each grown on its own.)
      else if (t < 2.5) say(sound(g) && near(g.vol.A, want!, 1e-4), `${name}, shelled ${t}: the hole's tube and the pocket's walls run into each other`, `${told(g)} want ${want?.toFixed(2)}`);
      // (At 2.5 the two walls are one lump, and it builds again.)
      else say(sound(g) && near(g.vol.A, 10804, 2e-3), `${name}, shelled ${t}: their walls one lump`, `${told(g)} want about 10804`);
      continue;
    }
    say(sound(g) && want !== null && near(g.vol.A, want, 3e-4), `${name}, shelled ${t}`, `${told(g)} want ${want?.toFixed(1)}`);
  }
}

// More cut-outs closer than two walls, their walls one lump with sharp inside corners (each grown by t,
// what they share counted once): two pockets side by side, and a row of hole, hole, pocket.
{
  const pockets = [...A, ...cutIn("p", [rect("r", 5, 5, 15, 25)], 8), ...cutIn("q", [rect("r", 16.5, 5, 26.5, 25)], 8)];
  for (const t of [1, 1.5]) {
    await build(pockets);
    const g = await build([...pockets, shell("A", [faceRef("A", (n) => n[2] < -0.99)], t)]);
    const want = 20800 - (room(t).area * room(t).high - (21.5 + 2 * t) * (20 + 2 * t) * 8);
    say(sound(g) && near(g.vol.A, want, 1e-4), `two pockets 1.5 mm apart, shelled ${t}: one wall between them`, `${told(g)} want ${want.toFixed(2)}`);
  }
  const row = [...A, ...cutIn("h", [circle("c", 10, 15, 4)], 20), ...cutIn("g", [circle("c", 19.2, 15, 4)], 20), ...cutIn("p", [rect("r", 24.4, 8, 34, 22)], 8)];
  {
    const t = 1;
    await build(row);
    const g = await build([...row, shell("A", [faceRef("A", (n) => n[2] < -0.99)], t)]);
    // Two tubes of 5 (their middles 9.2 apart), the pocket grown to 11.6 x 16, and the bit of the second tube inside it.
    const tubes = twoDiscs(5, 9.2);
    const hollow = room(t).area * room(t).high - tubes * room(t).high - 11.6 * 16 * 8 + beyond(5, 4.2) * 8;
    const want = 24000 - 2 * Math.PI * 16 * 20 - 9.6 * 14 * 8 - hollow;
    say(sound(g) && near(g.vol.A, want, 1e-4), `a hole 1.2 mm from a hole 1.2 mm from a pocket, shelled ${t}: all three walls one lump`, `${told(g)} want ${want.toFixed(2)}`);
  }
}

// Walls as thick as the upright corners are round: 1 mm, half a mm and a fifth of a mm were refused ("Shell didn't
// work") where 2 mm walls round 2 mm corners were made. The inside corners come out sharp, the walls a hair (two
// thousandths of a mm at most) thicker than asked.
for (const r of [2, 1, 0.5, 0.2]) {
  const B = block("A", 40, 30, 20);
  await build(B);
  const rounded = [...B, { id: "F", name: "F", type: "fillet", radius: r, edges: edgeRefs("A", (_m, d) => Math.abs(d[2]) > 0.99) } as Feature];
  await build(rounded);
  const top = faceRef("A", (n) => n[2] > 0.99);
  const outer = (1200 - (4 - Math.PI) * r * r) * 20;
  for (const [what, faces, room] of [["its top open", [top], 36 * 26 * 18], ["sealed", [], 36 * 26 * 16]] as [string, any[], number][]) {
    const g = await build([...rounded, shell("A", faces, 2 * 0 + r)]);
    const want = outer - (40 - 2 * r) * (30 - 2 * r) * (20 - (faces.length ? 1 : 2) * r);
    void room;
    say(sound(g) && g.vol.A >= want - 1e-6 && g.vol.A < want + (2 * (40 + 30) * 20 + 2 * 1200) * 2e-3, `a block with ${r} mm upright rounds, ${what}, walls ${r} thick`, `${told(g)} want ${want.toFixed(2)}`);
  }
}

// Sloping walls opened at an end: a tapered cylinder (10 across the bottom, 5 the top, 20 tall) and a cone. The
// hollow follows the slope right out of the opening; it went straight out through the last wall's depth instead -
// a lip inside a widening opening, a rim thinner than the wall at a narrowing one.
{
  const s = sketch("ts", XY(), [circle("c", 0, 0, 10)]);
  const T = [s, extrude("A", s, 20, "new", { taper: 0.5 })];
  const outer = ((Math.PI * 20) / 3) * (100 + 25 + 50);
  // The inside 1 mm in from the slope (1 / cos of its lean across, level): its radius at height z is u(z).
  const c = Math.hypot(1, 0.25);
  const room = (z0: number, z1: number) => (Math.PI * ((10 - c - 0.25 * z0) ** 3 - (10 - c - 0.25 * z1) ** 3)) / 0.75;
  for (const [what, up, want] of [["its top open", true, outer - room(1, 20)], ["its bottom open", false, outer - room(0, 19)]] as [string, boolean, number][]) {
    await build(T);
    const end = faceRef("A", (n) => (up ? n[2] > 0.99 : n[2] < -0.99));
    const g = await build([...T, shell("A", [end], 1)]);
    say(sound(g) && near(g.vol.A, want, 1e-6), `a tapered cylinder, ${what}, walls 1`, `${told(g)} want ${want.toFixed(3)}`);
  }
  const k = sketch("ks", XZ(), [poly("p", [[0, 0], [10, 0], [0, 20]])]);
  const K = [k, { id: "A", name: "A", type: "revolve", source: { kind: "profile", sketch: "ks", regions: arrangement(k.entities as SketchEntity[]).regions.map(regionRef) }, axis: { origin: [0, 0, 0], dir: [0, 0, 1] }, angle: 360, mode: "new" } as Feature];
  await build(K);
  const bottom = faceRef("A", (n) => n[2] < -0.99);
  const g = await build([...K, shell("A", [bottom], 1)]);
  // Its inside: the cone again, its tip lower by 1 / sin of its half angle.
  const hi = 20 - Math.hypot(10, 20) / 10;
  const want = (Math.PI / 3) * (100 * 20 - (hi / 2) ** 2 * hi);
  say(sound(g) && near(g.vol.A, want, 1e-6), "a cone 20 across and 20 tall, its bottom open, walls 1", `${told(g)} want ${want.toFixed(3)}`);
}

// Walls that meet in the middle: refused saying so, with the thickness that fits. (A cylinder 20 across with walls
// of 10 was told of holes near its sides; a block "try a smaller thickness".)
{
  const B = block("A", 40, 30, 20);
  await build(B);
  const top = faceRef("A", (n) => n[2] > 0.99);
  for (const [what, fs, faces, t, fits] of [
    ["a block 40 x 30 x 20, sealed, walls 10", B, [], 10, "10"],
    ["...its top open, walls 15", B, [top], 15, "15"],
    ["...its top open, walls 100", B, [top], 100, "15"],
  ] as [string, Feature[], any[], number, string][]) {
    const g = await build([...fs, shell("A", faces, t)]);
    say(new RegExp(`no room inside.*thinner than ${fits} mm`).test(g.errors.join()), `${what}: refused, the walls said to meet, thinner than ${fits} fits`, told(g));
  }
  const C = cylinder("A", 10, 20);
  await build(C);
  const ctop = faceRef("A", (n) => n[2] > 0.99);
  const g = await build([...C, shell("A", [ctop], 10)]);
  say(/no room inside.*20 mm across.*thinner than 10 mm/.test(g.errors.join()), "a cylinder 20 across, its top open, walls 10: refused, thinner than 10 fits", told(g));
}

// A pocket cut into the face that is opened hangs from that face alone: said, not left loose.
{
  const fs = [...A, ...cutIn("h", [rect("r", 15, 10, 25, 20)], 8)];
  await build(fs);
  const top = faceRef("A", (n, c) => n[2] > 0.99 && Math.abs(c[2] - 20) < 1e-6);
  const g = await build([...fs, shell("A", [top], 1)]);
  say(/standing loose/.test(g.errors.join()), "a block with a pocket in its top, the top opened: refused (the pocket would come loose)", told(g));
  await build(fs);
  const bottom = faceRef("A", (n) => n[2] < -0.99);
  const b = await build([...fs, shell("A", [bottom], 1)]);
  // The room, less the pocket grown by 1 with its edges round (as the one-step shell makes them).
  const grown = (12 * 12 - (4 - Math.PI)) * 7 + (100 + 40 * (Math.PI / 4) + (2 / 3) * Math.PI);
  say(sound(b) && near(b.vol.A, 23200 - (38 * 28 * 19 - grown), 3e-4), "...its bottom opened instead: walls round the pocket too", `${told(b)} want ${(23200 - (38 * 28 * 19 - grown)).toFixed(1)}`);
}

// A body of two solids apart (two circles pulled up as one body, a block a slot cut in two): each piece shelled on its
// own with the faces picked on it (one with none picked hollowed sealed). Two round pieces were refused, "try a smaller
// thickness", at any thickness.
{
  const s = sketch("s", XY(), [circle("c", 0, 0, 5), circle("d", 20, 0, 5)]);
  const P = [s, extrude("A", s, 10)];
  const can = (t: number, open: boolean) => 250 * Math.PI - Math.PI * (5 - t) ** 2 * (open ? 10 - t : 10 - 2 * t);
  for (const t of [1, 2]) {
    await build(P, { A: 2 });
    const t1 = faceRef("A", (n, c) => n[2] > 0.99 && c[0] < 5);
    const t2 = faceRef("A", (n, c) => n[2] > 0.99 && c[0] > 15);
    const both = await build([...P, shell("A", [t1, t2], t)], { A: 2 });
    say(sound(both) && near(both.vol.A, 2 * can(t, true), 3e-4), `two cylinders as one body, both tops open, walls ${t}: two cups`, `${told(both)} want ${(2 * can(t, true)).toFixed(2)}`);
    const one = await build([...P, shell("A", [t1], t)], { A: 0 });
    say(sound(one) && near(one.vol.A, can(t, true) + can(t, false), 3e-4), `...one top open, walls ${t}: a cup, the other hollowed sealed`, `${told(one)} want ${(can(t, true) + can(t, false)).toFixed(2)}`);
    const sealed = await build([...P, shell("A", [], t)], { A: 0 });
    say(sound(sealed) && near(sealed.vol.A, 2 * can(t, false), 3e-4), `...none open, walls ${t}: both hollowed sealed`, `${told(sealed)} want ${(2 * can(t, false)).toFixed(2)}`);
  }
  const sl = sketch("sl", XY(20), [rect("r", 18, -5, 22, 35)]);
  const Q = [...A, sl, extrude("X", sl, -1, "cut", { target: "A", extent: "through" })];
  await build(Q, { A: 2 });
  const b1 = faceRef("A", (n, c) => n[2] < -0.99 && c[0] < 10);
  const b2 = faceRef("A", (n, c) => n[2] < -0.99 && c[0] > 30);
  const g = await build([...Q, shell("A", [b1, b2], 2)], { A: 2 });
  const half = 18 * 30 * 20 - 14 * 26 * 18;
  say(sound(g) && near(g.vol.A, 2 * half, 3e-4), "a block a slot cut in two, both bottoms open, walls 2: two hollow halves", `${told(g)} want ${2 * half}`);
}
// ------------------------------------------------------------ a row of bosses made by a pattern of features
// One boss's top opened: every boss of the row is opened alike, whichever is picked, as the same row drawn as four
// bosses is with all four tops opened. (What the shell took away was moved to the copies and cut again there: three
// tops opened of four, the ones depending on which was picked, and walls cut through.)
{
  const s = sketch("s", XY(), [rect("r", 0, 0, 90, 30)]);
  const b = sketch("b", XY(5), [circle("c", 12, 15, 5)]);
  const row = [s, extrude("A", s, 5), b, extrude("B", b, 8, "join", { target: "A" }), { id: "RP", name: "RP", type: "transform", bodies: ["A"], copy: true, steps: ["B"], op: { kind: "linear", dir: [1, 0, 0], spacing: 22, count: 4 } } as Feature];
  const b4 = sketch("b", XY(5), [12, 34, 56, 78].map((x, k) => circle(`c${k}`, x, 15, 5)));
  const drawn = [s, extrude("A", s, 5), b4, extrude("B", b4, 8, "join", { target: "A" })];
  await build(drawn);
  const tops = [12, 34, 56, 78].map((x) => faceRef("A", (n, c) => n[2] > 0.99 && Math.abs(c[0] - x) < 1e-6 && c[2] > 12));
  const want = (await build([...drawn, shell("A", tops, 1)])).vol.A;
  for (const x of [12, 56, 78]) {
    // (As the app picks it: with the step that made it, which ties the shell to the pattern.)
    const m = (await after(row)).r.bodies[0].faces.find((f) => f.normal[2] > 0.99 && Math.abs(f.center[0] - x) < 1e-6 && f.center[2] > 12)!;
    const top = { body: "A", center: m.center, normal: m.normal, area: m.area, step: m.step };
    const g = await build([...row, shell("A", [top], 1)]);
    const rings = bodies().get("A")!.faces.filter((f) => f.geomType === "PLANE" && f.center.z > 12.9 && near(measureArea(f), 9 * Math.PI, 1e-6)).length;
    say(sound(g) && rings === 4 && near(g.vol.A, want, 1e-6), `a row of four bosses made by a pattern, the top at x ${x} opened: all four open alike`, `${told(g)} rings ${rings} want ${want.toFixed(2)}`);
  }
}
// ------------------------------------------------------------ thinner than two walls behind the opened face
// A plate 60 x 40 x 6 with an upright 60 x 5 x 30 along its front edge: walls of 3 leave no hollow inside the upright
// or the plate, only behind an opened face. Opened at the front: a 2 deep recess in it with a rim of 3; at the bottom:
// the plate hollowed 3 deep from below. Each came out a sliver lighter, nearly solid, taken for a shell.
{
  const s = sketch("s", XY(), [rect("r", 0, 0, 60, 40)]);
  const w = sketch("w", XY(6), [rect("w", 0, 0, 60, 5)]);
  const P = [s, extrude("A", s, 6), w, extrude("W", w, 30, "join", { target: "A" })];
  await build(P);
  const front = faceRef("A", (n) => n[1] < -0.99);
  const bottom = faceRef("A", (n) => n[2] < -0.99);
  const V = 60 * 40 * 6 + 60 * 5 * 30;
  const f = await build([...P, shell("A", [front], 3)]);
  say(sound(f) && near(f.vol.A, V - 54 * 30 * 2, 1e-6), "a plate with an upright, its front opened, walls 3: a 2 deep recess", `${told(f)} want ${V - 54 * 30 * 2}`);
  const b = await build([...P, shell("A", [bottom], 3)]);
  say(sound(b) && near(b.vol.A, V - 54 * 34 * 3, 1e-6), "...its bottom opened, walls 3: the plate hollowed from below", `${told(b)} want ${V - 54 * 34 * 3}`);
  // Both opened: the recess and the hollow from below meet, the hollow's inside corner where they do round (a wall's
  // reach round the upright's back edge) or square.
  const yz = [2 * 33 + 32 * 3 + (18 - (9 * Math.PI) / 4), 2 * 33 + 32 * 3 + 9];
  const fb = await build([...P, shell("A", [front, bottom], 3)]);
  say(sound(fb) && yz.some((a) => near(fb.vol.A, V - 54 * a, 1e-6)), "...its front and bottom opened, walls 3", `${told(fb)} want ${yz.map((a) => (V - 54 * a).toFixed(2))}`);
}
// ------------------------------------------------------------ a round face opened
// A box 70 x 50 x 30 with its upright corners rounded 6, walls 2, one corner's round opened: the walls stop short of
// it, the box open there from floor to ceiling. It was refused, "try a smaller thickness".
{
  const s = sketch("s", XY(), [rect("r", 0, 0, 70, 50)]);
  const ups = [[0, 0], [70, 0], [70, 50], [0, 50]].map(([x, y]) => ({ body: "A", mid: [x, y, 15], dir: [0, 0, 1], length: 30 }));
  const P = [s, extrude("A", s, 30), { id: "F", name: "F", type: "fillet", edges: ups, radius: 6 } as Feature];
  await build(P);
  const corner = faceRef("A", (n, c) => c[0] < 3 && c[1] < 3 && Math.abs(n[2]) < 1e-6);
  const sealed = (await build([...P, shell("A", [], 2)])).vol.A;
  const g = await build([...P, shell("A", [corner], 2)]);
  const A = bodies().get("A")!;
  const solidAt = (p: [number, number, number]) => Math.abs(measureVolume(A.clone().intersect(makeBox([p[0] - 0.1, p[1] - 0.1, p[2] - 0.1], [p[0] + 0.1, p[1] + 0.1, p[2] + 0.1])))) > 1e-6;
  const mid = 6 - 5 / Math.SQRT2;
  const ok = sound(g) && g.vol.A < sealed - 100 && g.vol.A > sealed - (Math.PI / 4) * (36 - 16) * 26 && !solidAt([mid, mid, 15]) && solidAt([1, 25, 15]) && solidAt([35, 1, 15]) && solidAt([mid, mid, 1]) && solidAt([mid, mid, 29]);
  say(ok, "a box with rounded corners, one corner's round opened, walls 2: open there, the walls and floor kept", `${told(g)} sealed ${sealed.toFixed(2)}`);
  // Its bottom and that corner opened: open below and at the corner down to the floor, no strip of wall left along
  // the bottom of the corner. (A strip stood there, and the shell was refused.)
  const bottom = faceRef("A", (n) => n[2] < -0.99);
  const b = await build([...P, shell("A", [bottom, corner], 2)]);
  const B = bodies().get("A")!;
  const solidB = (p: [number, number, number]) => Math.abs(measureVolume(B.clone().intersect(makeBox([p[0] - 0.1, p[1] - 0.1, p[2] - 0.1], [p[0] + 0.1, p[1] + 0.1, p[2] + 0.1])))) > 1e-6;
  const m1 = 6 - 5.5 / Math.SQRT2;
  const okb = sound(b) && !solidB([m1, m1, 0.5]) && !solidB([m1, m1, 15]) && !solidB([35, 25, 1]) && solidB([1, 25, 15]) && solidB([35, 25, 29]) && solidB([35, 1, 15]);
  say(okb, "...its bottom and that corner opened, walls 2: open below and at the corner, the other walls kept", told(b));
}
// ------------------------------------------------------------ a floor between walls opened
// A tray 50 x 40 x 20, walls and floor 2, its floor opened with walls 1.2: the floor is thinner from above or it is
// refused, but the walls keep their feet. (The hollow went in under the walls, a slot 0.8 tall round the floor.)
{
  const s = sketch("s", XY(), [rect("r", 0, 0, 50, 40)]);
  const h = sketch("h", XY(20), [rect("hr", 2, 2, 48, 38)]);
  const T = [s, extrude("A", s, 20), h, extrude("H", h, -18, "cut", { target: "A" })];
  await build(T);
  const floor = faceRef("A", (n, c) => n[2] > 0.99 && Math.abs(c[2] - 2) < 1e-6);
  const g = await build([...T, shell("A", [floor], 1.2)]);
  const A = bodies().get("A")!;
  const solidAt = (p: [number, number, number]) => Math.abs(measureVolume(A.clone().intersect(makeBox([p[0] - 0.1, p[1] - 0.1, p[2] - 0.1], [p[0] + 0.1, p[1] + 0.1, p[2] + 0.1])))) > 1e-6;
  const ok = g.errors.length ? !g.unsound.length && near(g.vol.A, 50 * 40 * 20 - 46 * 36 * 18, 1e-6) : sound(g) && [[1.7, 20, 1.6], [48.3, 20, 1.6], [25, 1.7, 1.6], [25, 38.3, 1.6]].every((p) => solidAt(p as [number, number, number]));
  say(ok, "a tray's floor opened, walls 1.2: the walls keep their feet", told(g));
}
// ------------------------------------------------------------ a box with a boss inside, its front opened
// A box 60 x 40 x 25 open at the top, walls and floor 3, two ribs and a boss 8 across on its floor, its front opened with walls 2:
// a recess 1 deep in the front, or refused. (It came back with the front shut and only the boss hollowed.)
{
  const s = sketch("s", XY(), [rect("r", 0, 0, 60, 40)]);
  const h = sketch("h", XY(25), [rect("hr", 3, 3, 57, 37)]);
  const k = sketch("k", XY(3), [rect("a", 20, 3, 22, 37), rect("b", 38, 3, 40, 37), circle("c", 10, 20, 4)]);
  const B = [s, extrude("A", s, 25), h, extrude("H", h, -22, "cut", { target: "A" }), k, extrude("K", k, 12, "join", { target: "A" })];
  await build(B);
  const front = faceRef("A", (n, c) => n[1] < -0.99 && Math.abs(c[1]) < 1e-6);
  const g = await build([...B, shell("A", [front], 2)]);
  const A = bodies().get("A")!;
  const solidAt = (p: [number, number, number]) => Math.abs(measureVolume(A.clone().intersect(makeBox([p[0] - 0.1, p[1] - 0.1, p[2] - 0.1], [p[0] + 0.1, p[1] + 0.1, p[2] + 0.1])))) > 1e-6;
  const V = 60 * 40 * 25 - 54 * 34 * 22 + (Math.PI * 16 + 2 * 2 * 34) * 12;
  const ok = g.errors.length ? !g.unsound.length && near(g.vol.A, V, 1e-6) : sound(g) && !solidAt([30, 0.4, 12]) && solidAt([30, 1.6, 12]);
  say(ok, "a box with ribs and a boss inside, its front opened, walls 2: a recess in the front or refused", told(g));
}
done();
