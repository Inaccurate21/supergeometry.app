// Run: npx tsx tests/freeformfixes.test.ts - freeform faults found in a review, each put right and held here.
// - Two faces touching only at a corner, extruded together: refused (it left four faces on one edge, and a solid
//   silently an open surface).
// - An edge loop removed from a ring two faces wide: refused (every face came out twice).
// - A hole filled keeps the cage's sharp edges.
// - An Edit Freeform that turns Thickness or Symmetry off still has them off after the project is saved and read
//   (a value left out is not saved at all: the one from before came back).
// - Shell on an open freeform that has a Thickness shells the thick body (it shelled the bare sheet beside it).
// - A freeform with a Thickness mirrored and then stretched (so built again from its cage) keeps its thickness on
//   the side the mirror put it.
// - Shell on a freeform with sharp (creased) edges: walls the thickness asked, the right weight (its walls ran into
//   each other at the sharp edges and the body came out about half as heavy, though it looked sound).
// - Thickness on an open freeform bent sharply at a creased edge: refused, saying why (the same walls ran into each
//   other there); bent a little, it builds as before, and with Round edge it builds.
// - A box's top moved down past its bottom: refused as inside out (it was made the other way out without a word,
//   the box upside down); a step made before keeps the way it had.
// - A box's top moved down onto its bottom: says it has collapsed and what to do (it said only that its surfaces
//   would not close).
import { after, bodies, check, done, health } from "./kit";
import { boxCage, cageEdges, withCreases, cylinderCage, sphereCage, deleteFaces, extrudeFaces, fillLoop, isClosed, planeCage, removeEdgeLoop, torusCage, type Cage } from "../src/freeform/cage";
import { applyFreeformEdits } from "../src/doc/freeformEdits";
import type { FaceRef, Feature } from "../src/doc/types";
import type { Shape3D } from "replicad";

const ff = (id: string, cage: Cage, extra: object = {}): Feature => ({ id, name: id, type: "freeform", cage, ...extra }) as Feature;
const mid = (c: Cage, f: number[]) => [0, 1, 2].map((k) => f.reduce((s, v) => s + c.verts[v][k], 0) / 4);

