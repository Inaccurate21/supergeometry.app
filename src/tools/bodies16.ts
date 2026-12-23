// Etap 16, bodies: Bend (a body bent along an axis, through its mesh - L51), Align to a body (a face of one body put
// flat against a face of another - L57) and Clone (a copy that follows what is done to its original later - L56).

import { tr } from "../i18n";
import type { Feature, Vec3 } from "../doc/types";
import { stlOf, weld, type PlainMesh } from "../io/decimate";
import type { ToolPointer } from "../view/input";
import type { AppContext, Tool } from "./tool";

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const L = Math.hypot(...a) || 1;
  return [a[0] / L, a[1] / L, a[2] / L];
};

// ------------------------------------------------------------------------------------------------ bend (L51)

export interface BendSpec {
  /** The axis it is bent along (the body's length) and the way it bends towards (square to it). */
  along: Vec3;
  toward: Vec3;
  /** How far round (degrees; minus: the other way). */
  angle: number;
  /** Bent from here to here along the axis (mm from the body's start along it); missing: its whole length. */
  from?: number;
  to?: number;
}

/**
 * Each triangle split in four, again and again, until no edge is longer than `most` (the same for every triangle, so
 * no cracks), but never past `cap` triangles.
 */
export function subdivide(m: PlainMesh, most: number, cap = 400_000): { positions: number[]; indices: number[] } {
  let P = Array.from(m.positions);
  let F = Array.from(m.indices);
  const longest = () => {
    let L = 0;
    for (let t = 0; t < F.length; t += 3)
      for (let e = 0; e < 3; e++) {
        const [a, b] = [F[t + e], F[t + ((e + 1) % 3)]];
        L = Math.max(L, Math.hypot(P[3 * a] - P[3 * b], P[3 * a + 1] - P[3 * b + 1], P[3 * a + 2] - P[3 * b + 2]));
      }
    return L;
  };
  while (longest() > most && F.length / 3 * 4 <= cap) {
    const mid = new Map<string, number>();
    const at = (a: number, b: number) => {
      const k = a < b ? `${a},${b}` : `${b},${a}`;
      let i = mid.get(k);
      if (i === undefined) {
        i = P.length / 3;
        P.push((P[3 * a] + P[3 * b]) / 2, (P[3 * a + 1] + P[3 * b + 1]) / 2, (P[3 * a + 2] + P[3 * b + 2]) / 2);
        mid.set(k, i);
      }
      return i;
    };
    const next: number[] = [];
    for (let t = 0; t < F.length; t += 3) {
      const [a, b, c] = [F[t], F[t + 1], F[t + 2]];
      const [ab, bc, ca] = [at(a, b), at(b, c), at(c, a)];
      next.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    }
    F = next;
  }
  return { positions: P, indices: F };
}

/**
 * The mesh bent round an axis square to `along` and `toward`: what lies between `from` and `to` along the axis goes
 * round an arc of `angle` (its middle line keeping its length), what is past `to` carries on straight from the
 * arc's end, what is before `from` stays where it is.
 */
