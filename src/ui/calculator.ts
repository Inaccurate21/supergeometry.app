// The calculator (the button at the left edge, or Measure's copy buttons): a small window beside the view that
// works out what is typed in it - numbers, + - * / ^ ( ), sqrt, sin, cos, tan, pi and the project's variables - with
// a list of values put into it (a measured length copied from Measure goes there and onto the clipboard). Its result
// can be copied, or put straight into the box of the app last typed in (a size, a distance), as Insert.
// Asked for: "a built-in calculator, with copying of values - a measured one and the calculator's own".

import { evaluate, trim } from "../units";
import { icons } from "./icons";
import { el } from "./ui";

/** A value put in from outside (Measure), kept in the list under the display. */
interface Kept {
  value: number;
  name: string;
}

let win: HTMLElement | null = null;
let display: HTMLInputElement | null = null;
let result: HTMLElement | null = null;
let list: HTMLElement | null = null;
const kept: Kept[] = [];
/** The app's box typed in last (not the calculator's own): where Insert puts the result. */
let lastBox: HTMLInputElement | null = null;

/** Calculations worked out (= or Enter), newest last: kept on this device. */
interface Done {
  expr: string;
  value: number;
  at: number;
}
const HISTORY_KEY = "sg.calcHistory";
const HISTORY_MAX = 60;
function loadHistory(): Done[] {
  try {
    const v = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((d) => typeof d?.expr === "string" && typeof d?.value === "number") : [];
  } catch {
    return [];
  }
}
const history: Done[] = loadHistory();
function saveHistory(): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(-HISTORY_MAX)));
  } catch {
    /* (no storage: kept for this visit only) */
  }
}
/** A calculation into the history (not a plain number, not the same as the last). */
export function remember(expr: string, value: number): void {
  const e = expr.trim();
  if (!e || /^-?\d+(?:[.,]\d+)?$/.test(e)) return;
  const last = history[history.length - 1];
  if (last && last.expr === e && last.value === value) return;
  history.push({ expr: e, value, at: Date.now() });
  while (history.length > HISTORY_MAX) history.shift();
  saveHistory();
}
export function calcHistory(): readonly Done[] {
  return history;
}
let histBox: HTMLElement | null = null;
let histOpen = false;
let at: { x: number; y: number } | null = null;
const onChange = new Set<(open: boolean) => void>();
/** How the app says something short (set by the app). */
let say: ((s: string) => void) | undefined;
export function setCalculatorToast(f: (s: string) => void): void {
  say = f;
}

document.addEventListener("focusin", (e) => {
  const t = e.target;
  if (t instanceof HTMLInputElement && !t.closest(".calc") && (t.type === "text" || t.type === "number" || t.type === "" || t.inputMode === "decimal")) lastBox = t;
});

/** Copy text to the clipboard (and say so). */
export async function copyText(text: string, toast: ((s: string) => void) | undefined = say): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // (No clipboard here - an old browser, or no permission: a hidden box and the old way.)
    const t = document.createElement("textarea");
    t.value = text;
    document.body.append(t);
    t.select();
    document.execCommand("copy");
    t.remove();
  }
  toast?.(`Copied: ${text}`);
}

/** The first number in a measured value's text ("Ø 35 mm" → 35). */
export function numberIn(text: string): number | null {
  const m = /-?\d+(?:[.,]\d+)?(?:e-?\d+)?/i.exec(text.replace(/\s/g, " "));
  return m ? parseFloat(m[0].replace(",", ".")) : null;
}

/** A window put just right of its button at the left edge (wherever that column is: beside the Browser when it is open). */
export function besideButton(w: HTMLElement, id: string): void {
  const b = document.querySelector(`[data-left="${id}"]`)?.getBoundingClientRect();
  if (!b || !b.width) return;
  const h = w.getBoundingClientRect().height;
  const top = Math.max(8, Math.min(window.innerHeight - h - 8, b.top + b.height / 2 - h / 2));
  const left = Math.min(window.innerWidth - w.getBoundingClientRect().width - 8, b.right + 8);
  Object.assign(w.style, { left: `${Math.max(8, left)}px`, top: `${top}px`, right: "auto", bottom: "auto", transform: "none" });
}