{
  const c = boxCage([40, 40, 40], 2);
  const top = c.faces.map((f, i) => ({ i, m: mid(c, f) })).filter((x) => x.m[2] > 39.9);
  const a = top.find((x) => x.m[0] < 0 && x.m[1] < 0)!;
  const diag = top.find((x) => x.m[0] > 0 && x.m[1] > 0)!;
  const side = top.find((x) => x.m[0] > 0 && x.m[1] < 0)!;
  check("two top faces touching at a corner, extruded together: refused", extrudeFaces(c, [a.i, diag.i], 8) === null);
  const two = extrudeFaces(c, [a.i, side.i], 8);
  check("two side by side: extruded, the shape still closed", !!two && isClosed(two.cage), { faces: two?.cage.faces.length });
  const one = extrudeFaces(c, [a.i], 8);
  check("one alone: extruded, closed", !!one && isClosed(one.cage));
}
{
  // The default ring: loops round it taken away until it is two faces wide - then no more.
  let c: Cage | null = torusCage();
  const widths: number[] = [c.faces.length];
  for (let n = 0; n < 4 && c; n++) {
    let next: Cage | null = null;
    for (const [a, b] of cageEdges(c)) {
      const t = removeEdgeLoop(c, a, b);
      // (A loop running round the ring: taking it away leaves fewer faces across.)
      if (t && t.faces.length === c.faces.length - 8) {
        next = t;
        break;
      }
    }
    if (!next) break;
    c = next;
    widths.push(c.faces.length);
    const keys = new Set(c.faces.map((f) => [...f].sort((x, y) => x - y).join()));
    if (keys.size !== c.faces.length) widths.push(-1);
  }
  check("edge loops taken off a ring: never a face twice, and it stays closed", !widths.includes(-1) && !!c && isClosed(c), widths);
}
{
  const box = boxCage([40, 40, 40], 1);
  const sharp = cageEdges(box).slice(0, 3);
  const top = box.faces.findIndex((f) => mid(box, f)[2] > 39.9);
  const loop = box.faces[top];
  const open = { ...deleteFaces({ ...box, creases: sharp }, [top]) };
  const filled = fillLoop(open, open.faces.length === 5 ? loop : loop);
  check("a hole filled: the sharp edges kept", !!filled && (filled.creases?.length ?? 0) === (open.creases?.length ?? 0) && (open.creases?.length ?? 0) > 0, { before: open.creases?.length, after: filled?.creases?.length });
}
{
  const base = ff("M", planeCage([40, 40], 2), { thickness: 4, thickSide: "up", symmetry: { origin: [0, 0, 0], normal: [1, 0, 0] } });
  const edit = { id: "E", name: "E", type: "freeformEdit", target: "M", patch: { cage: planeCage([40, 40], 2), thickness: undefined, symmetry: undefined, unset: ["thickness", "thickSide", "thickRound", "symmetry", "symmetryMore", "surface"] } } as unknown as Feature;
  const saved = JSON.parse(JSON.stringify([base, edit])) as Feature[];
  const [now] = applyFreeformEdits(saved) as unknown as { thickness?: number; symmetry?: unknown; unset?: unknown }[];
  check("an edit that turned Thickness and Symmetry off: still off after save and read", now.thickness === undefined && now.symmetry === undefined && now.unset === undefined, now);
  const kept = { id: "E", name: "E", type: "freeformEdit", target: "M", patch: { cage: planeCage([40, 40], 2) } } as unknown as Feature;
  const [same] = applyFreeformEdits(JSON.parse(JSON.stringify([base, kept])) as Feature[]) as unknown as { thickness?: number; symmetry?: unknown }[];
  check("an edit that only changed the cage: Thickness and Symmetry as they were", same.thickness === 4 && !!same.symmetry, same);
}
{
  // A sheet 40 x 40 with a Thickness of 10 up: a slab from z 0 to 10. Shelled 1 with its top open: a tray.
  const fs: Feature[] = [ff("S", planeCage([40, 40], 2), { thickness: 10, thickSide: "up" })];
  const a = await after(fs, "S");
  const top = a.r.bodies[0].faces.filter((f) => f.normal[2] > 0.999 && Math.abs(f.center[2] - 10) < 1e-3);
  const refs: FaceRef[] = top.map((f) => ({ body: "S", center: f.center, normal: f.normal, area: f.area }) as FaceRef);
  const slab = health(a.body as Shape3D).volume;
  const b = await after([...fs, { id: "Sh", name: "Sh", type: "shell", body: "S", faces: refs, thickness: 1 } as Feature], "S");
  const h = b.body && health(b.body as Shape3D);
  const [lo, hi] = b.body ? (b.body as Shape3D).boundingBox.bounds : [[0, 0, 0], [0, 0, 0]];
  // (A tray: the floor 40 x 40 x 1 and four walls 9 high, 1 thick - 1600 + 4 x 39 x 9 = 3004.)
  check("a thick open freeform shelled 1, its top open: a tray of 3004 in the slab's own place", top.length > 0 && !b.errors.length && !!h && h.healthy && Math.abs(h.volume - 3004) < 1 && Math.abs(lo[2]) < 1e-6 && Math.abs(hi[2] - 10) < 1e-6, { errors: b.errors, slab, v: h?.volume, z: [lo[2], hi[2]], top: top.length });
}
{
  // A sheet at z 0 with a Thickness of 4 up (z 0 to 4), mirrored in the plane z = 10 (z 16 to 20), then stretched
  // twice as long in x - which builds it again from its cage: still z 16 to 20.
  const fs: Feature[] = [
    ff("S", planeCage([40, 40], 2), { thickness: 4, thickSide: "up" }),
    { id: "Mi", name: "Mi", type: "transform", bodies: ["S"], copy: false, op: { kind: "mirror", plane: { origin: [0, 0, 10], xDir: [1, 0, 0], normal: [0, 0, 1] } } } as Feature,
  ];
  const z = () => {
    const s = [...bodies().values()][0] as Shape3D;
    const [lo, hi] = s.boundingBox.bounds;
    return [+lo[2].toFixed(4), +hi[2].toFixed(4), +(hi[0] - lo[0]).toFixed(3)];
  };
  const a = await after(fs);
  const mirrored = z();
  const b = await after([...fs, { id: "St", name: "St", type: "transform", bodies: ["S"], copy: false, op: { kind: "scaleXYZ", center: [0, 0, 0], factors: [2, 1, 1] } } as Feature]);
  const stretched = z();
  check("a thick sheet mirrored: its wall the other side of the mirror (z 16 to 20)", !a.errors.length && mirrored[0] === 16 && mirrored[1] === 20, mirrored);
  check("then stretched in x (built again from its cage): the wall still from z 16, twice as long", !b.errors.length && stretched[0] === 16 && stretched[2] === 80, stretched);
}
{
  // A 30 mm box of sharp edges (every cage edge creased), its whole top opened, 2 mm walls: 30^3 - 26 x 26 x 28.
  const c = withCreases(boxCage([30, 30, 30], 2), cageEdges(boxCage([30, 30, 30], 2)));
  const base = await after([ff("B", c)], "B");
  const tops = (base.r.bodies.find((b: { id: string }) => b.id === "B")!.faces as { center: [number, number, number]; normal: [number, number, number]; area: number }[]).filter((f) => f.normal[2] > 0.999 && f.center[2] > 29);
  const faces: FaceRef[] = tops.map((f) => ({ body: "B", center: f.center, normal: f.normal, area: f.area }));
  const r = await after([ff("B", c), { id: "Sh", name: "Sh", type: "shell", body: "B", faces, thickness: 2 } as Feature], "B");
  const v = r.body ? Math.abs(health(r.body).volume) : 0;
  check("a sharp-edged freeform box opened at the top, 2 mm walls: 8072 mm3", !r.errors.length && tops.length === 4 && Math.abs(v - 8072) < 0.5 && health(r.body!).healthy, { v, errors: r.errors });
  // And shelled again: the second shell works on the shelled body, not on the cage's solid.
  const r2 = await after([ff("B", c), { id: "Sh", name: "Sh", type: "shell", body: "B", faces, thickness: 2 } as Feature, { id: "Sh2", name: "Sh2", type: "shell", body: "B", faces: [{ body: "B", center: [0, -15, 15], normal: [0, -1, 0], area: 0 }], thickness: 0.5 } as Feature], "B");
  check("  a second shell after it does not bring back the solid box", !r2.body || Math.abs(health(r2.body).volume) < 8072 + 0.5, { v: r2.body && health(r2.body).volume, errors: r2.errors });
}
{
  // A 40 mm sheet folded along a creased middle line, 2 mm thick.
  const folded = (deg: number): Cage => {
    const c = planeCage([40, 40], 4);
    const a = (deg * Math.PI) / 180;
    const verts = c.verts.map((p) => (p[0] > 1e-9 ? [p[0] * Math.cos(a), p[1], p[0] * Math.sin(a)] : p) as [number, number, number]);
    const creases = c.faces.flatMap((f) => [[f[0], f[1]], [f[1], f[2]], [f[2], f[3]], [f[3], f[0]]] as [number, number][]).filter(([i, j]) => Math.abs(c.verts[i][0]) < 1e-9 && Math.abs(c.verts[j][0]) < 1e-9);
    return { ...c, verts, creases };
  };
  const sheet = (deg: number, extra: object = {}) => after([ff("S", folded(deg), { surface: true, thickness: 2, thickSide: "down", ...extra })], "S");
  const bent = await sheet(45);
  check("a sheet folded 45 degrees at a crease, given a Thickness: refused, saying why", /sharp \(creased\) edges/.test(bent.errors.join(" ")), bent.errors);
  const little = await sheet(10);
  const v = little.body ? Math.abs(health(little.body).volume) : 0;
  check("  folded 10 degrees: builds, about its area times its thickness", !little.errors.length && Math.abs(v / 3200 - 1) < 0.003, { v, errors: little.errors });
  const round = await sheet(45, { thickRound: true });
  check("  folded 45 degrees with Round edge: builds, sound", !round.errors.length && !!round.body && health(round.body).healthy, round.errors);
}
{
  const c = boxCage([30, 30, 30], 2);
  const lower = (d: number): Cage => ({ ...c, verts: c.verts.map((p) => (p[2] > 29.9 ? [p[0], p[1], p[2] - d] : p) as [number, number, number]) });
  const through = await after([ff("T", lower(40), { gen: 4 })], "T");
  check("a box's top moved 40 down, past its bottom: refused as inside out", /inside out/.test(through.errors.join(" ")), through.errors);
  const old = await after([ff("T", lower(40), { gen: 3 })], "T");
  check("  made before: built as it was", !old.errors.length && !!old.body, old.errors);
  const flat = await after([ff("T", lower(30), { gen: 4 })], "T");
  check("  moved 30 down, onto its bottom: says it has collapsed, and what to do", /collapsed somewhere/.test(flat.errors.join(" ")), flat.errors);
  const most = await after([ff("T", lower(25), { gen: 4 })], "T");
  check("  moved 25 down, still above the bottom: builds", !most.errors.length && !!most.body && health(most.body).healthy, most.errors);
  for (const kind of ["box", "cylinder", "sphere", "torus"] as const) {
    const r = await after([ff("P", kind === "box" ? boxCage() : kind === "torus" ? torusCage() : kind === "cylinder" ? cylinderCage() : sphereCage(), { gen: 4 })], "P");
    check(`  a new ${kind} builds`, !r.errors.length, r.errors);
  }
}
done();
