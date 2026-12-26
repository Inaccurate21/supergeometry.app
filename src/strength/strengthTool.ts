// Strength: tap the faces that are held, then the faces that are pushed, say how hard - and the part shows how it
// bends (many times larger than it would) and where it is loaded most. An estimate, and it says so.

import type { Vec3 } from "../doc/types";
import type { BodyMesh } from "../kernel/protocol";
import { settings } from "../settings";
import { hitToSel, type AppContext, type Sel, type Tool } from "../tools/tool";
import type { ToolPointer } from "../view/input";
import { fmtLen } from "../units";
import { tr } from "../i18n";
import { el, type PanelItem } from "../ui/ui";
import { explain, guideCard } from "../ui/workCard";
import { materialOf } from "../bim/materials";
import { Presser, type Push } from "./pressing";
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

/** A result with every load `k` times as large (it is linear). */
function timesResult(r: StrengthResult, k: number): StrengthResult {
  if (k === 1) return r;
  const by = (a: Float32Array) => a.map((x) => x * k);
  return { ...r, moved: by(r.moved), stress: by(r.stress), layers: by(r.layers), work: r.work * k * k, most: { ...r.most, moved: r.most.moved * k, stress: r.most.stress * k, layers: r.most.layers * k } };
}

export class StrengthTool implements Tool {
  readonly id = "strength";
  private body: string | null = null;
  private held: number[] = [];
  private pushed: number[] = [];
  private step: "held" | "pushed" | "presser" | "spot" = "held";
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
  /** Something is about to be tapped on the part: the card says its first line only, out of the way (a phone). */
  private brief = false;
  /** The load put on and taken off over and over (the part bending with it). */
  private anim = 0;
  /** The mesh the faces are numbers of: made again, they are picked again. */
  private mesh: BodyMesh | null = null;
  /** The body that presses, when the load is from one. */
  private presser: Presser;
  private push: Push | null = null;
  private pressed: string[] = [];
  /** How many times larger the bend is drawn. */
  private larger = 1;

  constructor(private app: AppContext) {
    this.presser = new Presser(app, () => this.again());
  }

