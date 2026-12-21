// Run: npx tsx tests/enclosuretools.test.ts
// The enclosure tools: a screw boss with its ribs, a snap hook and its slot, a lip and its groove along a rim, and a
// rib from lines of a sketch - each on a tray (a 60 x 40 x 20 block hollowed from the top, walls and floor 2 thick).
import { regenerate } from "../src/kernel/engine";
import type { Feature, Vec3 } from "../src/doc/types";
import { after, block, check, circle, done, extrude, health, line, near, poly, rect, sketch, volume, XY } from "./kit";
import { measureArea } from "replicad";

const PI = Math.PI;
const faceRef = (body: string, f: any) => ({ body, center: f.center, normal: f.normal, area: f.area, step: f.step, curve: f.curve });
const facing = (r: any, n: Vec3) => r.bodies[0].faces.filter((f: any) => f.type === "PLANE" && f.normal[0] * n[0] + f.normal[1] * n[1] + f.normal[2] * n[2] > 0.999);

const hollow = sketch("hs", XY(20), [rect("hr", 2, 2, 58, 38)]);
const tray: Feature[] = [...block("B", 60, 40, 20), hollow, extrude("H", hollow, -18, "cut", { target: "B" })];
const t0 = await after(tray, "B");
const V = 60 * 40 * 20 - 56 * 36 * 18;
check("the tray: a block hollowed from the top", !t0.err && near(volume(t0.body), V, 1e-6), `${volume(t0.body)} ${t0.errors}`);
const r0: any = t0.r;
const up = facing(r0, [0, 0, 1]);
const floor = faceRef("B", up.find((f: any) => near(f.center[2], 2, 1e-6)));
const rim = faceRef("B", up.find((f: any) => near(f.center[2], 20, 1e-6)));
const wall = faceRef("B", facing(r0, [1, 0, 0]).find((f: any) => near(f.center[0], 2, 1e-6)));
const box = (s: any) => s.boundingBox.bounds as [Vec3, Vec3];

// A 40 x 40 plate 5 thick with a pillar 12 across and 20 tall standing on its middle.
async function pillar() {
  const pil = sketch("ps", XY(5), [circle("pc", 20, 20, 6)]);
  const plate: Feature[] = [...block("P", 40, 40, 5), pil, extrude("PL", pil, 20, "join", { target: "P" })];
  const pr: any = await regenerate(plate);
  const ptop = faceRef("P", facing(pr, [0, 0, 1]).find((f: any) => near(f.center[2], 5, 1e-6)));
  return { plate, ptop, pv: volume((await after(plate, "P")).body) };
}

