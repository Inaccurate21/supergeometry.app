// A variable given another name: every formula that uses it says the new name - other variables' values, steps'
// sizes, a sketch's dimensions and the points placed by it. Nothing changes size. (A variable could only be deleted
// and made again under another name, and everything that used it lost its link to it.)

import type { ProjectDoc, SketchFeature } from "./types";
import { nameRefusal } from "../units";

/** A name as it stands in a formula: not part of a longer name or a number ("w" in "w2", in "2.5e3"). */
const word = (name: string) => new RegExp(`(^|[^A-Za-z0-9_.])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z0-9_])`, "g");

/** `from` replaced by `to` wherever it stands as a name in the formula. */
export function renameIn(expr: string, from: string, to: string): string {
  return expr.replace(word(from), (_, before: string) => `${before}${to}`);
}

/** Why `to` can't be a variable's name here (null: it can). */
export function nameProblem(doc: ProjectDoc, from: string, to: string): string | null {
  const refused = nameRefusal(to);
  if (refused) return refused;
  const twin = doc.variables.find((v) => v.name !== from && v.name.toLowerCase() === to.toLowerCase());
  if (twin) return twin.name === to ? `There is a variable ${to} already` : `There is a variable ${twin.name} already: ${to} differs only in its capitals`;
  return null;
}

/** The variable `from` called `to` from now on, in place. How many formulas were rewritten (-1: no such variable). */
export function renameVariable(doc: ProjectDoc, from: string, to: string): number {
  const v = doc.variables.find((x) => x.name === from);
  if (!v || from === to) return v ? 0 : -1;
  let n = 0;
  const re = (expr: string): string => {
    const next = renameIn(expr, from, to);
    if (next !== expr) n++;
    return next;
  };
  v.name = to;
  for (const x of doc.variables) x.expr = re(x.expr);
  for (const f of doc.features) {
    if (f.exprs) for (const k of Object.keys(f.exprs)) f.exprs[k] = re(f.exprs[k]);
    // (A freeform move's own record of its formula, which History and its retype box show: the same formula as in
    // exprs, not counted again.)
    if (f.type === "freeform" || f.type === "freeformEdit") for (const l of f.log ?? []) if (l.expr) l.expr = renameIn(l.expr, from, to);
    if (f.type !== "sketch") continue;
    for (const r of f.repeats ?? []) r.countExpr = re(r.countExpr);
    for (const c of f.constraints ?? []) {
      if (c.expr) c.expr = re(c.expr);
      if (c.atExpr) c.atExpr = c.atExpr.map((e) => (e ? re(e) : e)) as typeof c.atExpr;
    }
  }
  return n;
}

/**
 * A sketch for a project whose variables go (History merged without them): every size, place and count that followed
 * one stays at the number it is, its formula gone with the variable. A pattern whose count did is its curves as they
 * are, each still tied to its original. (The formulas stayed, and every one was a problem from then on.)
 */
export function withoutVariables(s: SketchFeature): SketchFeature {
  const out = { ...s };
  delete out.exprs;
  delete out.repeats;
  out.constraints = s.constraints?.map((c) => {
    const plain = { ...c };
    delete plain.expr;
    delete plain.atExpr;
    return plain;
  });
  return out;
}
