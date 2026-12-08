// History groups (runs of steps under one name): changing them (pure logic).

import type { HistoryGroup } from "./types";

/**
 * Groups with these steps taken out. Groups are runs of steps next to each
 * other: one the steps were in the middle of splits around them (the second
 * part keeps the name, numbered), so they show in their own place.
 */
export function ungroupedSteps(order: readonly string[], groups: readonly HistoryGroup[], out: ReadonlySet<string>): HistoryGroup[] {
  const next: HistoryGroup[] = [];
  const stamp = Date.now().toString(36);
  for (const g of groups) {
    if (!g.steps.some((id) => out.has(id))) {
      next.push(g);
      continue;
    }
    const idx = g.steps.map((id) => order.indexOf(id)).filter((i) => i >= 0).sort((a, b) => a - b);
    const runs: string[][] = [];
    let run: string[] = [];
    for (const i of idx) {
      if (out.has(order[i])) {
        if (run.length) runs.push(run);
        run = [];
      } else run.push(order[i]);
    }
    if (run.length) runs.push(run);
    runs.forEach((steps, k) => next.push(k ? { id: `${g.id}-${stamp}-${k}`, name: `${g.name} (${k + 1})`, steps } : { ...g, steps }));
  }
  return next;
}

/**
 * Groups with the steps in no group that sit between two steps of one group taken into it (groups are runs of steps
 * next to each other). A step added at a breakpoint inside a group goes in between two of its steps: it was left out
 * of the group, which then showed split around it.
 */
export function groupsWithGaps(order: readonly string[], groups: readonly HistoryGroup[]): HistoryGroup[] {
  const of = new Map<string, HistoryGroup>();
  for (const g of groups) for (const id of g.steps) of.set(id, g);
  const add = new Map<HistoryGroup, string[]>();
  for (let i = 0; i < order.length; i++) {
    if (of.has(order[i])) continue;
    let j = i;
    while (j < order.length && !of.has(order[j])) j++;
    const g = i > 0 ? of.get(order[i - 1]) : undefined;
    if (g && j < order.length && of.get(order[j]) === g) add.set(g, [...(add.get(g) ?? []), ...order.slice(i, j)]);
    i = j - 1;
  }
  if (!add.size) return groups as HistoryGroup[];
  return groups.map((g) => (add.has(g) ? { ...g, steps: order.filter((id) => of.get(id) === g || add.get(g)!.includes(id)) } : g));
}

/**
 * While History is played: each row as the step being shown ("now"), one still to come ("later"), or neither. A row
 * is a step, or a folded group with the steps it holds. A step inside a folded group has no row of its own: its
 * group's row is the one shown (no row was marked then, and the rows after it were not dimmed as still to come).
 */
export function playMarks(rows: readonly { step?: string; steps?: readonly string[] }[], at: string | null): ("now" | "later" | "")[] {
  let seen = !at;
  return rows.map((r) => {
    const now = !!at && (r.step === at || !!r.steps?.includes(at));
    const mark = now ? "now" : at && seen ? "later" : "";
    if (now) seen = true;
    return mark;
  });
}
