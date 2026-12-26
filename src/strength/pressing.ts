// "A body that presses" in Strength and in Stress Analysis: which body, where on the part, and how hard (its weight, a
// force, a drop, a hit) - the settings in the tool's window, the push worked out from them (press.ts), and the pressing
// body drawn see-through where it meets the part, going with it as it bends.

import { bodyMass, materialOf } from "../bim/materials";
import type { FeaLoad } from "../analysis/fea";
import type { Vec3 } from "../doc/types";
import { tr } from "../i18n";
import type { AppContext } from "../tools/tool";
import type { PanelItem } from "../ui/ui";
import { blowOf, contactOf, GRAVITY, middleOf, ownStiffness, speedOf, type Contact } from "./press";
import { stuffFrom } from "./stuff";
import { wayOf, WAYS, type Way } from "./words";

export type How = "weight" | "force" | "drop" | "hit";
export type PressStep = "presser" | "spot";

const HOWS: { id: How; label: string }[] = [
  { id: "weight", label: "Its weight" },
  { id: "force", label: "A force" },
  { id: "drop", label: "A drop" },
  { id: "hit", label: "A hit" },
];
type Planet = keyof typeof GRAVITY | "own";
const PLANETS: { id: Planet; label: string }[] = [
  { id: "earth", label: "Earth (9.81)" },
  { id: "moon", label: "Moon (1.62)" },
  { id: "mars", label: "Mars (3.71)" },
  { id: "own", label: "Own" },
];
/** A body given no material: weighed as a printed one (g/cm³). */
const PLAIN = 1.24;
/** Ways that need no face to go by. */
const STRAIGHT = WAYS.filter((w) => w.id !== "in" && w.id !== "out");

/** What was set last time, for both tools. */
const last: { on: boolean; how: How; planet: Planet; g: number; force: number; speed: number; way: Way } = { on: false, how: "weight", planet: "earth", g: 9.81, force: 100, speed: 1, way: "down" };

const short = (x: number) => String(+x.toPrecision(3));

export interface Push {
  loads: FeaLoad[];
  /** The force the loads add up to (N); a blow's is only to find how stiff the part is. */
  force: number;
}

/** What it came to once the part's give is known: every number of the answer times `times`. */
export interface Pressed {
  times: number;
  force: number;
  lines: string[];
}

interface Plan {
  way: Vec3;
  /** From where it is modelled to where it meets the part (null: it does not). */
  to: Vec3 | null;
  contact: Contact | null;
}

export class Presser {
  body: string | null = null;
  private spot: Vec3 | null = null;
  private kg: number | null = null;
  private height: number | null = null;
  private plan: Plan | null = null;
  private planFor: unknown[] = [];
  /** How far the part gives where it is pressed, as worked out (mm). */
  private gives = 0;

  constructor(
    private app: AppContext,
    /** A setting changed: what was worked out is let go. */
    private changed: () => void,
  ) {}

  get on(): boolean {
    return last.on;
  }

  /** A drop or a hit: over at once, not a load that stays. */
  get blow(): boolean {
    return last.on && (last.how === "drop" || last.how === "hit");
  }

  /** What is still missing before anything can be worked out. */
  missing(target: string | null): string | null {
    if (!this.body) return "Tap the body that presses.";
    if (!target) return null;
    if (!this.planned(target)?.contact) return this.spot ? "It does not reach the part there: tap another place." : "Going that way it does not meet the part: put it over the part, turn the way, or tap Where and the place it should press on.";
    return null;
  }

  /** With only two bodies in sight the other one is meant. */
  suggest(target: string | null): void {
    if (this.body && (this.body === target || !this.app.view.body(this.body))) this.drop();
    if (!last.on || this.body || !target) return;
    const others = this.app.view.bodyList.filter((b) => b.id !== target);
    if (others.length === 1) this.pick(others[0].id);
  }

  pick(body: string): void {
    this.body = body;
    this.kg = null;
    this.height = null;
    this.spot = null;
  }

  drop(): void {
    this.body = null;
    this.spot = null;
    this.kg = null;
    this.height = null;
    this.plan = null;
  }

  at(p: Vec3): void {
    this.spot = p;
  }

  private get gravity(): number {
    return last.planet === "own" ? last.g : GRAVITY[last.planet];
  }

  private get weighs(): number {
    if (this.kg !== null) return this.kg;
    const m = this.body && this.app.view.body(this.body);
    if (!m) return 0;
    const v = middleOf(m).volume;
    return +(bodyMass(this.app.store.doc, this.body!, v) ?? v * PLAIN * 1e-6).toPrecision(4);
  }