export function bendMesh(m: PlainMesh, s: BendSpec): { positions: number[]; indices: number[]; length: number; radius: number } {
  const d = unit(s.along);
  // (Square to the axis, whatever was given.)
  const u = unit(sub(s.toward, [d[0] * dot(s.toward, d), d[1] * dot(s.toward, d), d[2] * dot(s.toward, d)]));
  const P = m.positions;
  let lo = Infinity;
  let hi = -Infinity;
  let mid = 0;
  const n = P.length / 3;
  for (let i = 0; i < n; i++) {
    const t = P[3 * i] * d[0] + P[3 * i + 1] * d[1] + P[3 * i + 2] * d[2];
    lo = Math.min(lo, t);
    hi = Math.max(hi, t);
    mid += P[3 * i] * u[0] + P[3 * i + 1] * u[1] + P[3 * i + 2] * u[2];
  }
  mid /= Math.max(1, n);
  const a0 = lo + (s.from ?? 0);
  const a1 = s.to !== undefined ? lo + s.to : hi;
  const L = Math.max(1e-9, a1 - a0);
  const th = (s.angle * Math.PI) / 180;
  const R = Math.abs(th) < 1e-9 ? Infinity : L / th;
  const out: number[] = new Array(P.length);
  for (let i = 0; i < n; i++) {
    const p: Vec3 = [P[3 * i], P[3 * i + 1], P[3 * i + 2]];
    const t = dot(p, d);
    const h = dot(p, u) - mid;
    // The rest (along the third way) stays.
    const rest: Vec3 = sub(p, [d[0] * t + u[0] * (h + mid), d[1] * t + u[1] * (h + mid), d[2] * t + u[2] * (h + mid)]);
    let nt = t;
    let nh = h;
    if (Number.isFinite(R) && t > a0) {
      const s1 = Math.min(t, a1) - a0;
      const phi = s1 / R;
      // Round the centre R up from the middle line at a0: a point h up goes round at R - h.
      nt = a0 + (R - h) * Math.sin(phi);
      nh = R - (R - h) * Math.cos(phi);
      if (t > a1) {
        // Past the arc: straight on along its end's direction.
        const extra = t - a1;
        nt += extra * Math.cos(phi);
        nh += extra * Math.sin(phi);
      }
    }
    for (let k = 0; k < 3; k++) out[3 * i + k] = rest[k] + d[k] * nt + u[k] * (nh + mid);
  }
  return { positions: out, indices: Array.from(m.indices), length: L, radius: R };
}

const AXES: Record<string, Vec3> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], "-x": [-1, 0, 0], "-y": [0, -1, 0], "-z": [0, 0, -1] };

export function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/**
 * A mesh put in the body's place: brought in as an STL step (a body of its own, named after the old one) and the old
 * body deleted - one step to undo.
 */
export function meshAsBody(app: AppContext, body: string, mesh: PlainMesh, what: string): void {
  const stl = stlOf([mesh]);
  const name = app.store.doc.names?.[body] ?? app.result?.bodies.find((x) => x.id === body)?.name ?? "Body";
  const imp = app.store.newIdentity("import");
  const del = app.store.newIdentity("delete");
  app.store.commit((d) => {
    d.features.push(
      { ...imp, type: "import", format: "stl", fileName: `${name} (${what})`, data: toBase64(stl) } as unknown as Feature,
      { ...del, type: "delete", bodies: [body] } as unknown as Feature,
    );
  });
}

/**
 * The bent mesh made a solid of true faces (as Mesh to Solid does) and put in the original's place. Whether it was:
 * if no closed solid came of it, the mesh is put in instead (said why).
 */
/**
 * A mesh made a solid of true faces (flat faces planes, rounds true cylinders...) by mesh2cad: its B-rep and a word
 * on its faces (e.g. "flat faces: 8, cylinders: 2"); "open" when it does not come out closed and wholly of true faces.
 */
export async function exactSolidOf(app: AppContext, m: { positions: ArrayLike<number>; indices: ArrayLike<number> }, status: string): Promise<{ brep: string; kinds: string } | "open"> {
  const { convertMesh } = await import("../mesh2cad/client");
  const tris = new Float64Array(m.indices.length * 3);
  for (let i = 0; i < m.indices.length; i++) {
    const v = m.indices[i];
    tris[i * 3] = m.positions[v * 3];
    tris[i * 3 + 1] = m.positions[v * 3 + 1];
    tris[i * 3 + 2] = m.positions[v * 3 + 2];
  }
  try {
    const job = convertMesh(tris, undefined, (_s, message, done) => app.ui.setStatus(`${tr(status)}: ${tr(message)} ${Math.round(done * 100)}%`));
    const { brep, report } = await job.result;
    if (!report.closed || report.facetRegions) return "open";
    const kinds = Object.entries(report.faces).filter(([, n]) => n > 0).map(([k, n]) => `${tr(({ plane: "flat faces", cylinder: "cylinders", cone: "cones", sphere: "spheres", torus: "tori", freeform: "smooth faces" } as Record<string, string>)[k] ?? "other faces")}: ${n}`).join(", ");
    return { brep, kinds };
  } finally {
    app.ui.setStatus(null);
  }
}

