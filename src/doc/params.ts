// Parametric document: evaluate expressions (variables) into feature values and
// re-solve sketch constraints, so the document's numbers are always consistent.

import { transformEntity } from "../sketch/edit";
import { dot, toPlane, toWorld } from "../geom";
import { applyRepeats } from "../sketch/repeat";
import { refill } from "../sketch/fill";
import { collapsedByBend, collapsedCopies, sizeFromHeldCorner, solveFine } from "../sketch/constraints";
import { evaluate, setUnits, setVariables } from "../units";
import { genOf } from "./types";
import type { Feature, ProjectDoc, SketchEntity } from "./types";

/** Kind of value stored at a path (for units: lengths are mm, angles degrees). */
export function kindOfPath(path: string): "length" | "angle" | "number" {
  // The value's own name (a number at the end is a place in a list: a point's X / Y / Z).
  const keys = path.split(".");
  const last = [...keys].reverse().find((k) => !/^\d+$/.test(k)) ?? "";
  // A turn's pivot point is a length (only its angle is an angle): a pivot
  // driven by a variable ("p1") was refused as "can't be evaluated".
  if (/angle|rot|draft|twist/i.test(last) && !/origin|translate|center/i.test(last)) return "angle";
  // (A scale is a multiple: Scale Edge's, a sweep's size at its end.)
  if (/count|factor|sides|opacity|taper|starts|scale/i.test(last)) return "number";
  // A boss's ribs are how many (its ribThickness and ribReach are lengths): "n" = 4 in an inch project was 101.6 ribs.
  if (last === "ribs") return "number";
  return "length";
}

export function getPath(obj: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((o, k) => (o == null ? undefined : (o as Record<string, unknown>)[k]), obj);
}

export function setPath(obj: unknown, path: string, value: unknown): void {
  const keys = path.split(".");
  let o = obj as Record<string, unknown>;
  for (const k of keys.slice(0, -1)) {
    if (o[k] == null) return;
    o = o[k] as Record<string, unknown>;
  }
  o[keys[keys.length - 1]] = value;
}

