// Automatic sizes (as SolidWorks' auto dimensions, on the model and in a sketch): switched on, the sizes show by
// themselves - with no dimension put on by hand.
// - On bodies: each body's overall size along X, Y and Z, on the edges of the box round it, and the round faces
//   (holes and shafts) by their diameter, the same size counted once ("4× Ø5").
// - In a sketch: every curve's size that no dimension holds (a line's length, a circle's diameter, an arc's
//   radius, a rectangle's sides), in grey; tapped, it becomes a real dimension (Sketch → Auto Dimension).
// Asked for: "automatic dimensions, on drawings, on a sketch and even outside it, so they're visible; buttons and
// settings for it". (Drawings: src/bim/drawingSheet.ts autoDims.)

import type { Vec3 } from "../doc/types";
import { tr } from "../i18n";
import { settings } from "../settings";
import { fmtLen } from "../units";
import type { Viewport } from "../view/viewport";
import { el } from "./ui";

export interface AutoTag {
  at: Vec3;
  text: string;
  /** Tapped: made a real dimension (a sketch's). */
  tap?: () => void;
  kind?: "x" | "y" | "z" | "round" | "sketch";
}

export interface AutoSizesHost {
  view: Viewport;
  /** In a sketch: its curves' sizes (null: no sketch open). */
  sketchTags(): AutoTag[] | null;
  /** The bodies picked now. */
  pickedBodies(): string[];
}

const fmt = (v: number) => fmtLen(v, 2);

/** How far round a round face goes (radians, 0 to π for one face): from the spread of its normals. */
function turnOf(m: { faceGroups: { start: number; count: number; face: number }[]; indices: Uint32Array; normals: Float32Array }, face: number): number {
  const g = m.faceGroups.find((x) => x.face === face);
  if (!g || !g.count) return 0;
  const step = Math.max(1, Math.floor(g.count / 90));
  const ns: [number, number, number][] = [];
  for (let k = g.start; k < g.start + g.count; k += step) {
    const v = m.indices[k];
    ns.push([m.normals[3 * v], m.normals[3 * v + 1], m.normals[3 * v + 2]]);
  }
  const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  // The normal farthest from the first, then the one farthest from that: the two ends of the face.
  const far = (from: number[]) => ns.reduce((best, n) => (dot(n, from) < dot(best, from) ? n : best), ns[0]);
  // (All the way round in one face - its normals point every way, their mean is next to nothing: a whole turn.)
  const mean = ns.reduce((s, n) => [s[0] + n[0], s[1] + n[1], s[2] + n[2]], [0, 0, 0]).map((x) => x / ns.length);
  if (Math.hypot(mean[0], mean[1], mean[2]) < 0.25) return 2 * Math.PI;
  const a = far(ns[0]);
  const b = far(a);
  return Math.acos(Math.max(-1, Math.min(1, dot(a, b))));
}

export class AutoSizes {
  private box = el("div", "auto-sizes");
  private shown: { t: AutoTag; e: HTMLElement }[] = [];
  private sig = "";
  private timer = 0;
  private boxes = new Map<string, { key: number; lo: Vec3; hi: Vec3; round: { c: Vec3; r: number; hole: boolean; turn: number }[] }>();
  private hook = () => this.place();

  constructor(private host: AutoSizesHost) {
    document.body.append(this.box);
    host.view.frameHooks.add(this.hook);
    settings.onChange(() => this.kick());
    this.kick();
  }

  /** Look again now (and every so often while it is on). */
  kick(): void {
    const s = settings.value;
    const on = s.autoSizesModel || s.autoSizesSketch;
    if (on && !this.timer) this.timer = window.setInterval(() => this.refresh(), 400);
    if (!on && this.timer) (clearInterval(this.timer), (this.timer = 0));
    this.refresh();
  }

  private refresh(): void {
    const s = settings.value;
    let tags: AutoTag[] = [];
    const sk = this.host.sketchTags();
    if (sk) {
      if (s.autoSizesSketch) tags = sk;
    } else if (s.autoSizesModel) tags = this.modelTags();
    tags = tags.slice(0, 120);
    const sig = tags.map((t) => `${t.text}@${t.at.map((v) => v.toFixed(3)).join(",")}`).join("|");
    if (sig === this.sig) return;
    this.sig = sig;
    this.box.replaceChildren();
    this.shown = tags.map((t) => {
      const e = el(t.tap ? "button" : "div", `auto-size${t.kind ? ` as-${t.kind}` : ""}`, t.text);
      if (t.tap) {
        e.title = tr("Tap: make it a dimension");
        e.addEventListener("click", (ev) => (ev.stopPropagation(), t.tap!()));
      }
      this.box.append(e);
      return { t, e };
    });
    this.place();
  }

