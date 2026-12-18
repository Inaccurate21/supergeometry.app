// Loft with guide curves along its sides, and with connection points.
// Run: npx tsx tests/loftrails.test.ts
import type { Feature, Vec3 } from "../src/doc/types";
import { measureVolume } from "../src/kernel/ocFree";
import { getOC } from "replicad";
import { after, check, circle, done, health, poly, profile, rect, sketch, XY, XZ, YZ } from "./kit";

const volume = (s: Parameters<typeof measureVolume>[0] | undefined) => (s ? Math.abs(measureVolume(s)) : 0);

const bb = (s: { boundingBox: { bounds: [Vec3, Vec3] } } | undefined) => s?.boundingBox.bounds;
const loft = (secs: Feature[], extra: Record<string, unknown> = {}): Feature =>
  ({ id: "L", name: "Loft", type: "loft", sections: secs.map((s) => profile(s.id, (s as unknown as { entities: never[] }).entities)), ruled: false, mode: "new", ...extra }) as Feature;

// Connection points: a 20 Ã— 20 square up to a circle (r 12), 40 above.
{
  const sq = sketch("sq", XY(0), [rect("r", -10, -10, 10, 10)]);
  const ci = sketch("ci", XY(40), [circle("c", 0, 0, 12)]);
  const plain = await after([sq, ci, loft([sq, ci])], "L");
  const straight = await after([sq, ci, loft([sq, ci], { connections: [[[10, 10, 0], [12 * Math.SQRT1_2, 12 * Math.SQRT1_2, 40]]] })], "L");
  // The square's corner joined to a point a quarter turn on round the circle: a twisted loft, less inside.
  const twisted = await after([sq, ci, loft([sq, ci], { connections: [[[10, 10, 0], [-12 * Math.SQRT1_2, 12 * Math.SQRT1_2, 40]]] })], "L");
  const vs = [plain, straight, twisted].map((r) => volume(r.body));
  check("connection points: a sound solid", !straight.err && !!straight.body && health(straight.body).healthy, { err: straight.err });
  check("corner to the point over it: about as the plain loft", Math.abs(vs[1] - vs[0]) / vs[0] < 0.005, vs);
  check("corner to a point a quarter turn on: twisted, smaller", !twisted.err && vs[2] < vs[1] * 0.97, vs);
}

// A square to the same square, joined corner to corner: exactly the prism (corners kept sharp).
{
  const a = sketch("a", XY(0), [rect("r", -10, -10, 10, 10)]);
  const b = sketch("b", XY(40), [rect("r", -10, -10, 10, 10)]);
  const r = await after([a, b, loft([a, b], { connections: [[[10, 10, 0], [10, 10, 40]]] })], "L");
  check("square to square: exactly 20 × 20 × 40", !r.err && Math.abs(volume(r.body) - 16000) < 0.5, { err: r.err, v: volume(r.body) });
}

// Two guide curves: circles r 10 at 0 and 60, guides bowing out to x = Â±20 halfway up (in the XZ plane).
{
  const lo = sketch("lo", XY(0), [circle("c", 0, 0, 10)]);
  const hi = sketch("hi", XY(60), [circle("c", 0, 0, 10)]);
  const g = sketch("g", XZ(0), [poly("g1", [[10, 0], [20, 30], [10, 60]], false), poly("g2", [[-10, 0], [-20, 30], [-10, 60]], false)]);
  const rails = [
    { kind: "sketch", sketch: "g", entities: ["g1"] },
    { kind: "sketch", sketch: "g", entities: ["g2"] },
  ];
  const r = await after([lo, hi, g, loft([lo, hi], { rails })], "L");
  const b = bb(r.body);
  check("two guides: the sides bow out to them (x to about 20)", !r.err && !!b && b[1][0] > 18.5 && b[1][0] < 21 && b[0][0] < -18.5, { err: r.err, b });
  check("and not sideways (y stays about 10)", !!b && b[1][1] < 12.5, b);
  check("a sound solid", !!r.body && health(r.body).healthy);
  // The guides' corners halfway up are kept (smoothed over, the side reached only x = 19).
  check("two guides: out to exactly x = 20 at their corners", !!b && Math.abs(b[1][0] - 20) < 1e-6 && Math.abs(b[0][0] + 20) < 1e-6, b);
  // Made before generation 5, the loft builds as it did.
  const old = await after([lo, hi, g, { ...loft([lo, hi], { rails }), gen: 4 } as Feature], "L");
  check("two guides, generation 4: as before", !old.err && Math.abs(volume(old.body) - 26492.761770526067) < 1e-6 * 26492 && old.body?.faces.length === 20, { v: volume(old.body), faces: old.body?.faces.length });

  // A guide that misses a profile says so.
  const far = sketch("f", XZ(0), [poly("f1", [[30, 0], [40, 60]], false)]);
  const bad = await after([lo, hi, far, loft([lo, hi], { rails: [{ kind: "sketch", sketch: "f", entities: ["f1"] }] })], "L");
  check("a guide off the profiles says so", !!bad.err && /touch/.test(bad.err), bad.err);
}

