// Assemblies, in the app: joints between the project's bodies, and the bodies dragged by them.
//
// The bodies are where they were modelled, so there is nothing to put in place. A joint is two taps - a face on
// each of two bodies - and the app says what kind it is from the faces as they stand (see `propose`). A body
// dragged then moves the way its joint lets it. Moving is a pose, not an edit: Home, or leaving Assemblies, has
// every body where it was modelled again.

import { BufferGeometry, Line, LineBasicMaterial, Vector3 } from "three";
import type { FaceRef, ThreadFeature, TransformFeature, Vec3 } from "../doc/types";
import { add, cross, dot, len, norm, scale, sub } from "../geom";
import { fmtDeg, fmtLen } from "../units";
import type { PanelItem } from "../ui/ui";
import type { ToolPointer } from "../view/input";
import { axisDrag } from "../tools/handles";
import { roundAxis } from "../tools/select";
import { faceRefOf, type AppContext, type Tool } from "../tools/tool";
import { inverse, penetrates, Solid } from "./contact";
import { duration, firstContact, motionCsv, nextAt, playTime, sorted, valuesAt, type MotionKey } from "./motion";
import { saveFile } from "../io/save";
import { across, apply, camTable, driverOf, effective, EXTRA, faceOfRef, turnsFirst, JOINT_NAMES, mirroredSince, mirrorsOf, newJointName, poseWithout, present, propose, solve, threadFor, tree, mul, turn, turnAxis, type Joint, type JointType, type Mat4, type PickLine } from "./joints";
import { tr } from "../i18n";
import { traceChart, rigidComponents, type ChartOf } from "./assembly16";
import { simulate, stuffOf } from "./rigid";
import { materialOf } from "../bim/materials";
import { dropDistance, findLimits, momentsOf, rackRatio, rigidJoints, traceCsv, tracePath, type Trace } from "./assembly9";

interface Pick {
  body: string;
  face: number;
  line: PickLine | null;
}

/** Stop on contact, as it was last set (for this visit to the page). */
let stopOnContact = false;
/** How far into each other two parts may be shown before they count as run into each other (mm): what touches, or sits with a hair of play, is not. */
const CONTACT_TOL = 0.25;