  private modelTags(): AutoTag[] {
    const view = this.host.view;
    const s = settings.value;
    const picked = this.host.pickedBodies();
    const ids = s.autoSizesPicked && picked.length ? picked : view.shownBodies;
    const out: AutoTag[] = [];
    for (const id of ids) {
      const m = view.body(id);
      if (!m) continue;
      let b = this.boxes.get(id);
      if (!b || b.key !== m.key) {
        const lo: Vec3 = [Infinity, Infinity, Infinity];
        const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
        const p = m.positions;
        for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], p[i + k])), (hi[k] = Math.max(hi[k], p[i + k]));
        const round: { c: Vec3; r: number; hole: boolean; turn: number }[] = [];
        m.faces.forEach((f, i) => {
          if (f.round && f.round.r > 1e-6) round.push({ c: f.center, r: f.round.r, hole: f.round.hole, turn: turnOf(m, i) });
        });
        b = { key: m.key, lo, hi, round };
        this.boxes.set(id, b);
      }
      const { lo, hi } = b;
      if (!isFinite(lo[0])) continue;
      const mid = (k: number) => (lo[k] + hi[k]) / 2;
      // Along the box's bottom front edges (X, Y) and up its front right corner (Z).
      if (hi[0] - lo[0] > 1e-6) out.push({ at: [mid(0), lo[1], lo[2]], text: fmt(hi[0] - lo[0]), kind: "x" });
      if (hi[1] - lo[1] > 1e-6) out.push({ at: [hi[0], mid(1), lo[2]], text: fmt(hi[1] - lo[1]), kind: "y" });
      if (hi[2] - lo[2] > 1e-6) out.push({ at: [hi[0], lo[1], mid(2)], text: fmt(hi[2] - lo[2]), kind: "z" });
      if (s.autoSizesRound) {
        // Each hole or shaft once (a round face split in halves is one: how far round they go together), the same
        // sizes counted on the first. Round all the way: Ø; half way or so (a slot's end): R; a rounded corner
        // (a fillet, a quarter round): left out.
        const one: { c: Vec3; r: number; hole: boolean; turn: number }[] = [];
        for (const f of b.round) {
          const same = one.find((x) => Math.abs(x.r - f.r) < 1e-4 && Math.hypot(x.c[0] - f.c[0], x.c[1] - f.c[1], x.c[2] - f.c[2]) < f.r * 1.01);
          if (same) same.turn += f.turn;
          else one.push({ ...f });
        }
        const bySize = new Map<string, { at: Vec3; n: number; r: number; whole: boolean }>();
        for (const f of one) {
          if (f.turn < 2.6) continue;
          const whole = f.turn > 5.2;
          const k = `${whole ? "d" : "r"}${f.r.toFixed(4)}`;
          const g = bySize.get(k);
          if (g) g.n++;
          else bySize.set(k, { at: f.c, n: 1, r: f.r, whole });
        }
        for (const g of bySize.values()) out.push({ at: g.at, text: `${g.n > 1 ? `${g.n}× ` : ""}${g.whole ? `Ø${fmt(2 * g.r)}` : `R${fmt(g.r)}`}`, kind: "round" });
      }
    }
    return out;
  }

  /** Where each tag is on screen now (a frame drawn); one over another: the later one hidden. */
  private place(): void {
    if (!this.shown.length) return;
    const view = this.host.view;
    const r = view.canvas.getBoundingClientRect();
    const taken: DOMRect[] = [];
    for (const { t, e } of this.shown) {
      const s = view.toScreen(t.at);
      if (!s || s[0] < 0 || s[1] < 0 || s[0] > view.width || s[1] > view.height) {
        e.hidden = true;
        continue;
      }
      e.hidden = false;
      e.style.transform = `translate(${Math.round(r.left + s[0])}px, ${Math.round(r.top + s[1])}px) translate(-50%, -50%)`;
      const w = e.offsetWidth;
      const h = e.offsetHeight;
      const box = new DOMRect(r.left + s[0] - w / 2, r.top + s[1] - h / 2, w, h);
      if (taken.some((o) => box.left < o.right && box.right > o.left && box.top < o.bottom && box.bottom > o.top)) e.hidden = true;
      else taken.push(box);
    }
  }
}
