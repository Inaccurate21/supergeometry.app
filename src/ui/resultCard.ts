// A tool's results in a small window of their own, at the side (the hint line under the model shows only warnings
// now, so numbers a tool works out - a drag coefficient, a stress - are put here). One per tool; null takes it away.

import { tr } from "../i18n";

const cards = new Map<string, HTMLElement>();

export function resultCard(id: string, title: string, lines: string[] | null): void {
  let w = cards.get(id);
  if (!lines) {
    w?.remove();
    cards.delete(id);
    return;
  }
  if (!w) {
    w = document.createElement("div");
    w.className = `sel-filter inspect-win result-card ${id}-card`;
    document.body.append(w);
    cards.set(id, w);
  }
  const head = document.createElement("div");
  head.className = "sel-filter-head";
  head.textContent = tr(title);
  w.replaceChildren(head, ...lines.map((t) => Object.assign(document.createElement("div"), { className: "result-line", textContent: t })));
}
