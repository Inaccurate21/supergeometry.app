// Run: npx tsx tests/threadroom.test.ts
// The Thread tool's Clearance: the round face is turned down (a hole bored out) by it first, so a printed bolt
// turns in a printed nut. (A bolt and a nut threaded here at the same size touched all along their threads.)
import { after, bodies, block, check, cylinder, done, health, near, volume } from "./kit";
import { getOC, type Shape3D } from "replicad";
import type { Feature } from "../src/doc/types";

const oc = getOC();
const gap = (a: Shape3D, b: Shape3D) => {
  const d = new oc.BRepExtrema_DistShapeShape(a.wrapped, b.wrapped);
  try {
    return d.IsDone() ? d.Value() : -1;
  } finally {
    d.delete();
  }
};
const B = (id: string) => bodies().get(id) as Shape3D;
const overlap = (a: Shape3D, b: Shape3D) => {
  try {
    return Math.abs(volume(a.clone().intersect(b.clone()) as Shape3D));
  } catch {
    return -1;
  }
};

// An M10 bolt (r 5, 24 long) and a nut: a block 24 x 24 x 8 with a tap-size hole (r 4.25) round the bolt's middle.
// (The nut starts five and a half turns up the bolt: its ridges lie in the bolt's grooves, as a nut screwed on.)
const Z = Number(process.env.NUTZ ?? 2.25);
const bolt = cylinder("bolt", 5, 24, 15, 15, -6);
const nut = block("nut", 24, 24, 8, [3, 3, Z]);
const pin = cylinder("pin", 4.25, 8, 15, 15, Z);
const bore: Feature = { id: "bore", name: "Subtract", type: "boolean", op: "subtract", target: "nut", tools: ["pin"] } as Feature;
const base = [...bolt, ...nut, ...pin, bore];
const r0 = await after(base);
const round = (body: string) => r0.r.bodies.find((b) => b.id === body)!.faces.find((f) => f.type === "CYLINDRE")!;
const thread = (id: string, body: string, extra: object = {}): Feature => {
  const f = round(body);
  return { id, name: "Thread", type: "thread", face: { body, center: f.center, normal: f.normal, area: f.area }, pitch: 1.5, ...extra } as Feature;
};

let r = await after([...base, thread("tb", "bolt"), thread("tn", "nut")]);
const vBolt = volume(B("bolt"));
const vNut = volume(B("nut"));
const g0 = gap(B("bolt"), B("nut"));
check("no clearance: the bolt and the nut touch along their threads", !r.errors.length && g0 < 1e-3, `gap ${g0.toFixed(5)} ${r.errors.join("; ")}`);

r = await after([...base, thread("tb", "bolt", { clearance: 0 }), thread("tn", "nut", { clearance: 0 })]);
check("a clearance of 0 is no clearance", !r.errors.length && near(volume(B("bolt")), vBolt, 1e-9) && near(volume(B("nut")), vNut, 1e-9));