export function calculatorOpen(): boolean {
  return !!win;
}

export function onCalculator(f: (open: boolean) => void): void {
  onChange.add(f);
}

function current(): number | null {
  const t = display?.value.trim() ?? "";
  return t ? evaluate(t, "number") : null;
}

function update(): void {
  if (!result || !display) return;
  const v = current();
  result.textContent = display.value.trim() ? (v === null ? "…" : `= ${trim(v, 6)}`) : "";
  result.classList.toggle("bad", !!display.value.trim() && v === null);
}

function renderList(): void {
  if (!list) return;
  list.replaceChildren();
  for (const k of kept.slice(-6).reverse()) {
    const b = el("button", "calc-kept");
    b.title = "Put it into the calculation";
    b.append(el("span", "calc-kept-v", trim(k.value, 6)), el("span", "calc-kept-n", k.name));
    b.addEventListener("click", () => insertText(trim(k.value, 6)));
    list.append(b);
  }
  list.hidden = !kept.length;
}

/** The history, newest first: a tap puts its result in, a hold (or right-click) its calculation. */
function renderHistory(): void {
  if (!histBox) return;
  histBox.replaceChildren();
  histBox.hidden = !histOpen;
  if (!histOpen) return;
  const head = el("div", "calc-history-head");
  head.append(el("span", "", history.length ? `History (${history.length})` : "No calculations yet"));
  if (history.length) {
    const clear = el("button", "calc-history-clear", "Clear");
    clear.addEventListener("click", () => {
      history.length = 0;
      saveHistory();
      renderHistory();
    });
    head.append(clear);
  }
  histBox.append(head);
  const rows = el("div", "calc-history-rows");
  for (const h of [...history].reverse()) {
    const b = el("button", "calc-history-row no-tr");
    b.title = "Tap: its result · hold or right-click: the calculation";
    b.append(el("span", "calc-history-expr", h.expr), el("span", "calc-history-val", `= ${trim(h.value, 6)}`));
    let held = 0;
    let longDone = false;
    b.addEventListener("pointerdown", () => {
      longDone = false;
      held = window.setTimeout(() => ((longDone = true), insertText(h.expr)), 500);
    });
    const stop = () => clearTimeout(held);
    b.addEventListener("pointerup", stop);
    b.addEventListener("pointerleave", stop);
    b.addEventListener("contextmenu", (e) => (e.preventDefault(), stop(), (longDone = true), insertText(h.expr)));
    b.addEventListener("click", () => {
      if (!longDone) insertText(trim(h.value, 6));
    });
    rows.append(b);
  }
  histBox.append(rows);
  // (Grown by its history: moved up as far as it takes to stay on the screen - its buttons went below the screen's
  // edge, and History could not be closed again.)
  const r = win?.getBoundingClientRect();
  if (win && r && r.bottom > innerHeight - 8) Object.assign(win.style, { top: `${Math.max(8, r.top - (r.bottom - (innerHeight - 8)))}px`, bottom: "auto" });
}

function insertText(s: string): void {
  if (!display) return;
  const a = display.selectionStart ?? display.value.length;
  const b = display.selectionEnd ?? display.value.length;
  display.value = display.value.slice(0, a) + s + display.value.slice(b);
  display.setSelectionRange(a + s.length, a + s.length);
  display.focus();
  update();
}

/** Put a value in: into the list (and, with the window open, into the calculation where its cursor is). */
export function sendToCalculator(value: number, name: string): void {
  kept.push({ value, name });
  if (kept.length > 30) kept.shift();
  if (!win) openCalculator();
  renderList();
}

export function toggleCalculator(): void {
  if (win) closeCalculator();
  else openCalculator();
}

export function closeCalculator(): void {
  win?.remove();
  win = display = null;
  result = list = histBox = null;
  for (const f of onChange) f(false);
}

