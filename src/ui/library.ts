// File → Open: the projects kept on this device, as a gallery of pictures.
// Tap one to open it; New project starts one; Open file… still takes any
// .super file. It also opens by itself when the app starts, with a welcome
// and the ways to support the project.

import type { LibraryEntry } from "../doc/library";
import { icons } from "./icons";
import { SUPPORT, showSupport } from "./support";
import { el, twoTap } from "./ui";
import { settings } from "../settings";

export interface LibraryActions {
  open(id: string): void;
  /** The tutorial: a first part, built one tap at a time. Given for someone new only: its button is in the window's head then. */
  tutorial?(): void;
  newProject(): void;
  openFile(): void;
  /** A model file brought into this list as a project of its own (the open one left as it is). */
  importModel?(): void;
  /** A kept project put into the open one (Insert › Project, from the list). */
  insertKept?(id: string): void;
  download(id: string): void;
  /** Resolves with the new name (null: kept as it was). */
  rename(id: string, name: string): Promise<string | null>;
  remove(id: string): Promise<void>;
}

const DOWNLOAD =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M5 19h14"/></svg>';

/** "Today 14:32", "Yesterday 09:10", "3 Mar", "3 Mar 2025". */
function when(ms: number): string {
  const d = new Date(ms);
  const now = new Date();
  const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(now) - day(d)) / 864e5);
  if (days === 0) return `Today ${time}`;
  if (days === 1) return `Yesterday ${time}`;
  return d.toLocaleDateString([], { day: "numeric", month: "short", ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) });
}

/** The ways to support the project, each with room for its logo. */
function supportBox(): HTMLElement {
  // Folded under one button: the start screen keeps its room for the projects; a tap shows the ways to help.
  const wrap = el("div", "library-support-wrap");
  const open = el("button", "library-support-open");
  open.type = "button";
  open.append(el("span", "library-support-heart", "♥"), el("span", "", "Support the author!"));
  const box = el("div", "library-support");
  box.hidden = true;
  open.addEventListener("click", () => {
    box.hidden = !box.hidden;
    open.classList.toggle("on", !box.hidden);
  });
  wrap.append(open, box);
  box.append(
    el(
      "div",
      "library-support-text",
      "Free, no ads, no account, made by one person. If it helps you, a MakerWorld Boost, a follow or a Ko-fi helps me. Thank you!",
    ),
  );
  const row = el("div", "library-support-row");
  // (Only the ways with a link.)
  for (const w of SUPPORT.filter((s) => s.url)) {
    const b = el("button", "library-support-btn");
    b.type = "button";
    const logo = el("span", "library-support-logo");
    if (w.logo) {
      logo.classList.add("has-logo");
      if (w.tile) logo.style.background = w.tile;
      const img = el("img", "");
      img.src = w.logo;
      img.alt = "";
      img.draggable = false;
      logo.append(img);
    } else logo.innerHTML = w.mark;
    const text = el("span", "library-support-name");
    text.append(el("b", "", w.name), el("span", "", w.url ? w.sub : "Coming soon"));
    b.append(logo, text);
    if (w.tag) {
      const tag = el("span", "library-support-tag");
      tag.innerHTML = w.tag.icon;
      tag.append(w.tag.text);
      b.append(tag);
    }
    if (w.url) {
      b.title = `${w.name} - opens in a new tab`;
      b.addEventListener("click", () => showSupport(w));
    } else b.disabled = true;
    row.append(b);
  }
  box.append(row);
  return wrap;
}

const FULL =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>';
const UNFULL =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/></svg>';

export interface LibraryOptions {
  /** The app's opening: a welcome and a few words on it. */
  welcome?: boolean;
  /** A Full screen button (null: not offered). */
  fullscreen?: { isFull(): boolean; toggle(): void } | null;
  /** Told when the window is closed, however it was (its close button, a project picked, Esc). */
  onClose?(): void;
}