for (const c of [0.1, 0.2, 0.4]) {
  r = await after([...base, thread("tb", "bolt", { clearance: c }), thread("tn", "nut")]);
  let ok = !r.errors.length && health(B("bolt")).healthy;
  let g = ok ? gap(B("bolt"), B("nut")) : -1;
  // Turned down by c: crests and roots stand c off, the sloping sides half of it (they lie at 30 degrees).
  check(`the bolt with clearance ${c}: sound, smaller, and ${c / 2} off the nut at its nearest`, ok && volume(B("bolt")) < vBolt && near(g, c / 2, c * 0.06) && near(overlap(B("bolt"), B("nut")), 0, 1e-6), `gap ${g.toFixed(4)} vol ${ok ? volume(B("bolt")).toFixed(2) : "-"} ${r.errors.join("; ")}`);
  r = await after([...base, thread("tb", "bolt"), thread("tn", "nut", { clearance: c })]);
  ok = !r.errors.length && health(B("nut")).healthy;
  g = ok ? gap(B("bolt"), B("nut")) : -1;
  check(`the nut with clearance ${c}: sound, its hole bigger, and ${c / 2} off the bolt at its nearest`, ok && volume(B("nut")) < vNut && near(g, c / 2, c * 0.06), `gap ${g.toFixed(4)} ${r.errors.join("; ")}`);
}
r = await after([...base, thread("tb", "bolt", { clearance: 0.2 }), thread("tn", "nut", { clearance: 0.2 })]);
{
  const ok = !r.errors.length && health(B("bolt")).healthy && health(B("nut")).healthy;
  const g = ok ? gap(B("bolt"), B("nut")) : -1;
  check("both with clearance 0.2: 0.2 apart at their nearest", ok && near(g, 0.2, 0.012), `gap ${g.toFixed(4)} ${r.errors.join("; ")}`);
}
// The turned-down size is what the bolt measures: across its crests 10 less twice the clearance.
{
  r = await after([...base, thread("tb", "bolt", { clearance: 0.25 })]);
  const bb = B("bolt").boundingBox.bounds;
  check("the bolt measures 9.5 across with clearance 0.25", !r.errors.length && near(bb[1][0] - bb[0][0], 9.5, 2e-3), `${(bb[1][0] - bb[0][0]).toFixed(4)}`);
}
// A bolt with a head: only the shank under the head is turned down.
{
  const head = cylinder("head", 9, 6, 15, 15, 18);
  const join: Feature = { id: "j", name: "Union", type: "boolean", op: "union", target: "bolt", tools: ["head"] } as Feature;
  const hb = [...bolt, ...head, join];
  const rr0 = await after(hb);
  const shank = rr0.r.bodies.find((b) => b.id === "bolt")!.faces.find((f) => f.type === "CYLINDRE" && Math.abs((f.round?.r ?? 0) - 5) < 1e-6)!;
  const plain: Feature = { id: "thr", name: "Thread", type: "thread", face: { body: "bolt", center: shank.center, normal: shank.normal, area: shank.area }, pitch: 1.5 } as Feature;
  await after([...hb, plain]);
  const v = volume(B("bolt"));
  const rr = await after([...hb, { ...plain, clearance: 0.2 } as Feature]);
  const ok = !rr.errors.length && health(B("bolt")).healthy;
  const bb = ok ? B("bolt").boundingBox.bounds : null;
  // The ring taken: pi (25 - 4.8^2) x 24 = 147.8, less what the thread's grooves no longer hold.
  check("a headed bolt, clearance 0.2: sound, the head as it was, about a ring's worth smaller", ok && near(bb![1][0] - bb![0][0], 18, 1e-3) && v - volume(B("bolt")) > 100 && v - volume(B("bolt")) < 160, `${rr.errors.join("; ")} took ${ok ? (v - volume(B("bolt"))).toFixed(1) : "-"}`);
  // A block cut round it with a clearance of its own: the hole stands that off the bolt as it is now.
  const tall = block("blk", 30, 30, 22);
  const cut: Feature = { id: "cut", name: "Subtract", type: "boolean", op: "subtract", target: "blk", tools: ["bolt"], keepTools: true, clearance: 0.2 } as Feature;
  const r2 = await after([...tall, ...hb, { ...plain, clearance: 0.2 } as Feature, cut]);
  const ok2 = !r2.errors.length && !!B("blk");
  check("a block subtracted round that bolt with clearance 0.2: cut 0.2 off it, or said why in plain words", ok2 ? health(B("blk")).healthy && near(gap(B("blk"), B("bolt")), 0.2, 0.012) : /clear|smaller|thread/i.test(r2.errors.join()), `${r2.errors.join("; ")} gap ${ok2 ? gap(B("blk"), B("bolt")).toFixed(4) : "-"}`);
}
// A blind hole: bored out along its wall only, its bottom where it was.
{
  const blk = block("blk", 30, 30, 20);
  const p2 = cylinder("p2", 4.25, 12, 15, 15, 8);
  const b2: Feature = { id: "b2", name: "Subtract", type: "boolean", op: "subtract", target: "blk", tools: ["p2"] } as Feature;
  const q0 = await after([...blk, ...p2, b2]);
  const wall = q0.r.bodies.find((b) => b.id === "blk")!.faces.find((f) => f.type === "CYLINDRE")!;
  const th: Feature = { id: "t", name: "Thread", type: "thread", face: { body: "blk", center: wall.center, normal: wall.normal, area: wall.area }, pitch: 1.5 } as Feature;
  await after([...blk, ...p2, b2, th]);
  const v = volume(B("blk"));
  const q = await after([...blk, ...p2, b2, { ...th, clearance: 0.2 } as Feature]);
  const ok = !q.errors.length && health(B("blk")).healthy;
  // The ring bored: pi (4.45^2 - 4.25^2) x 12 = 65.6.
  check("a blind hole, clearance 0.2: sound, about a ring's worth bigger", ok && v - volume(B("blk")) > 45 && v - volume(B("blk")) < 72, `${q.errors.join("; ")} took ${ok ? (v - volume(B("blk"))).toFixed(1) : "-"}`);
}
// Wrong values say so.
r = await after([...base, thread("tb", "bolt", { clearance: -0.1 })]);
check("a clearance below 0 is refused in plain words", /clearance cannot be less than 0/.test(r.errors.join()), r.errors.join("; "));
r = await after([...base, thread("tb", "bolt", { clearance: 5 })]);
check("a clearance as big as the rod is refused in plain words", /clearance is more than the rod is thick/.test(r.errors.join()), r.errors.join("; "));
r = await after([...base, thread("tb", "bolt", { clearance: 0.2, starts: 2, left: true })]);
check("two starts, left-hand, clearance 0.2: sound", !r.errors.length && health(B("bolt")).healthy, r.errors.join("; "));

