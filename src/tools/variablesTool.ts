// Variables switched on (like Section View): the tags show in the view, and a
// card with New Variable and the whole list. Tapping the view leaves the card;
// the tags stay until Variables is tapped again (or switched off in the card).

import { createVariable, editVariables, renameVariables } from "../io/insert";
import { mergingCommits } from "../doc/store";
import { el } from "../ui/ui";
import type { AppContext, Tool } from "./tool";
import { slideOf, type Slide } from "./varSlide";

export interface VariablesHost extends AppContext {
  /** Variables off: the tags go, and this card. */
  variablesOff(): void;
  /** The tags shown on the model (Variables on). */
  readonly varsOn: boolean;
  /** The tags on or off, the card staying. */
  showVariables(on: boolean): void;
}

export class VariablesTool implements Tool {
  readonly id = "variables";

  /** A slider for each variable that is a plain number, over the line: dragged, the model follows. */
  private sliders: HTMLElement | null = null;
  /** The names the sliders are for, and how far each goes: kept while the card is open, so the ends stay put. */
  private slides: Slide[] = [];
  private waiting = 0;

  constructor(private app: VariablesHost) {}

  private showSliders(): void {
    const list = this.app.store.doc.variables;
    this.slides = list.flatMap((v) => {
      const now = slideOf(v);
      const was = this.slides.find((s) => s.name === v.name);
      return now ? [was && now.value >= was.min && now.value <= was.max ? { ...now, min: was.min, max: was.max, step: was.step, text: was.text } : now] : [];
    });
    this.sliders?.remove();
    this.sliders = null;
    if (!this.slides.length) return;
    const card = (this.sliders = el("div", "var-sliders"));
    for (const s of this.slides) {
      const row = el("label", "var-slide");
      const r = el("input", "");
      r.type = "range";
      r.min = String(s.min);
      r.max = String(s.max);
      r.step = String(s.step);
      r.value = String(s.value);
      const said = el("span", "var-slide-value", list.find((v) => v.name === s.name)?.expr ?? "");
      // (One drag is one step to undo; the model is made again a few times a second while it goes.)
      let drag = {};
      const put = () => mergingCommits(drag, () => this.app.setVar(s.name, s.text(Number(r.value))));
      r.addEventListener("pointerdown", (e) => ((drag = {}), e.stopPropagation()));
      r.addEventListener("input", () => {
        said.textContent = s.text(Number(r.value));
        window.clearTimeout(this.waiting);
        this.waiting = window.setTimeout(put, 90);
      });
      r.addEventListener("change", () => (window.clearTimeout(this.waiting), put()));
      row.append(el("span", "var-slide-name", s.name), r, said);
      card.append(row);
    }
    document.body.append(card);
  }

  /** The model made again (a slider dragged, Undo): the sliders say what the variables are now. */
  refresh(): void {
    if (!this.sliders || this.sliders.contains(document.activeElement) || this.sliders.matches(":active")) return;
    this.showSliders();
  }

  enter(): void {
    this.app.ui.setTools([{ id: "exit", label: "Done", icon: "exit", shortcut: "Esc", run: () => this.leave() }]);
    // The view tools stay, this one lit and pulsing (tap it again to close it).
    this.app.ui.setBottom(this.app.bottomTools());
    this.showCard();
  }

  private showCard(): void {
    this.showSliders();
    const n = this.app.store.doc.variables.length;
    this.app.ui.setHint(n ? "Tap a variable to change its value. Everything that uses it updates." : "No variables yet. Make one, then use it in any value box (ƒx).");
    this.app.ui.showPanel({
      title: "Variables",
      items: [
        { type: "button", label: "New Variable", icon: "variableNew", primary: !n, onClick: () => void createVariable(this.app).then(() => this.showCard()) },
        ...(n ? [{ type: "button" as const, label: `All Variables (${n})`, icon: "variable" as const, onClick: () => void editVariables(this.app).then(() => this.showCard()) }] : []),
        ...(n ? [{ type: "button" as const, label: "Rename", icon: "variable" as const, onClick: () => void renameVariables(this.app).then(() => this.showCard()) }] : []),
        // On / off a tap each way: the tags on the model go and come back, the card stays.
        { type: "toggle", label: "Variables", value: this.app.varsOn, onChange: (v) => (this.app.showVariables(v), this.showCard()) },
      ],
      actions: [],
      onDone: () => this.leave(),
    });
  }

  exit(): void {
    this.sliders?.remove();
    this.sliders = null;
    this.app.ui.showPanel(null);
    this.app.ui.setHint(null);
  }

  /**
   * The card closes; the tags stay on (tap Variables again to hide them).
   * With no variables there are no tags: left on, the button stayed lit
   * over nothing - it's off then.
   */
  private leave(): void {
    if (this.app.store.doc.variables.length && this.app.varsOn) this.app.setTool(null);
    else this.app.variablesOff();
  }

  tap(): void {
    this.leave();
  }

  key(e: KeyboardEvent): boolean {
    if (e.key === "Escape" || e.key === "Enter") {
      this.leave();
      return true;
    }
    return false;
  }
}
