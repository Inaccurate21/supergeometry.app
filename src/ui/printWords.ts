// Print / Share: what it says of the parts beyond closed and solid - which run into each other, how the ones that go
// into one another will fit once printed, which would print better another way up - and what the 3MF can carry for
// the slicer. What is asked for here goes into the file only: the model in the project stays as it is.

import type { BodyFits, BodyMesh } from "../kernel/protocol";
import type { PrintSettings } from "../io/threemf";
import { floating, overlaps, ROOM, tightest, verdicts, verdictWords } from "../doc/fitWords";
import { bestPose } from "../doc/printPose";
import { thinnestWall } from "../doc/thinWall";
import { settings } from "../settings";
import { fmtLen, toDisplay, UNIT_LABEL, units } from "../units";

/** Puts names and numbers into a line's words: {0}, {1}… */
const put = (template: string, args: string[]) => template.replace(/\{(\d)\}/g, (_, i) => args[Number(i)] ?? "");
/** How a line is worded: in English as it is, or (from the window) in the app's language - its words translated whole,
 * then the names and numbers put in, so a file's name such as "czworoscian.stl" does not leave the line in English. */
export type Wording = (template: string, ...args: string[]) => string;
const english: Wording = (template, ...args) => put(template, args);

const fmtVolume = (mm3: number) => `${Number((mm3 * toDisplay(1) ** 3).toPrecision(3))} ${UNIT_LABEL[units()]}³`;

/** The most lines said of fits: a gearbox has more than anyone reads. */
const MOST = 6;

/** What there is to say of how the parts stand to one another. */
export function fitLines(f: BodyFits, name: (id: string) => string, say: Wording = english): { text: string; ok: boolean }[] {
  const out: { text: string; ok: boolean }[] = [];
  for (const p of f.pairs) {
    const [a, b] = [name(p.a), name(p.b)];
    const fit = tightest(p);
    if (fit) {
      const v = verdicts(fit);
      const size = `${fit.kind === "round" ? "⌀" : ""}${fmtLen(fit.size, 2)}`;
      const room = fit.clearance > 1e-4 ? say("{0} of room", fmtLen(fit.clearance, 2)) : fit.clearance < -1e-4 ? say("{0} too big", fmtLen(-fit.clearance, 2)) : say("no room at all");
      const how = verdictWords(fit)
        .split(", ")
        .map((part) => say(part))
        .join(", ");
      const ok = v[1] === "loose" || v[1] === "snug";
      out.push({ text: ok ? say("{0} and {1} ({2}, {3}): {4}.", a, b, size, room, how) : say("{0} and {1} ({2}, {3}): {4}. To slide, leave about {5}; to hold, {6}.", a, b, size, room, how, fmtLen(ROOM.slide, 2), fmtLen(ROOM.snug, 2)), ok });
    } else if (overlaps(p)) out.push({ text: say("{0} and {1} run into each other ({2} in both).", a, b, fmtVolume(p.shared!)), ok: false });
  }
  for (const x of floating(f)) out.push({ text: say("{0} touches nothing and starts {1} above the lowest part.", name(x.id), fmtLen(x.above, 2)), ok: false });
  // The ones to do something about first.
  out.sort((a, b) => Number(a.ok) - Number(b.ok));
  const more = out.length - MOST;
  if (more > 0) out.splice(MOST, more, { text: say("{0} more like these.", String(more)), ok: out.slice(MOST).every((l) => l.ok) });
  if (f.left) out.push({ text: say("{0} more pairs of parts were not checked: there are too many.", String(f.left)), ok: false });
  if (f.pairs.some((p) => tightest(p))) out.push({ text: say("How a fit prints is a rule of thumb: print a small test piece first."), ok: true });
  return out;
}

/** The bodies that would print better another way up. */
export function poseLines(bodies: BodyMesh[], angle: number, name: (id: string) => string): string[] {
  const out: string[] = [];
  for (const b of bodies) {
    // (A very fine mesh, an imported scan: not judged here, the window would wait on it.)
    if (b.indices.length > 1_500_000) continue;
    const p = bestPose(b, angle);
    if (!p?.better) continue;
    const less = p.now.support > 1 ? (p.best.support < 0.02 * p.now.support ? "needs no support" : `needs about ${Math.round((1 - p.best.support / p.now.support) * 100)}% less support`) : "stands on more of itself";
    out.push(`${name(b.id)} prints better ${sideWords(p.best.down)}: it ${less}${out.length ? "" : " (Lay the parts out, below, turns it in the 3MF)"}.`);
  }
  if (out.length > 4) out.splice(4, out.length, `${out.length - 4} more would print better another way up.`);
  return out;
}

/** Walls thinner than a printer lays two lines side by side (0.8 mm). */
export function wallLines(bodies: BodyMesh[], name: (id: string) => string, least = 0.8): string[] {
  const out: string[] = [];
  for (const b of bodies) {
    if (b.indices.length > 1_500_000) continue;
    const w = thinnestWall(b);
    if (w && w.thick < least - 0.005) out.push(`${name(b.id)} has a wall only ${fmtLen(w.thick, 2)} thick: most printers want ${fmtLen(least, 2)} or more.`);
  }
  if (out.length > 4) out.splice(4, out.length, `${out.length - 4} more have thin walls.`);
  return out;
}

const SIDES: [[number, number, number], string][] = [[[0, 0, 1], "upside down"], [[1, 0, 0], "on its right side"], [[-1, 0, 0], "on its left side"], [[0, -1, 0], "on its front"], [[0, 1, 0], "on its back"]];
export function sideWords(down: readonly number[]): string {
  return SIDES.find(([d]) => d[0] * down[0] + d[1] * down[1] + d[2] * down[2] > 0.999)?.[1] ?? "on another of its faces";
}

/** What is set for the 3MF, as the export takes it. */
export function printOptions(): { lay: boolean; print: PrintSettings } {
  const s = settings.value;
  return {
    lay: s.printLay,
    print: {
      ...(s.printWallLoops > 0 ? { walls: s.printWallLoops } : {}),
      ...(s.printInfillPct >= 0 ? { infill: s.printInfillPct } : {}),
      ...(s.printLayer > 0 ? { layer: s.printLayer } : {}),
      ...(s.printSupport !== "slicer" ? { support: s.printSupport === "on" } : {}),
    },
  };
}

/** A number typed for the slicer, within what it can be. Null: not a number. Empty: `none`, the slicer's own. */
export function typedSetting(text: string, lo: number, hi: number, none: number): number | null {
  const t = text.trim().replace(/\s*(%|mm)$/i, "").replace(",", ".");
  if (!t) return none;
  const v = Number(t);
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null;
}