// A nut that sits a whole number of turns up the bolt (6 here, at z 3): its thread is made to go into the bolt's, its
// ridges in the bolt's grooves. (Each thread started from its own face's end: the nut's ridges lay on the bolt's and
// the two ran into each other all along.) A nut cut first and the bolt after go together the same way.
{
  const nut6 = block("nut", 24, 24, 8, [3, 3, 3]);
  const pin6 = cylinder("pin", 4.25, 8, 15, 15, 3);
  const base6 = [...bolt, ...nut6, ...pin6, bore];
  const r6 = await after(base6);
  const round6 = (body: string) => r6.r.bodies.find((b) => b.id === body)!.faces.find((f) => f.type === "CYLINDRE")!;
  const thread6 = (id: string, body: string, extra: object = {}): Feature => {
    const f = round6(body);
    return { id, name: "Thread", type: "thread", face: { body, center: f.center, normal: f.normal, area: f.area }, pitch: 1.5, ...extra } as Feature;
  };
  for (const order of [["tb", "tn"], ["tn", "tb"]]) {
    const ts = order.map((id) => thread6(id, id === "tb" ? "bolt" : "nut"));
    let q = await after([...base6, ...ts]);
    let ov = overlap(B("bolt"), B("nut"));
    check(`nut 6 turns up, ${order[0] === "tb" ? "bolt" : "nut"} threaded first: the threads go together (nothing in common, touching)`, !q.errors.length && ov >= 0 && ov < 1e-3 && gap(B("bolt"), B("nut")) < 1e-3, `common ${ov.toFixed(3)} ${q.errors.join("; ")}`);
    q = await after([...base6, ...ts.map((t) => ({ ...t, clearance: t.id === "tb" ? 0.2 : undefined }))]);
    ov = overlap(B("bolt"), B("nut"));
    const g = gap(B("bolt"), B("nut"));
    check(`  the bolt with clearance 0.2: 0.1 off the nut at its nearest, nothing in common`, !q.errors.length && ov >= 0 && ov < 1e-3 && near(g, 0.1, 0.006), `gap ${g.toFixed(4)} common ${ov.toFixed(3)} ${q.errors.join("; ")}`);
  }
  const q = await after([...base6, { ...thread6("tb", "bolt"), gen: 5 } as Feature, { ...thread6("tn", "nut"), gen: 5 } as Feature]);
  check("  steps saved before: built as they were (the nut's ridges on the bolt's)", !q.errors.length && overlap(B("bolt"), B("nut")) > 1, `common ${overlap(B("bolt"), B("nut")).toFixed(2)}`);
}