// ---------------------------------------------------------------- boss
const boss = (more: Record<string, unknown> = {}): Feature =>
  ({ id: "K", name: "K", type: "boss", face: floor, at: [30, 20, 2], size: "M3", fit: "screw", diameter: 6, height: 10, hole: 2.5, holeDepth: 8, ribs: 0, ribThickness: 1.2, ribReach: 5, ...more }) as Feature;
{
  const a = await after([...tray, boss()], "B");
  check("a boss on the floor: a post 6 across and 10 tall, a 2.5 hole 8 deep", !a.err && near(volume(a.body), V + PI * 9 * 10 - PI * 1.25 * 1.25 * 8, 1e-5), `${volume(a.body) - V} ${a.errors}`);
  check("... one sound solid", health(a.body!).healthy, health(a.body!));
  // (Its side just touching a wall, 3 from it: one sound solid, the post a hair wider so it joins the wall. It was unsound.)
  const w = await after([...tray, boss({ at: [5, 20, 2] })], "B");
  check("a boss whose side just touches a wall: one sound solid of the right size", !w.err && health(w.body!).healthy && near(volume(w.body), V + PI * 9 * 10 - PI * 1.25 * 1.25 * 8, 0.02), `${volume(w.body) - V} ${w.errors} ${JSON.stringify(health(w.body!))}`);
  const made = a.r.bodies[0].faces.filter((f: any) => f.step === "K");
  check("... its faces are the step's own", made.length >= 3, made.length);
}
{
  const a = await after([...tray, boss({ hole: 0 })], "B");
  check("no hole: a plain post", !a.err && near(volume(a.body), V + PI * 9 * 10, 1e-5), `${volume(a.body) - V} ${a.errors}`);
}
{
  const a = await after([...tray, boss({ ribs: 4 })], "B");
  const plain = V + PI * 9 * 10 - PI * 1.25 * 1.25 * 8;
  check("four ribs round its foot: more material, one sound solid", !a.err && volume(a.body) > plain + 20 && health(a.body!).healthy, `${volume(a.body) - plain} ${a.errors}`);
  // A count that is not whole is refused in words (it was rounded); one past 8 makes 8 and says so (no word).
  const half = await after([...tray, boss({ ribs: 2.5, gen: 4 })], "B");
  check("2.5 ribs: refused, a whole number asked for", /number of ribs must be a whole number \(it is 2\.5\)/.test(half.err ?? ""), half.errors);
  const old = await after([...tray, boss({ ribs: 2.5, gen: 3 })], "B");
  check("...a step saved before still builds", !old.err, old.errors);
  const many = await after([...tray, boss({ ribs: 12 })], "B");
  const eight = await after([...tray, boss({ ribs: 8 })], "B");
  const said = (many.r.notes ?? []).map((n) => n.message).join();
  check("12 ribs: 8 made, and said", !many.err && near(volume(many.body), volume(eight.body), 1e-9) && /at most 8 ribs, so 8 were made \(12 were asked for\)/.test(said) && !(eight.r.notes ?? []).length, `${said} ${many.errors}`);
}
{
  // Near a corner: two of its ribs point at walls 6 away - they stop in the wall, none comes out the far side.
  const a = await after([...tray, boss({ at: [8, 8, 2], ribs: 4, ribReach: 20 })], "B");
  const [lo, hi] = a.body ? box(a.body) : [[0, 0, 0], [0, 0, 0]];
  check("ribs longer than the room they have stop at the walls", !a.err && near(lo[0], 0, 1e-6) && near(lo[1], 0, 1e-6) && near(hi[0], 60, 1e-6) && health(a.body!).healthy, `${lo} ${hi} ${a.errors}`);
}
{
  // By the edge of a plate: a rib 5 long pointing at the edge 2 away from the post stops at the edge (it ran on
  // past it, a fin in the air beside the plate) - the same as a rib 2 long.
  const plate = block("P", 40, 40, 3);
  const top = faceRef("P", facing((await after(plate, "P")).r, [0, 0, 1])[0]);
  const one = (reach: number) => after([...plate, boss({ face: top, at: [5, 20, 3], ribs: 1, ribAngle: 180, ribReach: reach })], "P");
  const a = await one(5);
  const want = volume((await one(2)).body);
  check("a rib pointing past a plate's edge stops at the edge", !a.err && near(box(a.body!)[0][0], 0, 1e-6) && near(volume(a.body), want, 1e-4) && health(a.body!).healthy, `${box(a.body!)[0]} ${volume(a.body)} want ${want} ${a.errors}`);
}
{
  const a = await after([...tray, boss({ at: [200, 20, 2] })], "B");
  check("off the body: refused, in words", !!a.err && /off the body/.test(a.err), a.err);
  // Wider than its face all round (a post 30 across on the top of a pillar 12 across): it stood out over every edge
  // with no word. Refused now; half off at a plate's corner, as a corner post is put, it still builds.
  const { plate: pp } = await pillar();
  const pr: any = await regenerate(pp);
  const pilTop = faceRef("P", facing(pr, [0, 0, 1]).find((f: any) => near(f.center[2], 25, 1e-6)));
  const w = await after([...pp, boss({ face: pilTop, at: [20, 20, 25], diameter: 30, hole: 0 })], "P");
  check("a boss wider than its face all round: refused, in words", !!w.err && /wider than the face all round/.test(w.err), w.err);
  const w2 = await after([...pp, boss({ face: pilTop, at: [20, 20, 25], diameter: 30, hole: 0, gen: 2 })], "P");
  check("...a step made before keeps what it built", !w2.err, w2.err);
  const plate3 = block("P", 40, 40, 3);
  const top3 = faceRef("P", facing((await after(plate3, "P")).r, [0, 0, 1])[0]);
  const corner = await after([...plate3, boss({ face: top3, at: [1, 1, 3], hole: 0 })], "P");
  check("a boss half off a plate's corner still builds", !corner.err && health(corner.body!).healthy, corner.err);
  const b = await after([...tray, boss({ hole: 7 })], "B");
  check("a hole wider than the post: refused, in words", !!b.err && /narrower/.test(b.err), b.err);
  // Put on the middle of a plate a pillar stands on: the post would be wholly inside the pillar. It was made with no
  // word - nothing added, or only its hole drilled into the pillar.
  const { plate, ptop, pv } = await pillar();
  for (const hole of [0, 2.5]) {
    const q = await after([...plate, boss({ face: ptop, centered: true, at: [5, 5, 5], hole })], "P");
    check(`a boss wholly inside a pillar (hole ${hole}): refused, in words`, !!q.err && /inside solid material/.test(q.err), q.err ?? volume(q.body) - pv);
  }
  const ok = await after([...plate, boss({ face: ptop, at: [6, 6, 5], hole: 0 })], "P");
  check("...beside the pillar: made", !ok.err && near(volume(ok.body), pv + PI * 9 * 10, 1e-5), `${ok.err} ${volume(ok.body) - pv}`);
  // A post made 5 tall, its hole left 8 deep: 3 into a floor 2 thick (it drilled out through the bottom).
  const c = await after([...tray, boss({ height: 5 })], "B");
  check("a hole deeper than the post and the floor: refused, in words", !!c.err && /out through the face under the post/.test(c.err), c.err ?? volume(c.body) - V);
  const d = await after([...tray, boss({ height: 5, holeDepth: 6 })], "B");
  check("...one 1 into the floor: made", !d.err && near(volume(d.body), V + PI * 9 * 5 - PI * 1.25 * 1.25 * 6, 1e-5), `${volume(d.body) - V} ${d.errors}`);
}
{
  // The floor made thicker afterwards is not the test: the tray made bigger before it is. A boss in the middle stays in the middle.
  const big: Feature[] = [...block("B", 80, 40, 20), hollow, extrude("H", hollow, -18, "cut", { target: "B" })];
  const rb: any = await regenerate(big);
  const fl = faceRef("B", facing(rb, [0, 0, 1]).find((f: any) => near(f.center[2], 2, 1e-6)));
  const a = await after([...big, boss({ face: fl, centered: true, at: [1, 1, 2] })], "B");
  const post = a.r.bodies[0].faces.find((f: any) => f.step === "K" && f.round && !f.round.hole);
  check("put on the middle of the face it stands in the middle", !a.err && !!post && near(post.center[0], 30, 1e-6) && near(post.center[1], 20, 1e-6), `${post?.center} ${a.errors}`);
}