/** The bent mesh made a solid of true faces and put in the body's place; false (said why) when it can't be. */
async function bentAsSolid(app: AppContext, body: string, bent: PlainMesh, angle: number): Promise<boolean> {
  try {
    const got = await exactSolidOf(app, bent, "Bend");
    if (got === "open") {
      app.ui.toast(tr("The bent body did not come out as a closed solid of true faces: put in as a mesh"), "error");
      return false;
    }
    const name = app.store.doc.names?.[body] ?? app.result?.bodies.find((x) => x.id === body)?.name ?? "Body";
    const imp = app.store.newIdentity("import");
    const del = app.store.newIdentity("delete");
    app.store.commit((d) => {
      d.features.push(
        { ...imp, type: "import", format: "brep", fileName: `${name} (${tr("bent")})`, data: toBase64(new TextEncoder().encode(got.brep)), apart: true } as unknown as Feature,
        { ...del, type: "delete", bodies: [body] } as unknown as Feature,
      );
    });
    app.ui.toast(tr("Bent {0}° as an exact solid ({1}); the original is deleted - Undo brings it back").replace("{0}", String(angle)).replace("{1}", got.kinds));
    return true;
  } catch (err) {
    app.ui.toast(`${tr("Could not make a solid of the mesh")}: ${(err as Error).message}; ${tr("put in as a mesh")}`, "error");
    return false;
  }
}

/** Bend: the body picked, an angle and two directions asked; the bent body put in (a mesh) in the original's place. */
export async function bendBody(app: AppContext, body: string): Promise<void> {
  const b = app.view.body(body);
  if (!b) return void app.ui.toast("Tap a body first", "error");
  const axes = [
    { id: "x", label: "X" },
    { id: "y", label: "Y" },
    { id: "z", label: "Z" },
  ];
  // A straight edge of this body picked with it: the bend can be at that edge, round a line along it.
  const edgeSel = app.selection.find((q) => q.kind === "edge" && q.body === body) as { kind: "edge"; body: string; edge: number } | undefined;
  const edge = edgeSel ? b.edges[edgeSel.edge] : undefined;
  const straight = edge && edge.type === "LINE" ? edge : undefined;
  const v = await app.ui.dialog("Bend", [
    { key: "angle", label: "Angle", value: "90" },
    { key: "along", label: "Along", value: straight ? "edge" : "x", options: straight ? [...axes, { id: "edge", label: "At the picked edge" }] : axes },
    { key: "toward", label: "Towards", value: "z", options: [...axes, { id: "-x", label: "−X" }, { id: "-y", label: "−Y" }, { id: "-z", label: "−Z" }] },
    // Only a stretch of it bent (mm from its start along the axis); empty: its whole length.
    { key: "from", label: "Bent from (mm from its start; empty: start)", value: "" },
    { key: "to", label: "Bent to (mm from its start; empty: end)", value: "" },
    // The bent mesh made a solid of true faces (flat faces flat, the bend a true cylinder), or left a mesh.
    { key: "result", label: "Result", value: "exact", options: [{ id: "exact", label: "Exact solid (flat faces, true rounds)" }, { id: "mesh", label: "Mesh" }] },
  ]);
  if (!v) return;
  const angle = Number(String(v.angle).replace(",", "."));
  if (!Number.isFinite(angle) || Math.abs(angle) < 1e-6 || Math.abs(angle) > 360) return void app.ui.toast("The angle has to be between 0 and 360 degrees", "error");
  let along = AXES[v.along] ?? AXES.x;
  const toward = AXES[v.toward] ?? AXES.z;
  // At the picked edge: the bend's line along it, the body bent from there on, on the side most of it is on.
  let atEdge: number | undefined;
  if (v.along === "edge" && straight) {
    const e = unit(straight.dir);
    if (Math.abs(dot(e, toward)) > 0.99) return void app.ui.toast("Bend towards a way square to the edge", "error");
    along = unit(cross(e, toward));
    let below = 0;
    let above = 0;
    const c = dot(straight.mid, along);
    for (let i = 0; i < b.positions.length; i += 3) {
      const t = b.positions[i] * along[0] + b.positions[i + 1] * along[1] + b.positions[i + 2] * along[2] - c;
      below = Math.max(below, -t);
      above = Math.max(above, t);
    }
    if (below > above) along = along.map((x) => -x) as Vec3;
    atEdge = dot(straight.mid, along);
  }
  if (Math.abs(dot(along, toward)) > 0.99) return void app.ui.toast("Bend towards a way square to the axis", "error");
  const welded = weld({ positions: b.positions, indices: b.indices });
  // Fine enough to bend smoothly: about 1/48 of its length (at least 0.3 mm), at most 150 000 triangles.
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < welded.positions.length; i += 3) {
    const t = welded.positions[i] * along[0] + welded.positions[i + 1] * along[1] + welded.positions[i + 2] * along[2];
    lo = Math.min(lo, t);
    hi = Math.max(hi, t);
  }
  const mm = (x: unknown) => (String(x ?? "").trim() === "" ? undefined : Number(String(x).replace(",", ".")));
  let from = mm(v.from);
  let to = mm(v.to);
  const len = hi - lo;
  // (At the edge: the stretch counted from the edge.)
  if (atEdge !== undefined) {
    const off = Math.max(0, atEdge - lo);
    from = off + (from ?? 0);
    if (to !== undefined) to = off + to;
    if (from >= len) return void app.ui.toast("The edge is at the body's end: nothing past it to bend", "error");
  }
  if ((from !== undefined && !(from >= 0 && from < len)) || (to !== undefined && !(to > (from ?? 0) && to <= len + 1e-6)))
    return void app.ui.toast(tr("The stretch has to lie within the body's length (0 to {0} mm), its end past its start").replace("{0}", String(Math.round(len * 100) / 100)), "error");
  // (A stretch: fine enough over it - the arc there takes the bending.)
  const stretch = (to ?? len) - (from ?? 0);
  const fine = subdivide(welded, Math.max(0.3, Math.min(len, stretch) / 48), 150_000);
  const bent = bendMesh(fine, { along, toward, angle, from, to });
  if (v.result !== "mesh" && (await bentAsSolid(app, body, bent, angle))) return;
  meshAsBody(app, body, bent, "bent");
  app.ui.toast(`Bent ${angle}° round a radius of ${Math.round(Math.abs(bent.radius) * 100) / 100} mm (as a mesh of ${bent.indices.length / 3} triangles; the original is deleted - Undo brings it back)`);
}

