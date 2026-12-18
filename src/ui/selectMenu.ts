// Every drop-down in the app drawn as the app's own: a button showing what is chosen and a list that opens under
// it, styled with the rest of the app - not the system's picker (an old-looking wheel or sheet on Android).
//
// The real <select> stays in the page, hidden: whatever reads or sets its value, or listens for its "change", works
// as before. A list picked from sets the select's value and sends "change" (and "input").

const DONE = "sgSelect";
const valueOf = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!;
const indexOf = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "selectedIndex")!;

let open: { close(): void } | null = null;

/** The words on the button: the chosen option's (or the first's). */
function chosenText(sel: HTMLSelectElement): string {
  const o = sel.options[indexOf.get!.call(sel) as number] ?? sel.options[0];
  return o?.textContent?.trim() ?? "";
}

/** A select turned into the app's own drop-down (once). */
export function enhanceSelect(sel: HTMLSelectElement): void {
  if (sel.dataset[DONE] || sel.multiple || (sel.size ?? 0) > 1) return;
  sel.dataset[DONE] = "1";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = `sg-select ${sel.className}`.trim();
  if (sel.title) btn.title = sel.title;
  const text = document.createElement("span");
  text.className = "sg-select-text";
  const caret = document.createElement("span");
  caret.className = "sg-select-caret";
  caret.textContent = "▾";
  btn.append(text, caret);
  const sync = () => {
    text.textContent = chosenText(sel);
    btn.disabled = sel.disabled;
    btn.title = sel.title;
  };
  // Set from code (no event): the button follows.
  Object.defineProperty(sel, "value", {
    configurable: true,
    get: () => valueOf.get!.call(sel),
    set: (v: string) => (valueOf.set!.call(sel, v), sync()),
  });
  Object.defineProperty(sel, "selectedIndex", {
    configurable: true,
    get: () => indexOf.get!.call(sel),
    set: (v: number) => (indexOf.set!.call(sel, v), sync()),
  });
  new MutationObserver(sync).observe(sel, { childList: true, subtree: true, attributes: true, characterData: true });
  sel.addEventListener("change", sync);
  sel.classList.add("sg-select-native");
  sel.tabIndex = -1;
  sel.after(btn);
  sync();
  // (A panel moves when dragged by its body: the button is not a place to drag it from.)
  btn.addEventListener("pointerdown", (e) => e.stopPropagation());
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (open) return open.close();
    showList(sel, btn);
  });
  btn.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const n = sel.options.length;
    let i = indexOf.get!.call(sel) as number;
    do i = (i + (e.key === "ArrowDown" ? 1 : -1) + n) % n;
    while (sel.options[i]?.disabled && n > 1);
    pick(sel, i);
  });
}

/** The option at `i` chosen: the select set, and told. */
function pick(sel: HTMLSelectElement, i: number): void {
  if (i === indexOf.get!.call(sel)) return;
  sel.selectedIndex = i;
  sel.dispatchEvent(new Event("input", { bubbles: true }));
  sel.dispatchEvent(new Event("change", { bubbles: true }));
}