// A grid of 30 guided lofts (five sets of profiles, one, two and four guides, straight and bowed): the side ends at
// the end profiles (it bulged up to 0.19 mm past a vase's top next to the first guide, and its rims were up to 0.1 mm
// off the profiles), every profile and guide lies on the side, and straight guides on the plain loft's own lines
// give the plain loft.
{
  const oc = getOC();
  type Shape = NonNullable<Awaited<ReturnType<typeof after>>["body"]>;
  const exactBox = (sh: Shape): [Vec3, Vec3] => {
    const b = new oc.Bnd_Box();
    oc.BRepBndLib.AddOptimal(sh.wrapped, b, false, false);
    const [a, c] = [b.CornerMin(), b.CornerMax()];
    const r: [Vec3, Vec3] = [[a.X(), a.Y(), a.Z()], [c.X(), c.Y(), c.Z()]];
    a.delete();
    c.delete();
    b.delete();
    return r;
  };
  // The worst distance of the points from the side (the faces that aren't flat).
  const offSide = (sh: Shape, pts: Vec3[]): number => {
    const ds = sh.faces.filter((f) => f.geomType !== "PLANE").map((f) => {
      const d = new oc.BRepExtrema_DistShapeShape();
      d.LoadS1(f.wrapped);
      return d;
    });
    let worst = 0;
    for (const q of pts) {
      const pt = new oc.gp_Pnt(q[0], q[1], q[2]);
      const v = new oc.BRepBuilderAPI_MakeVertex(pt);
      let best = Infinity;
      for (const d of ds) {
        d.LoadS2(v.Vertex());
        d.Perform();
        if (d.IsDone()) best = Math.min(best, d.Value());
      }
      v.delete();
      pt.delete();
      worst = Math.max(worst, best);
    }
    for (const d of ds) d.delete();
    return worst;
  };
  // Points along a closed outline of corners.
  const along = (corners: [number, number][], z: number, k = 8): Vec3[] =>
    corners.flatMap(([x, y], i) => {
      const [x1, y1] = corners[(i + 1) % corners.length];
      return Array.from({ length: k }, (_, t): Vec3 => [x + ((x1 - x) * t) / k, y + ((y1 - y) * t) / k, z]);
    });
  const ring = (r: number, z: number): Vec3[] => Array.from({ length: 48 }, (_, i): Vec3 => [r * Math.cos((Math.PI * i) / 24), r * Math.sin((Math.PI * i) / 24), z]);
  const hexagon = (r: number): [number, number][] => Array.from({ length: 6 }, (_, i): [number, number] => [r * Math.cos((Math.PI * i) / 3), r * Math.sin((Math.PI * i) / 3)]);
  const rounded = (h: number, r: number) => {
    const k = h - r;
    const m = r * (1 - Math.SQRT1_2);
    return [
      { id: "l1", kind: "line", a: [h, -k], b: [h, k] }, { id: "a1", kind: "arc", a: [h, k], m: [h - m, h - m], b: [k, h] },
      { id: "l2", kind: "line", a: [k, h], b: [-k, h] }, { id: "a2", kind: "arc", a: [-k, h], m: [-h + m, h - m], b: [-h, k] },
      { id: "l3", kind: "line", a: [-h, k], b: [-h, -k] }, { id: "a3", kind: "arc", a: [-h, -k], m: [-h + m, -h + m], b: [-k, -h] },
      { id: "l4", kind: "line", a: [-k, -h], b: [k, -h] }, { id: "a4", kind: "arc", a: [k, -h], m: [h - m, -h + m], b: [h, -k] },
    ] as never[];
  };
  const roundedPts = (h: number, r: number, z: number): Vec3[] => {
    const k = h - r;
    const out: Vec3[] = [];
    for (let q = 0; q < 4; q++) {
      const [c, sn] = [Math.cos((Math.PI * q) / 2), Math.sin((Math.PI * q) / 2)];
      const T = (x: number, y: number): Vec3 => [x * c - y * sn, x * sn + y * c, z];
      for (let t = 0; t <= 8; t++) out.push(T(h, -k + (2 * k * t) / 8));
      for (let t = 0; t <= 8; t++) out.push(T(k + r * Math.cos((Math.PI / 2) * (t / 8)), k + r * Math.sin((Math.PI / 2) * (t / 8))));
    }
    return out;
  };
  // Each set: its profiles (entities, height, points on it, reach along x and along y).
  type Sec = { ents: never[]; z: number; pts: Vec3[]; rx: number; ry: number };
  const C = (r: number, z: number): Sec => ({ ents: [circle("c", 0, 0, r)] as never[], z, pts: ring(r, z), rx: r, ry: r });
  const sets: [string, Sec[]][] = [
    ["two circles", [C(10, 0), C(6, 60)]],
    ["three circles", [C(10, 0), C(12, 30), C(6, 60)]],
    ["square to circle", [{ ents: [rect("r", -10, -10, 10, 10)] as never[], z: 0, pts: along([[10, 10], [-10, 10], [-10, -10], [10, -10]], 0), rx: 10, ry: 10 }, C(8, 40)]],
    ["circle, hexagon, circle", [C(10, 0), { ents: [poly("h", hexagon(10))] as never[], z: 50, pts: along(hexagon(10), 50), rx: 10, ry: 10 * Math.cos(Math.PI / 6) }, C(6, 90)]],
    ["rounded square to circle", [{ ents: rounded(10, 4), z: 0, pts: roundedPts(10, 4, 0), rx: 10, ry: 10 }, C(7, 50)]],
  ];
  const plainOf = new Map<string, number>();
  for (const [name, secs] of sets) {
    const sks = secs.map((c, i) => sketch("s" + i, XY(c.z), c.ents));
    const size = Math.max(...secs.map((c) => Math.max(c.rx, c.ry)));
    const [z0, z1] = [secs[0].z, secs[secs.length - 1].z];
    if (name === "two circles") plainOf.set(name, volume((await after([...sks, loft(sks)], "L")).body));
    for (const curved of [false, true])
      for (const nG of [1, 2, 4]) {
        // Guides on +x, -x, +y, -y: through each profile's reach that way; bowed ones 2 further out between.
        const sides: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]].slice(0, nG) as [number, number][];
        const xz: never[] = [];
        const yz: never[] = [];
        const rails: unknown[] = [];
        const guidePts: Vec3[] = [];
        sides.forEach(([sx, sy], g) => {
          const reach = secs.map((c) => [sx ? sx * c.rx : sy * c.ry, c.z]);
          const pts: number[][] = curved ? reach.flatMap((p, i) => (i + 1 < reach.length ? [p, [p[0] + ((reach[i + 1][0] - p[0]) / 2 + 2 * Math.sign(p[0])), (p[1] + reach[i + 1][1]) / 2]] : [p])) : reach;
          const id = "g" + g;
          const e = curved ? { id, kind: "spline", mode: "fit", closed: false, points: pts } : poly(id, pts as [number, number][], false);
          (sx ? xz : yz).push(e as never);
          rails.push({ kind: "sketch", sketch: sx ? "xz" : "yz", entities: [id] });
          const w = (q: number[]): Vec3 => (sx ? [q[0], 0, q[1]] : [0, q[0], q[1]]);
          if (curved) guidePts.push(...pts.map(w));
          else for (let i = 0; i + 1 < pts.length; i++) for (let t = 0; t <= 10; t++) guidePts.push(w([pts[i][0] + ((pts[i + 1][0] - pts[i][0]) * t) / 10, pts[i][1] + ((pts[i + 1][1] - pts[i][1]) * t) / 10]));
        });
        const gs = [...(xz.length ? [sketch("xz", XZ(0), xz)] : []), ...(yz.length ? [sketch("yz", YZ(0), yz)] : [])];
        const label = `${name}, ${nG} ${curved ? "bowed" : "straight"} guide${nG > 1 ? "s" : ""}`;
        const r = await after([...sks, ...gs, loft(sks, { rails })], "L");
        if (!check(`${label}: builds`, !r.err && !!r.body, r.err)) continue;
        const body = r.body as Shape;
        const b = exactBox(body);
        check(`${label}: within its end profiles`, b[0][2] > z0 - 1e-6 && b[1][2] < z1 + 1e-6, b);
        const offS = Math.max(...secs.map((c) => offSide(body, c.pts)));
        check(`${label}: the profiles lie on the side`, offS < 1e-4 * size, offS);
        const offG = offSide(body, guidePts);
        check(`${label}: the guides lie on the side`, offG < 1e-4 * size, offG);
        check(`${label}: a sound solid`, health(body).healthy);
        if (name === "two circles" && !curved) {
          const v = volume(body);
          const plain = plainOf.get(name) ?? 0;
          check(`${label}: the plain loft's volume`, Math.abs(v - plain) < 1e-6 * plain, { v, plain, hand: (Math.PI * 60 * (100 + 60 + 36)) / 3 });
        }
      }
  }
}

done();
