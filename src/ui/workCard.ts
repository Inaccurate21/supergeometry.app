// The card over the line at the bottom that a long sum tells its way in: a bar, the part done, the seconds and Stop -
// seen without opening anything, on a phone too. And, before there is anything to work out, the same place says what to
// tap and why, until it is put away. Used by Stress Analysis and Airflow (Strength has its own, made the same).

import { tr } from "../i18n";

// (Of its own, not ui.ts's: that one wants a page at once, and tests take the tools' sums without one.)
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

interface Work {
  el: HTMLElement;
  part: number;
  since: number;
  clock: number;
}
const works = new Map<string, Work>();

/** Shown from now on, or (null) taken away. */
export function workCard(id: string, what: { says: string; stop(): void } | null): void {
  const old = works.get(id);
  if (!what) {
    if (!old) return;
    window.clearInterval(old.clock);
    old.el.remove();
    works.delete(id);
    return;
  }
  if (old) return;
  guideCard(id, null);
  const card = el("div", "strength-card work-card");
  const row = el("div", "strength-busy");
  const stop = el("button", "strength-stop", "Stop") as HTMLButtonElement;
  stop.type = "button";
  stop.onclick = () => what.stop();
  row.append(el("span", "", what.says), el("span", "strength-part"), stop);
  const done = el("div", "strength-done");
  done.append(el("div", ""));
  card.append(row, done);
  document.body.append(card);
  const w: Work = { el: card, part: 0, since: performance.now(), clock: 0 };
  w.clock = window.setInterval(() => paint(w), 500);
  works.set(id, w);
  paint(w);
}

/** How far it is (0 to 1); never back, though a part of it is worked out again. */
export function workPart(id: string, part: number): void {
  const w = works.get(id);
  if (!w) return;
  w.part = Math.max(w.part, Math.min(0.99, part));
  paint(w);
}

function paint(w: Work): void {
  w.el.querySelector<HTMLElement>(".strength-done > div")!.style.width = `${Math.round(w.part * 100)}%`;
  w.el.querySelector<HTMLElement>(".strength-part")!.textContent = `${Math.round(w.part * 100)}% · ${Math.round((performance.now() - w.since) / 1000)} s`;
}

const guides = new Map<string, HTMLElement>();
const offKey = (id: string) => `sg.guideOff.${id}`;

/** What to tap now and what it means, with a way to all the words, until put away for good by its cross. */
export function guideCard(id: string, what: { name: string; text: string; more(): void } | null): void {
  let g = guides.get(id);
  if (!what || localStorage.getItem(offKey(id))) {
    g?.remove();
    guides.delete(id);
    return;
  }
  if (!g) {
    g = el("div", "strength-card guide-card");
    document.body.append(g);
    guides.set(id, g);
  }
  const more = el("button", "strength-stop", "What the words mean") as HTMLButtonElement;
  more.type = "button";
  more.onclick = () => what.more();
  const off = el("button", "strength-stop guide-off", "×") as HTMLButtonElement;
  off.type = "button";
  off.title = tr("Don't show this again");
  off.setAttribute("aria-label", off.title);
  off.onclick = () => {
    localStorage.setItem(offKey(id), "1");
    guideCard(id, null);
  };
  const head = el("div", "guide-head");
  head.append(el("b", "", what.name), off);
  g.replaceChildren(head, el("div", "guide-text", what.text), more);
}

/** A tool's words, each with what it means (and a small drawing), in a window of their own. */
export interface Word {
  name: string;
  text: string;
  art?: keyof typeof ART;
}

export function explain(title: string, words: Word[]): void {
  document.querySelector(".explain-back")?.remove();
  const back = el("div", "bar-cfg-back explain-back");
  back.addEventListener("pointerdown", (e) => e.target === back && back.remove());
  const key = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || !back.isConnected) return;
    e.stopPropagation();
    back.remove();
  };
  window.addEventListener("keydown", key, { capture: true });
  new MutationObserver((_, o) => {
    if (!back.isConnected) (window.removeEventListener("keydown", key, { capture: true }), o.disconnect());
  }).observe(document.body, { childList: true });
  const panel = el("div", "radial-pick radial-look explain");
  const head = el("div", "radial-pick-head");
  const done = el("button", "text-btn primary", "Done") as HTMLButtonElement;
  done.type = "button";
  done.onclick = () => back.remove();
  head.append(el("div", "radial-look-title", title), done);
  const list = el("div", "explain-list");
  for (const w of words) {
    const row = el("div", "explain-row");
    const art = el("div", "explain-art");
    if (w.art) art.innerHTML = ART[w.art];
    const say = el("div", "");
    say.append(el("b", "", w.name), el("div", "", w.text));
    row.append(art, say);
    list.append(row);
  }
  panel.append(head, list);
  back.append(panel);
  document.body.append(back);
}

