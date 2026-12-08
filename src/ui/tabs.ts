// Project tabs: several projects open at once, as in a browser or Fusion. Each tab is a project kept on this device
// (File → Open's list); the open one is the tab lit. A project opened, made or brought in from a file opens in a tab
// of its own; a tab closed leaves its project in File → Open. On a wide screen they are a row in the top bar, the
// open one being the name box; on a phone they wait under a button with their count.

import { el, type MenuRow } from "./ui";
import { tr } from "../i18n";

const KEY = "sg.tabs";

export interface TabsHost {
  /** The project open now: its id (null until known) and name. */
  current(): { id: string | null; name: string };
  /** The names of kept projects. */
  names(): Promise<Map<string, string>>;
  /** Switch to a kept project. */
  open(id: string): Promise<void>;
  /** A new, empty project in a new tab. */
  newTab(): Promise<void>;
  /** A list at a place on the page (the app's right-click list). */
  menu?(x: number, y: number, rows: (MenuRow | "-")[]): void;
  /** What is picked here, said short ("2 bodies, 1 sketch"); "" for nothing. */
  picked?(): string;
  /** The picked bodies and sketches (in a sketch: that sketch) put into project `id`, kept on this device. `open`: and switched to it. */
  sendTo?(id: string, open: boolean): Promise<void>;
  /** What was copied (Ctrl+C, in any tab), and pasting it into project `id`. */
  copied?(): string;
  pasteTo?(id: string): Promise<void>;
  /** Project `id` saved as a .super file. */
  download?(id: string): Promise<void>;
}

export class Tabs {
  private ids: string[] = [];
  private known = new Map<string, string>();
  private strip = el("div", "tab-strip");
  /** The tabs before the open one: before the name box. */
  private pre = el("div", "tab-strip tab-pre");
  private btn = el("button", "text-btn tabs-btn");
  private menu = el("div", "menu tabs-menu");
  private busy = false;

