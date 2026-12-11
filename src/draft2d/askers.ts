/**
 * How 2D design's commands ask: a point, a number or objects, insisting until one comes (Esc calls the command off),
 * and how they change the drawing. Shared by every command file.
 */
import type { Ask, Ctx } from "./commands";
import type { Draft2D, Ent2D, V2 } from "./types";

const R2D = 180 / Math.PI;
const fmt = (v: number) => (Math.round(v * 10000) / 10000).toString();

/** A command was called off (Esc). */
export class Cancel extends Error {
  constructor() {
    super("cancelled");
  }
}

export const isPoint = (v: unknown): v is V2 => Array.isArray(v) && v.length === 2 && typeof v[0] === "number";
/** A copy of the drawing's objects with some replaced, some removed, some added. */
export function change(c: Ctx, remove: string[], addE: Ent2D[], replace: Ent2D[] = []) {
  c.commit((d) => {
    const gone = new Set(remove);
    const rep = new Map(replace.map((e) => [e.id, e]));
    d.ents = d.ents.filter((e) => !gone.has(e.id)).map((e) => rep.get(e.id) ?? e);
    d.ents.push(...addE);
  });
}

/** May an object be changed (its layer not locked)? */
export const editable = (d: Draft2D) => (e: Ent2D) => !d.layers.find((l) => l.name === e.layer)?.locked;

/** The objects to work on: those picked before, or picked now. */
export async function objects(c: Ctx, prompt = "Select objects"): Promise<Ent2D[]> {
  const pre = c.preselected().filter(editable(c.d()));
  if (pre.length) return pre;
  const got = await c.ask.select(prompt, { filter: editable(c.d()) });
  return got;
}

/** A point, insisting (keywords and Enter are an error here unless allowed). */
export async function point(c: Ctx, prompt: string, o: Parameters<Ask["point"]>[1] = {}): Promise<V2> {
  for (;;) {
    const p = await c.ask.point(prompt, o);
    if (isPoint(p)) return p;
    if (p === null) throw new Cancel();
    c.say("Pick or type a point (x,y  @dx,dy  @distance<angle)");
  }
}
export async function number(c: Ctx, prompt: string, def?: number, base?: V2, angle = false): Promise<number> {
  for (;;) {
    const v = await c.ask.num(def !== undefined ? `${prompt} <${fmt(angle ? def * R2D : def)}>` : prompt, { def, base, angle });
    if (typeof v === "number") return v;
    if (v === null && def !== undefined) return def;
    if (v === null) throw new Cancel();
    c.say("Type a number");
  }
}