const uid = () => `joint-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const AXIS_COLOR = 0xff9d2e;

/** What acts on a part while the parts fall, besides gravity. */
type FallExtra = { kind: "push"; body: string; force: Vec3 } | { kind: "spring"; body: string; other: string | null; stiffness: number } | { kind: "motor"; body: string; speed: number };

export class AssemblyTool implements Tool {
  readonly id = "assembly";
  /** How far each joint is from home (degrees; mm for a slide). Gone when the tool is left. */
  private values: Record<string, number> = {};
  /** 0 to 1: how far the bodies are pulled apart. */
  private exploded = 0;
  private mode: "list" | "add" | "edit" | "group" | "contact" | "trace" = "list";
  /** A rigid group being picked: its parts so far. */
  private grouping: string[] = [];
  /** A point followed through the motion: its path, drawn. */
  private trace: Trace | null = null;
  private traceLine: Line | null = null;
  private first: Pick | null = null;
  private editing: string | null = null;
  private axisLine: Line | null = null;
  private dragging: {
    from: ToolPointer;
    joint: Joint;
    /** The joint whose own value is set (the dragged one, or the one it follows), and by how much it is followed. */
    driver: Joint;
    ratio: number;
    sign: number;
    v0: number;
    /** Where it was taken hold of, and the joint's line as it is now (its parent moved, it moved with it). */
    grab: Vec3;
    origin: Vec3;
    axis: Vec3;
    /** Round the line: the turn so far, and where the pointer was on the last move. */
    turned: number;
    last: Vec3 | null;
    /** Stop on contact: the pairs of bodies in each other as the drag began (left alone), how each pair stood then, and the last value nothing ran into anything at. */
    inEachOther: Set<string>;
    stood: Map<string, Mat4>;
    free: number;
  } | null = null;
  private solids = new Map<string, { key: unknown; solid: Solid }>();
  /** Play: how fast, and once, round and round or there and back; where the time slider is. */
  private speed = 1;
  private playMode: "once" | "loop" | "bounce" = "once";
  private scrub = 0;
  /** A motion being played: stopped by setting it to null. */
  private playing: { stop: boolean } | null = null;
  /** Each body's middle and size, by its mesh (measured once for each). */
  private measured = new Map<string, { key: unknown; center: Vec3; size: number }>();

  constructor(private app: AppContext, private start?: { a: { body: string; face: number }; b: { body: string; face: number } }) {}

  private get joints(): Joint[] {
    return this.app.store.doc.joints ?? [];
  }
  private get bodies(): string[] {
    return this.app.view.bodyList.map((b) => b.id);
  }
  /** A part's name as the app shows it: its own, else "Bryła 1" (not "Body 1"). */
  private nameOf(body: string): string {
    return this.app.store.doc.names?.[body] ?? tr(this.app.view.body(body)?.name ?? "a part");
  }

  enter(): void {
    this.app.ui.setTools([{ id: "exit", label: "Exit Assemblies", icon: "exit", shortcut: "Esc", run: () => this.leave() }]);
    this.app.ui.setBottom(this.app.bottomTools());
    this.app.setSelection([]);
    this.app.setHover(null);
    // Where the parts were left.
    this.values = { ...(this.app.store.doc.pose?.values ?? {}) };
    this.exploded = this.app.store.doc.pose?.exploded ?? 0;
    const s = this.start;
    this.start = undefined;
    if (s && s.a.body !== s.b.body) this.make(this.pickOf(s.a.body, s.a.face), this.pickOf(s.b.body, s.b.face));
    else this.render();
    this.show();
  }

  /** The pose as it is, kept in the project: what is shown after Assemblies is left, and when it is opened again. */
  private save(): void {
    const values: Record<string, number> = {};
    for (const j of this.joints) for (const k of [j.id, `${j.id}:2`, `${j.id}:3`]) if (Math.abs(this.values[k] ?? 0) > 1e-9) values[k] = this.values[k];
    const pose = Object.keys(values).length || this.exploded > 0 ? { values, ...(this.exploded > 0 ? { exploded: this.exploded } : {}) } : undefined;
    if (JSON.stringify(pose) === JSON.stringify(this.app.store.doc.pose)) return;
    this.app.store.commit((d) => {
      if (pose) d.pose = pose;
      else delete d.pose;
    });
  }

  private leave(): void {
    this.save();
    this.app.setTool(null);
  }

  exit(): void {
    this.dropTrace();
    // (The parts stay as they were left: the app shows the project's pose while nothing is being worked on. Kept
    // first, as Exit Assemblies does: another tool picked from the bar lost an Explode slid and not kept yet.)
    this.save();
    this.dropAxis();
    this.app.ui.showPanel(null);
    this.app.ui.setHint(null);
    this.app.ui.setLabel(0, 0, null);
    this.app.setSelection([]);
    this.app.setHover(null);
  }

  key(e: KeyboardEvent): boolean {
    if (e.key !== "Escape") return false;
    if (this.playing) return (this.playing.stop = true), true;
    // A part being dragged: it goes back to where the drag began, and that is all. (Assemblies was left with the
    // part kept where the pointer had it, half moved, as the project's pose.)
    if (this.dragging) return (this.breakOff(), true);
    if (this.mode === "list") this.leave();
    else this.toList();
    return true;
  }

  /** The model was made again: the bodies are shown at their joints' values still. */
  refresh(): void {
    // (A pose undone or redone: the parts go where the project has them.)
    if (!this.dragging) this.values = { ...(this.app.store.doc.pose?.values ?? {}) };
    this.show();
    this.render();
  }

  /** The project's pose, for the app to show when Assemblies is not open (null: all as modelled). */
  static posesOf(app: AppContext): Map<string, Mat4> | null {
    const pose = app.store.doc.pose;
    if (!pose || !(app.store.doc.joints?.length || app.store.doc.rigidGroups?.length)) return null;
    const t = new AssemblyTool(app);
    t.values = { ...pose.values };
    t.exploded = pose.exploded ?? 0;
    return t.poses();
  }

  // ------------------------------------------------------------------ what is shown

  /** The face a joint was picked by, as the model is now (null: gone). */
  private faceOf(r: FaceRef): number | null {
    const faces = this.app.view.body(r.body)?.faces;
    return faces ? faceOfRef(faces, r) : null;
  }

  /** A joint with its line where the faces it was picked by are now (the model changed since: it follows them). */
  private live(j: Joint): Joint {
    if (!j.refA) return j;
    const i = this.faceOf(j.refA);
    const line = i === null ? null : this.pickOf(j.refA.body, i).line;
    if (!line) return j;
    // (Both parts mirrored in place since the joint was made: it turns the mirrored way.)
    const want = mirroredSince(j, this.app.store.doc.features);
    const flipped = dot(norm(line.dir), want.axis) < 0;
    return { ...j, origin: line.origin, axis: flipped ? scale(norm(line.dir), -1) : norm(line.dir), left: want.left };
  }

  /**
   * The joints that hold two bodies there now, with their lines where their faces are. One whose body was deleted
   * or combined into another moves nothing, and neither holds back the joint it follows nor drives one that
   * follows it: a part dragged, or its value typed, is set the way the parts shown are moved.
   */
  private liveJoints(): Joint[] {
    const live = present(this.joints, this.bodies).map((j) => this.live(j));
    // Rigid components: their own joints held where they are, their bodies one piece (Etap 16).
    const rc = rigidComponents(this.app.store.doc.folders, live, this.bodies);
    const held = rc.locked.size ? live.map((j) => (rc.locked.has(j.id) ? { ...j, min: rc.locked.get(j.id)!, max: rc.locked.get(j.id)! } : j)) : live;
    return [...held, ...rc.extra, ...rigidJoints(this.app.store.doc.rigidGroups, this.bodies)];
  }

  private measure(body: string): { center: Vec3; size: number } | null {
    const b = this.app.view.body(body);
    if (!b) return null;
    const was = this.measured.get(body);
    if (was && was.key === b.key) return was;
    const P = b.positions;
    const lo: Vec3 = [Infinity, Infinity, Infinity];
    const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], P[i + k])), (hi[k] = Math.max(hi[k], P[i + k]));
    const m = { key: b.key, center: scale(add(lo, hi), 0.5), size: len(sub(hi, lo)) / 2 };
    this.measured.set(body, m);
    return m;
  }

  private poses(over?: Joint): Map<string, Mat4> {
    const bodies = this.bodies;
    const centers: Record<string, Vec3> = {};
    const sizes: Record<string, number> = {};
    if (this.exploded > 0) {
      for (const b of bodies) {
        const m = this.measure(b);
        if (m) (centers[b] = m.center), (sizes[b] = m.size);
      }
    }
    const joints = over ? this.liveJoints().map((j) => (j.id === over.id ? { ...j, min: over.min, max: over.max } : j)) : this.liveJoints();
    return solve(joints, bodies, this.values, this.app.store.doc.ground, this.exploded > 0 ? { factor: this.exploded * 0.8, centers, sizes } : undefined);
  }

  /**
   * A cam and its follower: the slide `j` follows hinge `lead` through the outline of the part the hinge turns -
   * its lift read off that part's mesh for every degree (a flat-faced follower pressed onto it).
   */
  private makeCam(j: Joint, lead: Joint): void {
    // (The cam is the hinge's part that the slide's part isn't.)
    const camBody = lead.b === j.a || lead.b === j.b ? lead.a : lead.b;
    const follower = j.b === camBody ? j.a : j.b;
    const cam = this.solid(camBody);
    const fol = this.solid(follower);
    if (!cam || !fol) return this.app.ui.toast("The cam or its follower isn't shown", "error");
    const mid = (x: Solid) => [0, 1, 2].map((k) => (x.lo[k] + x.hi[k]) / 2) as Vec3;
    const a = mid(cam);
    const b = mid(fol);
    const side = (b[0] - a[0]) * j.axis[0] + (b[1] - a[1]) * j.axis[1] + (b[2] - a[2]) * j.axis[2] >= 0 ? 1 : -1;
    const camJoint = lead.b === camBody ? lead : { ...lead, axis: scale(lead.axis, -1) };
    // (The slide moves its second part along its line: when the follower is its first, the other way round.)
    const table = camTable(cam.corners, camJoint, j.axis, side).map((v) => (follower === j.b ? v : -v));
    const rise = Math.max(...table) - Math.min(...table);
    this.patch(j.id, { drive: { joint: lead.id, ratio: 1, cam: table } });
    this.app.ui.toast(rise > 1e-6 ? `Cam: the follower rises and falls ${fmtLen(rise)} a turn` : "That part is round about its axis: the follower doesn't move");
  }

  private solid(body: string): Solid | null {
    const b = this.app.view.body(body);
    if (!b) return null;
    const was = this.solids.get(body);
    if (was && was.key === b.key) return was.solid;
    const solid = new Solid(b.positions, b.indices);
    this.solids.set(body, { key: b.key, solid });
    return solid;
  }

  /** Each pair of bodies shown: how the second stands against the first (the second's move, seen from the first). */
  private standing(poses: Map<string, Mat4>): Map<string, Mat4> {
    // (A contact set: only its parts are asked about.)
    const set = this.app.store.doc.contactSet;
    const ids = this.bodies.filter((b) => !this.app.view.isHidden(b) && (!set || set.length < 2 || set.includes(b)));
    const out = new Map<string, Mat4>();
    const I: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) {
        const a = poses.get(ids[i]);
        const b = poses.get(ids[j]);
        out.set(`${ids[i]}|${ids[j]}`, a || b ? mul(inverse(a ?? I), b ?? I) : I);
      }
    return out;
  }

  /** The pairs of bodies run into each other, of those in `pairs` (all of them; or only those that stand otherwise than in `than`). */
  private clashes(pairs: Map<string, Mat4>, than?: Map<string, Mat4>, skip?: Set<string>): Set<string> {
    const out = new Set<string>();
    for (const [key, m] of pairs) {
      if (skip?.has(key)) continue;
      const was = than?.get(key);
      if (was && was.every((v, i) => Math.abs(v - m[i]) < 1e-9)) continue;
      const [a, b] = key.split("|");
      const sa = this.solid(a);
      const sb = this.solid(b);
      if (sa && sb && penetrates(sa, sb, m, CONTACT_TOL)) out.add(key);
    }
    return out;
  }

  private show(): void {
    const poses = this.poses();
    this.app.view.setPoses(poses);
    this.placeAxis(poses);
  }

  private dropAxis(): void {
    if (!this.axisLine) return;
    this.app.view.overlay.remove(this.axisLine);
    this.axisLine.geometry.dispose();
    (this.axisLine.material as LineBasicMaterial).dispose();
    this.axisLine = null;
  }

  /** The line of the joint that is open, drawn through the model (with the body that carries it, when that moved). */
  private placeAxis(poses: Map<string, Mat4>): void {
    this.dropAxis();
    const j0 = this.joints.find((x) => x.id === this.editing);
    if (!j0 || j0.type === "fixed" || this.mode !== "edit") return;
    const j = this.live(j0);
    const t = tree(this.liveJoints(), this.bodies, this.app.store.doc.ground);
    const child = t.up.get(j.b)?.joint.id === j.id ? j.b : j.a;
    const parent = t.up.get(child)?.parent;
    const m = (parent && poses.get(parent)) || null;
    const o = m ? apply(m, j.origin) : j.origin;
    const a = norm(m ? turn(m, j.axis) : j.axis);
    const reach = Math.max(this.measure(j.a)?.size ?? 10, this.measure(j.b)?.size ?? 10) * 1.6;
    const g = new BufferGeometry().setFromPoints([new Vector3(...add(o, scale(a, -reach))), new Vector3(...add(o, scale(a, reach)))]);
    this.axisLine = new Line(g, new LineBasicMaterial({ color: AXIS_COLOR, depthTest: false, transparent: true }));
    this.axisLine.renderOrder = 60;
    this.app.view.overlay.add(this.axisLine);
    this.app.view.requestRender();
  }

  // ------------------------------------------------------------------ picks

  /**
   * A flat face's middle: the middle of the box round it (measured along the face). Not its centre of area - a
   * nut's top is a ring whose hole the thread runs out of, a little to one side, and its centre of area is a
   * quarter of a millimetre off the nut's line; its outline's middle is on it.
   */
  private centroid(body: string, face: number): Vec3 | null {
    const b = this.app.view.body(body);
    const f = b?.faces[face];
    const g = b?.faceGroups.find((x) => x.face === face);
    if (!b || !f?.plane || !g) return null;
    const P = b.positions;
    const I = b.indices;
    const x = norm(f.plane.xDir);
    const y = norm(cross(f.plane.normal, f.plane.xDir));
    const o = f.plane.origin;
    let u0 = Infinity;
    let u1 = -Infinity;
    let v0 = Infinity;
    let v1 = -Infinity;
    for (let k = g.start; k < g.start + g.count; k++) {
      const i = I[k];
      const d: Vec3 = [P[3 * i] - o[0], P[3 * i + 1] - o[1], P[3 * i + 2] - o[2]];
      const u = dot(d, x);
      const v = dot(d, y);
      u0 = Math.min(u0, u);
      u1 = Math.max(u1, u);
      v0 = Math.min(v0, v);
      v1 = Math.max(v1, v);
    }
    if (!(u1 >= u0)) return null;
    // (On the face's own plane: the drawn points are kept to seven digits, the plane is exact.)
    const n = norm(f.plane.normal);
    const flat = add(add(o, scale(x, (u0 + u1) / 2)), scale(y, (v0 + v1) / 2));
    return add(flat, scale(n, dot(sub(f.center, flat), n)));
  }

  private pickOf(body: string, face: number): Pick {
    const f = this.app.view.body(body)?.faces[face];
    let line: PickLine | null = null;
    if (f?.round) {
      const ax = roundAxis(this.app, body, face);
      if (ax) line = { origin: ax.origin, dir: ax.dir, round: true };
    } else if (f?.plane) line = { origin: this.centroid(body, face) ?? f.center, dir: f.normal, round: false };
    // Any other face that is turned round a line - a thread's flank, a cone: that line, found from its points.
    else if (f) {
      const b = this.app.view.body(body)!;
      const g = b.faceGroups.find((x) => x.face === face);
      if (g) {
        const seen = new Set<number>();
        const pts: Vec3[] = [];
        const nrm: Vec3[] = [];
        for (let k = g.start; k < g.start + g.count; k++) {
          const i = b.indices[k];
          if (seen.has(i)) continue;
          seen.add(i);
          pts.push([b.positions[3 * i], b.positions[3 * i + 1], b.positions[3 * i + 2]]);
          nrm.push([b.normals[3 * i], b.normals[3 * i + 1], b.normals[3 * i + 2]]);
        }
        const ax = turnAxis(pts, nrm);
        if (ax) line = { origin: ax.origin, dir: ax.dir, round: true, rough: true };
      }
    }
    return { body, face, line };
  }

  private faceAt(p: ToolPointer): { body: string; face: number; point: Vec3 } | null {
    const h = this.app.view.facesAt(p.x, p.y)[0];
    return h && h.kind === "face" ? { body: h.body, face: h.face, point: h.point } : null;
  }

  hover(p: ToolPointer | null): void {
    if (this.mode !== "add") return this.app.setHover(null);
    const h = p ? this.faceAt(p) : null;
    this.app.setHover(h ? { kind: "face", body: h.body, face: h.face } : null);
  }

  tap(p: ToolPointer): void {
    const h = this.faceAt(p);
    if (this.mode === "group") {
      if (!h) return;
      this.grouping = this.grouping.includes(h.body) ? this.grouping.filter((b) => b !== h.body) : [...this.grouping, h.body];
      this.app.setSelection(this.grouping.map((body) => ({ kind: "body", body })));
      return this.render();
    }
    if (this.mode === "contact") {
      if (!h) return;
      this.app.store.commit((d) => {
        const now = d.contactSet ?? [];
        const next = now.includes(h.body) ? now.filter((b) => b !== h.body) : [...now, h.body];
        if (next.length) d.contactSet = next;
        else delete d.contactSet;
      });
      this.app.setSelection((this.app.store.doc.contactSet ?? []).map((body) => ({ kind: "body", body })));
      return this.render();
    }
    if (this.mode === "trace") {
      if (!h) return;
      this.followPoint(h.body, h.point);
      this.mode = "list";
      return this.render();
    }
    if (this.mode === "add") {
      if (!h) return;
      if (!this.first) {
        this.first = this.pickOf(h.body, h.face);
        this.app.setSelection([{ kind: "face", body: h.body, face: h.face }]);
        return this.render();
      }
      if (h.body === this.first.body) return this.app.ui.toast("Tap a face of another part: a joint is between two");
      return this.make(this.first, this.pickOf(h.body, h.face));
    }
    // A part tapped: the joint that holds it is opened. Nothing tapped: back to the list.
    if (!h) return this.mode === "edit" ? this.toList() : undefined;
    const t = tree(this.liveJoints(), this.bodies, this.app.store.doc.ground);
    const j = t.up.get(h.body)?.joint ?? this.joints.find((x) => x.a === h.body || x.b === h.body);
    if (j) this.open(j.id);
    else this.app.ui.toast("No joint holds that part yet. Add joint, then tap it and the part it moves against.");
  }

  // ------------------------------------------------------------------ joints made and changed

  private change(mutate: (joints: Joint[]) => void): void {
    this.app.store.commit((d) => {
      d.joints ??= [];
      mutate(d.joints);
      if (!d.joints.length) delete d.joints;
    });
  }

  private patch(id: string, p: Partial<Joint>): void {
    this.change((js) => {
      const j = js.find((x) => x.id === id);
      if (j) Object.assign(j, p);
    });
    this.show();
    this.render();
  }

  /**
   * The thread a joint between two bodies runs on, when one of them is threaded (see `threadFor`): its pitch (mm
   * for each full turn) and its hand. By the faces the joint was picked by, and its line.
   */
  private threadOf(a: string, b: string, faces: { body: string; face: number }[], line: { origin: Vec3; axis: Vec3 } | null): { pitch?: number; left: boolean } {
    const threads = this.app.store.doc.features.filter((f): f is ThreadFeature => f.type === "thread" && !f.suppressed && !f.rolledBack && (f.face.body === a || f.face.body === b));
    if (!threads.length) return { left: false };
    // (The step that made each picked face: a thread's own faces are its flanks and its root.)
    const steps = faces.flatMap((s) => {
      const f = this.app.view.body(s.body)?.faces[s.face];
      return [f?.step, f?.was];
    });
    const t = threadFor(threads, steps, line);
    return { pitch: t.thread ? t.thread.pitch * (t.thread.starts ?? 1) : undefined, left: t.left };
  }

  private make(a: Pick, b: Pick): void {
    // (The joint's line is the same whatever its pitch: the thread is found by it.)
    const at = propose(a.line, b.line);
    const thread = this.threadOf(a.body, b.body, [a, b], a.line || b.line ? { origin: at.origin, axis: at.axis } : null);
    const p = propose(a.line, b.line, thread.pitch);
    const refA = faceRefOf(this.app, a.line ? a : b) ?? undefined;
    const refB = faceRefOf(this.app, a.line ? b : a) ?? undefined;
    // (A screw on a left-hand thread: its hand too.)
    const left = p.type === "screw" && thread.left;
    const mirrors = mirrorsOf(this.app.store.doc.features, refA?.body ?? a.body).map((m) => m.id);
    const joint: Joint = { id: uid(), name: newJointName(this.joints), type: p.type, a: a.body, b: b.body, origin: p.origin, axis: p.axis, ...(p.pitch ? { pitch: p.pitch } : {}), ...(left ? { left } : {}), ...(refA ? { refA } : {}), ...(refB ? { refB } : {}), mirrors };
    this.change((js) => js.push(joint));
    this.first = null;
    this.app.setSelection([]);
    this.app.ui.toast(`${JOINT_NAMES[p.type]} joint: ${this.nameOf(a.body)} and ${this.nameOf(b.body)}`);
    this.open(joint.id);
  }

  private open(id: string): void {
    this.mode = "edit";
    this.editing = id;
    this.show();
    this.render();
  }

  private toList(): void {
    this.save();
    this.mode = "list";
    this.editing = null;
    this.first = null;
    this.app.setSelection([]);
    this.show();
    this.render();
  }

  private home(): void {
    this.values = {};
    this.exploded = 0;
    this.show();
    this.save();
    this.render();
  }

  private setType(j: Joint, type: JointType): void {
    delete this.values[j.id];
    delete this.values[`${j.id}:2`];
    delete this.values[`${j.id}:3`];
    // (Its thread by the faces it was picked by, as they are now, and its line there.)
    const picked = (r: FaceRef | undefined) => {
      const i = r ? this.faceOf(r) : null;
      return r && i !== null ? [{ body: r.body, face: i }] : [];
    };
    const thread = type === "screw" ? this.threadOf(j.a, j.b, [...picked(j.refA), ...picked(j.refB)], this.live(j)) : undefined;
    const pitch = type === "screw" ? (j.pitch ?? thread?.pitch ?? 1.5) : undefined;
    const left = type === "screw" ? (j.left ?? (thread?.left || undefined)) : undefined;
    // (Limits are in the joint's own measure - degrees or mm: another kind of joint starts without them. Its value
    // goes in the same step: kept in the project, it came back as the model was shown again, and a hinge at 90
    // degrees made a slide went 90 mm.)
    this.app.store.commit((d) => {
      const x = d.joints?.find((y) => y.id === j.id);
      if (x) Object.assign(x, { type, pitch, left, min: undefined, max: undefined, ...(type === "fixed" ? { drive: undefined } : {}) });
      const pose = poseWithout(d.pose, j.id);
      if (pose) d.pose = pose;
      else delete d.pose;
    });
    this.show();
    this.render();
  }

  private setValue(j: Joint, v: number): void {
    const d = driverOf(this.liveJoints(), j.id);
    if (!d || !d.ratio) return;
    this.values[d.joint.id] = v / d.ratio;
    // (Kept in its limits: what is stored is where it is.)
    this.values[d.joint.id] = effective(this.liveJoints(), this.values)[d.joint.id] ?? 0;
    this.show();
  }

  // ------------------------------------------------------------------ dragging a part

  dragStart(from: ToolPointer): boolean {
    if (this.mode === "add" || this.exploded > 0 || this.playing) return false;
    const h = this.faceAt(from);
    if (!h) return false;
    const joints = this.liveJoints();
    const t = tree(joints, this.bodies, this.app.store.doc.ground);
    // The joint that lets it move: its own, or - held fast to another part - that part's.
    let body = h.body;
    let up = t.up.get(body);
    while (up && up.joint.type === "fixed") (body = up.parent), (up = t.up.get(body));
    if (!up) {
      if (joints.some((j) => j.a === h.body || j.b === h.body)) this.app.ui.toast("That part stands still: drag the part that moves against it");
      return false;
    }
    const d = driverOf(joints, up.joint.id);
    if (!d || !d.ratio) return false;
    const poses = this.poses();
    const m = poses.get(up.parent) ?? null;
    const origin = m ? apply(m, up.joint.origin) : up.joint.origin;
    const axis = norm(m ? turn(m, up.joint.axis) : up.joint.axis);
    // Stop on contact: what is in each other already is left to be (parts modelled into each other, or touching).
    const stood = stopOnContact ? this.standing(poses) : new Map<string, Mat4>();
    const inEachOther = stopOnContact ? this.clashes(stood) : new Set<string>();
    this.dragging = { from, joint: up.joint, driver: d.joint, ratio: d.ratio, sign: up.joint.b === body ? 1 : -1, v0: effective(joints, this.values)[up.joint.id] ?? 0, grab: h.point, origin, axis, turned: 0, last: null, inEachOther, stood, free: this.values[d.joint.id] ?? 0 };
    return true;
  }

  drag(p: ToolPointer): void {
    const g = this.dragging;
    if (!g) return;
    let moved: number;
    if (g.joint.type === "slide") moved = axisDrag(this.app.view, g.grab, g.axis, g.from, p);
    else {
      // Round the line. Seen along it (enough): by where the pointer is on the plane across it, turn by turn.
      // Seen from the side: by how far the pointer went the way the grabbed point goes round.
      const centre = add(g.origin, scale(g.axis, dot(sub(g.grab, g.origin), g.axis)));
      const arm = sub(g.grab, centre);
      const ray = this.app.view.pointerRay(p.x, p.y);
      const facing = dot(ray.d, g.axis);
      if (Math.abs(facing) > 0.3 && len(arm) > 1e-6) {
        const s = dot(sub(centre, ray.o), g.axis) / facing;
        const at = sub(add(ray.o, scale(ray.d, s)), centre);
        const prev = g.last ?? arm;
        g.turned += (Math.atan2(dot(cross(prev, at), g.axis), dot(prev, at)) * 180) / Math.PI;
        g.last = at;
        moved = g.turned;
      } else {
        const r = len(arm) || 1;
        moved = (axisDrag(this.app.view, g.grab, norm(cross(g.axis, arm)), g.from, p) / r) * (180 / Math.PI);
      }
    }
    const want = g.v0 + g.sign * moved;
    this.values[g.driver.id] = want / g.ratio;
    // (Kept in the limits: what is stored is what it is, so the next drag starts from there.)
    let v = effective(this.liveJoints(), this.values);
    this.values[g.driver.id] = v[g.driver.id];
    // Stop on contact: a move that runs a part into another goes only as far as it can - found by halving, between
    // the last value nothing was run into at and the one asked for.
    let stopped = false;
    if (stopOnContact) {
      const hits = (value: number): boolean => {
        this.values[g.driver.id] = value;
        return this.clashes(this.standing(this.poses()), g.stood, g.inEachOther).size > 0;
      };
      const asked = this.values[g.driver.id];
      // (The way there is gone in steps - a millimetre, or three degrees, of the dragged joint - so a part is not
      // carried through another and out of its far side by one long move.)
      const pace = (g.joint.type === "slide" ? 1 : 3) / Math.abs(g.ratio || 1);
      const steps = Math.min(40, Math.max(1, Math.ceil(Math.abs(asked - g.free) / pace)));
      let lo = g.free;
      let hi: number | null = null;
      for (let i = 1; i <= steps; i++) {
        const at = g.free + ((asked - g.free) * i) / steps;
        if (hits(at)) {
          hi = at;
          break;
        }
        lo = at;
      }
      if (hi !== null) {
        stopped = true;
        let top: number = hi;
        for (let i = 0; i < 7; i++) {
          const mid: number = (lo + top) / 2;
          if (hits(mid)) top = mid;
          else lo = mid;
        }
      }
      this.values[g.driver.id] = lo;
      g.free = this.values[g.driver.id];
      v = effective(this.liveJoints(), this.values);
    }
    this.show();
    const now = v[g.joint.id] ?? 0;
    this.app.ui.setLabel(p.x, p.y, `${g.joint.type === "slide" ? fmtLen(now) : fmtDeg(now, 1)}${stopped ? " · contact" : ""}`);
  }

  up(): void {
    if (!this.dragging) return;
    this.dragging = null;
    this.app.ui.setLabel(0, 0, null);
    this.save();
    this.render();
  }

  breakOff(): void {
    const g = this.dragging;
    if (!g) return;
    this.values[g.driver.id] = (g.v0 * 1) / g.ratio;
    this.dragging = null;
    this.app.ui.setLabel(0, 0, null);
    this.show();
  }

  // ------------------------------------------------------------------ motion

  private get keys(): MotionKey[] {
    return this.app.store.doc.motion ?? [];
  }

  private setKeys(keys: MotionKey[]): void {
    const next = sorted(keys);
    this.app.store.commit((d) => {
      if (next.length) d.motion = next;
      else delete d.motion;
    });
    this.render();
  }

  /** The pose as it is now, kept as a key (2 s after the last). */
  private addKey(): void {
    const values: Record<string, number> = {};
    for (const [k, v] of Object.entries(this.values)) if (Math.abs(v) > 1e-9) values[k] = v;
    const at = nextAt(this.keys);
    this.setKeys([...this.keys, { at, values }]);
    this.app.ui.toast(`Key pose at ${at} s: move the parts, then add the next`);
  }

  private async keyMenu(k: MotionKey): Promise<void> {
    this.values = { ...k.values };
    this.show();
    const what = await this.app.ui.ask(`Key pose at ${k.at} s`, "The parts are shown as this key has them.", [
      { id: "now", label: "Set to the pose now" },
      { id: "time", label: "Time…" },
      { id: "ease", label: k.ease === "smooth" ? "Move: smooth ✓" : k.ease === "hold" ? "Move: jump ✓" : "Move: even ✓" },
      { id: "delete", label: "Delete" },
      { id: "close", label: "Close", primary: true },
    ]);
    const others = this.keys.filter((x) => x !== k);
    if (what === "delete") this.setKeys(others);
    else if (what === "ease") {
      const how = await this.app.ui.ask("How the parts move to this pose", "From the pose before it.", [
        { id: "even", label: "Evenly" },
        { id: "smooth", label: "Smoothly (easing out and in)" },
        { id: "hold", label: "Held, then jump" },
      ]);
      if (how) this.setKeys([...others, { at: k.at, values: k.values, ...(how === "even" ? {} : { ease: how as MotionKey["ease"] }) }]);
    }
    else if (what === "time") {
      const got = await this.app.ui.dialog("Key pose", [{ key: "at", label: "At (seconds)", value: String(k.at) }]);
      const at = got ? Number(got.at.replace(",", ".")) : NaN;
      if (got && !(at >= 0)) this.app.ui.toast("The time must be 0 or more", "error");
      if (at >= 0) this.setKeys([...others, { ...k, at }]);
    } else if (what === "now") {
      // (Its values were shown, then perhaps dragged on: what is shown now.)
      this.setKeys([...others, { at: k.at, values: { ...this.values } }]);
    }
  }

  /** The motion played through once (and drawn into `rec`, when recording). */
  private async play(rec?: { start(): void }): Promise<boolean> {
    const keys = this.keys;
    const end = duration(keys);
    if (!(end > 0)) return (this.app.ui.toast("Add two key poses at different times first"), false);
    const run = (this.playing = { stop: false });
    this.render();
    rec?.start();
    const t0 = performance.now();
    // (A recording goes through once, whatever the play mode.)
    const mode = rec ? "once" : this.playMode;
    await new Promise<void>((done) => {
      const frame = () => {
        const { t, over } = playTime((performance.now() - t0) / 1000, end, this.speed, mode);
        this.values = valuesAt(keys, t);
        this.scrub = t;
        this.show();
        this.app.ui.setStatus(`${t.toFixed(1)} / ${end} s`);
        if (over || run.stop) return done();
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
    this.playing = null;
    this.app.ui.setStatus(null);
    this.save();
    this.render();
    return !run.stop;
  }

  private async record(): Promise<void> {
    const { TimelapseVideo } = await import("../ui/timelapseVideo");
    if (!TimelapseVideo.supported()) return this.app.ui.toast("This browser can't record video", "error");
    const rec = new TimelapseVideo(this.app.view);
    const whole = await this.play(rec);
    const blob = await rec.finish(whole);
    if (!blob) return this.app.ui.toast("Recording stopped - nothing was saved");
    saveFile(blob, `${this.app.store.doc.name} motion.${rec.ext}`);
  }

  private async groupMenu(id: string): Promise<void> {
    const g = this.app.store.doc.rigidGroups?.find((x) => x.id === id);
    if (!g) return;
    const what = await this.app.ui.ask(tr(g.name), g.bodies.map((b) => this.nameOf(b)).join(", "), [
      { id: "delete", label: "Delete group" },
      { id: "close", label: "Close", primary: true },
    ]);
    if (what !== "delete") return;
    this.app.store.commit((d) => {
      d.rigidGroups = (d.rigidGroups ?? []).filter((x) => x.id !== id);
      if (!d.rigidGroups.length) delete d.rigidGroups;
    });
    this.show();
    this.render();
  }

  private async savePose(): Promise<void> {
    const n = (this.app.store.doc.poses?.length ?? 0) + 1;
    const got = await this.app.ui.dialog("Save pose", [{ key: "name", label: "Name", value: `${tr("Pose")} ${n}` }]);
    const name = String(got?.name ?? "").trim();
    if (!got || !name) return;
    const values = { ...this.values };
    this.app.store.commit((d) => {
      d.poses ??= [];
      const i = d.poses.findIndex((q) => q.name === name);
      if (i >= 0) d.poses[i] = { name, values };
      else d.poses.push({ name, values });
    });
    this.render();
  }

  private async poseMenu(i: number): Promise<void> {
    const q = this.app.store.doc.poses?.[i];
    if (!q) return;
    const what = await this.app.ui.ask(q.name, "", [
      { id: "go", label: "Go to this pose", primary: true },
      { id: "now", label: "Set to the pose now" },
      { id: "delete", label: "Delete" },
      { id: "close", label: "Close" },
    ]);
    if (what === "go") {
      this.values = { ...q.values };
      this.show();
      this.save();
    } else if (what === "now") {
      const values = { ...this.values };
      this.app.store.commit((d) => void (d.poses![i] = { ...d.poses![i], values }));
    } else if (what === "delete") {
      this.app.store.commit((d) => {
        d.poses!.splice(i, 1);
        if (!d.poses!.length) delete d.poses;
      });
    }
    this.render();
  }

  /** Every joint that moves one way: its limits found. */
  private limitsOfAll(): void {
    const js = this.joints.filter((j) => j.type !== "fixed" && !EXTRA[j.type] && !j.drive);
    if (!js.length) return this.app.ui.toast("No joint to find limits of", "error");
    for (const j of js) this.findLimitsOf(this.joints.find((x) => x.id === j.id)!);
  }

  /** A joint run each way from where it is until its parts run into something: its limits set there. */
  private findLimitsOf(j: Joint): void {
    const turns = turnsFirst(j.type);
    const keep = { ...this.values };
    const free: Joint = { ...j, min: undefined, max: undefined };
    const start = effective(this.liveJoints(), this.values)[j.id] ?? 0;
    const base = this.standing(this.poses(free));
    const already = this.clashes(base);
    const size = Math.max(1, ...[j.a, j.b].map((b) => this.measure(b)?.size ?? 0));
    const reach = turns ? 360 : 4 * size;
    const blocked = (v: number) => {
      this.values = { ...keep, [j.id]: v };
      return this.clashes(this.standing(this.poses(free)), base, already).size > 0;
    };
    let [lo, hi] = findLimits(blocked, start, turns ? 2 : Math.max(0.25, reach / 200), reach, turns ? 0.1 : 0.02);
    // (A slide counts as in the other part only past the contact tolerance: taken back, it stops touching.)
    if (!turns) {
      if (lo > start - reach + 1e-9) lo = Math.min(start, lo + CONTACT_TOL);
      if (hi < start + reach - 1e-9) hi = Math.max(start, hi - CONTACT_TOL);
    }
    this.values = keep;
    const round = (v: number) => Math.round(v * 100) / 100;
    const openLo = lo <= start - reach + 1e-9;
    const openHi = hi >= start + reach - 1e-9;
    if (openLo && openHi) {
      this.show();
      return this.app.ui.toast("Nothing is in its way all round: no limits set");
    }
    this.patch(j.id, { min: openLo ? undefined : round(lo), max: openHi ? undefined : round(hi) });
    const f = (v: number) => (turns ? fmtDeg(v) : fmtLen(v));
    this.app.ui.toast(`Limits: ${openLo ? "—" : f(lo)} to ${openHi ? "—" : f(hi)}`);
  }

  /** Rack and pinion: the slide moves the pinion's pitch circle's length for each turn (the ratio set from its size). */
  private async rackAndPinion(j: Joint, lead: Joint): Promise<void> {
    const got = await this.app.ui.dialog("Rack and pinion", [{ key: "d", label: "Pinion's pitch diameter (mm)", value: "20" }]);
    const d = Number(String(got?.d ?? "").replace(",", "."));
    if (!got || !(d > 0)) return;
    // A slide following the hinge: mm a degree; a hinge following the slide: degrees a mm.
    const ratio = j.type === "slide" && lead.type === "hinge" ? rackRatio(d) : 1 / rackRatio(d);
    this.patch(j.id, { drive: { joint: lead.id, ratio: Math.round(ratio * 1e6) / 1e6 } });
  }

  /** A point of a part followed through the motion: its path drawn, how far and how fast it goes said. */
  private followPoint(body: string, at: Vec3): void {
    const end = duration(this.keys);
    if (!(end > 0)) return this.app.ui.toast("Add key poses first: the point is followed through the motion", "error");
    const keep = { ...this.values };
    const now = this.poses().get(body);
    // (Where it is on the part as modelled: the tap is on the part as it stands now.)
    const local = now ? apply(inverse(now), at) : at;
    const trace = tracePath(momentsOf(end, 30), (t) => {
      this.values = valuesAt(this.keys, t);
      const m = this.poses().get(body);
      return m ? apply(m, local) : local;
    });
    this.values = keep;
    this.show();
    this.trace = trace;
    this.drawTrace();
    this.app.ui.toast(`Path ${fmtLen(trace.length)} long, fastest ${fmtLen(trace.topSpeed)}/s`);
  }

  private dropTrace(): void {
    if (!this.traceLine) return;
    this.app.view.overlay.remove(this.traceLine);
    this.traceLine.geometry.dispose();
    (this.traceLine.material as LineBasicMaterial).dispose();
    this.traceLine = null;
  }

  private drawTrace(): void {
    this.dropTrace();
    if (!this.trace) return;
    const g = new BufferGeometry().setFromPoints(this.trace.points.map((p) => new Vector3(...p)));
    this.traceLine = new Line(g, new LineBasicMaterial({ color: 0x35c3ff, depthTest: false, transparent: true }));
    this.traceLine.renderOrder = 10;
    this.app.view.overlay.add(this.traceLine);
    this.app.view.requestRender?.();
  }

  /**
   * Gravity, to try: each part no joint holds and that does not stand still falls straight down until it rests on
   * what is under it, or on the floor (the lowest of the other parts' bottoms; none: 0). Kept as a Move step each.
   */
  /** The trace's speed or X, Y, Z over time, drawn in a small window over the model (Etap 16). */
  private showChart(t: Trace, of: ChartOf = "speed"): void {
    document.querySelector(".motion-chart-win")?.remove();
    const w = document.createElement("div");
    w.className = "sel-filter inspect-win motion-chart-win";
    w.style.cssText = "position:fixed;right:12px;bottom:80px;z-index:40;padding:8px";
    const head = document.createElement("div");
    head.className = "sel-filter-head";
    const title = document.createElement("span");
    title.textContent = tr("Motion chart");
    const x = document.createElement("button");
    x.className = "icon-btn";
    x.textContent = "×";
    x.title = tr("Close");
    x.addEventListener("click", () => w.remove());
    head.append(title, x);
    const seg = document.createElement("div");
    seg.className = "seg";
    for (const [k, name] of [["speed", "Speed"], ["x", "X"], ["y", "Y"], ["z", "Z"]] as [ChartOf, string][]) {
      const b = document.createElement("button");
      b.className = `seg-btn${k === of ? " on" : ""}`;
      b.textContent = tr(name);
      b.dataset.chart = k;
      b.addEventListener("click", () => this.showChart(t, k));
      seg.append(b);
    }
    const c = traceChart(t, of, 320, 180, { time: tr("time (s)"), value: of === "speed" ? "mm/s" : "mm" });
    const box = document.createElement("div");
    box.innerHTML = c.svg;
    w.append(head, seg, box);
    document.body.append(w);
  }

  /** Bounce: how much of its speed a part keeps when it lands (0: it stops dead). */
  private bounce = 0.4;

  /** Friction between parts, and with the floor (0: ice; 100%: rubber). */
  private friction = 0.5;

  /** Hinges and ball joints hold while the parts fall (they swing on them); off: a part with a joint stands still. */
  private jointsHold = false;

  /** Parts in each other where they start: pushed apart before the fall (else left to each other). */
  private separate = false;

  /** The longest the fall is played out (s). */
  private fallTime = 8;

  /** Pushes, springs and motors on the parts while they fall (kept while the tool is open). */
  private extras: FallExtra[] = [];

  /** The table shaken (the next fall only): how far to and fro, how often, which way and how long. */
  private shakeNext = false;
  private shakeAmp = 5;
  private shakeFreq = 4;
  private shakeAxis: "x" | "y" | "z" = "x";
  private shakeTime = 2;
  /** Hits heard as the fall plays (off by default: a sound out of nowhere startles). */
  private hitSound = false;

  private dropFree(bouncing = false): void {
    const live = this.liveJoints();
    // (Joints holding while falling: a part whose joints are all hinges or balls swings on them.)
    const swings = (b: string) => bouncing && this.jointsHold && live.filter((j) => j.a === b || j.b === b).every((j) => j.type === "hinge" || j.type === "ball");
    const held = new Set(live.flatMap((j) => [j.a, j.b]).filter((b) => !swings(b)));
    const shown = this.bodies.filter((b) => !this.app.view.isHidden(b));
    const driven = new Set(this.extras.filter((x) => x.kind === "motor").map((x) => x.body));
    const loose = shown.filter((b) => !held.has(b) && b !== this.app.store.doc.ground && !driven.has(b));
    if (bouncing && !loose.length && driven.size) return this.letFall(shown, new Set());
    if (!loose.length) return this.app.ui.toast("Every part is held by a joint: nothing to drop", "error");
    if (bouncing) return this.letFall(shown, new Set(loose));
    const lows = new Map(shown.map((b) => [b, this.solid(b)?.lo[2] ?? 0]));
    const moved: { body: string; d: number }[] = [];
    // Lowest first: what rests at the bottom is under what falls onto it.
    const order = [...loose].sort((a, b) => (lows.get(a) ?? 0) - (lows.get(b) ?? 0));
    const placed = new Map<string, number>();
    for (const body of order) {
      const me = this.solid(body);
      if (!me) continue;
      const others = shown.filter((b) => b !== body);
      const floor = others.length ? Math.min(...others.map((b) => (lows.get(b) ?? 0) - (placed.get(b) ?? 0))) : 0;
      const size = Math.max(1, me.hi[2] - me.lo[2]);
      const hits = (d: number) =>
        others.some((o) => {
          const so = this.solid(o);
          if (!so) return false;
          // The other part as it now is (dropped already, if it was), seen from this one dropped d.
          const m: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, d - (placed.get(o) ?? 0), 1];
          return penetrates(me, so, m, CONTACT_TOL);
        });
      const lowest = Math.min(floor, me.lo[2]);
      const d0 = dropDistance(hits, me.lo[2], lowest, Math.max(0.5, size / 20), 0.01);
      let d = d0;
      // (Stopped by a part: it counts as in it only past the contact tolerance - taken back, it sits on it.)
      if (d < me.lo[2] - lowest - 1e-6) d = Math.max(0, d - CONTACT_TOL);
      placed.set(body, d);
      if (d > 1e-6) moved.push({ body, d });
    }
    if (!moved.length) return this.app.ui.toast("The parts rest already");
    this.keepDrops(moved);
  }

  /**
   * Gravity played out on the parts as solid bodies (Etap 22): the loose ones fall, turn, tip over, bounce and slide
   * on the floor and on each other - those held by joints, and the part that stands still, stay where they are and
   * are landed on. Shown as it happens, then kept as one Move step per part that moved (turned and shifted).
   */
  private letFall(shown: string[], loose: Set<string>): void {
    const base = this.poses();
    const I: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    // How heavy each part's stuff is: its mass given (kg, over its volume) or its material's density (kg/m³). Parts
    // with neither: the others' average (simulate does that) - none has one: all alike.
    const doc = this.app.store.doc;
    const given = (id: string): number | undefined => {
      const kg = doc.massOverride?.[id];
      const b = this.app.view.body(id);
      if (kg && kg > 0 && b) {
        let v = 0;
        const p = b.positions, t = b.indices;
        for (let i = 0; i + 2 < t.length; i += 3) {
          const [a, c, d] = [3 * t[i], 3 * t[i + 1], 3 * t[i + 2]];
          v += (p[a] * (p[c + 1] * p[d + 2] - p[c + 2] * p[d + 1]) - p[a + 1] * (p[c] * p[d + 2] - p[c + 2] * p[d]) + p[a + 2] * (p[c] * p[d + 1] - p[c + 1] * p[d])) / 6;
        }
        if (Math.abs(v) > 1e-9) return (kg / Math.abs(v)) * 1e9;
      }
      return materialOf(doc, id)?.density;
    };
    const densityFor = given;
    const parts = shown.flatMap((id) => {
      const b = this.app.view.body(id);
      if (!b) return [];
      const m = base.get(id) ?? I;
      const P = new Float32Array(b.positions.length);
      for (let i = 0; i < P.length; i += 3) {
        const q = apply(m, [b.positions[i], b.positions[i + 1], b.positions[i + 2]]);
        (P[i] = q[0]), (P[i + 1] = q[1]), (P[i + 2] = q[2]);
      }
      const push = this.extras.find((x) => x.kind === "push" && x.body === id) as Extract<FallExtra, { kind: "push" }> | undefined;
      const motor = this.extras.find((x) => x.kind === "motor" && x.body === id) as Extract<FallExtra, { kind: "motor" }> | undefined;
      return [{ id, positions: P, indices: b.indices, dynamic: loose.has(id), density: densityFor(id), ...stuffOf(materialOf(doc, id)), ...(push ? { force: push.force } : {}), ...(motor ? { motor: this.motorLine(id, motor.speed, base, P) } : {}) }];
    });
    // Where each part's box is as it starts (for the springs' ends).
    const boxOf = new Map(parts.map((p) => {
      const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < p.positions.length; i += 3) for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], p.positions[i + k])), (hi[k] = Math.max(hi[k], p.positions[i + k]));
      return [p.id, { lo, hi, mid: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2] as Vec3 }];
    }));
    const springs = this.extras.flatMap((x) => {
      if (x.kind !== "spring") return [];
      const a = boxOf.get(x.body);
      if (!a) return [];
      const top: Vec3 = [a.mid[0], a.mid[1], a.hi[2]];
      const o = x.other ? boxOf.get(x.other) : undefined;
      // To another part: centre to centre. To the world: from its top straight up, as long as the part is high.
      if (x.other && !o) return [];
      return [o ? { a: x.body, at: a.mid, b: x.other!, to: o.mid, stiffness: x.stiffness } : { a: x.body, at: top, to: [top[0], top[1], top[2] + Math.max(10, a.hi[2] - a.lo[2])] as Vec3, stiffness: x.stiffness }];
    });
    // Hinges and balls holding while they fall, where they are now.
    const joints = !this.jointsHold ? [] : this.liveJoints().flatMap((j) => {
      if (j.type !== "hinge" && j.type !== "ball") return [];
      if (!loose.has(j.a) && !loose.has(j.b)) return [];
      const m = base.get(j.a) ?? I;
      const at = apply(m, j.origin);
      const ax = sub(apply(m, add(j.origin, j.axis)), at);
      const [a, b] = loose.has(j.b) ? [j.b, j.a] : [j.a, j.b];
      return [{ a, b, at, ...(j.type === "hinge" ? { axis: ax } : {}) }];
    });
    this.app.ui.setStatus("Working out how the parts fall…");
    // (A moment for the status to show before the work holds the page.)
    setTimeout(() => {
      let r: ReturnType<typeof simulate>;
      try {
        const shake = this.shakeNext ? { axis: (this.shakeAxis === "x" ? [1, 0, 0] : this.shakeAxis === "y" ? [0, 1, 0] : [0, 0, 1]) as Vec3, amplitude: this.shakeAmp, frequency: this.shakeFreq, time: this.shakeTime } : undefined;
        this.shakeNext = false;
        r = simulate(parts, { bounce: this.bounce, friction: this.friction, springs, joints, separate: this.separate, maxTime: shake ? Math.max(this.fallTime, shake.time + 2) : this.fallTime, ...(shake ? { shake } : {}) });
      } finally {
        this.app.ui.setStatus(null);
      }
      this.playFall(r, base, parts);
    }, 30);
  }

  /** A motor's line: the hinge the part turns on, if it has one (as it stands now); else straight up through it. */
  private motorLine(id: string, speed: number, base: Map<string, Mat4>, P: Float32Array): { origin: Vec3; axis: Vec3; speed: number } {
    const I: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const j = this.liveJoints().find((q) => q.type === "hinge" && (q.a === id || q.b === id));
    if (j) {
      const m = base.get(j.a) ?? I;
      const o = apply(m, j.origin);
      return { origin: o, axis: sub(apply(m, add(j.origin, j.axis)), o), speed };
    }
    const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], P[i + k])), (hi[k] = Math.max(hi[k], P[i + k]));
    return { origin: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]], axis: [0, 0, 1], speed };
  }

  /** A push, a spring or a motor put on a part for the fall. */
  private async addExtra(): Promise<void> {
    const shown = this.bodies.filter((b) => !this.app.view.isHidden(b));
    if (!shown.length) return;
    const parts = shown.map((b) => ({ id: b, label: this.nameOf(b) }));
    const v = await this.app.ui.dialog("Push, spring or motor", [
      { key: "kind", label: "What", value: "push", options: [{ id: "push", label: "Push (a steady force)" }, { id: "spring", label: "Spring" }, { id: "motor", label: "Motor (turns it)" }] },
      { key: "body", label: "On the part", value: shown[0], options: parts },
      { key: "fx", label: "Push X (N)", value: "0" },
      { key: "fy", label: "Push Y (N)", value: "0" },
      { key: "fz", label: "Push Z (N)", value: "0" },
      { key: "other", label: "Spring to", value: "", options: [{ id: "", label: "A point above the part" }, ...parts] },
      { key: "k", label: "Spring stiffness (N/mm)", value: "1" },
      { key: "speed", label: "Motor speed (°/s; on its hinge, else round its upright)", value: "90" },
    ]);
    if (!v) return;
    const num = (x: unknown) => Number(String(x ?? "").replace(",", "."));
    const body = String(v.body);
    let made: FallExtra | null = null;
    if (v.kind === "push") {
      const f: Vec3 = [num(v.fx), num(v.fy), num(v.fz)];
      if (!f.every(Number.isFinite) || len(f) === 0) return void this.app.ui.toast("Give the push in newtons, along X, Y or Z", "error");
      made = { kind: "push", body, force: f };
    } else if (v.kind === "spring") {
      const k = num(v.k);
      if (!(k > 0)) return void this.app.ui.toast("The spring's stiffness has to be more than 0", "error");
      if (v.other === body) return void this.app.ui.toast("A spring goes between two parts, or a part and a point above it", "error");
      made = { kind: "spring", body, other: v.other ? String(v.other) : null, stiffness: k };
    } else {
      const sp = num(v.speed);
      if (!Number.isFinite(sp) || sp === 0) return void this.app.ui.toast("Give the motor's speed in degrees a second", "error");
      made = { kind: "motor", body, speed: sp };
    }
    this.extras = [...this.extras.filter((x) => !(x.kind === made!.kind && x.body === body && (x.kind !== "spring" || (made as { other?: string | null }).other === x.other))), made];
    this.render();
  }

  /** How an extra reads in its chip. */
  private extraLabel(x: FallExtra): string {
    if (x.kind === "push") return `${tr("A push")} · ${this.nameOf(x.body)} · ${x.force.map((n) => +n.toFixed(3)).join(", ")} N`;
    if (x.kind === "spring") return `${tr("Spring")} · ${this.nameOf(x.body)} – ${x.other ? this.nameOf(x.other) : tr("above")} · ${x.stiffness} N/mm`;
    return `${tr("Motor")} · ${this.nameOf(x.body)} · ${x.speed}°/s`;
  }

  private playFall(r: ReturnType<typeof simulate>, base: Map<string, Mat4>, parts: { id: string; positions: Float32Array }[]): void {
    const I: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const pairs = (l: [string, string][]) => l.map(([a, b]) => `${this.nameOf(a)} + ${this.nameOf(b)}`).join(", ");
    const said: string[] = [];
    if (r.pushedApart.length) said.push(`${tr("Pushed apart before the fall")}: ${pairs(r.pushedApart)}`);
    if (r.inEachOther.length) said.push(`${tr(this.separate ? "In each other and could not be got apart: left to each other" : "Parts in each other where they start are left to each other (the switch to push them apart moves them out first)")}: ${pairs(r.inEachOther)}`);
    // (Said with what came of the fall, not before it - a later message would hide it.)
    const note = said.length ? `. ${said.join("; ")}` : "";
    // (Moved at all: more than 0.05 mm and 2% of its size, or turned more than half a degree. The contacts are
    // sampled points, so a part something lands on is nudged by a hair's breadth: that is not a move.)
    const sizeOf = new Map(parts.map((p) => {
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < p.positions.length; i += 3) for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], p.positions[i + k])), (hi[k] = Math.max(hi[k], p.positions[i + k]));
      return [p.id, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2])];
    }));
    const moved = [...r.moves].filter(([id, m]) => len(m.translate) > Math.max(0.05, 0.02 * (sizeOf.get(id) ?? 0)) || m.angle > 0.5);
    if (!moved.length) return this.app.ui.toast(`${tr("The parts rest already")}${note}`);
    const longest = Math.max(...moved.map(([b]) => r.frames.get(b)!.length));
    const t0 = performance.now();
    // The hits heard as they come (frames are 120 a second, played at that: the run's time is the clock's).
    if (this.hitSound && r.hits.length) playHits(r.hits);
    const step = () => {
      const i = Math.min(longest - 1, Math.floor(((performance.now() - t0) / 1000) * 120));
      const poses = new Map(base);
      for (const [b] of moved) {
        const f = r.frames.get(b)!;
        poses.set(b, mul(f[Math.min(i, f.length - 1)], base.get(b) ?? I));
      }
      this.app.view.setPoses(poses);
      this.app.view.requestRender?.();
      if (i < longest - 1) requestAnimationFrame(step);
      else this.keepFalls(moved.map(([body, m]) => ({ body, ...m, tilt: (Math.acos(Math.max(-1, Math.min(1, m.matrix[10]))) * 180) / Math.PI })), r.rested, note);
    };
    requestAnimationFrame(step);
  }

  private keepFalls(moved: { body: string; origin: Vec3; axis: Vec3; angle: number; translate: Vec3; tilt: number }[], rested: boolean, note = ""): void {
    const r3 = (v: Vec3): Vec3 => v.map((x) => Math.round(x * 1000) / 1000) as Vec3;
    const steps = moved.map((m) => {
      const turned = m.angle > 0.01;
      return { ...this.app.store.newIdentity("transform", "Dropped"), type: "transform", bodies: [m.body], copy: false, op: { kind: "move", translate: r3(m.translate), ...(turned ? { rotate: { origin: r3(m.origin), axis: m.axis.map((x) => Math.round(x * 1e6) / 1e6) as Vec3, angle: Math.round(m.angle * 1000) / 1000 } } : {}) } } as TransformFeature;
    });
    steps.forEach((f, i) => (f.name = `${f.name.replace(/\d+$/, "")}${String(Number(f.name.match(/\d+$/)?.[0] ?? 1) + i).padStart(2, "0")}`));
    this.app.store.commit((d) => void d.features.push(...steps));
    // (Turned over: its up tilted by more than 5° - not only turned about the up, as a part landing may be a little.)
    const turned = moved.filter((m) => m.tilt > 5).length;
    this.app.ui.toast(`${tr("{0} part(s) fell and came to rest").replace("{0}", String(moved.length))}${turned ? `, ${tr("turned over: {0}").replace("{0}", String(turned))}` : ""}${rested ? "" : ` - ${tr("still moving when the time ran out ({0} s)").replace("{0}", String(this.fallTime))}`}${note}`);
  }

  private keepDrops(moved: { body: string; d: number }[]): void {
    // (One step to undo for all of them.)
    const steps = moved.map((m) => ({ ...this.app.store.newIdentity("transform", "Dropped"), type: "transform", bodies: [m.body], copy: false, op: { kind: "move", translate: [0, 0, -Math.round(m.d * 1000) / 1000] } }) as TransformFeature);
    steps.forEach((f, i) => (f.name = `${f.name.replace(/\d+$/, "")}${String(Number(f.name.match(/\d+$/)?.[0] ?? 1) + i).padStart(2, "0")}`));
    this.app.store.commit((d) => void d.features.push(...steps));
    this.app.ui.toast(`${moved.length} part(s) dropped until they rest`);
  }

  /** Stepped through 30 times a second: the first moment two parts run into each other, shown there. */
  private checkContact(): void {
    let stood = new Map<string, Mat4>();
    let already = new Set<string>();
    const hit = firstContact(this.keys, 30, (values, first) => {
      this.values = values;
      const pairs = this.standing(this.poses());
      if (first) {
        stood = pairs;
        already = this.clashes(pairs);
        return null;
      }
      const c = this.clashes(pairs, stood, already);
      return c.size ? [...c][0] : null;
    });
    if (!hit) {
      this.values = valuesAt(this.keys, duration(this.keys));
      this.show();
      return this.app.ui.toast("No parts run into each other all the way through");
    }
    this.values = valuesAt(this.keys, hit.at);
    this.show();
    const [a, b] = hit.what.split("|");
    this.app.ui.toast(`At ${hit.at.toFixed(2)} s ${this.nameOf(a)} runs into ${this.nameOf(b)}`, "error");
  }

  // ------------------------------------------------------------------ the line at the bottom

  private render(): void {
    const ui = this.app.ui;
    const joints = this.joints;
    if (this.mode === "group") {
      ui.setHint("Tap the parts that move as one (tap again to leave one out), then Make group.");
      ui.showPanel({
        title: "Rigid group",
        items: [
          { type: "chips", label: "Parts", empty: "None yet", chips: this.grouping.map((b) => ({ label: this.nameOf(b), onClick: () => ((this.grouping = this.grouping.filter((x) => x !== b)), this.render()) })) },
          {
            type: "button",
            label: "Make group",
            icon: "check",
            primary: true,
            onClick: () => {
              if (this.grouping.length < 2) return ui.toast("Tap two parts or more", "error");
              const bodies = [...this.grouping];
              this.app.store.commit((d) => {
                d.rigidGroups ??= [];
                d.rigidGroups.push({ id: `group-${Date.now().toString(36)}`, name: `Group ${d.rigidGroups.length + 1}`, bodies });
              });
              this.grouping = [];
              this.app.setSelection([]);
              this.toList();
            },
          },
        ],
        onDone: () => ((this.grouping = []), this.app.setSelection([]), this.toList()),
      });
      return;
    }
    if (this.mode === "contact") {
      const set = this.app.store.doc.contactSet ?? [];
      ui.setHint("Tap the parts that may run into each other (tap again to leave one out). None or one: all parts are checked.");
      ui.showPanel({
        title: "Contact set",
        items: [
          { type: "chips", label: "Checked", empty: "All parts", chips: set.map((b) => ({ label: this.nameOf(b), onClick: () => undefined })) },
          { type: "button", label: "Check all parts", onClick: () => (this.app.store.commit((d) => void delete d.contactSet), this.app.setSelection([]), this.render()) },
        ],
        onDone: () => (this.app.setSelection([]), this.toList()),
      });
      return;
    }
    if (this.mode === "trace") {
      ui.setHint("Tap the point of a part to follow through the motion.");
      ui.showPanel({ title: "Trace a point", items: [], onDone: () => this.toList() });
      return;
    }
    if (this.mode === "add") {
      ui.setHint(this.first ? "Now tap a face of the part it moves against." : "Tap a face of the first part. A round face or a flat one gives the joint its line.");
      ui.showPanel({
        title: "New joint",
        items: [
          { type: "slot", label: "First part", value: this.first ? this.nameOf(this.first.body) : "", active: !this.first, filled: !!this.first, onClick: () => ((this.first = null), this.app.setSelection([]), this.render()) },
          { type: "slot", label: "Second part", value: "", active: !!this.first, filled: false, onClick: () => undefined },
        ],
        onCancel: () => this.toList(),
      });
      return;
    }
    const j0 = this.mode === "edit" ? joints.find((x) => x.id === this.editing) : undefined;
    if (j0) {
      const j = j0;
      const turns = turnsFirst(j.type);
      const now = effective(this.liveJoints(), this.values)[j.id] ?? 0;
      const limited = j.min !== undefined || j.max !== undefined;
      const others = joints.filter((x) => x.id !== j.id && x.type !== "fixed" && x.drive?.joint !== j.id);
      const items: PanelItem[] = [{ type: "choice", label: "Type", list: true, options: (Object.keys(JOINT_NAMES) as JointType[]).map((id) => ({ id, label: JOINT_NAMES[id] })), value: j.type, onChange: (id) => this.setType(j, id as JointType) }];
      if (j.type !== "fixed") {
        items.push({ type: "number", label: turns ? "Angle" : "Distance", value: now, kind: turns ? "angle" : "length", onInput: (v) => (this.setValue(j, v), this.save(), this.render()) });
        // The other ways it moves (typed; a drag turns it round its line).
        (EXTRA[j.type] ?? []).forEach((x, i) => {
          const key = `${j.id}:${i + 2}`;
          items.push({ type: "number", label: x.label, value: this.values[key] ?? 0, kind: x.kind, onInput: (v) => ((this.values[key] = Number.isFinite(v) ? v : 0), this.show(), this.save(), this.render()) });
        });
        if (j.type === "pinSlot") {
          // The slot turned a quarter round the line.
          items.push({ type: "button", label: "Slot direction", icon: "rotateAxis", onClick: () => {
            const [x, y] = across(j.axis);
            const s0 = j.slot ? norm(j.slot) : x;
            const next = Math.abs(dot(s0, x)) > 0.7 ? (dot(s0, x) > 0 ? y : x) : dot(s0, y) > 0 ? scale(x, -1) : x;
            this.patch(j.id, { slot: next });
          } });
        }
        if (j.type === "screw") {
          items.push({ type: "number", label: "Pitch", value: j.pitch ?? 1.5, kind: "length", min: 0.01, onInput: (v) => v > 0 && this.patch(j.id, { pitch: v }) });
          items.push({ type: "toggle", label: "Left-hand", value: !!j.left, onChange: (on) => this.patch(j.id, { left: on || undefined }) });
        }
        items.push({ type: "toggle", label: "Limits", value: limited, onChange: (on) => this.patch(j.id, on ? { min: turns ? 0 : 0, max: turns ? 90 : 20 } : { min: undefined, max: undefined }) });
        if (limited) {
          items.push({ type: "number", label: "From", value: j.min ?? 0, kind: turns ? "angle" : "length", onInput: (v) => this.patch(j.id, { min: Math.min(v, j.max ?? v) }) });
          items.push({ type: "number", label: "To", value: j.max ?? 0, kind: turns ? "angle" : "length", onInput: (v) => this.patch(j.id, { max: Math.max(v, j.min ?? v) }) });
        }
        items.push({ type: "button", label: "Flip", icon: "flip", onClick: () => this.patch(j.id, { axis: scale(j.axis, -1) }) });
        if (!EXTRA[j.type]) items.push({ type: "button", label: "Find limits", icon: "interference", onClick: () => this.findLimitsOf(j) });
        if (others.length) {
          items.push({ type: "choice", label: "Follows", list: true, options: [{ id: "", label: "Nothing" }, ...others.map((x) => ({ id: x.id, label: x.name }))], value: j.drive?.joint ?? "", onChange: (id) => this.patch(j.id, { drive: id ? { joint: id, ratio: j.drive?.ratio ?? 1 } : undefined }) });
          const lead = j.drive ? joints.find((x) => x.id === j.drive!.joint) : undefined;
          // A slide following a hinge: a cam and its follower - the slide rides on the turning part's outline.
          if (j.drive && j.type === "slide" && lead?.type === "hinge")
            items.push({ type: "toggle", label: "Cam (rides on its outline)", value: !!j.drive.cam, onChange: (on) => (on ? this.makeCam(j, lead) : this.patch(j.id, { drive: { joint: j.drive!.joint, ratio: j.drive!.ratio } })) });
          if (j.drive && !j.drive.cam) items.push({ type: "number", label: "Ratio", value: j.drive.ratio, kind: "number", onInput: (v) => v && this.patch(j.id, { drive: { joint: j.drive!.joint, ratio: v } }) });
          if (j.drive && !j.drive.cam && lead && ((j.type === "slide" && lead.type === "hinge") || (j.type === "hinge" && lead.type === "slide")))
            items.push({ type: "button", label: "Rack and pinion…", icon: "assembly", onClick: () => void this.rackAndPinion(j, lead) });
        }
      }
      // A joint that moves nothing says why: a part of it gone, or the two held already through other joints (a
      // second joint between the same two parts, the last joint of a ring). Its value typed moved nothing, no word.
      const held = [...tree(this.liveJoints(), this.bodies, this.app.store.doc.ground).up.values()].some((u) => u.joint.id === j.id);
      if (!present([j], this.bodies).length) ui.setHint(`A part of ${j.name} is gone (deleted, or combined into another): it holds nothing.`);
      else if (!held) ui.setHint(`${this.nameOf(j.a)} and ${this.nameOf(j.b)} are held together already through another joint: ${j.name} does not move them.`);
      else ui.setHint(j.type === "fixed" ? `${this.nameOf(j.a)} and ${this.nameOf(j.b)} are held together. Change its Type to let them move.` : `Drag ${this.nameOf(j.b)} to move it. Home puts every part back where it was modelled.`);
      ui.showPanel({
        // (The joint's name in the app's language: "Złącze 1: Bryła 1 i Bryła 2" - it read "Joint 1: Body 1 and Body 2".
        // Put together here: a part's own name, "Klocek", left the whole line untranslated.)
        title: `${tr(j.name)}: ${this.nameOf(j.a)} ${tr("and")} ${this.nameOf(j.b)}`,
        beta: true,
        items,
        actions: [
          {
            id: "delete",
            label: "Delete joint",
            icon: "trash",
            run: () => {
              // (Its value goes from the pose in the same step: kept apart, a deleted joint took two Undos to bring back.)
              delete this.values[j.id];
              this.app.store.commit((d) => {
                const js = d.joints ?? [];
                const i = js.findIndex((x) => x.id === j.id);
                if (i >= 0) js.splice(i, 1);
                for (const x of js) if (x.drive?.joint === j.id) delete x.drive;
                if (!js.length) delete d.joints;
                const pose = poseWithout(d.pose, j.id);
                if (pose) d.pose = pose;
                else delete d.pose;
              });
              this.toList();
            },
          },
        ],
        onDone: () => this.toList(),
      });
      return;
    }
    this.mode = "list";
    const held = [...new Set(joints.flatMap((x) => [x.a, x.b]))].filter((b) => this.app.view.body(b));
    const ground = this.app.store.doc.ground && held.includes(this.app.store.doc.ground) ? this.app.store.doc.ground : (tree(joints, this.bodies).roots[0] ?? "");
    const moved = this.exploded > 0 || Object.values(this.values).some((v) => Math.abs(v) > 1e-9);
    const items: PanelItem[] = [
      { type: "button", label: "Add joint", icon: "assembly", primary: !joints.length, onClick: () => (this.home(), (this.mode = "add"), (this.first = null), this.render()) },
      { type: "chips", label: "Joints", empty: "None yet", chips: joints.map((x) => ({ label: `${tr(x.name)} · ${tr(JOINT_NAMES[x.type])}`, title: `${this.nameOf(x.a)} ${tr("and")} ${this.nameOf(x.b)}`, onClick: () => this.open(x.id) })) },
    ];
    const groups = this.app.store.doc.rigidGroups ?? [];
    items.push({ type: "button", label: "Rigid group…", icon: "assembly", onClick: () => ((this.mode = "group"), (this.grouping = []), this.render()) });
    if (groups.length)
      items.push({
        type: "chips",
        label: "Rigid groups",
        chips: groups.map((g) => ({
          label: `${tr(g.name)} (${g.bodies.length})`,
          title: g.bodies.map((b) => this.nameOf(b)).join(", "),
          onClick: () => void this.groupMenu(g.id),
        })),
      });
    // The components, each rigid (moves as one piece, its joints held where the pose has them) or flexible - a tap.
    const comps = (this.app.store.doc.folders ?? []).filter((f) => f.component);
    if (comps.length)
      items.push({
        type: "chips",
        label: "Components (tap: rigid or flexible)",
        chips: comps.map((f) => ({
          label: `${f.name} · ${tr(f.rigid ? "rigid" : "flexible")}`,
          title: tr(f.rigid ? "Make flexible (its joints move)" : "Make rigid (moves as one piece)"),
          onClick: () => {
            this.app.store.commit((d) => (d.folders = (d.folders ?? []).map((q) => (q.id === f.id ? { ...q, rigid: q.rigid ? undefined : true, held: q.rigid ? undefined : { ...(d.pose?.values ?? {}) } } : q))));
            this.show();
            this.render();
          },
        })),
      });
    items.push({ type: "button", label: "Drop loose parts", icon: "move", onClick: () => this.dropFree() });
    // Gravity played out: they fall, bounce and come to rest (Etap 16).
    items.push({ type: "button", label: "Let them fall (bounce)", icon: "play", onClick: () => this.dropFree(true) });
    // The table shaken to and fro: what is loose on it moves, slides or hops (seen on the table).
    items.push({ type: "button", label: "Shake the table", icon: "play", onClick: () => ((this.shakeNext = true), this.dropFree(true)) });
    items.push({ type: "choice", label: "Shake along", options: [{ id: "x", label: "X" }, { id: "y", label: "Y" }, { id: "z", label: "Z (up and down)" }], value: this.shakeAxis, onChange: (id) => ((this.shakeAxis = id as "x" | "y" | "z"), this.render()) });
    items.push({ type: "slider", label: "Shake: how far", value: this.shakeAmp, min: 1, max: 30, step: 1, show: (v) => `${v} mm`, onInput: (v) => (this.shakeAmp = v) });
    items.push({ type: "slider", label: "Shake: how often", value: this.shakeFreq, min: 1, max: 20, step: 1, show: (v) => `${v} /s`, onInput: (v) => (this.shakeFreq = v) });
    items.push({ type: "slider", label: "Shake: how long", value: this.shakeTime, min: 1, max: 10, step: 1, show: (v) => `${v} s`, onInput: (v) => (this.shakeTime = v) });
    items.push({ type: "toggle", label: "Sound of hits", value: this.hitSound, onChange: (on) => ((this.hitSound = on), this.render()) });
    items.push({ type: "slider", label: "Bounce", value: Math.round(this.bounce * 100), min: 0, max: 90, step: 5, show: (v) => `${v}%`, onInput: (v) => (this.bounce = v / 100) });
    items.push({ type: "slider", label: "Friction", value: Math.round(this.friction * 100), min: 0, max: 100, step: 5, show: (v) => `${v}%`, onInput: (v) => (this.friction = v / 100) });
    items.push({ type: "slider", label: "Longest time", value: this.fallTime, min: 2, max: 60, step: 1, show: (v) => `${v} s`, onInput: (v) => (this.fallTime = v) });
    items.push({ type: "toggle", label: "Parts in each other at the start: push apart", value: this.separate, onChange: (on) => ((this.separate = on), this.render()) });
    if (joints.some((j) => j.type === "hinge" || j.type === "ball")) items.push({ type: "toggle", label: "Hinges hold while falling", value: this.jointsHold, onChange: (on) => ((this.jointsHold = on), this.render()) });
    items.push({ type: "button", label: "Push, spring or motor…", icon: "plus", onClick: () => void this.addExtra() });
    if (this.extras.length) items.push({ type: "chips", label: "While falling (tap: take off)", chips: this.extras.map((x) => ({ label: this.extraLabel(x), onClick: () => ((this.extras = this.extras.filter((y) => y !== x)), this.render()) })) });
    if (joints.length) {
      items.push({ type: "slider", label: "Explode", value: Math.round(this.exploded * 100), min: 0, max: 100, step: 1, show: (v) => `${v}%`, onInput: (v) => ((this.exploded = v / 100), this.show()) });
      if (held.length > 1) items.push({ type: "choice", label: "Stands still", list: true, options: held.map((b) => ({ id: b, label: this.nameOf(b) })), value: ground, onChange: (id) => (this.app.store.commit((d) => void (d.ground = id)), this.show(), this.render()) });
      items.push({ type: "toggle", label: "Stop on contact", value: stopOnContact, onChange: (on) => ((stopOnContact = on), this.render()) });
      const set = this.app.store.doc.contactSet ?? [];
      items.push({ type: "button", label: set.length >= 2 ? `Contact set (${set.length})` : "Contact set…", icon: "interference", onClick: () => ((this.mode = "contact"), this.app.setSelection(set.map((body) => ({ kind: "body", body }))), this.render()) });
      if (!this.playing) items.push({ type: "button", label: "Find limits of all", icon: "interference", onClick: () => this.limitsOfAll() });
      // Poses kept by name.
      const poses = this.app.store.doc.poses ?? [];
      items.push({ type: "button", label: "Save pose…", icon: "plus", onClick: () => void this.savePose() });
      if (poses.length) items.push({ type: "chips", label: "Poses", chips: poses.map((q, i) => ({ label: q.name, onClick: () => void this.poseMenu(i) })) });
      // Motion: key poses over time.
      const keys = this.keys;
      items.push({ type: "button", label: "Add key pose", icon: "plus", onClick: () => this.addKey() });
      if (keys.length) items.push({ type: "chips", label: "Motion", chips: keys.map((k) => ({ label: `${k.at} s`, onClick: () => void this.keyMenu(k) })) });
      if (duration(keys) > 0) {
        items.push({ type: "button", label: this.playing ? "Stop" : "Play motion", icon: this.playing ? "pause" : "play", onClick: () => (this.playing ? (this.playing.stop = true) : void this.play()) });
        if (!this.playing) {
          const end = duration(keys);
          items.push({
            type: "slider",
            label: "Time",
            value: Math.min(this.scrub, end),
            min: 0,
            max: end,
            step: Math.max(0.01, end / 400),
            show: (v: number) => `${v.toFixed(2)} s`,
            onInput: (v: number) => ((this.scrub = v), (this.values = valuesAt(this.keys, v)), this.show()),
          });
          items.push({
            type: "choice",
            label: "Speed",
            value: String(this.speed),
            options: ["0.25", "0.5", "1", "2", "4"].map((x) => ({ id: x, label: `${x}×` })),
            onChange: (v) => ((this.speed = Number(v)), this.render()),
          });
          items.push({
            type: "choice",
            label: "Play",
            value: this.playMode,
            options: [
              { id: "once", label: "Once" },
              { id: "loop", label: "Round and round" },
              { id: "bounce", label: "There and back" },
            ],
            onChange: (v) => ((this.playMode = v as typeof this.playMode), this.render()),
          });
          items.push({ type: "button", label: "Record video", icon: "record", onClick: () => void this.record() });
          items.push({ type: "button", label: "Check collisions", icon: "interference", onClick: () => this.checkContact() });
          items.push({ type: "button", label: "Trace a point", icon: "point", onClick: () => ((this.mode = "trace"), this.render()) });
          if (this.trace) {
            const tr0 = this.trace;
            items.push({ type: "button", label: "Point path (CSV)", icon: "sheet", onClick: () => saveFile(new Blob([traceCsv(tr0)], { type: "text/csv" }), `${this.app.store.doc.name} path.csv`) });
            items.push({ type: "button", label: "Motion chart", icon: "sheet", onClick: () => this.showChart(tr0) });
            items.push({ type: "button", label: "Clear path", onClick: () => ((this.trace = null), this.dropTrace(), this.render()) });
          }
          items.push({
            type: "button",
            label: "Values over time (CSV)",
            icon: "sheet",
            onClick: () => saveFile(new Blob([motionCsv(this.keys, 30, (id) => (this.app.store.doc.joints?.find((j) => j.id === id.split(":")[0])?.name ?? id) + (id.includes(":") ? ` ${id.split(":")[1]}` : ""))], { type: "text/csv" }), `${this.app.store.doc.name} motion.csv`),
          });
        }
      }
      if (moved) items.push({ type: "button", label: "Home", onClick: () => this.home() });
    }
    ui.setHint(joints.length ? "Drag a part to move it by its joint. Tap a part to change its joint." : "The parts stay where you modelled them. Add a joint to say how two of them move.");
    ui.showPanel({ title: "Assemblies", beta: true, items, onDone: () => this.leave() });
  }
}

/**
 * Hits as sound: each a short knock, made here (no sound file), at its time from now - louder for a harder hit
 * (a fall of 1 m and more: full), a little lower for a slow one. The first 60 at most.
 */
function playHits(hits: { time: number; speed: number }[]): void {
  const Ctx = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  const ctx = new Ctx();
  const start = ctx.currentTime + 0.02;
  for (const h of hits.slice(0, 60)) {
    const loud = Math.min(1, h.speed / 4430);
    if (loud < 0.02) continue;
    const t = start + h.time;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(180 + 420 * loud, t);
    osc.frequency.exponentialRampToValueAtTime(90, t + 0.08);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.5 * loud, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.1);
  }
  const end = (hits[Math.min(hits.length, 60) - 1]?.time ?? 0) + 0.5;
  setTimeout(() => void ctx.close(), end * 1000);
}