export function openCalculator(): void {
  if (win) return display?.focus();
  const toast = say;
  const w = el("div", "calc");
  const head = el("div", "calc-head");
  head.append(el("span", "", "Calculator"));
  const x = el("button", "calc-x");
  x.innerHTML = icons.close;
  x.title = "Close";
  x.addEventListener("click", closeCalculator);
  head.append(x);
  // Dragged by its title.
  head.addEventListener("pointerdown", (e) => {
    if ((e.target as HTMLElement).closest(".calc-x")) return;
    const r = w.getBoundingClientRect();
    const ox = e.clientX - r.left;
    const oy = e.clientY - r.top;
    const move = (ev: PointerEvent) => {
      at = { x: Math.max(0, ev.clientX - ox), y: Math.max(0, ev.clientY - oy) };
      Object.assign(w.style, { left: `${at.x}px`, top: `${at.y}px`, right: "auto", bottom: "auto" });
    };
    const up = () => (window.removeEventListener("pointermove", move), window.removeEventListener("pointerup", up));
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  });
  const d = document.createElement("input");
  d.className = "calc-display no-tr";
  d.inputMode = "decimal";
  d.placeholder = "e.g. 35/2 + 4";
  d.addEventListener("input", update);
  d.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") equals();
    if (e.key === "Escape") closeCalculator();
  });
  const r = el("div", "calc-result");
  const keys = el("div", "calc-keys");
  const equals = () => {
    const v = current();
    if (v === null) return;
    remember(d.value, v);
    d.value = trim(v, 6);
    update();
    renderHistory();
  };
  const press = (k: string) => {
    if (k === "C") (d.value = ""), update();
    else if (k === "⌫") (d.value = d.value.slice(0, -1)), update();
    else if (k === "=") equals();
    else insertText(k === "√" ? "sqrt(" : k === "π" ? "pi" : k === "×" ? "*" : k === "÷" ? "/" : k);
    d.focus();
  };
  for (const k of ["C", "(", ")", "⌫", "7", "8", "9", "÷", "4", "5", "6", "×", "1", "2", "3", "-", "0", ".", "^", "+", "√", "π", "=", ""]) {
    if (!k) continue;
    const b = el("button", `calc-key${k === "=" ? " eq" : /[\d.]/.test(k) ? " num" : ""}`, k);
    b.addEventListener("pointerdown", (e) => e.preventDefault());
    b.addEventListener("click", () => press(k));
    if (k === "=") b.style.gridColumn = "span 2";
    keys.append(b);
  }
  const acts = el("div", "calc-acts");
  const copy = el("button", "calc-act", "Copy");
  copy.title = "Copy the result to the clipboard";
  copy.addEventListener("click", () => {
    const v = current();
    if (v !== null) void copyText(trim(v, 6), toast);
  });
  const ins = el("button", "calc-act", "Insert");
  ins.title = "Put the result into the box typed in last (a size, a distance)";
  ins.addEventListener("click", () => {
    const v = current();
    if (v === null || !lastBox || !lastBox.isConnected) return toast?.("Tap the box the value goes into first, then Insert");
    lastBox.focus();
    lastBox.value = trim(v, 6);
    lastBox.dispatchEvent(new Event("input", { bubbles: true }));
    lastBox.dispatchEvent(new Event("change", { bubbles: true }));
  });
  const paste = el("button", "calc-act", "Paste");
  paste.title = "Paste a value from the clipboard";
  paste.addEventListener("click", async () => {
    try {
      const t = await navigator.clipboard.readText();
      const n = numberIn(t);
      if (n !== null) insertText(trim(n, 6));
    } catch {
      toast?.("The clipboard can't be read here: paste with Ctrl+V in the box");
    }
  });
  const hist = el("button", `calc-act${histOpen ? " on" : ""}`, "History");
  hist.title = "Calculations done before: tap one to use its result, hold it for the calculation itself";
  hist.addEventListener("click", () => {
    histOpen = !histOpen;
    hist.classList.toggle("on", histOpen);
    renderHistory();
  });
  acts.append(copy, paste, ins, hist);
  const l = el("div", "calc-list");
  const hb = el("div", "calc-history");
  w.append(head, d, r, l, hb, keys, acts);
  document.body.append(w);
  if (at) Object.assign(w.style, { left: `${at.x}px`, top: `${at.y}px`, right: "auto", bottom: "auto" });
  else besideButton(w, "calculator");
  win = w;
  display = d;
  result = r;
  list = l;
  histBox = hb;
  renderList();
  renderHistory();
  update();
  for (const f of onChange) f(true);
  if (matchMedia("(pointer: fine)").matches) d.focus();
}
