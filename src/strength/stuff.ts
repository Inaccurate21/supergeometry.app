// What a part can be made of in Strength and in Stress Analysis: plastics as a printer lays them (weaker across the
// layers), and the app's own library of materials (bim/materials.ts) with the project's added ones - each as the sums
// want it: how stiff it is, and the stress it takes.

import { allMaterials } from "../bim/materials";
import type { MaterialDef, ProjectDoc } from "../doc/types";

export interface Stuff {
  id: string;
  name: string;
  group: string;
  /** Young's modulus (MPa) and Poisson's ratio. */
  young: number;
  nu: number;
  /** What it takes along the layers and across them (MPa; the same for what is not printed). */
  along: number;
  across: number;
  /** How much of that is left under a load that is never taken off. */
  stays: number;
  /** Laid in layers by a printer, with walls and infill. */
  printed?: boolean;
  /** Breaks without bending first (its limit is where it breaks, not where it stays bent). */
  brittle?: boolean;
  /** Taken along its grain. */
  wood?: boolean;
  density?: number;
}

/**
 * What printed plastics take, rounded down from what their makers give: stiffness, along the layers, and across them
 * (MPa). `stays`: how much of it is left for a load that is never taken off.
 */
export const PLASTICS = [
  { id: "pla", name: "PLA", young: 2800, along: 40, across: 22, stays: 0.3 },
  { id: "petg", name: "PETG", young: 1800, along: 36, across: 20, stays: 0.35 },
  { id: "abs", name: "ABS / ASA", young: 1900, along: 32, across: 16, stays: 0.4 },
  { id: "nylon", name: "Nylon", young: 1200, along: 38, across: 24, stays: 0.3 },
  { id: "pc", name: "Polycarbonate", young: 2100, along: 50, across: 28, stays: 0.45 },
] as const;

export const PRINTED = "Printed plastic";
/** The kinds, in the order they are listed. */
const GROUPS = [PRINTED, "Steel & iron", "Other metals", "Wood", "Solid plastic", "Composite", "Concrete & masonry", "Glass & stone", "Ceramic & other", "Insulation & boards", "Own materials"] as const;

const printed: Stuff[] = PLASTICS.map((p) => ({ ...p, id: `print:${p.id}`, group: PRINTED, nu: 0.35, printed: true }));

/** How much of its strength is left under a load that never comes off: steel all of it, wood 0.6 (EN 1995), glass 0.3 (EN 16612), plastics about a third (they creep). */
const STAYS: Record<string, number> = { Metal: 1, Wood: 0.6, Plastic: 0.35, Composite: 0.6, "Concrete & masonry": 0.8, "Glass & stone": 0.3, "Ceramic & other": 0.5, "Insulation & boards": 0.3 };

/** A library material as the sums want it, or null when it lacks its stiffness or any strength. */
export function stuffFrom(m: MaterialDef, own = false): Stuff | null {
  // Where it stays bent; without such a point (wood, glass, stone) the least of what it breaks at, pulled, bent or pressed.
  const ends = [m.tensile, m.bending, m.compressive].filter((v): v is number => v !== undefined && v > 0);
  const takes = m.yield ?? (ends.length ? Math.min(...ends) : undefined);
  if (!(m.youngs && m.youngs > 0) || !(takes && takes > 0)) return null;
  const metal = m.category === "Metal";
  const group = own ? "Own materials" : metal ? (/^(steel|ss|tool)-|iron/.test(m.id) ? "Steel & iron" : "Other metals") : m.category === "Plastic" ? "Solid plastic" : m.category;
  const wood = m.category === "Wood";
  // (A rubber gives way by stretching, not by breaking.)
  const brittle = m.yield === undefined && !wood && !((m.elongation ?? 0) > 20);
  return { id: m.id, name: m.name, group, young: m.youngs * 1000, nu: Math.min(0.45, m.poisson ?? 0.3), along: takes, across: takes, stays: STAYS[m.category] ?? 0.5, density: m.density / 1000, ...(brittle ? { brittle } : {}), ...(wood ? { wood } : {}) };
}

/** All there is to choose from: `prints` with the printed plastics first. */
export function allStuff(doc: ProjectDoc, prints: boolean): Stuff[] {
  const own = new Set((doc.customMaterials ?? []).map((m) => m.id));
  return [...(prints ? printed : []), ...allMaterials(doc).map((m) => stuffFrom(m, own.has(m.id))).filter((s): s is Stuff => !!s)];
}

export const stuffGroups = (all: Stuff[]): string[] => GROUPS.filter((g) => all.some((s) => s.group === g));
