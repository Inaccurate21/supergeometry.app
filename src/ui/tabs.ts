// Project tabs: several projects open at once, as in a browser or Fusion. Each tab is a project kept on this device
// (File → Open's list); the open one is the tab lit. A project opened, made or brought in from a file opens in a tab
// of its own; a tab closed leaves its project in File → Open. On a wide screen they are a row in the top bar, the
// open one being the name box; on a phone they wait under a button with their count.

import { el } from "./ui";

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
      this.menu.append(row);
    }
    this.menu.append(el("hr", ""));
    const add = el("button", "", "+ New project in a new tab");
    add.addEventListener("click", () => ((this.menu.hidden = true), void this.host.newTab()));
    this.menu.append(add);
  }
}