// ---------------------------------------------------------------- snap fit
const snap = (more: Record<string, unknown> = {}): Feature =>
  ({ id: "S", name: "S", type: "snap", face: floor, at: [30, 20, 2], kind: "hook", length: 8, width: 5, thickness: 1.6, overhang: 1.2, hookHeight: 2, angle: 0, clearance: 0.2, ...more }) as Feature;
{
  // The outline: the arm, and the nose (a quarter of it square, the rest sloped back to the arm's middle).
  const [t, L, o, hh] = [1.6, 8, 1.2, 2];
  const pts: [number, number][] = [[-t / 2, 0], [t / 2, 0], [t / 2, L], [t / 2 + o, L], [t / 2 + o, L + hh * 0.25], [0, L + hh], [-t / 2, L + hh]];
  let area = 0;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    area += p[0] * q[1] - q[0] * p[1];
  });
  area = Math.abs(area) / 2;
  const a = await after([...tray, snap()], "B");
  check("a hook on the floor: its outline, 5 wide", !a.err && near(volume(a.body), V + area * 5, 1e-5), `${volume(a.body) - V} ${area * 5} ${a.errors}`);
  const [, hi] = box(a.body!);
  check("... 10 tall from the floor, one sound solid", near(hi[2], 20, 1e-6) && health(a.body!).healthy, hi);
  const b = await after([...tray, snap({ angle: 90 })], "B");
  check("turned a quarter round: the same hook", !b.err && near(volume(b.body), V + area * 5, 1e-5), `${volume(b.body) - V} ${b.errors}`);
}
{
  const a = await after([...tray, snap({ kind: "slot", face: wall, at: [2, 20, 12] })], "B");
  check("a slot in the wall: the hook's size and a clearance all round, the overhang and a clearance deep", !a.err && near(volume(a.body), V - 5.4 * 2.4 * 1.4, 1e-5), `${V - volume(a.body)} ${a.errors}`);
  const b = await after([...tray, snap({ kind: "slot", face: wall, at: [2, 20, 12], through: true })], "B");
  check("... right through the wall", !b.err && near(volume(b.body), V - 5.4 * 2.4 * 2, 1e-5), `${V - volume(b.body)} ${b.errors}`);
  // From the outside of the wall: through that wall alone (it went on through the wall across the tray too).
  const outside = faceRef("B", facing(r0, [-1, 0, 0]).find((f: any) => near(f.center[0], 0, 1e-6)));
  const o = await after([...tray, snap({ kind: "slot", face: outside, at: [0, 20, 12], through: true })], "B");
  check("... from the outside, through that wall only", !o.err && near(volume(o.body), V - 5.4 * 2.4 * 2, 1e-5), `${V - volume(o.body)} ${o.errors}`);
  // Its middle inside the wall that meets this one at the corner: it cut a channel along that whole wall. Refused,
  // in words; clear of it, as before.
  const m = await after([...tray, snap({ kind: "slot", face: outside, at: [0, 1, 12], through: true })], "B");
  check("a through slot whose middle is in the meeting wall: refused, in words", !!m.err && /wall that meets this one/.test(m.err), `${m.err} ${V - volume(m.body)}`);
  const k = await after([...tray, snap({ kind: "slot", face: outside, at: [0, 4, 12], through: true })], "B");
  check("... clear of it: through that wall only", !k.err && near(volume(k.body), V - 5.4 * 2.4 * 2, 1e-5), `${V - volume(k.body)} ${k.errors}`);
  const c = await after([...tray, snap({ kind: "slot", face: wall, at: [2, 200, 12] })], "B");
  check("a slot off the face: refused, in words", !!c.err && /off the body/.test(c.err), c.err);
}
// A through slot 3 x 1 from the outside, its lower part beside the floor: past the wall it cuts a hundredth of its
// size (0.01) into the floor, the same share at every size. (Counted from where the inside test found the wall's far
// face, 0.001 short of it, the same slot at a tenth of the size ended at that face.)
{
  const cutAt = async (u: number, gen?: number) => {
    const hs = sketch("hs", XY(20 * u), [rect("hr", 2 * u, 2 * u, 58 * u, 38 * u)]);
    const T: Feature[] = [...block("B", 60 * u, 40 * u, 20 * u), hs, extrude("H", hs, -18 * u, "cut", { target: "B" })];
    const out = faceRef("B", facing((await after(T, "B")).r, [-1, 0, 0]).find((f: any) => near(f.center[0], 0, 1e-9)));
    const a = await after([...T, snap({ kind: "slot", face: out, at: [0, 20 * u, 2.6 * u], width: 3 * u, hookHeight: 1 * u, overhang: 1 * u, clearance: 0, through: true, ...(gen ? { gen } : {}) })], "B");
    return { err: a.err, cut: (60 * 40 * 20 - 56 * 36 * 18) - volume(a.body) / u ** 3 };
  };
  const one = await cutAt(1);
  // Through the wall 3 x 1 x 2; the floor beside it is notched 0.01 deep under the 0.9 of the slot below z = 2.
  const notch = (one.cut - 6) / 0.01;
  check("a through slot beside a floor: through the wall and 0.01 into the floor", !one.err && near(notch, 0.9, 1e-3), `${one.err} ${one.cut} ${notch}`);
  for (const u of [0.1, 10]) {
    const s = await cutAt(u);
    check(`... the same at ${u} times the size`, !s.err && near(s.cut, one.cut, 2e-5), `${s.err} ${s.cut} ${one.cut}`);
  }
  const old = await cutAt(1, 3);
  check("... a slot made before stops 0.009 past the wall as it did", !old.err && near(old.cut, 6 + notch * 0.009, 1e-5), `${old.cut} ${6 + notch * 0.009}`);
}

