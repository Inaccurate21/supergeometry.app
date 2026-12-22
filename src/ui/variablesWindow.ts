// All Variables: every variable in a row of its own - its name, its value, and a bin. All of it can be changed at once;
// OK puts it in, and what cannot be is said in the window, with what was typed still there.

import { enterPresses } from "./choices";
import { icons } from "./icons";
import { selectAll, textField } from "./textField";
import { el, textButton } from "./ui";

/** A variable as the window leaves it. `was`: the name it had when it opened; `gone`: to be deleted. */
export interface VariableRow {
  was: string;
  name: string;
  value: string;
  gone: boolean;
}

/**
 * The window. `apply`: puts the changes in, or says why they cannot be (the window stays). Resolves with "new" when New
 * Variable was tapped (the changes are in by then), else null.
 */
export function variablesWindow(list: { name: string; value: string }[], note: string, apply: (rows: VariableRow[]) => string | null): Promise<"new" | null> {
  return new Promise((resolve) => {
    const back = el("div", "dialog-back");
    const box = el("form", "dialog variables-dialog");
    box.tabIndex = -1;
    const close = (v: "new" | null) => (back.remove(), resolve(v));
    const head = el("div", "library-head");
    const x = el("button", "icon-btn library-close");
    x.type = "button";
    x.title = "Close";
    x.innerHTML = icons.close;
    x.addEventListener("click", () => close(null));
    head.append(el("div", "panel-title", "Variables"), x);
    const add = el("button", "text-btn dialog-action");
    add.type = "button";
    add.innerHTML = icons.variableNew;
    add.append("New Variable");
    const wrong = el("div", "dialog-note variables-wrong");
    wrong.hidden = true;
    wrong.setAttribute("role", "alert");
    const rowsBox = el("div", "dialog-list");
    const rows = list.map(({ name, value }) => {
      const line = el("div", "variable-row");
      const field = (cls: string, text: string, label: string) => {
        const i = textField(cls);
        i.value = text;
        i.setAttribute("aria-label", label);
        return i;
      };
      const n = field("variable-name", name, `Name of ${name}`);
      const v = field("variable-value", value, `Value of ${name}`);
      const bin = el("button", "icon-btn variable-delete");
      bin.type = "button";
      const row = { was: name, n, v, gone: false };
      // (A second tap brings it back: nothing is deleted until OK.)
      const show = () => {
        line.classList.toggle("gone", row.gone);
        bin.innerHTML = row.gone ? icons.undo : icons.trash;
        bin.title = row.gone ? `Keep ${name}` : `Delete ${name}`;
        bin.setAttribute("aria-label", bin.title);
      };
      bin.addEventListener("click", () => ((row.gone = !row.gone), show()));
      show();
      line.append(n, el("span", "variable-is", "="), v, bin);
      rowsBox.append(line);
      return row;
    });
    const put = (then: "new" | null) => {
      const problem = apply(rows.map((r) => ({ was: r.was, name: r.n.value.trim(), value: r.v.value.trim(), gone: r.gone })));
      if (problem === null) return close(then);
      wrong.textContent = problem;
      wrong.hidden = false;
      wrong.scrollIntoView({ block: "nearest" });
    };
    add.addEventListener("click", () => put("new"));
    const buttons = el("div", "panel-buttons");
    const ok = textButton("OK", "Enter", () => put(null), true);
    buttons.append(textButton("Cancel", "Esc", () => close(null)), ok);
    for (const b of buttons.querySelectorAll("button")) b.type = "button";
    box.append(head, add, el("div", "dialog-note", note), wrong, rowsBox, buttons);
    box.addEventListener("submit", (e) => e.preventDefault());
    box.addEventListener("keydown", (e) => {
      if (e.key === "Escape") close(null);
      if (e.key === "Enter") (e.preventDefault(), enterPresses(buttons, ok, document.activeElement).click());
      e.stopPropagation();
    });
    back.append(box);
    back.addEventListener("pointerdown", (e) => e.target === back && close(null));
    document.body.append(back);
    const first = rows[0]?.v;
    (first ?? ok).focus();
    if (first) selectAll(first);
  });
}