// ------------------------------------------------------------------------------------------------ align (L57)

export interface FaceAt {
  center: Vec3;
  normal: Vec3;
}

/**
 * The move that puts face `a` (of the body moved) against face `b`: turned so that it faces `b` (or, `same`, faces
 * the same way as `b`), then its middle on `b`'s middle. Rotation about a's middle, in degrees, then the shift - as a
 * Move step does it.
 */
export function alignMove(a: FaceAt, b: FaceAt, same = false): { translate: Vec3; rotate?: { origin: Vec3; axis: Vec3; angle: number } } {
  const na = unit(a.normal);
  const want = same ? unit(b.normal) : (unit(b.normal).map((x) => -x) as Vec3);
  const c = Math.max(-1, Math.min(1, dot(na, want)));
  let axis = cross(na, want);
  let angle = (Math.acos(c) * 180) / Math.PI;
  if (Math.hypot(...axis) < 1e-9) {
    // Already that way (no turn), or right the other way: half a turn about any way square to it.
    axis = Math.abs(na[0]) < 0.9 ? cross(na, [1, 0, 0]) : cross(na, [0, 1, 0]);
    if (c > 0) angle = 0;
  }
  const translate = sub(b.center, a.center);
  return angle > 1e-9 ? { translate, rotate: { origin: a.center, axis: unit(axis), angle } } : { translate };
}

/** Align to a body: a face of the body to move tapped, then a face of the body it goes against. */
export class AlignBodyTool implements Tool {
  readonly id = "alignBody";
  private first: { body: string; face: number } | null = null;
  private same = false;
  constructor(private app: AppContext) {}

  enter(): void {
    this.app.ui.setTools([{ id: "exit", label: "Close Align to a Body", icon: "exit", shortcut: "Esc", run: () => this.app.setTool(null) }]);
    this.show();
  }

