// Run: npx tsx tests/meshfreeform.test.ts
//
// Smooth faces for the parts of a mesh no plane, cylinder, cone, sphere or torus fits (src/mesh2cad/freeform.ts,
// a port of mesh2cad's freeform.py): the patch flattened, a bicubic B-spline fitted to it, and Mesh to Solid making
// such a part a closed solid with smooth faces where it had flat facets.
import { getOC } from "replicad";
import { check, done } from "./kit";
import { boundaryLoops, fitBspline, flatten, isDisk, knots, toOcc } from "../src/mesh2cad/freeform";
import { meshToSolid } from "../src/mesh2cad/convert";

const oc = getOC() as any;
type P3 = [number, number, number];

/** A grid of (n+1)² points over [-5, 5]², lifted by f; triangles counter-clockwise from above. */
const sheet = (n: number, f: (x: number, y: number) => number) => {
  const V: P3[] = [];
  const F: [number, number, number][] = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) V.push([(i / n) * 10 - 5, (j / n) * 10 - 5, f((i / n) * 10 - 5, (j / n) * 10 - 5)]);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const a = i * (n + 1) + j;
      F.push([a, a + n + 1, a + 1], [a + 1, a + n + 1, a + n + 2]);
    }
  return { V, F };
};

// ---------------------------------------------------------------- the pieces
{
  const k = knots(7, 3);
  check("clamped knots: four zeros, four ones, evenly between", k.length === 11 && k.slice(0, 4).every((x) => x === 0) && k.slice(-4).every((x) => x === 1) && Math.abs(k[5] - 0.5) < 1e-12, k);
  const { V, F } = sheet(12, () => 0);
  check("a sheet is a disk with one boundary loop", isDisk(F) && boundaryLoops(F).length === 1 && boundaryLoops(F)[0].length === 48, boundaryLoops(F).map((l) => l.length));
  const ring = F.filter((_, i) => {
    const t = Math.floor(i / 2);
    const [r, c] = [Math.floor(t / 12), t % 12];
    return !(r >= 4 && r < 8 && c >= 4 && c < 8);
  });
  check("... with a hole cut in it, not a disk (two loops): it can't be flattened", !isDisk(ring) && boundaryLoops(ring).length === 2 && flatten(V, ring) === null);
  const uv = flatten(V, F)!;
  const inside = uv.every(([u, v]) => u >= 0.06 - 1e-9 && u <= 0.94 + 1e-9 && v >= 0.06 - 1e-9 && v <= 0.94 + 1e-9);
  // A flat sheet flattens to itself: distances kept up to one scale.
  const d = (a: number, b: number) => Math.hypot(uv[a][0] - uv[b][0], uv[a][1] - uv[b][1]);
  const s = d(0, 12) / 10;
  const kept = [
    [0, 168],
    [5, 100],
    [13, 77],
  ].every(([a, b]) => Math.abs(d(a, b) - s * Math.hypot(V[a][0] - V[b][0], V[a][1] - V[b][1])) < 1e-6);
  check("a flat sheet flattens to itself (to scale), inside the unit square with its margin", inside && kept, { inside, kept });
}
{
  // A saddle with a twist: no plane, cylinder, cone, sphere or torus.
  const f = (x: number, y: number) => 0.05 * (x * x - y * y) + 0.004 * x * y * y;
  const { V, F } = sheet(20, f);
  const t0 = Date.now();
  const r = fitBspline(V, F, 1e-3)!;
  const ms = Date.now() - t0;
  let far = 0;
  for (let i = 0; i < 200; i++) {
    const x = Math.random() * 8 - 4;
    const y = Math.random() * 8 - 4;
    far = Math.max(far, Math.abs(r[0].dist1([x, y, f(x, y)])));
  }
  check("a saddle fitted by a bicubic B-spline: the true surface within a thousandth of it, quickly", !!r && far < 1e-3 && r[1] < 5e-3 && ms < 3000, { far, err: r?.[1], ms, poles: r?.[0].nu });
  const s = toOcc(oc, r[0]) as any;
  const p = new oc.gp_Pnt(1.5, -2, f(1.5, -2));
  const pr = new oc.GeomAPI_ProjectPointOnSurf(p, s, 1e-9);
  const gap = pr.NbPoints() ? pr.LowerDistance() : Infinity;
  check("the same surface made the kernel's own: a point of the saddle lies on it", gap < 1e-3, gap);
  p.delete();
  pr.delete();
}

