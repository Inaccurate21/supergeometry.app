// Strength: tap the faces that are held, then the faces that are pushed, say how hard - and the part shows how it
// bends (many times larger than it would) and where it is loaded most. An estimate, and it says so.

import type { Vec3 } from "../doc/types";
import type { BodyMesh } from "../kernel/protocol";
import { settings } from "../settings";
import { hitToSel, type AppContext, type Sel, type Tool } from "../tools/tool";
import type { ToolPointer } from "../view/input";
import { fmtLen } from "../units";
import { tr } from "../i18n";
import { el } from "../ui/ui";
import { explain, guideCard } from "../ui/workCard";
import { materialOf } from "../bim/materials";
import { HELD_NOW, PUSHED_NOW, STRENGTH_WORDS } from "./meanings";
import { allStuff, PRINTED, stuffGroups, type Stuff } from "./stuff";
import { refined, type FineMesh } from "./refine";
import type { StrengthInput, StrengthResult } from "./solve";
import { NEWTONS, strengthColors, strengthWords, wayOf, WAYS, type Way } from "./words";

/** The triangles of some of a body's faces. */
export function trianglesOf(b: BodyMesh, faces: readonly number[]): number[] {
  return b.faceGroups.filter((g) => faces.includes(g.face)).flatMap((g) => Array.from({ length: g.count / 3 }, (_, k) => g.start / 3 + k));
}

/** Under the colours: what they say. */
function scaleWords(): HTMLElement {
  const row = el("div", "strength-scale");
  row.append(el("span", "", "hardly loaded"), el("span", "", "all it takes"));
  return row;
}

/** What was set last time, for the next part. */
const last: { kg: number; way: Way; stuff: string; stays: boolean; solid: boolean } = { kg: 1, way: "down", stuff: "print:pla", stays: false, solid: false };

export class StrengthTool implements Tool {
  readonly id = "strength";
  private body: string | null = null;
  private held: number[] = [];
  private pushed: number[] = [];
  private step: "held" | "pushed" = "held";
  private worker: Worker | null = null;
  private timer = 0;
  private result: StrengthResult | null = null;
  private says: string[] = [];
  /** Being worked out: how far it is (0 to 1), since when, and the clock that shows it is alive. */
  private part = 0;
  private since = 0;
  private clock = 0;
  private level = "";
  private fine: FineMesh | null = null;
  private card: HTMLElement | null = null;
  /** The load put on and taken off over and over (the part bending with it). */
  private anim = 0;
  /** The mesh the faces are numbers of: made again, they are picked again. */
  private mesh: BodyMesh | null = null;

  constructor(private app: AppContext) {}

  enter(): void {
    this.app.ui.setTools([{ id: "exit", label: "Exit Strength", icon: "exit", shortcut: "Esc", run: () => this.app.setTool(null) }]);
    this.app.ui.setBottom(this.app.bottomTools());
    // Flat or round faces picked before: held.
    for (const s of this.app.selection) if (s.kind === "face" && (this.body === null || s.body === this.body)) this.take(s.body, s.face);
    this.show();
  }

  private get choices(): Stuff[] {
    return allStuff(this.app.store.doc, true);
  }

  private get stuff(): Stuff {
    const all = this.choices;
    return all.find((s) => s.id === last.stuff) ?? all[0];
  }

  exit(): void {
    this.stop();
    guideCard("strength", null);
    this.app.view.paint(null);
    this.card?.remove();
    this.card = null;
    this.app.ui.showPanel(null);
    this.app.ui.setHint(null);
    this.app.setSelection([]);
    this.app.setHover(null);
  }

  key(e: KeyboardEvent): boolean {
    if (e.key !== "Escape") return false;
    if (this.held.length || this.pushed.length) this.clear();
    else this.app.setTool(null);
    return true;
  }

  /** The model was made again: the faces are other ones. */
  refresh(): void {
    if (this.body && this.app.view.body(this.body)?.positions !== this.mesh?.positions) this.clear();
  }

  private clear(): void {
    this.body = null;
    this.mesh = null;
    this.held = [];
    this.pushed = [];
    this.step = "held";
    this.again();
  }

  private take(body: string, face: number): void {
    if (this.body !== body) {
      this.body = body;
      this.mesh = this.app.view.body(body) ?? null;
      // A body given a material: worked out in it.
      const own = materialOf(this.app.store.doc, body);
      if (own && this.choices.some((s) => s.id === own.id)) last.stuff = own.id;
      this.held = [];
      this.pushed = [];
      this.step = "held";
    }
    const list = this.step === "held" ? this.held : this.pushed;
    const other = this.step === "held" ? this.pushed : this.held;
    if (other.includes(face)) other.splice(other.indexOf(face), 1);
    if (list.includes(face)) list.splice(list.indexOf(face), 1);
    else list.push(face);
  }