{
  const { plate, ptop, pv } = await pillar();
  const hk = await after([...plate, snap({ face: ptop, centered: true, at: [5, 5, 5] })], "P");
  check("a hook wholly inside a pillar: refused, in words", !!hk.err && /inside solid material/.test(hk.err), hk.err ?? volume(hk.body) - pv);
}

// ---------------------------------------------------------------- lip
const lip = (more: Record<string, unknown> = {}): Feature => ({ id: "L", name: "L", type: "lip", faces: [rim], kind: "lip", side: "inside", width: 1, height: 1.5, clearance: 0.2, ...more }) as Feature;
{
  const a = await after([...tray, lip()], "B");
  check("a lip on the inside of the rim: a band 1 wide round the opening, 1.5 tall", !a.err && near(volume(a.body), V + (58 * 38 - 56 * 36) * 1.5, 1e-5), `${volume(a.body) - V} ${a.errors}`);
  check("... one sound solid, 21.5 tall", health(a.body!).healthy && near(box(a.body!)[1][2], 21.5, 1e-6), box(a.body!)[1]);
  const b = await after([...tray, lip({ side: "outside" })], "B");
  check("on the outside: a band 1 wide round the outline", !b.err && near(volume(b.body), V + (60 * 40 - 58 * 38) * 1.5, 1e-5), `${volume(b.body) - V} ${b.errors}`);
  const c = await after([...tray, lip({ kind: "groove" })], "B");
  check("the groove for it: 0.2 wider and 0.2 deeper, cut into the rim", !c.err && near(volume(c.body), V - (58.4 * 38.4 - 56 * 36) * 1.7, 1e-5), `${V - volume(c.body)} ${c.errors}`);
  const d = await after([...tray, lip({ kind: "groove", side: "outside" })], "B");
  check("the groove on the outside", !d.err && near(volume(d.body), V - (60 * 40 - 57.6 * 37.6) * 1.7, 1e-5), `${V - volume(d.body)} ${d.errors}`);
  const e = await after([...tray, lip({ width: 2 })], "B");
  check("as wide as the wall: refused, in words", !!e.err && /as wide as the wall/.test(e.err), e.err);
  const g = await after([...tray, lip({ faces: [floor] })], "B");
  check("a face that goes round no opening: refused, in words", !!g.err && /opening/.test(g.err), g.err);
}
{
  // Grooves beside leaning walls: a box drafted 5 degrees in (narrower at the top) with a groove on the outside, and
  // a tray drafted 5 out (wider at the top) with one round the opening, both shelled 2 from the top. Cut straight
  // down, each left a thin wedge of the wall beside it (a ring outside, a fin inside); it follows the wall now.
  const t5 = Math.tan((5 * PI) / 180);
  const simpson = (f: (z: number) => number) => ((20 - 18.3) / 6) * (f(18.3) + 4 * f(19.15) + f(20));
  const drafted = async (draft: number, side: string) => {
    const fs: Feature[] = block("B", 60, 40, 20);
    (fs[1] as any).draft = draft;
    const top = faceRef("B", facing((await after(fs, "B")).r, [0, 0, 1]).find((f: any) => near(f.center[2], 20, 1e-6)));
    fs.push({ id: "S", name: "S", type: "shell", body: "B", faces: [top], thickness: 2 } as Feature);
    const s = await after(fs, "B");
    const rimD = faceRef("B", facing(s.r, [0, 0, 1]).find((f: any) => near(f.center[2], 20, 1e-6)));
    const a = await after([...fs, lip({ faces: [rimD], kind: "groove", side })], "B");
    return { took: volume(s.body) - volume(a.body), err: a.err, ok: !!a.body && health(a.body).healthy };
  };
  const [W, D] = [60 - 40 * t5, 40 - 40 * t5];
  const out = await drafted(5, "outside");
  const wantOut = simpson((z) => (W + 2 * (20 - z) * t5) * (D + 2 * (20 - z) * t5) - (W - 2.4) * (D - 2.4));
  check("an outside groove on a drafted box: the wall beside it cut away too, no wedge left", !out.err && out.ok && near(out.took, wantOut, 1e-6), `${out.took} want ${wantOut} ${out.err}`);
  const [Wh, Dh] = [60 + 40 * t5 - 4 / Math.cos((5 * PI) / 180), 40 + 40 * t5 - 4 / Math.cos((5 * PI) / 180)];
  const inn = await drafted(-5, "inside");
  const wantIn = simpson((z) => (Wh + 2.4) * (Dh + 2.4) - (Wh - 2 * (20 - z) * t5) * (Dh - 2 * (20 - z) * t5));
  check("an inside groove on a drafted tray: no fin left between it and the opening", !inn.err && inn.ok && near(inn.took, wantIn, 1e-6), `${inn.took} want ${wantIn} ${inn.err}`);
}
{
  // A rim at two heights (the right half of the walls 5 lower): each rim face is a U that stops at the step. Outside,
  // the band ran along both sides of the wall and across the step's ends, with no word: refused, in words.
  const ss = sketch("ss", XY(20), [rect("sr", 30, -1, 61, 41)]);
  const stepped: Feature[] = [...block("B", 60, 40, 20), ss, extrude("ST", ss, -5, "cut", { target: "B" }), hollow, extrude("H", hollow, -18, "cut", { target: "B" })];
  const rs: any = await regenerate(stepped);
  const us = facing(rs, [0, 0, 1]).filter((f: any) => f.center[2] > 10);
  for (const u of us)
    for (const kind of ["lip", "groove"]) {
      const a = await after([...stepped, lip({ faces: [faceRef("B", u)], side: "outside", kind, width: 0.5 })], "B");
      check(`an outside ${kind} on a rim that steps (at ${u.center[2]}): refused, in words`, !!a.err && /all the way round at one height/.test(a.err), a.err);
    }
  // The top of a plain plate goes round no opening, and has nothing past its outline: a band round it, as before.
  const plate = block("P", 60, 40, 5);
  const rp: any = await regenerate(plate);
  const top = faceRef("P", facing(rp, [0, 0, 1])[0]);
  const p = await after([...plate, lip({ faces: [top], side: "outside" })], "P");
  check("an outside lip on a plain plate's top: a band 1 wide round it", !p.err && near(volume(p.body), 60 * 40 * 5 + (60 * 40 - 58 * 38) * 1.5, 1e-5), `${p.err} ${volume(p.body)}`);
  const q = await after([...plate, lip({ faces: [top], side: "outside", kind: "groove" })], "P");
  check("... and a groove round it", !q.err && near(volume(q.body), 60 * 40 * 5 - (60 * 40 - 57.6 * 37.6) * 1.7, 1e-5), `${q.err} ${volume(q.body)}`);
  // A lid: a plug 60 x 40 standing 10 on a wider plate. The plate past the plug's outline is below its walls, not a
  // step in the rim: a band round the plug's top, as on a plain plate (it was refused as a rim that steps).
  const lp = sketch("lp", XY(0), [rect("lpr", -5, -5, 65, 45)]);
  const lq = sketch("lq", XY(2), [rect("lqr", 0, 0, 60, 40)]);
  const lid: Feature[] = [lp, extrude("P", lp, 2), lq, extrude("Q", lq, 10, "join", { target: "P" })];
  const rl: any = await regenerate(lid);
  const plug = faceRef("P", facing(rl, [0, 0, 1]).find((f: any) => near(f.center[2], 12, 1e-6)));
  const lv = 70 * 50 * 2 + 60 * 40 * 10;
  const pl = await after([...lid, lip({ faces: [plug], side: "outside" })], "P");
  check("an outside lip on a plug standing on a wider plate: a band round it", !pl.err && near(volume(pl.body), lv + (60 * 40 - 58 * 38) * 1.5, 1e-5), `${pl.err} ${volume(pl.body)}`);
  const pg = await after([...lid, lip({ faces: [plug], side: "outside", kind: "groove" })], "P");
  check("... and a groove round it", !pg.err && near(volume(pg.body), lv - (60 * 40 - 57.6 * 37.6) * 1.7, 1e-5), `${pg.err} ${volume(pg.body)}`);
}
{
  // One wall 0.8 thick, the lip 1 wide: built (as before), and a note now says where it is wider than the wall.
  const thin = sketch("hs", XY(20), [rect("hr", 0.8, 2, 58, 38)]);
  const tt: Feature[] = [...block("B", 60, 40, 20), thin, extrude("H", thin, -18, "cut", { target: "B" })];
  const rt: any = await regenerate(tt);
  const trim = faceRef("B", facing(rt, [0, 0, 1]).find((f: any) => near(f.center[2], 20, 1e-6)));
  const said = (a: any) => (a.r.notes ?? []).map((x: any) => x.message).join(" ");
  for (const side of ["inside", "outside"]) {
    const a = await after([...tt, lip({ faces: [trim], side })], "B");
    const at = said(a).match(/near \(([-\d.]+), ([-\d.]+), ([-\d.]+)\)/);
    check(`a lip ${side} wider than one wall: made, and a note says where`, !a.err && /wider than the wall in places/.test(said(a)) && !!at && Math.abs(+at[1]) < 1.5 && near(+at[2], 20, 1) && near(+at[3], 20, 1e-6), `${a.err} ${said(a)}`);
  }
  const b = await after([...tray, lip()], "B");
  check("... the walls all thicker than it: no note", !b.err && !/wider than the wall/.test(said(b)), said(b));
}