/** Recompute every expression-driven value and re-solve constrained sketches (in place). */
export function resolveDoc(doc: ProjectDoc): string[] {
  const problems: string[] = [];
  // (Its own unit, before anything is read: the app set it after this ran, so a project whose unit had just changed
  // was worked out once more in the old one.)
  if (doc.units) setUnits(doc.units);
  setVariables(doc.variables ?? []);
  for (const f of doc.features as Feature[]) {
    for (const [path, expr] of Object.entries(f.exprs ?? {})) {
      const v = evaluate(expr, kindOfPath(path));
      if (v === null) problems.push(`${f.name}: "${expr}" can't be evaluated`);
      // (A count is a whole number, as when typed: a pattern of "n" = 6.4 holes made seven, spaced as if for 6.4.)
      else setPath(f, path, /^(count|starts|ribs|sides)$/.test(path.split(".").pop() ?? "") ? Math.round(v) : v);
    }
    // Curves projected from an earlier sketch: put where that sketch's curves are now (it was changed in History,
    // or by a variable - a step before this one, already worked out above).
    if (f.type === "sketch" && f.refs?.length) {
      const next = refreshRefs(f, doc.features as Feature[]);
      if (next && !sameNumbers(f.entities, next, 1e-9)) f.entities = next;
    }
    // A sketch's patterns that follow a count: the count worked out, their copies made again if it is another number.
    if (f.type === "sketch" && f.repeats?.length) {
      for (const r of f.repeats) {
        const v = evaluate(r.countExpr, "number");
        if (v === null) problems.push(`${f.name}: "${r.countExpr}" can't be evaluated`);
        else if (!(v >= 1)) problems.push(`${f.name}: a pattern's count is ${Math.round(v)} ("${r.countExpr}") - it has to be at least 1`);
        else r.count = Math.round(v);
      }
      const again = applyRepeats(f.entities, f.constraints ?? [], f.repeats);
      if (again) ((f.entities = again.entities), (f.constraints = again.constraints));
    }
    if (f.type === "sketch" && f.constraints?.length) {
      let from = f.entities;
      for (const c of f.constraints) {
        // A point held where X / Y were typed with a variable.
        if (c.type === "fix" && c.at && c.atExpr)
          c.at = c.at.map((x, i) => {
            const e = c.atExpr![i];
            if (!e) return x;
            const v = evaluate(e, "length");
            if (v === null) problems.push(`${f.name}: "${e}" can't be evaluated`);
            return v ?? x;
          }) as typeof c.at;
        if (!c.expr) continue;
        // (An ellipse's turn is an angle too: read as a length, 30 was 762 degrees in an inch project.)
        const v = evaluate(c.expr, c.prop === "angle" || c.prop === "turn" ? "angle" : "length");
        if (v === null) problems.push(`${f.name}: "${c.expr}" can't be evaluated`);
        else {
          // A rectangle's width or height changed by a variable, a corner of it held (drawn from the origin): it grows
          // away from that corner and keeps its turn. (Left to the solver it turned to keep the corner.)
          if (c.type === "dim" && c.value !== v && c.prop && c.curves?.length === 1) from = sizeFromHeldCorner(from, f.constraints, c.curves[0], c.prop, v);
          c.value = v;
        }
      }
      // (Curves that are another sketch's stay where that sketch has them: the rest is solved round them.)
      const held = new Set((f.refs ?? []).map((x) => x.id));
      // (Kept as saved when its constraints are met as earlier versions measured them: opening a project or building it
      // again does not change it. Edited in the sketch tool, it is solved exactly there.)
      // An offset copy follows its shape, never the other way: the shape is solved first without its copies, then the
      // copies with the shapes held. (Solved at once, a size the copy did not pull on moved too: an ellipse's ry made
      // 15 by a variable turned its rx of 30 into 30.9, as the least change shared out over the copy's many points.)
      const offsets = genOf(f) >= 6 ? f.constraints.filter((c) => c.type === "follow" && c.how?.offset !== undefined && !c.how.mirror) : [];
      const first = offsets.length ? solveFine(from, f.constraints.filter((c) => !offsets.includes(c)), held.size ? { fixed: held, kept: true } : { kept: true }) : null;
      const shapes = new Set([...held, ...offsets.map((c) => c.curves![0])]);
      const second = first?.ok ? solveFine(first.entities, f.constraints, { fixed: shapes, kept: true }) : null;
      const r = second?.ok ? second : solveFine(from, f.constraints, held.size ? { fixed: held, kept: true } : { kept: true });
      // Can't all be met: the sketch stays as it was rather than being bent out of shape.
      // Met already (only rounding noise in the 14th digit): kept exactly as it
      // was - the noise changed the step, and every change anywhere (a colour,
      // a name, an eye in Items) rebuilt everything after the sketch: 20 s a
      // time on a desk fan.
      // (Not met because an offset copy would come to nothing - the shape exactly as small as the copy's distance: said
      // as that, not as constraints that clash.)
      const copyGone = () => {
        const r2 = solveFine(from, f.constraints!.filter((c) => !(c.type === "follow" && c.how?.offset !== undefined && !c.how.mirror)), held.size ? { fixed: held, kept: true } : { kept: true });
        return r2.ok && collapsedCopies(r2.entities, f.constraints!).length > 0;
      };
      if (!r.ok) problems.push(`${f.name}: ${copyGone() ? "an offset copy would come to nothing, the shape as small as the copy's distance from it, so the sketch stays as it was - make the shape bigger or delete the copy" : "constraints can't all be met"}`);
      else if (!sameNumbers(f.entities, r.entities, 1e-9)) f.entities = r.entities;
      // (An offset copy whose shape a variable made smaller than its distance stayed as it was without a word.)
      // (An ellipse or a spline that bends tighter than the distance somewhere: said as that, not as a shape too small.)
      if (r.ok && collapsedCopies(r.entities, f.constraints).length)
        problems.push(
          collapsedByBend(r.entities, f.constraints)
            ? `${f.name}: an offset copy can't follow its shape, which now bends tighter than the copy's distance from it, so the copy stays as it was - make the bend wider or the distance smaller, or delete the copy`
            : `${f.name}: an offset copy can't follow its shape, now smaller than the copy's distance from it, so the copy stays as it was - make the shape bigger or delete the copy`,
        );
    }
    // Fill patterns follow their shapes, here too: a shape that changed size by a variable or a dimension has its
    // pattern made again (it was only made again when the sketch was changed in the sketch tool).
    if (f.type === "sketch" && f.fills?.length) {
      const filled = refill(f.entities, f.fills);
      if (!sameNumbers(f.entities, filled, 1e-9)) f.entities = filled;
    }
  }
  return problems;
}

/**
 * A sketch's curves with those it has from an earlier sketch as that sketch has them now, seen from this one's plane
 * (the two parallel: the same shapes, moved and turned into it). Null: none could be found again.
 */
function refreshRefs(f: Extract<Feature, { type: "sketch" }>, all: Feature[]): SketchEntity[] | null {
  let changed = false;
  const out = f.entities.map((e) => {
    const ref = f.refs!.find((r) => r.id === e.id);
    if (!ref) return e;
    const from = all.find((x) => x.id === ref.sketch);
    if (!from || from.type !== "sketch" || from === f) return e;
    const src = from.entities.find((x) => x.id === ref.entity);
    if (!src || Math.abs(dot(from.plane.normal, f.plane.normal)) < 1 - 1e-9) return e;
    changed = true;
    return { ...transformEntity(src, (uv) => toPlane(f.plane, toWorld(from.plane, uv)), true), id: e.id, ...(e.construction ? { construction: true } : { construction: undefined }) } as SketchEntity;
  });
  return changed ? out : null;
}

/** The same structure with every number within `tol` of the other's. */
function sameNumbers(a: unknown, b: unknown, tol: number): boolean {
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) <= tol;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => sameNumbers(x, b[i], tol));
  if (a && b && typeof a === "object" && typeof b === "object") {
    const ka = Object.keys(a as object);
    const kb = Object.keys(b as object);
    return ka.length === kb.length && ka.every((k) => sameNumbers((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], tol));
  }
  return a === b;
}