/** The page already fills the screen (the browser's own full screen, or an app window that has it all). */
function wholeScreen(): boolean {
  return matchMedia("(display-mode: fullscreen)").matches || (Math.abs(innerWidth - screen.width) < 2 && Math.abs(innerHeight - screen.height) < 2);
}

export function showLibrary(entries: LibraryEntry[], currentId: string | null, act: LibraryActions, opts: LibraryOptions = {}): void {
  const back = el("div", "dialog-back");
  const box = el("div", "dialog library");
  if (opts.welcome) box.classList.add("welcome");
  const head = el("div", "library-head");
  head.append(el("div", "panel-title", opts.welcome ? "Welcome to superGeometry.app" : "Projects"));
  // No projects yet: New project is the way in.
  const newBtn = el("button", entries.length ? "text-btn" : "text-btn primary", "New project");
  newBtn.type = "button";
  newBtn.title = "Start an empty project (the open one stays here)";
  const fileBtn = el("button", entries.length ? "text-btn primary" : "text-btn", "Open file…");
  fileBtn.type = "button";
  fileBtn.title = "Open a .super file from this device or elsewhere";
  const closeBtn = el("button", "icon-btn library-close");
  closeBtn.type = "button";
  closeBtn.title = "Close";
  closeBtn.innerHTML = icons.close;
  // Full screen: the window stays (pick a project next); the button follows the state.
  let fsBtn: HTMLButtonElement | null = null;
  const fs = opts.fullscreen;
  const paintFull = () => {
    if (!fsBtn || !fs) return;
    const on = fs.isFull();
    fsBtn.innerHTML = on ? UNFULL : FULL;
    // (Phones show the icon alone.)
    fsBtn.append(el("span", "library-full-text", on ? "Exit full screen" : "Full screen"));
    fsBtn.title = on ? "Exit full screen" : "Full screen";
    // The welcome points it out (it pulses) until the app has the whole
    // screen - from this button, or the browser's own full screen (F11).
    fsBtn.classList.toggle("pulse", !!opts.welcome && !on && !wholeScreen());
  };
  if (fs) {
    fsBtn = el("button", "text-btn library-full");
    fsBtn.type = "button";
    fsBtn.addEventListener("click", () => fs.toggle());
    paintFull();
    head.append(fsBtn);
  }
  // The tutorial: where someone new starts - the button that stands out while there are no projects yet. (Not
  // there for anyone who has opened the app before: More > Tutorial has it.)
  if (act.tutorial) {
    const tutBtn = el("button", entries.length ? "text-btn" : "text-btn primary", "Tutorial");
    tutBtn.type = "button";
    tutBtn.title = "Build a bolt and its nut, one tap at a time";
    tutBtn.addEventListener("click", () => (close(), act.tutorial!()));
    if (!entries.length) newBtn.className = "text-btn";
    head.append(tutBtn);
  }
  head.append(newBtn, fileBtn);
  // Import model: a STEP, STL… file kept here as a project of its own - the one open stays as it is.
  if (act.importModel) {
    const imp = el("button", "text-btn", "Import model");
    imp.type = "button";
    imp.title = "Bring a model file into this list as a project of its own, without leaving the one open";
    imp.addEventListener("click", () => (close(), act.importModel!()));
    head.append(imp);
  }
  // Tiles or the drum: by the screen (a wide one with a mouse - a computer - has tiles), or as chosen here.
  const tiles = () => {
    const l = settings.value.libraryLayout;
    return l === "tiles" || (l === "auto" && innerWidth >= 900 && matchMedia("(pointer: fine)").matches);
  };
  const layoutBtn = el("button", "text-btn library-layout");
  layoutBtn.type = "button";
  const paintLayout = () => {
    layoutBtn.textContent = tiles() ? "Drum" : "Tiles";
    layoutBtn.title = tiles() ? "The projects as a drum that turns" : "The projects as tiles in rows";
  };
  paintLayout();
  layoutBtn.addEventListener("click", () => {
    settings.set("libraryLayout", tiles() ? "wheel" : "tiles");
    paintLayout();
    applyLayout();
  });
  head.append(layoutBtn, closeBtn);
  box.append(head);
  if (opts.welcome) {
    box.append(
      el(
        "div",
        "library-welcome",
        "A free parametric, history-based 3D CAD app for every device. Everything stays on this device only.",
      ),
    );
    if (entries.length) box.append(el("div", "library-section", "Your projects"));
  }

  const grid = el("div", "library-grid");
  const close = () => {
    if (back.isConnected) opts.onClose?.();
    back.remove();
    window.removeEventListener("keydown", onKey, true);
    document.removeEventListener("fullscreenchange", paintFull);
    document.removeEventListener("webkitfullscreenchange", paintFull);
    window.removeEventListener("resize", paintFull);
    window.removeEventListener("resize", turnSoon);
  };
  document.addEventListener("fullscreenchange", paintFull);
  document.addEventListener("webkitfullscreenchange", paintFull);
  window.addEventListener("resize", paintFull);
  const onKey = (e: KeyboardEvent) => {
    // A question asked over it (Delete?) has the keys.
    if (back.nextElementSibling?.classList.contains("dialog-back")) return;
    if (e.key === "Escape") (e.preventDefault(), close());
    e.stopPropagation();
  };
  fileBtn.addEventListener("click", () => (close(), act.openFile()));
  newBtn.addEventListener("click", () => (close(), act.newProject()));
  closeBtn.addEventListener("click", close);

  const empty = () => {
    if (grid.querySelector(".library-card")) return;
    grid.classList.add("empty");
    grid.replaceChildren(el("div", "library-empty", "No projects here yet. The one you're working on is kept here as soon as it has something in it."));
  };
  for (const e of entries) {
    const card = el("div", "library-card");
    const isOpen = e.id === currentId;
    if (isOpen) card.classList.add("current");
    const pic = el("button", "library-pic");
    pic.type = "button";
    pic.title = isOpen ? "Open now" : `Open “${e.name}”`;
    if (e.thumb) {
      const img = el("img", "");
      img.src = e.thumb;
      img.alt = "";
      img.draggable = false;
      pic.append(img);
    } else pic.innerHTML = icons.body;
    if (isOpen) pic.append(el("span", "library-badge", "Open now"));
    pic.addEventListener("click", () => {
      if (isOpen || !act.insertKept) {
        close();
        if (!isOpen) act.open(e.id);
        return;
      }
      // Another project: opened, or put into the open one (as the Inpw Pro fork's project manager asks).
      const over = el("div", "dialog-back");
      const box2 = el("div", "dialog");
      const go = el("button", "text-btn primary", "Open it");
      const put = el("button", "text-btn", "Insert into the open project");
      const no = el("button", "text-btn", "Cancel");
      const done = () => over.remove();
      go.addEventListener("click", () => (done(), close(), act.open(e.id)));
      put.addEventListener("click", () => (done(), close(), act.insertKept!(e.id)));
      no.addEventListener("click", done);
      over.addEventListener("click", (ev) => ev.target === over && done());
      const btns = el("div", "panel-buttons");
      btns.append(no, put, go);
      box2.append(el("div", "panel-title", e.name), el("div", "dialog-note", "Open this project, or put a copy of it into the one open now (one group in History, one folder in the Browser)?"), btns);
      over.append(box2);
      document.body.append(over);
    });
    const info = el("div", "library-info");
    const text = el("div", "library-text");
    const nameEl = el("div", "library-name", e.name);
    nameEl.title = e.name;
    text.append(nameEl, el("div", "library-date", when(e.modified)));
    const ren = el("button", "icon-btn");
    ren.type = "button";
    ren.title = "Rename";
    ren.innerHTML = icons.rename;
    ren.addEventListener("click", async () => {
      const name = await act.rename(e.id, e.name);
      if (!name) return;
      e.name = name;
      nameEl.textContent = nameEl.title = name;
      pic.title = isOpen ? "Open now" : `Open “${name}”`;
    });
    const dl = el("button", "icon-btn");
    dl.type = "button";
    dl.title = "Save as a .super file";
    dl.innerHTML = DOWNLOAD;
    dl.addEventListener("click", () => act.download(e.id));
    info.append(text, ren, dl);
    if (!isOpen) {
      const del = el("button", "icon-btn danger");
      del.type = "button";
      del.title = "Delete from this device";
      del.innerHTML = icons.trash;
      twoTap(del, `library:${e.id}`, async () => {
        await act.remove(e.id);
        card.remove();
        empty();
      });
      info.append(del);
    }
    card.append(pic, info);
    grid.append(card);
  }
  empty();
  // A list that turns like a drum (as phones list their open apps): the card in the middle at full size, the ones
  // above it tipping back and shrinking away to the side, the ones under it coming up. A mouse wheel or a swipe
  // turns it, each card catching in the middle. On a computer: tiles in rows, the window over three quarters of
  // the screen ("the wheel is poor with a mouse: a normal list, many rows").
  const cards = () => [...grid.querySelectorAll<HTMLElement>(".library-card")];
  let frame = 0;
  function applyLayout(): void {
    const t = tiles();
    grid.classList.toggle("library-wheel", !t);
    grid.classList.toggle("library-tiles", t);
    box.classList.toggle("library-big", t);
    if (t) for (const c of cards()) (c.style.transform = ""), (c.style.opacity = ""), (c.style.zIndex = ""), c.classList.remove("middle");
    else requestAnimationFrame(() => {
      const at = grid.querySelector<HTMLElement>(".library-card.current") ?? cards()[0];
      if (at) grid.scrollTop = at.offsetTop + at.offsetHeight / 2 - grid.clientHeight / 2;
      turn();
    });
  }
  const turn = () => {
    frame = 0;
    if (!grid.classList.contains("library-wheel")) return;
    const h = grid.clientHeight;
    if (!h) return;
    const mid = grid.scrollTop + h / 2;
    for (const c of cards()) {
      // How far from the middle, in half-heights of the list: - above it, + under it.
      const d = Math.max(-1.6, Math.min(1.6, (c.offsetTop + c.offsetHeight / 2 - mid) / (h / 2)));
      const up = Math.max(0, -d);
      const down = Math.max(0, d);
      const scale = 1 - 0.2 * up - 0.05 * down;
      c.style.transform =
        `perspective(900px) translate(${(up * 12).toFixed(2)}%, ${(up * up * 30).toFixed(2)}%) ` +
        `rotateX(${(up * 18).toFixed(2)}deg) scale(${scale.toFixed(3)})`;
      c.style.opacity = String(Math.max(0, Math.min(1, 1.45 - up * 0.75 - Math.max(0, down - 1) * 0.8)).toFixed(3));
      c.style.zIndex = String(100 + Math.round(d * 20));
      c.classList.toggle("middle", Math.abs(d) < 0.25);
    }
  };
  const turnSoon = () => (frame ||= requestAnimationFrame(turn));
  grid.addEventListener("scroll", turnSoon, { passive: true });
  window.addEventListener("resize", turnSoon);
  // Opened on the project open now (or the newest).
  applyLayout();
  grid.dataset.ownBar = "";
  box.append(grid);
  box.append(supportBox());
  box.append(el("div", "dialog-note library-note", "Clearing this site's data in the browser's settings deletes your projects - save the ones that matter as files too."));
  back.append(box);
  back.addEventListener("pointerdown", (ev) => ev.target === back && close());
  window.addEventListener("keydown", onKey, true);
  document.body.append(back);
}