  private get way(): Vec3 {
    return last.how === "weight" || last.how === "drop" ? [0, 0, -1] : wayOf(last.way, [0, 0, 1]);
  }

  /** How far it falls: from the height it stands at in the project, unless typed. */
  private get falls(): number {
    if (this.height !== null) return this.height;
    const p = this.plan;
    const gap = p?.to ? p.to[0] * p.way[0] + p.to[1] * p.way[1] + p.to[2] * p.way[2] : 0;
    return gap > 0.5 ? +gap.toPrecision(4) : 100;
  }

  private planned(target: string): Plan | null {
    const t = this.app.view.body(target), b = this.body && this.app.view.body(this.body);
    if (!t || !b) return (this.plan = null);
    const key = [t.positions, b.positions, this.spot, ...this.way];
    if (this.plan && key.every((k, i) => k === this.planFor[i])) return this.plan;
    this.planFor = key;
    const d = this.way;
    let from: Vec3 = [0, 0, 0];
    if (this.spot) {
      // Over the place tapped, its own middle on it, from outside the part.
      const mid = middleOf(b).at;
      const along = (p: ArrayLike<number>, i: number) => p[i] * d[0] + p[i + 1] * d[1] + p[i + 2] * d[2];
      let front = -Infinity, near = Infinity;
      for (let i = 0; i < b.positions.length; i += 3) front = Math.max(front, along(b.positions, i));
      for (let i = 0; i < t.positions.length; i += 3) near = Math.min(near, along(t.positions, i));
      const side = this.spot.map((x, a) => x - mid[a]);
      const off = side[0] * d[0] + side[1] * d[1] + side[2] * d[2];
      from = side.map((x, a) => x + (near - front - off) * d[a]) as Vec3;
    }
    const contact = contactOf(t, b, d, from);
    return (this.plan = { way: d, contact, to: contact && (from.map((x, a) => x + contact.gap * d[a]) as Vec3) });
  }

  /** Either body is another than was worked with. */
  moved(target: string | null): boolean {
    const was = this.plan && this.planFor;
    if (this.body && !this.app.view.body(this.body)) return (this.drop(), true);
    return !!was && !!target && (was[0] !== this.app.view.body(target)?.positions || was[1] !== this.app.view.body(this.body!)?.positions);
  }

  /** The push on the part, to be worked out with. */
  push(target: string): Push | null {
    const p = this.planned(target);
    if (!p?.contact) return null;
    const force = Math.max(1e-6, last.how === "force" ? last.force : this.weighs * (last.how === "weight" ? this.gravity : GRAVITY.earth));
    return { force, loads: p.contact.patches.map((q) => ({ tris: Float64Array.from(q.tris), force: p.way.map((x) => x * force * q.share) as Vec3, at: q.at })) };
  }

  /** What it comes to: a blow is as hard as the part (and the body itself) lets it be. */
  pressed(push: Push, work: number): Pressed {
    let { force } = push;
    const lines: string[] = [];
    const g = this.gravity, kg = this.weighs;
    if (this.blow && work > 0) {
      const m = this.app.view.body(this.body!)!;
      const of = materialOf(this.app.store.doc, this.body!);
      const own = of && stuffFrom(of);
      const down = last.how === "drop" ? g : GRAVITY.earth * -this.way[2];
      const b = blowOf({ mass: kg, speed: last.how === "drop" ? speedOf(this.falls, g) : last.speed, pull: down, stiff: (push.force * push.force) / work, own: own ? ownStiffness(m, this.way, own.young) : undefined });
      force = b.force;
      lines.push(`At its hardest the blow presses with ${short(force)} N, as ${short(force / GRAVITY.earth)} kg would, and is over in about ${short(b.time * 1000)} ms.`);
      lines.push("Reckoned as the hardest it can be: nothing lost in the bounce, the noise or a dent.");
    } else lines.push(`It presses with ${short(force)} N.`);
    const c = this.plan?.contact;
    if (c?.tips) lines.push("It would tip over there: its middle is not over what it touches. Taken as if something kept it upright.");
    else if (c && c.slope > 20) lines.push("It presses on a slope: it could slide off. Taken as if it stayed.");
    this.gives = push.force > 0 ? (work / push.force) * (force / push.force) : 0;
    return { times: force / push.force, force, lines };
  }

  forget(): void {
    this.gives = 0;
  }

