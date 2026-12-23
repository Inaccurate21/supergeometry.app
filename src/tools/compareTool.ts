// Compare: a body against another body, or against itself as it was at an earlier step of History. What only it
// has shows green, what only the other has red (the bodies see-through), with the volumes of each.

import type { Feature } from "../doc/types";
import type { AppContext, Tool } from "./tool";

interface Diff {
  volumeA: number;
  volumeB: number;
  onlyA: number;
  onlyB: number;
  meshA: { positions: number[]; indices: number[] } | null;
  meshB: { positions: number[]; indices: number[] } | null;
}

const vol = (v: number) => `${v.toFixed(v < 100 ? 2 : 0)} mm³`;

/** The steps a body can be compared back to: those before the last, each with its number in the list. */
export function earlierSteps(features: readonly Feature[]): { at: number; name: string }[] {
  const out: { at: number; name: string }[] = [];
  features.forEach((f, i) => {
    if (i < features.length - 1 && !f.suppressed && !f.rolledBack && f.type !== "sketch" && f.type !== "plane" && f.type !== "axis") out.push({ at: i, name: f.name });
  });
  return out;
}

export class CompareTool implements Tool {
  readonly id = "compare";
  /** Another body's id, or "@<step number>" for this one as it was then. */
  private with = "";
  private diff: Diff | null = null;
  private busy = false;
  private gone = false;

  constructor(
    private app: AppContext,
    private body: string,
    /** Compared with this body first (one brought in from another file). */
    private first?: string,
  ) {}

  enter(): void {
    this.app.ui.setTools([{ id: "exit", label: "Close Compare", icon: "exit", shortcut: "Esc", run: () => this.app.setTool(null) }]);
    const others = this.others();
    const steps = earlierSteps(this.app.store.features);
    this.with = (this.first && others.some((o) => o.id === this.first) ? this.first : undefined) ?? others[0]?.id ?? (steps.length ? `@${steps[steps.length - 1].at}` : "");
    this.app.view.setGhost(true);
    this.show();
    void this.run();
  }

  private others(): { id: string; label: string }[] {
    return this.app.view.bodyList.filter((b) => b.id !== this.body).map((b) => ({ id: b.id, label: b.name }));
  }

  private name(id: string): string {
    return this.app.view.bodyList.find((b) => b.id === id)?.name ?? id;
  }

  private async run(): Promise<void> {
    if (!this.with) return;
    this.busy = true;
    this.show();
    const args = this.with.startsWith("@") ? { a: this.body, at: Number(this.with.slice(1)) } : { a: this.body, b: this.with };
    try {
      this.diff = await this.app.kernel.query<Diff>([...this.app.store.features], "compare", args);
    } catch (err) {
      this.diff = null;
      this.app.ui.toast(`Could not compare: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
    this.busy = false;
    if (this.gone) return;
    this.app.view.setCompare(this.diff ? [this.diff.meshA, this.diff.meshB] : null);
    this.show();
  }

  private show(): void {
    const steps = earlierSteps(this.app.store.features);
    const options = [...this.others(), ...steps.map((s) => ({ id: `@${s.at}`, label: `Itself after “${s.name}”` }))];
    const d = this.diff;
    const other = this.with.startsWith("@") ? "the earlier version" : this.name(this.with);
    const lines = !options.length
      ? "Nothing to compare it with: no other body and no earlier step"
      : this.busy
        ? "Comparing…"
        : d
          ? `${this.name(this.body)}: ${vol(d.volumeA)} · ${other}: ${vol(d.volumeB)}\nOnly in ${this.name(this.body)} (green): ${vol(d.onlyA)}\nOnly in ${other} (red): ${vol(d.onlyB)}${d.onlyA < 1e-3 && d.onlyB < 1e-3 ? "\nThe same shape" : ""}`
          : "";
    this.app.ui.setHint(lines || null);
    this.app.ui.showPanel({
      title: "Compare",
      // (What it found, a line a note, kept in sight: the hint line shows only warnings now.)
      items: [
        ...(options.length ? [{ type: "choice" as const, label: "Compare with", list: true, options, value: this.with, onChange: (id: string) => ((this.with = id), void this.run()) }] : []),
        ...(lines ? lines.split("\n").map((text) => ({ type: "note" as const, text })) : []),
      ],
      onDone: () => this.app.setTool(null),
    });
  }

  key(e: KeyboardEvent): boolean {
    if (e.key !== "Escape") return false;
    this.app.setTool(null);
    return true;
  }

  exit(): void {
    this.gone = true;
    this.app.view.setCompare(null);
    this.app.view.setGhost(false);
    this.app.ui.showPanel(null);
    this.app.ui.setHint(null);
  }
}