// A bolt 18.99 long (12.66 turns) in a nut 8.055 high (5.37 turns) 4.935 up it: where its turns could not be cut as set
// at the first try, the bolt's thread was started 0.37 of a turn on and ran into the nut all along (44 mm3 in common).
// It is stopped a quarter pitch short at one end instead, its turns where they were.
{
  const P = 1.5;
  const fs = [...cylinder("bolt", 5, 18.99, 0, 0, 0), ...block("nut", 20, 20, 8.055, [-10, -10, 4.935]), ...cylinder("pin", 4.25, 8.055, 0, 0, 4.935), { ...bore }];
  const q0 = await after(fs);
  const roundOf = (body: string) => q0.r.bodies.find((b) => b.id === body)!.faces.find((f) => f.type === "CYLINDRE")!;
  const th = (id: string, body: string, extra: object = {}): Feature => {
    const f = roundOf(body);
    return { id, name: "Thread", type: "thread", face: { body, center: f.center, normal: f.normal, area: f.area }, pitch: P, ...extra } as Feature;
  };
  let q = await after([...fs, th("tb", "bolt"), th("tn", "nut")]);
  let ov = overlap(B("bolt"), B("nut"));
  check("a bolt whose thread could not be cut as set at first: it still goes into the nut's (next to nothing in common)", !q.errors.length && ov >= 0 && ov < 0.05 && health(B("bolt")).healthy, `common ${ov.toFixed(3)} ${q.errors.join("; ")}`);
  q = await after([...fs, th("tb", "bolt", { clearance: 0.2 }), th("tn", "nut")]);
  ov = overlap(B("bolt"), B("nut"));
  check("  with clearance 0.2: nothing in common", !q.errors.length && ov >= 0 && ov < 1e-3 && gap(B("bolt"), B("nut")) > 0.05, `common ${ov.toFixed(3)} gap ${gap(B("bolt"), B("nut")).toFixed(4)}`);
  q = await after([...fs, { ...th("tb", "bolt"), gen: 5 } as Feature, { ...th("tn", "nut"), gen: 5 } as Feature]);
  check("  steps saved before: built as they were", !q.errors.length && overlap(B("bolt"), B("nut")) > 1, `common ${overlap(B("bolt"), B("nut")).toFixed(2)}`);
}

// A threaded hole in a plate repeated in a row by a hole pattern: a bolt modelled in a copy goes into the copy's
// thread as into the first. (The copies' turns started where the first one's did, carried along with the copy: the
// bolt ran into the thread all along, 50 mm3 in common.)
for (const kind of ["linear"] as const) {
  const [bx, by] = kind === "linear" ? [20, 0] : [0, 20];
  const fs: Feature[] = [...block("plate", 60, 60, 8.3, [-10, -30, 3]), ...cylinder("pin", 4.25, 8.3, 0, 0, 3), { ...bore, target: "plate" } as Feature, ...cylinder("bolt", 5, 16.6, bx, by, 0)];
  const q0 = await after(fs);
  const at = (body: string, x: number, y: number) => q0.r.bodies.find((b) => b.id === body)!.faces.find((f) => f.type === "CYLINDRE" && Math.hypot(f.center[0] - x, f.center[1] - y) < 1e-3)!;
  const th = (id: string, body: string, x: number, y: number, gen?: number): Feature => {
    const f = at(body, x, y);
    return { id, name: "Thread", type: "thread", face: { body, center: f.center, normal: f.normal, area: f.area }, pitch: 1.5, ...(gen ? { gen } : {}) } as Feature;
  };
  const h = at("plate", 0, 0);
  const pat = { id: "pat", name: "Pattern", type: "transform", bodies: ["plate"], copy: true, hole: { body: "plate", center: h.center, normal: h.normal, area: h.area }, op: kind === "linear" ? { kind: "linear", dir: [1, 0, 0], spacing: 20, count: 3 } : { kind: "circular", axis: { origin: [0, 10, 0], dir: [0, 0, 1] }, count: 4, angle: 360 } } as Feature;
  let q = await after([...fs, th("tn", "plate", 0, 0), pat, th("tb", "bolt", bx, by)]);
  let ov = overlap(B("bolt"), B("plate"));
  check(`a bolt in a copy of a threaded hole, ${kind} pattern: it goes into the copy's thread`, !q.errors.length && ov >= 0 && ov < 1e-3 && health(B("plate")).healthy, `common ${ov.toFixed(3)} ${q.errors.join("; ")}`);
  q = await after([...fs, th("tn", "plate", 0, 0, 5), { ...pat, gen: 5 } as Feature, th("tb", "bolt", bx, by, 5)]);
  ov = overlap(B("bolt"), B("plate"));
  check("  steps saved before: built as they were", !q.errors.length && ov > 1, `common ${ov.toFixed(3)}`);
}

done();