const svg = (inner: string) => `<svg viewBox="0 0 72 48" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
const BAR = '<rect x="16" y="19" width="46" height="10" rx="1"/>';
const WALL = '<path d="M16 6v36"/><path d="M16 12l-7 6M16 21l-7 6M16 30l-7 6M16 39l-7 6"/>';
const HOT = 'stroke="var(--accent)" stroke-width="3.5"';
const ART = {
  held: svg(`${BAR}${WALL}<path d="M16 19v10" ${HOT}/>`),
  pushed: svg(`${BAR}${WALL}<path d="M46 19h16" ${HOT}/><path d="M54 3v11M50 10l4 5 4-5" stroke="var(--accent)"/>`),
  way: svg('<path d="M36 24V6M32 10l4-5 4 5M36 24v18M32 38l4 5 4-5M36 24H12M16 20l-5 4 5 4M36 24h24M56 20l5 4-5 4"/>'),
  bend: svg(`${WALL}<path d="M16 19c18 0 34 4 45 17M16 29c14 0 28 3 38 13M61 36l-7 6"/><path d="M16 19h46v10H16" stroke-dasharray="3 4" opacity=".6"/>`),
  layers: svg('<rect x="14" y="8" width="44" height="32" rx="2"/><path d="M14 16h44M14 24h44M14 32h44"/>'),
  scale: '<svg viewBox="0 0 72 48"><defs><linearGradient id="sgHeat"><stop offset="0" stop-color="#386bd9"/><stop offset=".35" stop-color="#33b880"/><stop offset=".65" stop-color="#f5cc40"/><stop offset="1" stop-color="#e62e24"/></linearGradient></defs><rect x="6" y="18" width="60" height="12" rx="6" fill="url(#sgHeat)"/></svg>',
  mesh: svg('<rect x="12" y="8" width="48" height="32"/><path d="M24 8v32M36 8v32M48 8v32M12 18.7h48M12 29.3h48"/>'),
  safety: svg('<path d="M36 5l20 7v11c0 11-8 17-20 21-12-4-20-10-20-21V12z"/><path d="M28 24l6 6 11-12" stroke="var(--accent)"/>'),
  inlet: svg('<path d="M26 8h38M26 40h38M26 8v4M26 40v-4"/><path d="M4 24h30M28 18l7 6-7 6" stroke="var(--accent)" stroke-width="3"/>'),
  outlet: svg('<path d="M8 8h38M8 40h38M46 8v6M46 40v-6"/><path d="M34 24h32M60 18l7 6-7 6" stroke="var(--accent)" stroke-width="3"/>'),
  fan: svg('<circle cx="36" cy="24" r="19"/><circle cx="36" cy="24" r="4"/><path d="M36 20c-6-4-6-11 0-13 5 3 4 9 0 13M40 24c4-6 11-6 13 0-3 5-9 4-13 0M36 28c6 4 6 11 0 13-5-3-4-9 0-13M32 24c-4 6-11 6-13 0 3-5 9-4 13 0" stroke="var(--accent)"/>'),
  jet: svg('<path d="M4 14h16v5M4 34h16v-5"/><path d="M20 20c16 0 28-6 46-14M20 28c16 0 28 6 46 14M22 24h42" stroke="var(--accent)"/>'),
  lines: svg('<circle cx="34" cy="24" r="9"/><path d="M4 8c20 0 24-2 34 0s20 2 30 2M4 40c20 0 24 2 34 0s20-2 30-2M4 18c12 0 16-7 28-7s16 8 36 8M4 30c12 0 16 7 28 7s16-8 36-8" stroke="var(--accent)"/>'),
  slice: svg('<path d="M12 16l24-10 24 10-24 10zM12 16v18l24 10V26M60 16v18L36 44"/><path d="M12 25l24 10 24-10" stroke="var(--accent)" stroke-width="3"/>'),
  angle: svg('<path d="M8 36h56M8 36L58 14"/><path d="M40 36c0-6-1-10-3-13" stroke="var(--accent)"/>'),
} as const;