  constructor(private host: TabsHost) {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
      if (Array.isArray(saved)) this.ids = saved.filter((x): x is string => typeof x === "string");
    } catch {
      // (none kept: one tab, the open project)
    }
    const name = document.getElementById("project-name");
    this.strip.setAttribute("role", "tablist");
    name?.after(this.strip);
    name?.before(this.pre);
    // The open tab (the name box) has its list too - while there are tabs.
    name?.addEventListener("contextmenu", (e) => {
      const cur = this.host.current().id;
      if (!cur || this.ids.length < 2) return;
      e.preventDefault();
      e.stopPropagation();
      this.tabMenu(cur, e.clientX, e.clientY);
    });
    // The phone's button, and its list.
    this.btn.title = "Open projects (tabs)";
    this.btn.setAttribute("aria-haspopup", "true");
    const wrap = el("div", "menu-wrap tabs-wrap");
    this.menu.hidden = true;
    wrap.append(this.btn, this.menu);
    this.strip.after(wrap);
    this.btn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.menu.hidden = !this.menu.hidden;
      if (!this.menu.hidden) this.drawMenu();
    });
    document.addEventListener("pointerdown", (e) => {
      if (!this.menu.hidden && !wrap.contains(e.target as Node)) this.menu.hidden = true;
    });
  }

  /** The open tabs' ids, in order. */
  list(): string[] {
    return [...this.ids];
  }

  /**
   * The project `id` is open now: its tab is lit, made after the tab that was open when it is new. `wasEmpty`: the
   * one left had nothing in it (a new project never used) and this one is new to the tabs - it takes that tab, as a
   * browser's new tab does (going back to a tab open already leaves the empty one be).
   */
  opened(id: string, was: string | null = null, wasEmpty = false): void {
    if (wasEmpty && was && was !== id && !this.ids.includes(id)) {
      const at = this.ids.indexOf(was);
      if (at >= 0) this.ids[at] = id;
    }
    if (!this.ids.includes(id)) {
      const at = was ? this.ids.indexOf(was) : -1;
      if (at >= 0) this.ids.splice(at + 1, 0, id);
      else this.ids.push(id);
    }
    this.save();
    void this.refresh();
  }

  /** Startup: the tabs kept, less projects no longer on this device (the open one always has its tab). */
  async start(): Promise<void> {
    const names = await this.host.names();
    const cur = this.host.current().id;
    this.ids = this.ids.filter((id) => names.has(id) || id === cur);
    if (cur && !this.ids.includes(cur)) this.ids.push(cur);
    this.save();
    await this.refresh(names);
  }

  /** The names again (a project renamed, saved), and drawn. */
  async refresh(names?: Map<string, string>): Promise<void> {
    this.known = names ?? (await this.host.names());
    this.draw();
  }

  /** A project gone from this device (deleted in File → Open): its tab with it. */
  forget(id: string): void {
    if (id === this.host.current().id) return;
    this.ids = this.ids.filter((x) => x !== id);
    this.save();
    this.draw();
  }

  /** Close tab `id`; the open one's neighbour opens in its place (the last one closed: a new project). */
  async close(id: string): Promise<void> {
    if (this.busy) return;
    const cur = this.host.current().id;
    const at = this.ids.indexOf(id);
    if (at < 0) return;
    this.ids.splice(at, 1);
    this.save();
    this.busy = true;
    try {
      if (id === cur) {
        const next = this.ids[Math.min(at, this.ids.length - 1)];
        if (next) await this.host.open(next);
        else await this.host.newTab();
      }
    } finally {
      this.busy = false;
    }
    await this.refresh();
  }

  private async go(id: string): Promise<void> {
    this.menu.hidden = true;
    if (this.busy || id === this.host.current().id) return;
    this.busy = true;
    try {
      await this.host.open(id);
    } finally {
      this.busy = false;
    }
  }

  private nameOf(id: string): string {
    const cur = this.host.current();
    return (id === cur.id ? cur.name : this.known.get(id)) || "Untitled";
  }

  private save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.ids));
    } catch {
      // (a private window: the tabs last while the page is open)
    }
  }

  /** The row (wide screens): the other tabs beside the name box, which is the open one's tab, and +. */
  draw(): void {
    const cur = this.host.current().id;
    const many = this.ids.length > 1;
    document.body.classList.toggle("has-tabs", many);
    document.getElementById("project-name")?.classList.toggle("tab-active", many);
    this.strip.replaceChildren();
    this.pre.replaceChildren();
    const curAt = cur ? this.ids.indexOf(cur) : -1;
    this.ids.forEach((id, i) => {
      if (id === cur) return;
      const tab = el("div", "tab");
      tab.setAttribute("role", "tab");
      const name = el("button", "tab-name", this.nameOf(id));
      name.title = `${this.nameOf(id)} - switch to this project`;
      name.addEventListener("click", () => void this.go(id));
      // A middle click closes it, as in a browser.
      tab.addEventListener("auxclick", (e) => e.button === 1 && void this.close(id));
      const x = el("button", "tab-close", "×");
      x.title = "Close tab (the project stays in File → Open)";
      x.addEventListener("click", (e) => (e.stopPropagation(), void this.close(id)));
      tab.append(name, x);
      tab.dataset.tab = id;
      // Right click (or a long press): what can be done with that project from here - send it what is picked...
      tab.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.tabMenu(id, e.clientX, e.clientY);
      });
      this.draggable(tab, id);
      // (Tabs before the open one stand before the name box.)
      (i < curAt ? this.pre : this.strip).append(tab);
    });
    const plus = el("button", "tab-new", "+");
    plus.title = "New project in a new tab";
    plus.addEventListener("click", () => void this.host.newTab());
    this.strip.append(plus);
    this.btn.textContent = `▤ ${this.ids.length}`;
    if (!this.menu.hidden) this.drawMenu();
  }

  /** The tabs in their order on the page (the open one is the name box). */
  private tabEls(): [string, HTMLElement][] {
    const cur = this.host.current().id;
    const name = document.getElementById("project-name");
    return this.ids.flatMap((id): [string, HTMLElement][] => {
      const e = id === cur ? name : this.strip.querySelector<HTMLElement>(`[data-tab="${CSS.escape(id)}"]`) ?? this.pre.querySelector<HTMLElement>(`[data-tab="${CSS.escape(id)}"]`);
      return e ? [[id, e]] : [];
    });
  }

  /** A tab dragged sideways: put where it is let go, among the others (the open one too). */
  private draggable(tab: HTMLElement, id: string): void {
    tab.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || (e.target as HTMLElement).closest(".tab-close")) return;
      const x0 = e.clientX;
      let moving = false;
      const move = (ev: PointerEvent) => {
        if (ev.pointerId !== e.pointerId) return;
        const dx = ev.clientX - x0;
        if (!moving && Math.abs(dx) < 8) return;
        if (!moving) {
          moving = true;
          tab.classList.add("tab-moving");
          try {
            tab.setPointerCapture(e.pointerId);
          } catch {
            // (a synthetic pointer)
          }
        }
        tab.style.translate = `${dx}px 0`;
      };
      const up = (ev: PointerEvent) => {
        if (ev.pointerId !== e.pointerId) return;
        removeEventListener("pointermove", move, true);
        removeEventListener("pointerup", up, true);
        removeEventListener("pointercancel", up, true);
        if (!moving) return;
        tab.classList.remove("tab-moving");
        tab.style.translate = "";
        // (The click that ends a drag does not switch to it.)
        const stop = (c: Event) => (c.stopPropagation(), c.preventDefault());
        tab.addEventListener("click", stop, { capture: true, once: true });
        setTimeout(() => tab.removeEventListener("click", stop, true), 50);
        this.moveTo(id, ev.clientX);
      };
      addEventListener("pointermove", move, true);
      addEventListener("pointerup", up, true);
      addEventListener("pointercancel", up, true);
    });
  }

  /** Tab `id` put among the others where `x` is (left of the first whose middle is past it). */
  private moveTo(id: string, x: number): void {
    const others = this.tabEls().filter(([t]) => t !== id);
    let at = others.findIndex(([, e]) => {
      const r = e.getBoundingClientRect();
      return x < r.left + r.width / 2;
    });
    if (at < 0) at = others.length;
    const order = others.map(([t]) => t);
    order.splice(at, 0, id);
    // (Tabs not drawn - none here - keep their places after the rest.)
    this.ids = [...order, ...this.ids.filter((t) => !order.includes(t))];
    this.save();
    this.draw();
  }

  /** Tab `id` one place to the left (-1) or right (+1). */
  private shift(id: string, by: -1 | 1): void {
    const i = this.ids.indexOf(id);
    const j = i + by;
    if (i < 0 || j < 0 || j >= this.ids.length) return;
    [this.ids[i], this.ids[j]] = [this.ids[j], this.ids[i]];
    this.save();
    this.draw();
  }

  /** A tab's right-click list: switch, send it what is picked, paste into it, move it, close it (and the others). */
  private tabMenu(id: string, x: number, y: number): void {
    if (!this.host.menu) return;
    const cur = this.host.current().id;
    const name = this.nameOf(id);
    const rows: (MenuRow | "-")[] = [];
    if (id !== cur) rows.push({ label: tr("Switch to {0}").replace("{0}", name), run: () => void this.go(id) });
    const picked = this.host.picked?.() ?? "";
    if (id !== cur && this.host.sendTo) {
      rows.push({ label: picked ? tr("Send {0} to this project").replace("{0}", picked) : tr("Send to this project (pick bodies or a sketch first)"), disabled: !picked, run: () => void this.host.sendTo!(id, false) });
      rows.push({ label: tr("Send and switch to it"), disabled: !picked, run: () => void this.host.sendTo!(id, true) });
    }
    const copied = this.host.copied?.() ?? "";
    if (id !== cur && copied && this.host.pasteTo) rows.push({ label: tr("Paste {0} into it").replace("{0}", copied), run: () => void this.host.pasteTo!(id) });
    rows.push("-");
    const i = this.ids.indexOf(id);
    rows.push({ label: tr("Move left"), disabled: i <= 0, run: () => this.shift(id, -1) });
    rows.push({ label: tr("Move right"), disabled: i >= this.ids.length - 1, run: () => this.shift(id, 1) });
    if (this.host.download) rows.push({ label: tr("Save as file (.super)"), run: () => void this.host.download!(id) });
    rows.push("-");
    rows.push({ label: tr("Close tab"), run: () => void this.close(id) });
    if (this.ids.length > 1)
      rows.push({
        label: tr("Close the other tabs"),
        run: () => {
          this.ids = this.ids.filter((t) => t === id || t === cur);
          this.save();
          void (id === cur ? this.refresh() : this.go(id).then(() => this.close(cur!)));
        },
      });
    this.host.menu(x, y, rows);
  }

  /** The phone's list: every tab, the open one ticked, × on each, and a new one. */
  private drawMenu(): void {
    const cur = this.host.current().id;
    this.menu.replaceChildren();
    for (const id of this.ids) {
      const row = el("div", `tabs-row${id === cur ? " on" : ""}`);
      const name = el("button", "tabs-row-name");
      // (The name a text of its own: translated where it is the app's own, as Untitled is.)
      name.append(el("span", "tabs-dot", id === cur ? "● " : ""), el("span", "", this.nameOf(id)));
      name.addEventListener("click", () => void this.go(id));
      const x = el("button", "tab-close", "×");
      x.title = "Close tab (the project stays in File → Open)";
      x.addEventListener("click", (e) => (e.stopPropagation(), void this.close(id)));
      row.append(name, x);
      // (A long press - or a right click - here too: the tab's list.)
      row.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.menu.hidden = true;
        this.tabMenu(id, e.clientX, e.clientY);
      });
      this.menu.append(row);
    }
    this.menu.append(el("hr", ""));
    const add = el("button", "", "+ New project in a new tab");
    add.addEventListener("click", () => ((this.menu.hidden = true), void this.host.newTab()));
    this.menu.append(add);
  }
}