  /** All that is needed is picked. */
  private get ready(): boolean {
    return this.held.length > 0 && (this.presser.on ? !this.presser.missing(this.body) : this.pushed.length > 0);
  }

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
    this.presser.hide();
    this.card?.remove();
    this.card = null;
    this.app.ui.showPanel(null);
    this.app.ui.setHint(null);
    this.app.setSelection([]);
    this.app.setHover(null);
  }

  key(e: KeyboardEvent): boolean {
    if (e.key !== "Escape") return false;
    if (this.held.length || this.pushed.length || this.presser.body) this.clear();
    else this.app.setTool(null);
    return true;
  }

  /** The model was made again: the faces are other ones. */
  refresh(): void {
    if (this.body && this.app.view.body(this.body)?.positions !== this.mesh?.positions) this.clear();
    // (The other one made again, or gone.)
    else if (this.presser.on && this.presser.body && this.presser.moved(this.body)) this.again();
  }

  /** (A blow is over at once.) */
  private get stays(): boolean {
    return last.stays && !this.presser.blow;
  }

  private clear(): void {
    this.body = null;
    this.mesh = null;
    this.held = [];
    this.pushed = [];
    this.presser.drop();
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

  /** The pressing body, drawn see-through, is tapped through: a place under it can be picked. */
  private get through(): string | undefined {
    return this.presser.on && this.body && this.step !== "presser" ? (this.presser.body ?? undefined) : undefined;
  }

  hover(p: ToolPointer | null): void {
    const h = p && this.app.view.pick(p.x, p.y, { edges: false, vertices: false, profiles: false, planes: false, axes: false, images: false, through: this.through });
    this.app.setHover(h && h.kind === "face" ? hitToSel(h) : null);
  }

  tap(p: ToolPointer): void {
    const h = this.app.view.pick(p.x, p.y, { edges: false, vertices: false, profiles: false, planes: false, axes: false, images: false, through: this.through });
    if (h?.kind !== "face") return;
    if (this.presser.on) {
      const at = this.step;
      if (at === "presser" || (at === "held" && this.held.length && h.body !== this.body && !this.presser.body)) {
        if (h.body === this.body) return Presser.toast(this.app, "same");
        this.presser.pick(h.body);
        this.step = this.held.length ? "spot" : "held";
        return this.again();
      }
      if (at === "spot") {
        if (h.body !== this.body) return Presser.toast(this.app, "part");
        this.presser.at(h.point);
        return this.again();
      }
      if (h.body === this.presser.body) return Presser.toast(this.app, "part");
    }
    this.take(h.body, h.face);
    this.again();
  }

  private animate(on: boolean): void {
    if (this.anim) cancelAnimationFrame(this.anim);
    this.anim = 0;
    if (!on) {
      this.app.view.paintBend(1);
      return this.presser.on && this.result ? this.presser.show(this.body, this.larger) : undefined;
    }
    const t0 = performance.now();
    const target = this.body;
    const step = (now: number) => {
      const t = ((now - t0) / 2400) % 1;
      if (this.presser.on && target) {
        const m = this.presser.moment(t, target);
        this.app.view.paintBend(m.share);
        this.presser.show(target, this.larger, m.share, m.off);
      } else this.app.view.paintBend((1 - Math.cos(t * 2 * Math.PI)) / 2);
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
    this.presser.forget();
    this.presser.suggest(this.body);
    if (this.presser.on ? this.step === "pushed" : this.step === "presser" || this.step === "spot") this.step = this.held.length ? (this.presser.on ? "presser" : "pushed") : "held";
    if (this.ready) this.timer = window.setTimeout(() => this.work(), 250);
    this.show();
  }

  private work(): void {
    const b = this.mesh;
    if (!b || !this.body) return;
    const push = (this.push = this.presser.on ? this.presser.push(this.body) : null);
    if (this.presser.on && !push) return;
    // The load goes the way of the biggest face pushed.
    const face = this.pushed.map((i) => b.faces[i]).sort((x, y) => y.area - x.area)[0];
    const d = push ? [0, 0, 0] : wayOf(last.way, face.normal);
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
      pushed: push ? [] : pieces(this.pushed),
      force: d.map((x) => x * n) as Vec3,
      ...(push ? { loads: push.loads } : {}),
      young: m.young,
      poisson: m.nu,
      ...(last.solid || !m.printed ? {} : { shell: { wall: 0.45 * (s.printWallLoops || 3), infill: (s.printInfillPct >= 0 ? s.printInfillPct : 15) / 100 } }),
      blocks: 24000,
    };
    const faces = new Int32Array(b.indices.length / 3);
    for (const g of b.faceGroups) faces.fill(g.face, g.start / 3, (g.start + g.count) / 3);
    const thin = { positions: b.positions, indices: b.indices, faces, held: trianglesOf(b, this.held), pushed: push ? [] : trianglesOf(b, this.pushed) };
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
      if (e.data.ok) {
        this.result = e.data.result;
        this.pressed = [];
        if (push) {
          const p = this.presser.pressed(push, this.result.work);
          this.result = timesResult(this.result, p.times);
          this.pressed = p.lines;
        }
      }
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
    this.brief = false;
    const r = this.result;
    if (r && this.body && this.fine) {
      const stays = this.stays;
      const said = strengthWords(r, this.stuff, stays, (mm) => (mm < 0.005 ? tr("less than {0}").replace("{0}", fmtLen(0.01, 2)) : fmtLen(mm, 2)), this.presser.blow);
      this.says = this.push ? [...said.lines.slice(0, 2), ...this.pressed, ...said.lines.slice(2)] : said.lines;
      this.level = said.level;
      // Bent as far as shows: a tenth of the part's size at most.
      const e = this.app.view.sizeOf(this.body);
      const larger = r.most.moved > 0 ? Math.min(2000, (0.08 * e) / r.most.moved) : 1;
      this.app.view.paint({ body: this.body, mesh: this.fine, values: strengthColors(r, this.stuff, stays), moved: r.moved, larger: (this.larger = Math.max(1, larger)) });
    }
    this.show();
  }

  private show(): void {
    const { ui } = this.app;
    const picked: Sel[] = this.body && !this.result ? [...this.held, ...this.pushed].map((face) => ({ kind: "face" as const, body: this.body!, face })) : [];
    this.app.setSelection(picked);
    // (After it: picking puts the bodies back where they were modelled.)
    const on = this.presser.on;
    if (!on) this.presser.hide();
    else if (!this.anim) this.presser.show(this.body, this.result ? this.larger : 0);
    const missing = on ? this.presser.missing(this.body) : null;
    const pick = (step: "held" | "pushed" | "presser" | "spot") => () => ((this.step = step), (this.brief = on), this.show());
    const count = (l: number[]) => (l.length ? `${l.length} face${l.length === 1 ? "" : "s"}` : "Tap a face");
    const all = this.choices, stuff = this.stuff;
    const words = () => explain("Strength", STRENGTH_WORDS);
    ui.showPanel({
      title: "Strength",
      items: [
        { type: "slot", label: "Held", value: count(this.held), active: this.step === "held", filled: this.held.length > 0, onClick: pick("held") },
        this.presser.source(),
        ...(on ? this.presser.items(this.step, (s) => pick(s)()) : []),
        ...(on ? [] : [
        { type: "slot", label: "Pushed", value: count(this.pushed), active: this.step === "pushed", filled: this.pushed.length > 0, onClick: pick("pushed") },
        { type: "number", label: "Load (kg)", value: last.kg, kind: "number", min: 0.001, onInput: (v: number) => ((last.kg = Math.max(0.001, v)), this.again()) },
        { type: "choice", label: "Way", list: true, options: WAYS, value: last.way, onChange: (id: string) => ((last.way = id as Way), this.again()) }] as PanelItem[]),
        { type: "choice", label: "Kind", list: true, options: stuffGroups(all).map((id) => ({ id, label: id })), value: stuff.group, onChange: (id) => id !== stuff.group && ((last.stuff = all.find((s) => s.group === id)!.id), this.again()) },
        { type: "choice", label: "Material", list: true, options: all.filter((s) => s.group === stuff.group).map(({ id, name }) => ({ id, label: name })), value: stuff.id, onChange: (id) => ((last.stuff = id), this.again()) },
        ...(this.presser.blow ? [] : [{ type: "toggle" as const, label: "Load stays on", value: last.stays, onChange: (v: boolean) => ((last.stays = v), this.result ? this.draw() : this.show()) }]),
        ...(stuff.group === PRINTED ? [{ type: "toggle" as const, label: "Solid (100% infill)", value: last.solid, onChange: (v: boolean) => ((last.solid = v), this.again()) }] : []),
        ...(this.result ? [{ type: "toggle" as const, label: "Animate the load", value: this.anim !== 0, onChange: (v: boolean) => (this.animate(v), this.show()) }] : []),
        { type: "button", label: "What the words mean", icon: "hint", onClick: words },
      ],
      onOk: () => this.app.setTool(null),
    } as Parameters<typeof ui.showPanel>[0]);
    // Nothing to work out yet: what to tap, and what that means.
    const press = on && this.step !== "held" && (this.step === "presser" || this.step === "spot") ? Presser.now[this.step] : null;
    const now = this.says.length || this.ready ? null : press ? { name: press.name, text: this.presser.body && missing ? missing : press.text, more: words } : on ? { name: "Held", text: this.held.length ? (missing ?? "") : HELD_NOW, more: words } : this.step === "held" ? { name: "Held", text: this.held.length ? "More faces that are held, or Pushed and then the face the load is on." : HELD_NOW, more: words } : { name: "Pushed", text: this.held.length ? PUSHED_NOW : "Tap the face the load is on. Then Held, and the faces that can not move.", more: words };
    guideCard("strength", now);
    // What came of it, in a card over the line: it stays while the part is looked at.
    if (!this.says.length) ((this.card?.remove()), (this.card = null));
    else {
      if (!this.card) document.body.append((this.card = el("div", "strength-card")));
      if (this.clock) (this.card.replaceChildren(...this.busy()), this.going());
      else this.card.replaceChildren(...(this.result ? [el("div", "strength-bar"), scaleWords()] : []), ...(this.brief ? this.says.slice(0, 1) : this.says).map((s, i) => el("div", i > 0 && i === this.says.length - 1 && this.result ? "strength-note" : i === 1 ? `strength-${this.level}` : "", s)));
    }
    ui.setHint(
      this.says.length
        ? null
        : !this.held.length
          ? on ? "Tap the faces of the part that are held. Then Pressing body." : "Tap the faces that are held: the wall side, the screwed side. Then Pushed."
          : on ? (missing ?? "") : !this.pushed.length
            ? this.step === "held"
              ? "More held faces, or tap Pushed and then the face the load is on."
              : "Tap the face the load is on."
            : "",
    );
  }
}