  /** The pressing body drawn where it meets the part, `larger` × `share` of the bend further, or `off` it (mm, a blow on its way). */
  show(target: string | null, larger = 0, share = 1, off = 0): void {
    const p = last.on && target && this.body ? this.planned(target) : null;
    this.app.view.setFaint(p ? this.body : null);
    if (!p?.to) return this.app.view.setPoses(null);
    const k = this.gives * larger * share - off;
    const [x, y, z] = p.to.map((v, a) => v + p.way[a] * k);
    this.app.view.setPoses(new Map([[this.body!, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]]]));
  }

  hide(): void {
    this.app.view.setFaint(null);
    this.app.view.setPoses(null);
  }

  /**
   * One round of the animation (`t` 0…1): how much of the load is on, and how far off the pressing body is. A load goes
   * on and off; a blow comes, presses, and bounces back.
   */
  moment(t: number, target: string): { share: number; off: number } {
    if (!this.blow) return { share: (1 - Math.cos(t * 2 * Math.PI)) / 2, off: 0 };
    const far = this.app.view.sizeOf(target) * 0.3;
    const [a, b] = [0.36, 0.64];
    if (t < a) return { share: 0, off: far * (last.how === "drop" ? 1 - (t / a) ** 2 : 1 - t / a) };
    if (t > b) return { share: 0, off: far * (last.how === "drop" ? 1 - ((1 - t) / a) ** 2 : 1 - (1 - t) / a) };
    return { share: Math.sin(((t - a) / (b - a)) * Math.PI), off: 0 };
  }

  /** First in the window: what the load comes from. */
  source(): PanelItem {
    return { type: "choice", label: "Load from", list: true, lead: true, options: [{ id: "faces", label: "Faces you tap" }, { id: "body", label: "A body that presses" }], value: last.on ? "body" : "faces", onChange: (id) => ((last.on = id === "body"), this.changed()) };
  }

  /** Its slots and settings, for the tool's window. */
  items(step: string, pick: (s: PressStep) => void): PanelItem[] {
    const name = this.body ? (this.app.store.doc.names[this.body] ?? this.app.view.bodyList.find((b) => b.id === this.body)?.name ?? "1 body") : "Tap a body";
    const set = <T>(fn: (v: T) => void) => (v: T) => (fn(v), this.changed());
    const g: PanelItem[] = [
      { type: "choice", label: "Gravity", list: true, options: PLANETS, value: last.planet, onChange: set((id) => (last.planet = id as Planet)) },
      ...(last.planet === "own" ? [{ type: "number" as const, label: "Gravity (m/s²)", value: last.g, kind: "number" as const, min: 0.001, onInput: set<number>((v) => (last.g = Math.max(0.001, v))) }] : []),
    ];
    const weighs: PanelItem = { type: "number", label: "Weighs (kg)", value: this.weighs, kind: "number", min: 0, onInput: set<number>((v) => (this.kg = Math.max(1e-6, v))) };
    const way: PanelItem = { type: "choice", label: "Way", list: true, options: STRAIGHT, value: last.way, onChange: set((id) => (last.way = id as Way)) };
    const hard: Record<How, () => PanelItem[]> = {
      weight: () => [weighs, ...g],
      force: () => [{ type: "number", label: "Force (N)", value: last.force, kind: "number", min: 0, onInput: set<number>((v) => (last.force = Math.max(1e-3, v))) }, way],
      drop: () => [{ type: "number", label: "Falls (mm)", value: this.falls, kind: "number", min: 0, onInput: set<number>((v) => (this.height = Math.max(0, v))) }, weighs, ...g],
      hit: () => [{ type: "number", label: "Speed (m/s)", value: last.speed, kind: "number", min: 0, onInput: set<number>((v) => (last.speed = Math.max(0, v))) }, weighs, way],
    };
    return [
      { type: "slot", label: "Pressing body", value: name, active: step === "presser", filled: !!this.body, onClick: () => pick("presser") },
      { type: "slot", label: "Where", value: this.spot ? "The place tapped" : "As it stands", active: step === "spot", filled: true, onClick: () => ((step === "spot" && this.spot ? ((this.spot = null), this.changed()) : pick("spot"))) },
      { type: "choice", label: "How hard", list: true, options: HOWS, value: last.how, onChange: set((id) => (last.how = id as How)) },
      ...hard[last.how](),
    ];
  }

  /** What to tap now. */
  static readonly now: Record<PressStep, { name: string; text: string }> = {
    presser: { name: "Pressing body", text: "Tap the body that presses. It goes down (or the way you set) from where it stands until it touches the part. How hard: its weight, a force, a drop or a hit." },
    spot: { name: "Where", text: "Tap the place on the part it should press on. Tap Where again to let it press from where it stands." },
  };

  static toast(app: AppContext, why: "same" | "part"): void {
    app.ui.toast(tr(why === "same" ? "That is the part itself: tap another body, the one that presses" : "Tap a face of the part, not of the body that presses"));
  }
}