  hover(p: ToolPointer | null): void {
    const h = p && this.app.view.pick(p.x, p.y, { edges: false, vertices: false, profiles: false, planes: false, axes: false, images: false });
    this.app.setHover(h && h.kind === "face" ? hitToSel(h) : null);
  }

  tap(p: ToolPointer): void {
    const h = this.app.view.pick(p.x, p.y, { edges: false, vertices: false, profiles: false, planes: false, axes: false, images: false });
    if (h?.kind !== "face") return;
    this.take(h.body, h.face);
    this.again();
  }

  private animate(on: boolean): void {
    if (this.anim) cancelAnimationFrame(this.anim);
    this.anim = 0;
    if (!on) return void this.app.view.paintBend(1);
    const t0 = performance.now();
    const step = (now: number) => {
      this.app.view.paintBend((1 - Math.cos(((now - t0) / 2400) * 2 * Math.PI)) / 2);
      this.anim = requestAnimationFrame(step);
    };
    this.anim = requestAnimationFrame(step);
  }

  private stop(): void {
    this.animate(false);
    window.clearTimeout(this.timer);
    window.clearInterval(this.clock);
    this.clock = 0;
    this.worker?.terminate();
    this.worker = null;
  }

  /** Something changed: what was worked out is let go, and worked out again once both are picked. */
  private again(): void {
    this.stop();
    this.result = null;
    this.says = [];
    this.level = "";
    this.app.view.paint(null);
    if (this.held.length && this.pushed.length) this.timer = window.setTimeout(() => this.work(), 250);
    this.show();
  }