// ---------------------------------------------------------------- rib
const rib = (sk: Feature, ids: string[], more: Record<string, unknown> = {}): Feature =>
  ({ id: "R", name: "R", type: "rib", path: { kind: "sketch", sketch: sk.id, entities: ids }, thickness: 2, height: 8, extend: true, ...more }) as Feature;
{
  const s = sketch("rs", XY(2), [line("l", [20, 10], [20, 30])]);
  const a = await after([...tray, s, rib(s, ["l"])], "B");
  check("a line on the floor: a rib 2 thick and 8 tall, run on to the walls at both ends", !a.err && near(volume(a.body), V + 2 * 36 * 8, 1e-5), `${volume(a.body) - V} ${a.errors}`);
  check("... one sound solid", health(a.body!).healthy, health(a.body!));
  const b = await after([...tray, s, rib(s, ["l"], { extend: false })], "B");
  check("not run on: as long as the line", !b.err && near(volume(b.body), V + 2 * 20 * 8, 1e-5), `${volume(b.body) - V} ${b.errors}`);
}
{
  // Round a closed spline on the floor, bending gently: a band 2 wide, its area the curve's length times 2. (The kernel's plain area
  // of a face with a spline in its outline is a few tenths of a percent off: the band never matched what it should
  // be, a broken face was taken, and every such rib was refused as damaging the body. Version 4 steps as before.)
  const blob = { id: "c", kind: "spline", closed: true, mode: "fit", points: [[10, 20], [22, 9], [40, 8], [50, 20], [38, 31], [22, 30]] } as any;
  const s = sketch("rs", XY(2), [blob]);
  const q = await after([s, extrude("Q", s, 1)], "Q");
  const L = q.body!.faces.filter((f) => f.geomType !== "PLANE").reduce((n, f) => n + measureArea(f), 0);
  const a = await after([...tray, s, rib(s, ["c"])], "B");
  check("a rib round a closed spline: built, its band about the curve's length times its thickness", !a.err && near((volume(a.body) - V) / (L * 2 * 8), 1, 2e-2) && health(a.body!).healthy, `${a.err} ${volume(a.body) - V} want ${L * 16}`);
  const b = await after([...tray, s, rib(s, ["c"], { gen: 4 })], "B");
  check("... a version 4 rib as it was (refused)", !!b.err, `${b.err} ${volume(b.body) - V}`);
}
{
  // Drawn above the floor: it goes down to the floor, its top where it was drawn.
  const s = sketch("rs", XY(15), [line("l", [40, 10], [40, 30])]);
  const a = await after([...tray, s, rib(s, ["l"])], "B");
  check("a line above the floor: down to the floor, and on to the walls", !a.err && near(volume(a.body), V + 2 * 36 * 13, 1e-5), `${volume(a.body) - V} ${a.errors}`);
  check("... one sound solid, no taller than the tray", health(a.body!).healthy && near(box(a.body!)[1][2], 20, 1e-6), box(a.body!)[1]);
}
{
  // A corner in the path, one end pointing at a wall and one at the open middle.
  const s = sketch("rs", XY(2), [poly("p", [[10, 20], [30, 20], [30, 30]], false)]);
  const a = await after([...tray, s, rib(s, ["p"])], "B");
  check("a path with a corner: one rib, a sound solid, inside the tray", !a.err && volume(a.body) > V + 300 && health(a.body!).healthy && near(box(a.body!)[1][0], 60, 1e-6), `${volume(a.body) - V} ${a.errors}`);
}
{
  // A circle: a ring 2 thick round it. Off the origin (at 30, 20) the circle's two ends missed each other by a
  // rounding, and its rib came out a filled disc.
  const s = sketch("rs", XY(2), [circle("c", 30, 20, 10)]);
  const a = await after([...tray, s, rib(s, ["c"])], "B");
  check("a circle: a ring rib round it, not a disc", !a.err && near(volume(a.body), V + PI * (11 * 11 - 9 * 9) * 8, 1e-5) && health(a.body!).healthy, `${volume(a.body) - V} ${a.errors}`);
}
{
  const s = sketch("rs", XY(15), [line("l", [140, 10], [140, 30])]);
  const a = await after([...tray, s, rib(s, ["l"])], "B");
  check("lines over nothing: refused, in words", !!a.err && /nothing under/.test(a.err), a.err);
  const s2 = sketch("rs", XY(1), [line("l", [20, 10], [20, 30])]);
  const b = await after([...tray, s2, rib(s2, ["l"])], "B");
  check("lines inside the body: refused, in words", !!b.err && /inside the body/.test(b.err), b.err);
}
// ---------------------------------------------------------------- a lip inside a round opening of fitted curves
// A loft from a 30 square to a 10 round, hollowed from the top 2 thick: its opening is a ring of fitted curves. A lip
// 1 wide inside it is a band round the opening, 1.5 tall. (Moved out with sharp corners the ring came back as
// nothing, the way in was taken, and the lip "came out with nothing in it".)
{
  const a = [rect("r", -15, -15, 15, 15)];
  const b = [circle("c", 0, 0, 10)];
  const { profile } = await import("./kit");
  const L: Feature[] = [sketch("la", XY(), a), sketch("lb", XY(30), b), { id: "E", name: "E", type: "loft", sections: [profile("la", a), profile("lb", b)], ruled: false, mode: "new" } as Feature];
  const top = facing((await after(L, "E")).r, [0, 0, 1]).find((f: any) => near(f.center[2], 30, 1e-6));
  const S = [...L, { id: "S", name: "S", type: "shell", body: "E", faces: [faceRef("E", top)], thickness: 2 } as Feature];
  const s = await after(S, "E");
  const ring = facing(s.r, [0, 0, 1]).find((f: any) => near(f.center[2], 30, 1e-6));
  const r = Math.sqrt((PI * 100 - ring.area) / PI);
  const l = await after([...S, { id: "L", name: "L", type: "lip", faces: [faceRef("E", ring)], kind: "lip", side: "inside", width: 1, height: 1.5, clearance: 0.2 } as Feature], "E");
  check("a lip inside the round opening of a hollowed loft: a band 1 wide round it", !l.err && near(volume(l.body) - volume(s.body), PI * ((r + 1) ** 2 - r * r) * 1.5, 0.5) && health(l.body!).healthy, `${l.errors} ${volume(l.body) - volume(s.body)} want ${PI * ((r + 1) ** 2 - r * r) * 1.5}`);
}
// ---------------------------------------------------------------- a rim stopped by a boss at both ends
// A plate 60 x 40 x 10 with a post 24 across standing over its left edge, hollowed from the top 2 thick: its rim runs
// from the post round to the post. An outside lip on it is refused in words. (It was run along the inside of the
// wall as well, the whole rim raised.)
{
  const s = sketch("bs", XY(), [rect("br", 0, 0, 60, 40)]);
  const c = sketch("bc", XY(), [circle("bcc", 0, 20, 12)]);
  const P: Feature[] = [s, extrude("E", s, 10), c, extrude("BP", c, 22, "join", { target: "E" })];
  const top = facing((await after(P, "E")).r, [0, 0, 1]).sort((a: any, b: any) => b.area - a.area)[0];
  const S = [...P, { id: "S", name: "S", type: "shell", body: "E", faces: [faceRef("E", top)], thickness: 2 } as Feature];
  const sr: any = (await after(S, "E")).r;
  const ring = facing(sr, [0, 0, 1]).filter((f: any) => near(f.center[2], 10, 1e-6));
  const l = await after([...S, { id: "L", name: "L", type: "lip", faces: ring.map((f: any) => faceRef("E", f)), kind: "lip", side: "outside", width: 1, height: 1.5, clearance: 0.2 } as Feature], "E");
  check("an outside lip on a rim stopped by a post at both ends: refused in words", !!l.err && /all the way round/.test(l.err), `${l.err} ${volume(l.body)}`);
}
// A lip on the rim and a rib on the floor when what hollows the body is switched off or could not be built: each names
// that step. (They said the face does not go round an opening, and that the lines are inside the body.)
{
  const B = block("B", 60, 40, 20);
  const top = faceRef("B", facing((await after(B, "B")).r, [0, 0, 1])[0]);
  const shell = (more: Record<string, unknown> = {}) => ({ id: "SH", name: "Shell 01", type: "shell", body: "B", faces: [top], thickness: 2, ...more }) as Feature;
  const s1: any = (await after([...B, shell()], "B")).r;
  const shellRim = faceRef("B", facing(s1, [0, 0, 1]).find((f: any) => near(f.center[2], 20, 1e-6)));
  const onRim = { id: "L", name: "Lip 01", type: "lip", faces: [shellRim], kind: "lip", side: "inside", width: 1, height: 1.5, clearance: 0.2 } as Feature;
  const rs = sketch("rs", XY(2), [line("l", [20, 10], [20, 30])]);
  const ribbed = [rs, rib(rs, ["l"])];
  const said = async (steps: Feature[], id: string) => (await after(steps, "B")).errors.find((e) => e.startsWith(`${id}:`)) ?? "";
  const lo = await said([...B, shell({ suppressed: true }), onRim], "L");
  check("a lip on the rim of a shell switched off: says the shell is switched off", /does not go round an opening because "Shell 01", which hollows the body, is switched off/.test(lo), lo);
  // (Renamed while switched off or failed: the new name, not the one it had when last built.)
  const ln = await said([...B, shell({ suppressed: true, name: "Hollow it" }), onRim], "L");
  check("... the shell renamed while switched off: the new name", /because "Hollow it", which hollows/.test(ln), ln);
  const lf = await said([...B, shell({ thickness: 30 }), onRim], "L");
  check("... of a shell that could not be built: says so, naming it", /because "Shell 01", which hollows the body, could not be built - fix that step first/.test(lf), lf);
  const ld = await said([...B, onRim], "L");
  check("... of a shell deleted: the plain message (nothing to name)", /does not go round an opening: tap the rim/.test(ld), ld);
  const ro = await said([...B, shell({ suppressed: true }), ...ribbed], "R");
  check("a rib on the floor of a shell switched off: says the shell is switched off", /The lines are inside the body because "Shell 01", which hollows the body, is switched off/.test(ro), ro);
  const rf = await said([...B, shell({ thickness: 30 }), ...ribbed], "R");
  check("... of a shell that could not be built: says so, naming it", /because "Shell 01", which hollows the body, could not be built/.test(rf), rf);
  const rn = await said([...B, shell({ thickness: 30, name: "Hollow it" }), ...ribbed], "R");
  check("... the shell renamed while it could not be built: the new name", /because "Hollow it", which hollows/.test(rn), rn);
  const co = await said([...tray.map((f) => (f.id === "H" ? ({ ...f, suppressed: true } as Feature) : f)), lip()], "L");
  check("a lip on a tray whose hollowing cut is switched off: names the cut", /because "H", which cuts into the body, is switched off/.test(co), co);
  // A hole through a side wall switched off is not why: not for a lip on the bottom (no opening there, the shell on),
  // nor on the rim of a shell switched off (the shell is named), nor for a rib inside a solid block.
  const hs = sketch("hs", { origin: [60, 0, 0], xDir: [0, 1, 0], normal: [1, 0, 0] }, [circle("hc", 20, 10, 3)]);
  const sideHole = [hs, { ...extrude("HC", hs, -5, "cut", { target: "B" }), name: "Side hole", suppressed: true } as Feature];
  const bottom = faceRef("B", facing((await after(B, "B")).r, [0, 0, -1])[0]);
  const sb = await said([...B, shell(), ...sideHole, { ...onRim, faces: [bottom] } as Feature], "L");
  check("a lip on the bottom of a shelled box, a side hole switched off: the plain message", /does not go round an opening: tap the rim/.test(sb), sb);
  const ss = await said([...B, shell({ suppressed: true }), ...sideHole, onRim], "L");
  check("a lip on the rim of a shell switched off, a side hole also off: names the shell", /because "Shell 01", which hollows the body, is switched off/.test(ss), ss);
  const rs2 = sketch("rs2", XY(10), [line("l", [20, 10], [20, 30])]);
  const si = await said([...B, ...sideHole, rs2, rib(rs2, ["l"])], "R");
  check("a rib inside a solid block, a side hole switched off: the plain message", /The lines are inside the body: draw them/.test(si), si);
}

done();