  tap(p: ToolPointer): void {
    const hit = this.app.view.pick(p.x, p.y, { edges: false, vertices: false, profiles: false, planes: false, axes: false });
    if (hit?.kind !== "face") return void this.app.ui.toast("Tap a face of a body");
    if (!this.first) {
      this.first = { body: hit.body, face: hit.face };
      this.app.setSelection([{ kind: "face", body: hit.body, face: hit.face }]);
      return this.show();
    }
    if (hit.body === this.first.body) return void this.app.ui.toast("Tap a face of another body - the one it goes against");
    const fa = this.app.view.body(this.first.body)?.faces[this.first.face];
    const fb = this.app.view.body(hit.body)?.faces[hit.face];
    if (!fa || !fb) return;
    const m = alignMove({ center: fa.center, normal: fa.normal }, { center: fb.center, normal: fb.normal }, this.same);
    this.app.store.add({ ...this.app.store.newIdentity("transform"), type: "transform", bodies: [this.first.body], copy: false, op: { kind: "move", ...m } } as Feature);
    this.app.ui.toast(this.same ? "Aligned: the faces side by side, facing the same way" : "Aligned: the faces against each other");
    this.first = null;
    this.app.setSelection([]);
    this.show();
  }

  private show(): void {
    const text = this.first ? "Now tap the face of the body it goes against" : "Tap the face of the body to move";
    this.app.ui.setHint(text);
    this.app.ui.showPanel({
      title: "Align to a Body",
      items: [
        { type: "note", text },
        { type: "choice", label: "The faces", lead: true, options: [{ id: "face", label: "Against each other" }, { id: "same", label: "Facing the same way" }], value: this.same ? "same" : "face", onChange: (v: string) => ((this.same = v === "same"), this.show()) },
      ],
      onDone: () => this.app.setTool(null),
    });
  }

  key(e: KeyboardEvent): boolean {
    if (e.key !== "Escape") return false;
    this.app.setTool(null);
    return true;
  }

  exit(): void {
    this.app.ui.showPanel(null);
    this.app.ui.setHint(null);
  }
}

// ------------------------------------------------------------------------------------------------ clone (L56)

/** Clone: a copy beside the body (its width and 10 mm along X) that follows what is done to the original later on. */
export function cloneBody(app: AppContext, body: string): void {
  const b = app.view.body(body);
  if (!b) return void app.ui.toast("Tap a body first", "error");
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < b.positions.length; i += 3) ((lo = Math.min(lo, b.positions[i])), (hi = Math.max(hi, b.positions[i])));
  const dx = Math.round((hi - lo + 10) * 1000) / 1000;
  const id = app.store.newIdentity("transform");
  app.store.add({ ...id, name: app.store.newIdentity("transform", "Clone").name, type: "transform", bodies: [body], copy: true, clone: true, op: { kind: "move", translate: [dx, 0, 0] } } as Feature);
  app.ui.toast(`Clone ${dx} mm along X: what you do to the original from now on, it gets too`);
  app.setTool(new CloneTool(app, id.id, [dx, 0, 0]));
}

/** The clone's window: where it stands from the original (X, Y, Z), moved as each is typed; Done or Esc leaves it. */
class CloneTool implements Tool {
  readonly id = "cloneBody";
  constructor(private app: AppContext, private step: string, private at: [number, number, number]) {}

  enter(): void {
    this.app.ui.setTools([{ id: "exit", label: "Close Clone", icon: "exit", shortcut: "Esc", run: () => this.app.setTool(null) }]);
    const set = (k: number) => (v: number) => {
      if (!Number.isFinite(v)) return;
      this.at[k] = v;
      const f = this.app.store.find(this.step) as unknown as { op?: { kind: string; translate: number[] } } | undefined;
      if (f?.op?.kind === "move") this.app.store.update(this.step, { op: { ...f.op, translate: [...this.at] } } as Partial<Feature>);
    };
    this.app.ui.showPanel({
      title: "Clone",
      items: [
        { type: "note", text: "How far from the original the clone stands" },
        { type: "number", label: "X", value: this.at[0], kind: "length", onInput: set(0) },
        { type: "number", label: "Y", value: this.at[1], kind: "length", onInput: set(1) },
        { type: "number", label: "Z", value: this.at[2], kind: "length", onInput: set(2) },
      ],
      onDone: () => this.app.setTool(null),
      onCancel: () => this.app.setTool(null),
    });
  }

  tap(): void {}

  key(e: KeyboardEvent): boolean {
    if (e.key !== "Escape") return false;
    this.app.setTool(null);
    return true;
  }

  exit(): void {
    this.app.ui.showPanel(null);
    // (The body tapped for it let go, as Esc does when nothing is open.)
    this.app.setSelection([]);
  }
}
