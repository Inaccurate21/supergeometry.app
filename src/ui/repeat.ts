import type { ToolItem } from "./ui";

/**
 * The last command, to run again (as a drawing program's Enter or right-click over nothing): every tool of the menus
 * and of a sketch remembers itself as it runs - in the model and in a sketch apart, so Line comes back in a sketch
 * and Extrude in the model.
 */

export type RepeatMode = "model" | "sketch";

const last: Partial<Record<RepeatMode, { id: string; label: string; run: () => void }>> = {};
/** Not commands to repeat: leaving, cancelling, the pointer, picking a plane, undo. */
const SKIP = /^(---|exit|cancel|select$|where-|deselect|undo|redo|fit$|search$)/;

/** The tools with each one remembering itself when run (groups too, their tools inside). */
export function remembering(items: ToolItem[], mode: RepeatMode): ToolItem[] {
  return items.map((it) => {
    const kids = it.children ? remembering(it.children, mode) : undefined;
    if (!it.run || SKIP.test(it.id)) return kids ? { ...it, children: kids } : it;
    const run = it.run;
    // (What the run carries - "it asks for a pick first" - stays on it.)
    const wrapped = Object.assign(() => {
      last[mode] = { id: it.id, label: it.label, run };
      run();
    }, run);
    return { ...it, run: wrapped, ...(kids ? { children: kids } : {}) };
  });
}

/** The command to repeat (none yet: null). */
export function lastCommand(mode: RepeatMode): { id: string; label: string } | null {
  const l = last[mode];
  return l ? { id: l.id, label: l.label } : null;
}

/** Runs it again: its name, or null when there is none. */
export function repeatLast(mode: RepeatMode): string | null {
  const l = last[mode];
  if (!l) return null;
  l.run();
  return l.label;
}

/** (For the tests.) */
export function forgetLast(): void {
  delete last.model;
  delete last.sketch;
}