// ---------------------------------------------------------------- a part with a smooth top made a solid
/** A 40 × 40 box whose top is a smooth bump with a slope, closed: bottom, four sides, the top. Nine numbers a triangle. */
const bumpBox = (n: number): Float64Array => {
  const L = 40;
  const h = (x: number, y: number) => 8 + 3 * Math.exp(-((x - 20) ** 2 + (y - 22) ** 2) / 90) + 0.03 * x;
  const V: P3[] = [];
  const id = (i: number, j: number, top: boolean) => (top ? 0 : (n + 1) ** 2) + i * (n + 1) + j;
  for (const top of [true, false])
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n; j++) {
        const x = (i / n) * L;
        const y = (j / n) * L;
        V.push([x, y, top ? h(x, y) : 0]);
      }
  const T: number[][] = [];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      T.push([id(i, j, true), id(i + 1, j, true), id(i + 1, j + 1, true)], [id(i, j, true), id(i + 1, j + 1, true), id(i, j + 1, true)]);
      T.push([id(i, j, false), id(i + 1, j + 1, false), id(i + 1, j, false)], [id(i, j, false), id(i, j + 1, false), id(i + 1, j + 1, false)]);
    }
  const side = (t0: number, t1: number, b0: number, b1: number) => T.push([b0, b1, t1], [b0, t1, t0]);
  for (let k = 0; k < n; k++) {
    side(id(k, 0, true), id(k + 1, 0, true), id(k, 0, false), id(k + 1, 0, false));
    side(id(n, k, true), id(n, k + 1, true), id(n, k, false), id(n, k + 1, false));
    side(id(k + 1, n, true), id(k, n, true), id(k + 1, n, false), id(k, n, false));
    side(id(0, k + 1, true), id(0, k, true), id(0, k + 1, false), id(0, k, false));
  }
  const out = new Float64Array(T.length * 9);
  T.forEach((t, i) => t.forEach((v, k) => out.set(V[v], i * 9 + k * 3)));
  return out;
};
{
  const tris = bumpBox(24);
  const plain = meshToSolid(oc, tris, { freeform: false }).report;
  const { brep, report } = meshToSolid(oc, tris);
  const shape = oc.BRepToolsWrapper.Read(brep);
  const valid = new oc.BRepCheck_Analyzer(shape, true, false, false).IsValid();
  const kinds = Object.keys(report.faces);
  check("without smooth faces the bump's top is hundreds of flat bits, some left as flat triangles", !plain.faces.freeform && plain.faces.plane > 500 && plain.facetTriangles > 0, plain);
  check("with them: smooth faces on the bump, nothing left as flat triangles, far fewer faces", (report.faces.freeform ?? 0) >= 1 && report.facetTriangles === 0 && report.faces.plane < plain.faces.plane / 2, report);
  check("a closed, valid solid, one body", report.closed && report.bodies === 1 && valid, { closed: report.closed, bodies: report.bodies, valid });
  check("its volume is the mesh's within 0.05 %", Math.abs(report.volume - report.meshVolume) / report.meshVolume < 5e-4, [report.volume, report.meshVolume]);
  check("the kinds said are the ones known", kinds.every((k) => ["plane", "cylinder", "cone", "sphere", "torus", "freeform"].includes(k)), kinds);
  let stopped = "";
  let fitting = false;
  try {
    meshToSolid(oc, tris, { progress: (stage) => (fitting ||= stage === "freeform"), cancelled: () => fitting });
  } catch (e) {
    stopped = (e as Error).message;
  }
  check("called off while fitting the smooth faces, it stops", stopped === "cancelled", stopped);
}
done();