/** The list of options, under the button (over it where there is no room below). */
function showList(sel: HTMLSelectElement, btn: HTMLButtonElement): void {
  const list = document.createElement("div");
  list.className = "sg-select-list";
  list.setAttribute("role", "listbox");
  const now = indexOf.get!.call(sel) as number;
  const rows: HTMLElement[] = [];
  let lastGroup: HTMLOptGroupElement | null = null;
  [...sel.options].forEach((o, i) => {
    const g = o.parentElement instanceof HTMLOptGroupElement ? o.parentElement : null;
    if (g && g !== lastGroup) {
      const h = document.createElement("div");
      h.className = "sg-select-group";
      h.textContent = g.label;
      list.append(h);
    }
    lastGroup = g;
    const r = document.createElement("button");
    r.type = "button";
    r.className = `sg-select-row${i === now ? " on" : ""}`;
    r.setAttribute("role", "option");
    r.disabled = o.disabled;
    const tick = document.createElement("span");
    tick.className = "sg-select-tick";
    tick.textContent = i === now ? "✓" : "";
    const t = document.createElement("span");
    t.textContent = o.textContent ?? "";
    r.append(tick, t);
    r.addEventListener("click", (e) => {
      e.stopPropagation();
      close();
      pick(sel, i);
      // (Back to the button - unless the pick opened a window that took the focus: "Other height…" asks for a value,
      // and its box is typed in, Enter its OK - not the list opened again.)
      const f = document.activeElement;
      if (!f || f === document.body || f === r) btn.focus();
    });
    rows.push(r);
    list.append(r);
  });
  document.body.append(list);
  // Placed under the button, as wide as it (at least), kept on the screen.
  const b = btn.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  list.style.minWidth = `${Math.max(b.width, 140)}px`;
  const lw = Math.min(list.offsetWidth, vw - 16);
  const below = vh - b.bottom - 8;
  const above = b.top - 8;
  const down = below >= Math.min(list.scrollHeight, 260) || below >= above;
  list.style.maxHeight = `${Math.max(120, Math.min(420, down ? below : above))}px`;
  list.style.left = `${Math.max(8, Math.min(b.left, vw - lw - 8))}px`;
  if (down) list.style.top = `${b.bottom + 4}px`;
  else list.style.bottom = `${vh - b.top + 4}px`;
  rows[now]?.scrollIntoView({ block: "nearest" });
  btn.classList.add("open");
  let at = now;
  const key = (e: KeyboardEvent) => {
    if (e.key === "Escape") return (e.preventDefault(), e.stopPropagation(), close());
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      at = Math.max(0, Math.min(rows.length - 1, at + (e.key === "ArrowDown" ? 1 : -1)));
      rows[at]?.focus();
    }
  };
  const away = (e: PointerEvent) => {
    if (!list.contains(e.target as Node) && e.target !== btn && !btn.contains(e.target as Node)) close();
  };
  const close = () => {
    list.remove();
    btn.classList.remove("open");
    document.removeEventListener("keydown", key, true);
    document.removeEventListener("pointerdown", away, true);
    window.removeEventListener("resize", close);
    if (open === handle) open = null;
  };
  const handle = { close };
  open?.close();
  open = handle;
  document.addEventListener("keydown", key, true);
  document.addEventListener("pointerdown", away, true);
  window.addEventListener("resize", close);
  rows[now]?.focus({ preventScroll: true });
}

/** A colour box: the app's own colour window opens for it, not the system's. */
function enhanceColor(input: HTMLInputElement): void {
  if (input.dataset[DONE]) return;
  input.dataset[DONE] = "1";
  input.addEventListener("click", (e) => {
    e.preventDefault();
    if (input.disabled) return;
    const was = input.value;
    const tell = (type: string) => input.dispatchEvent(new Event(type, { bubbles: true }));
    void import("./colorPicker").then(({ pickColor }) =>
      pickColor(input.title || input.getAttribute("aria-label") || "Colour", was, (hex) => ((input.value = hex), tell("input"))).then((hex) => {
        input.value = hex ?? was;
        tell("input");
        tell("change");
      }),
    );
  });
}

/** From now on: every select put in the page is the app's own drop-down, every colour box opens the app's colours. */
export function ownSelects(root: ParentNode = document.body): void {
  const all = (n: ParentNode) => {
    if (n instanceof HTMLSelectElement) enhanceSelect(n);
    else if (n instanceof HTMLInputElement && n.type === "color") enhanceColor(n);
    n.querySelectorAll?.("select").forEach((s) => enhanceSelect(s as HTMLSelectElement));
    n.querySelectorAll?.('input[type="color"]').forEach((s) => enhanceColor(s as HTMLInputElement));
  };
  all(root);
  new MutationObserver((ms) => {
    for (const m of ms) for (const n of m.addedNodes) if (n instanceof Element) all(n);
  }).observe(root, { childList: true, subtree: true });
}