  private work(): void {
    const b = this.mesh;
    if (!b || !this.body) return;
    // The load goes the way of the biggest face pushed.
    const face = this.pushed.map((i) => b.faces[i]).sort((x, y) => y.area - x.area)[0];
    const d = wayOf(last.way, face.normal);
    const n = last.kg * NEWTONS;
    const m = this.stuff;
    const s = settings.value;
    const fine = (this.fine = refined(b, this.app.view.sizeOf(this.body) / 45));
    const pieces = (faces: number[]) => {
      const whole = new Set(trianglesOf(b, faces));
      return Array.from(fine.of.keys()).filter((t) => whole.has(fine.of[t]));
    };
    const input: StrengthInput = {
      positions: fine.positions,
      indices: fine.indices,
      held: pieces(this.held),
      pushed: pieces(this.pushed),
      force: d.map((x) => x * n) as Vec3,
      young: m.young,
      poisson: m.nu,
      ...(last.solid || !m.printed ? {} : { shell: { wall: 0.45 * (s.printWallLoops || 3), infill: (s.printInfillPct >= 0 ? s.printInfillPct : 15) / 100 } }),
      blocks: 24000,
    };
    const faces = new Int32Array(b.indices.length / 3);
    for (const g of b.faceGroups) faces.fill(g.face, g.start / 3, (g.start + g.count) / 3);
    const thin = { positions: b.positions, indices: b.indices, faces, held: trianglesOf(b, this.held), pushed: trianglesOf(b, this.pushed) };
    this.part = 0;
    this.since = performance.now();
    this.says = ["Working it out…"];
    this.clock = window.setInterval(() => this.going(), 500);
    this.show();
    const w = (this.worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }));
    w.onmessage = (e: MessageEvent<{ part: number } | { ok: true; result: StrengthResult } | { ok: false; message: string }>) => {
      if (this.worker !== w) return;
      if ("part" in e.data) {
        this.part = Math.max(this.part, Math.min(0.99, e.data.part));
        return this.going();
      }
      this.stop();
      if (e.data.ok) this.result = e.data.result;
      else this.says = [`${e.data.message}.`];
      this.draw();
    };
    w.onerror = () => {
      if (this.worker !== w) return;
      this.stop();
      this.says = ["This could not be worked out."];
      this.show();
    };
    w.postMessage({ ...input, thin });
  }

  /** How far it is, in the card. */
  private going(): void {
    const bar = this.card?.querySelector<HTMLElement>(".strength-done > div");
    const n = this.card?.querySelector<HTMLElement>(".strength-part");
    if (bar) bar.style.width = `${Math.round(this.part * 100)}%`;
    if (n) n.textContent = `${Math.round(this.part * 100)}% · ${Math.round((performance.now() - this.since) / 1000)} s`;
  }

  /** While it is worked out: a bar, the part done and the seconds, and a way to stop it. */
  private busy(): HTMLElement[] {
    const row = el("div", "strength-busy");
    const stop = el("button", "strength-stop", "Stop") as HTMLButtonElement;
    stop.type = "button";
    stop.onclick = () => {
      this.stop();
      this.says = ["Stopped. Change anything, or tap a face, to work it out again."];
      this.show();
    };
    row.append(el("span", "", this.says[0]), el("span", "strength-part"), stop);
    const done = el("div", "strength-done");
    done.append(el("div", ""));
    return [row, done];
  }

  /** The result shown: said, and the part coloured and bent. */
  private draw(): void {
    const r = this.result;
    if (r && this.body && this.fine) {
      const said = strengthWords(r, this.stuff, last.stays, (mm) => (mm < 0.005 ? tr("less than {0}").replace("{0}", fmtLen(0.01, 2)) : fmtLen(mm, 2)));
      this.says = said.lines;
      this.level = said.level;
      // Bent as far as shows: a tenth of the part's size at most.
      const e = this.app.view.sizeOf(this.body);
      const larger = r.most.moved > 0 ? Math.min(2000, (0.08 * e) / r.most.moved) : 1;
      this.app.view.paint({ body: this.body, mesh: this.fine, values: strengthColors(r, this.stuff, last.stays), moved: r.moved, larger: Math.max(1, larger) });
    }
    this.show();
  }

  private show(): void {
    const { ui } = this.app;
    const picked: Sel[] = this.body && !this.result ? [...this.held, ...this.pushed].map((face) => ({ kind: "face" as const, body: this.body!, face })) : [];
    this.app.setSelection(picked);
    const pick = (step: "held" | "pushed") => () => ((this.step = step), this.show());
    const count = (l: number[]) => (l.length ? `${l.length} face${l.length === 1 ? "" : "s"}` : "Tap a face");
    const all = this.choices, stuff = this.stuff;
    const words = () => explain("Strength", STRENGTH_WORDS);
    ui.showPanel({
      title: "Strength",
      items: [
        { type: "slot", label: "Held", value: count(this.held), active: this.step === "held", filled: this.held.length > 0, onClick: pick("held") },
        { type: "slot", label: "Pushed", value: count(this.pushed), active: this.step === "pushed", filled: this.pushed.length > 0, onClick: pick("pushed") },
        { type: "number", label: "Load (kg)", value: last.kg, kind: "number", min: 0.001, onInput: (v) => ((last.kg = Math.max(0.001, v)), this.again()) },
        { type: "choice", label: "Way", list: true, options: WAYS, value: last.way, onChange: (id) => ((last.way = id as Way), this.again()) },
        { type: "choice", label: "Kind", list: true, options: stuffGroups(all).map((id) => ({ id, label: id })), value: stuff.group, onChange: (id) => id !== stuff.group && ((last.stuff = all.find((s) => s.group === id)!.id), this.again()) },
        { type: "choice", label: "Material", list: true, options: all.filter((s) => s.group === stuff.group).map(({ id, name }) => ({ id, label: name })), value: stuff.id, onChange: (id) => ((last.stuff = id), this.again()) },
        { type: "toggle", label: "Load stays on", value: last.stays, onChange: (v: boolean) => ((last.stays = v), this.result ? this.draw() : this.show()) },
        ...(stuff.group === PRINTED ? [{ type: "toggle" as const, label: "Solid (100% infill)", value: last.solid, onChange: (v: boolean) => ((last.solid = v), this.again()) }] : []),
        ...(this.result ? [{ type: "toggle" as const, label: "Animate the load", value: this.anim !== 0, onChange: (v: boolean) => (this.animate(v), this.show()) }] : []),
        { type: "button", label: "What the words mean", icon: "hint", onClick: words },
      ],
      onOk: () => this.app.setTool(null),
    } as Parameters<typeof ui.showPanel>[0]);
    // Nothing to work out yet: what to tap, and what that means.
    const now = this.says.length || (this.held.length && this.pushed.length) ? null : this.step === "held" ? { name: "Held", text: this.held.length ? "More faces that are held, or Pushed and then the face the load is on." : HELD_NOW, more: words } : { name: "Pushed", text: this.held.length ? PUSHED_NOW : "Tap the face the load is on. Then Held, and the faces that can not move.", more: words };
    guideCard("strength", now);
    // What came of it, in a card over the line: it stays while the part is looked at.
    if (!this.says.length) ((this.card?.remove()), (this.card = null));
    else {
      if (!this.card) document.body.append((this.card = el("div", "strength-card")));
      if (this.clock) (this.card.replaceChildren(...this.busy()), this.going());
      else this.card.replaceChildren(...(this.result ? [el("div", "strength-bar"), scaleWords()] : []), ...this.says.map((s, i) => el("div", i === this.says.length - 1 && this.result ? "strength-note" : i === 1 ? `strength-${this.level}` : "", s)));
    }
    ui.setHint(
      this.says.length
        ? null
        : !this.held.length
          ? "Tap the faces that are held: the wall side, the screwed side. Then Pushed."
          : !this.pushed.length
            ? this.step === "held"
              ? "More held faces, or tap Pushed and then the face the load is on."
              : "Tap the face the load is on."
            : "",
    );
  }
}
