// Render studio: photograph-like pictures of the model (src/view/render.ts), in a window of its own beside the view.
//
// - Picture: size, quality, style (photo, clay, edges, technical), backdrop, floor and its mirror, lens, flat or
//   perspective, the view's framing or the model fitted in, depth of field. A frame on the view shows what will be in
//   the picture.
// - Light: a preset (studio, daylight, sunset…) and each of its lights by hand.
// - Looks: a body's look in pictures (polished metal, rubber, glass…), kept in the project.
// - Shots: camera places kept in the project - the view as it is, the standard views with the model fitted in, the
//   saved views - each rendered alone or all the ticked ones at once.
// - Output: the files (PNG, JPEG, WebP; names), a caption, the gallery, a turntable (the model turning: a video and/or
//   its pictures in a ZIP).
// The picture shows as it is made (it gets finer), beside the view and big over it; the pictures made are kept in
// the project's gallery on this device: looked at full size, compared, saved one by one or many in one ZIP.

import { fmtDeg } from "../units";
import type { OrthographicCamera, PerspectiveCamera } from "three";
import { materialOf } from "../bim/materials";
import type { RenderShot, SavedView } from "../doc/types";
import { saveFile } from "../io/save";
import { deleteRenders, keepRender, listRenders, renameRender, renderData, type GalleryEntry } from "../render/gallery";
import { canvasBlob, dataUrlBlob, framesVideo, thumbOf, videoKind, zipFiles } from "../render/output";
import {
  QUALITY,
  SIZES,
  STANDARD_VIEWS,
  fileName,
  lightingOf,
  looksOf,
  mimeOf,
  pictureSize,
  readPrefs,
  samplesOf,
  shotOfView,
  shotsOf,
  standardShot,
  turnSteps,
  uniqueNames,
  withLightPreset,
  withRender,
  type RenderPrefs,
} from "../render/setup";
import { tr } from "../i18n";
import { settings } from "../settings";
import { icons } from "../ui/icons";
import { CameraController } from "../view/camera";
import { LIGHTS, LOOKS, frameIn, lensFov, lookOf, namedLook, renderPicture, type Backdrop, type Finish, type RenderPart, type RenderStyle } from "../view/render";
import { raytracePicture } from "../render/raytrace";
import type { AppContext, Tool } from "./tool";
import { projectFileName } from "../doc/exportName";

type Cam = PerspectiveCamera | OrthographicCamera;
interface Job {
  /** The shot's name (in the file's name). */
  shot: string;
  camera: () => Cam;
  fit: boolean;
}
interface Made {
  shot: string;
  canvas: HTMLCanvasElement;
}

const TABS: [string, string][] = [
  ["picture", "Picture"],
  ["light", "Lighting"],
  ["looks", "Looks"],
  ["shots", "Shots"],
  ["output", "Output"],
];
const LENSES = [0, 18, 24, 28, 35, 50, 85, 135, 200];
const rad = (d: number) => (d * Math.PI) / 180;
const nid = () => `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const button = (label: string, run: () => void, cls = "text-btn"): HTMLButtonElement => {
  const b = el("button", cls, label);
  b.type = "button";
  b.addEventListener("click", run);
  return b;
};

export class RenderTool implements Tool {
  readonly id = "render";
  private p: RenderPrefs = readPrefs(settings.value.renderPrefs);
  private root: HTMLDivElement | null = null;
  private body!: HTMLDivElement;
  private tabsRow!: HTMLDivElement;
  private actions!: HTMLDivElement;
  private thumb!: HTMLCanvasElement;
  private thumbInfo!: HTMLDivElement;
  private bar!: HTMLDivElement;
  private big: HTMLDivElement | null = null;
  private bigCanvas: HTMLCanvasElement | null = null;
  private frame: HTMLDivElement | null = null;
  private frameBox!: HTMLDivElement;
  private frameLabel!: HTMLDivElement;
  private ro: ResizeObserver | null = null;
  private made: Made[] = [];
  private current: HTMLCanvasElement | null = null;
  private busy = false;
  private stop = false;
  private gone = false;
  private status = "";
  private onResize = () => this.placeFrame();

  constructor(private app: AppContext) {}

  // ------------------------------------------------------------------ the window

  enter(): void {
    this.app.ui.setTools([{ id: "exit", label: "Close Render", icon: "exit", shortcut: "Esc", run: () => this.app.setTool(null) }]);
    this.app.ui.showPanel(null);
    const root = el("div", "render-studio");
    root.setAttribute("role", "dialog");
    const head = el("div", "rs-head");
    const title = el("div", "panel-title", "Render studio");
    const fold = button("", () => root.classList.toggle("folded"), "icon-btn rs-fold");
    fold.innerHTML = icons.foldDown;
    fold.title = "Fold the studio (the view all to see)";
    const close = button("", () => this.app.setTool(null), "icon-btn");
    close.innerHTML = icons.close;
    close.title = "Close";
    head.append(title, fold, close);

    const shown = el("div", "rs-shown");
    this.thumb = el("canvas", "rs-thumb");
    this.thumb.width = 320;
    this.thumb.height = 180;
    this.thumb.title = "Open the picture big";
    this.thumb.addEventListener("click", () => this.current && this.viewMade(this.made.findIndex((m) => m.canvas === this.current)));
    this.bar = el("div", "rs-bar");
    this.thumbInfo = el("div", "rs-info");
    shown.append(this.thumb, this.bar, this.thumbInfo);

    this.tabsRow = el("div", "rs-tabs");
    this.body = el("div", "rs-body");
    this.actions = el("div", "rs-actions");
    root.append(head, shown, this.tabsRow, this.body, this.actions);
    root.addEventListener("keydown", (e) => {
      if (e.key === "Escape") this.app.setTool(null);
      e.stopPropagation();
    });
    document.body.append(root);
    this.root = root;

    // The frame of the picture on the view.
    this.frame = el("div", "render-frame");
    this.frameBox = el("div", "render-frame-box");
    this.frameLabel = el("div", "render-frame-label no-tr");
    this.frameBox.append(this.frameLabel);
    this.frame.append(this.frameBox);
    document.body.append(this.frame);
    this.ro = new ResizeObserver(this.onResize);
    this.ro.observe(this.app.view.canvas);
    window.addEventListener("resize", this.onResize);

    this.drawThumb();
    this.fillTabs();
    this.fill();
    this.fillActions();
    this.placeFrame();
    this.app.ui.setHint("Turn the view to the picture you want (the frame shows it), then Render. Or keep shots and render them all at once.");
  }

  private set<K extends keyof RenderPrefs>(k: K, v: RenderPrefs[K], refill = false): void {
    this.p = { ...this.p, [k]: v };
    this.keepPrefs();
    if (refill) this.fill();
    this.fillActions();
    this.placeFrame();
  }
  private keepPrefs(): void {
    settings.set("renderPrefs", { ...this.p } as unknown as Record<string, unknown>);
  }

  private fillTabs(): void {
    this.tabsRow.replaceChildren(
      ...TABS.map(([id, label]) => {
        const b = button(label, () => {
          this.p = { ...this.p, tab: id };
          this.keepPrefs();
          this.fillTabs();
          this.fill();
        }, "rs-tab" + (this.p.tab === id ? " on" : ""));
        b.setAttribute("aria-pressed", String(this.p.tab === id));
        return b;
      }),
    );
  }

  // ------------------------------------------------------------------ controls

  private row(label: string, ...ctl: HTMLElement[]): HTMLDivElement {
    const r = el("div", "rs-row");
    const l = el("span", "rs-label", label);
    const c = el("div", "rs-ctl");
    c.append(...ctl);
    r.append(l, c);
    return r;
  }
  private select(value: string, options: [string, string][], on: (v: string) => void): HTMLSelectElement {
    const s = el("select", "rs-select");
    for (const [id, label] of options) {
      const o = el("option", undefined, label);
      o.value = id;
      s.append(o);
    }
    s.value = value;
    s.addEventListener("change", () => on(s.value));
    return s;
  }
  private num(value: number, min: number, max: number, step: number, on: (v: number) => void, unit?: string): HTMLElement {
    const w = el("span", "rs-num");
    const i = el("input");
    i.type = "number";
    i.min = String(min);
    i.max = String(max);
    i.step = String(step);
    i.value = String(value);
    i.addEventListener("change", () => {
      const v = Math.max(min, Math.min(max, Number(i.value)));
      if (!Number.isFinite(v)) return;
      i.value = String(v);
      on(v);
    });
    w.append(i);
    if (unit) w.append(el("span", "rs-unit", unit));
    return w;
  }
  private range(value: number, min: number, max: number, step: number, on: (v: number) => void, show: (v: number) => string = (v) => String(v)): HTMLElement {
    const w = el("span", "rs-range");
    const i = el("input");
    i.type = "range";
    i.min = String(min);
    i.max = String(max);
    i.step = String(step);
    i.value = String(value);
    const t = el("span", "rs-val no-tr", show(value));
    i.addEventListener("input", () => (t.textContent = show(Number(i.value))));
    i.addEventListener("change", () => on(Number(i.value)));
    w.append(i, t);
    return w;
  }
  private check(value: boolean, on: (v: boolean) => void): HTMLInputElement {
    const i = el("input", "rs-check");
    i.type = "checkbox";
    i.checked = value;
    i.addEventListener("change", () => on(i.checked));
    return i;
  }
  private colour(value: string, on: (v: string) => void): HTMLInputElement {
    const i = el("input", "rs-colour");
    i.type = "color";
    i.value = /^#[0-9a-f]{6}$/i.test(value) ? value : "#ffffff";
    i.addEventListener("change", () => on(i.value));
    return i;
  }
  private note(text: string): HTMLDivElement {
    return el("div", "rs-note", text);
  }
  private section(text: string): HTMLDivElement {
    return el("div", "rs-section", text);
  }

  // ------------------------------------------------------------------ the tabs

  private fill(): void {
    const b = this.body;
    b.replaceChildren();
    const p = this.p;
    if (p.tab === "picture") {
      const [w, h] = this.size();
      b.append(this.row("Size", this.select(p.size, SIZES.map((s) => [s.id, s.name]), (v) => this.set("size", v, true))));
      if (p.size === "custom")
        b.append(
          this.row("Width", this.num(p.width, 16, 8192, 1, (v) => this.set("width", v), "px")),
          this.row("Height", this.num(p.height, 16, 8192, 1, (v) => this.set("height", v), "px")),
        );
      else b.append(this.note(`${w} × ${h} px`));
      // A picture of another shape than the view (an upright phone, a wide picture): only the band in the frame is in it.
      const c = this.app.view.canvas;
      const f = frameIn(c.clientWidth || 1, c.clientHeight || 1, w / h);
      if (p.framing === "exact" && (f.w < (c.clientWidth || 1) * 0.6 || f.h < (c.clientHeight || 1) * 0.6))
        b.append(this.note("The picture is of another shape than the view: only what is in the frame on the view is in it."), button("Fit the model in", () => this.set("framing", "fit", true)));
      b.append(
        this.row("Quality", this.select(p.quality, QUALITY.map((q) => [q.id, `${q.name} (${q.samples} passes)`]), (v) => this.set("quality", v))),
        // Ray traced: light followed bounce after bounce (reflections of the model in itself, glass that bends what is
        // behind it) - slower, worked out on every core but one.
        this.row("Ray tracing (slower, exact light)", this.check(!!p.raytrace, (v) => this.set("raytrace", v))),
        this.row(
          "Style",
          this.select(p.style, [["photo", "Photo"], ["clay", "Clay (the shape alone)"], ["edges", "Photo with edges"], ["technical", "Technical illustration"]], (v) => this.set("style", v as RenderStyle)),
        ),
        this.row("Surface look", this.select(p.finish, [["auto", "By material"], ["polished", "Polished"], ["satin", "Satin"], ["matte", "Matte"]], (v) => this.set("finish", v as Finish))),
        this.row(
          "Backdrop",
          this.select(
            p.backdrop,
            [["studio", "Studio grey"], ["white", "White"], ["dark", "Dark"], ["transparent", "Transparent"], ["colour", "A colour"], ["gradient", "Gradient"]],
            (v) => this.set("backdrop", v as Backdrop, true),
          ),
        ),
      );
      if (p.backdrop === "colour") b.append(this.row("Colour", this.colour(p.background, (v) => this.set("background", v))));
      if (p.backdrop === "gradient") b.append(this.row("Top", this.colour(p.background, (v) => this.set("background", v))), this.row("Bottom", this.colour(p.background2, (v) => this.set("background2", v))));
      b.append(this.row("Shadow on the floor", this.check(p.floor, (v) => this.set("floor", v, true))));
      if (p.floor) b.append(this.row("Mirrored in the floor", this.range(p.reflection, 0, 1, 0.05, (v) => this.set("reflection", v), (v) => `${Math.round(v * 100)} %`)));
      b.append(
        this.section("Camera"),
        this.row("Projection", this.select(p.projection, [["view", "As the view / the shot"], ["perspective", "Perspective"], ["flat", "Flat (no perspective)"]], (v) => this.set("projection", v as RenderPrefs["projection"]))),
        this.row("Lens", this.select(String(p.lens), LENSES.map((mm) => [String(mm), mm ? `${mm} mm` : "As the view"]), (v) => this.set("lens", Number(v)))),
        this.row("Framing", this.select(p.framing, [["exact", "As in the frame on the view"], ["fit", "The model fitted in"]], (v) => this.set("framing", v as RenderPrefs["framing"], true))),
      );
      if (p.framing === "fit") b.append(this.row("Margin", this.range(p.margin, 0, 0.6, 0.02, (v) => this.set("margin", v), (v) => `${Math.round(v * 100)} %`)));
      b.append(this.row("Depth of field", this.range(p.aperture, 0, 1, 0.05, (v) => this.set("aperture", v, true), (v) => (v ? `${Math.round(v * 100)} %` : tr("Off")))));
      if (p.aperture > 0) b.append(this.row("Sharp at", this.range(p.focus, -1, 1, 0.05, (v) => this.set("focus", v), (v) => (Math.abs(v) < 0.03 ? "the middle" : v < 0 ? `nearer ${Math.round(-v * 100)} %` : `farther ${Math.round(v * 100)} %`))));
      b.append(this.row("Frame on the view", this.check(p.frame, (v) => this.set("frame", v))));
      b.append(this.row("Picture over the view", this.select(p.preview, [["large", "Big"], ["small", "Small"], ["off", "Not shown"]], (v) => (this.set("preview", v as RenderPrefs["preview"]), this.placeBig()))));
    } else if (p.tab === "light") {
      b.append(
        this.row("Light preset", this.select(p.light, LIGHTS.map((l) => [l.id, l.name]), (v) => ((this.p = withLightPreset(this.p, v)), this.keepPrefs(), this.fill()))),
        this.row("Sun around", this.range(p.sunAzimuth, -180, 180, 5, (v) => this.set("sunAzimuth", v), (v) => fmtDeg(v))),
        this.row("Sun height", this.range(p.sunElevation, 2, 89, 1, (v) => this.set("sunElevation", v), (v) => fmtDeg(v))),
        this.row("Shadow softness", this.range(p.softness, 0.02, 0.6, 0.02, (v) => this.set("softness", v), (v) => `${Math.round(v * 100)}`)),
        this.row("Sun colour", this.colour(p.sunColor, (v) => this.set("sunColor", v))),
        this.row("Sun", this.range(p.sunPower, 0, 5, 0.1, (v) => this.set("sunPower", v), (v) => v.toFixed(1))),
        this.row("Sky", this.range(p.skyPower, 0, 2, 0.05, (v) => this.set("skyPower", v), (v) => v.toFixed(2))),
        this.row("Reflected room", this.range(p.roomPower, 0, 2, 0.05, (v) => this.set("roomPower", v), (v) => v.toFixed(2))),
        this.row("Exposure", this.range(p.exposure, 0.3, 2.5, 0.05, (v) => this.set("exposure", v), (v) => v.toFixed(2))),
        this.row("The sun turns with the camera", this.check(p.withCamera, (v) => this.set("withCamera", v))),
        this.note("With the camera: each shot lit alike (0° is behind the camera). Without: the sun stays where it is (0° is the front), and a turntable's shadows turn."),
        button("Back to the preset's lights", () => ((this.p = withLightPreset(this.p, this.p.light)), this.keepPrefs(), this.fill())),
      );
    } else if (p.tab === "looks") this.fillLooks();
    else if (p.tab === "shots") this.fillShots();
    else this.fillOutput();
  }

  private fillLooks(): void {
    const b = this.body;
    const doc = this.app.store.doc;
    const looks = looksOf(doc);
    // (A body's own name as given, else its name as the app shows it: "Bryła 1", not "Body 1".)
    const names = new Map((this.app.result?.bodies ?? []).map((x) => [x.id, this.app.store.doc.names?.[x.id] ?? tr(x.name)]));
    const shown = this.app.view.renderables();
    b.append(this.note("How each body looks in pictures (by its material, unless another look is chosen here). Kept in the project."));
    if (!shown.length) b.append(this.note("No body is shown."));
    const put = (id: string, look: { look: string; color?: string } | null) =>
      this.app.store.commit((d) => {
        const next = { ...looksOf(d) };
        if (look) next[id] = look;
        else delete next[id];
        d.render = withRender(d, shotsOf(d), next);
      });
    for (const r of shown) {
      const l = looks[r.id];
      const lookSel = this.select(l?.look ?? "auto", [["auto", "By its material"], ...LOOKS.map((x): [string, string] => [x.id, x.name])], (v) => (put(r.id, v === "auto" && !l?.color ? null : { look: v, ...(l?.color ? { color: l.color } : {}) }), this.fill()));
      const start = l?.color ?? LOOKS.find((x) => x.id === l?.look)?.look.color ?? materialOf(doc, r.id)?.color ?? r.color;
      const col = this.colour(start, (v) => (put(r.id, { look: l?.look ?? "auto", color: v }), this.fill()));
      col.title = "Its colour in pictures";
      const reset = button("", () => (put(r.id, null), this.fill()), "icon-btn rs-mini");
      reset.innerHTML = icons.reset;
      reset.title = "As its material";
      reset.disabled = !l;
      const name = el("span", "rs-label rs-body-name no-tr", names.get(r.id) ?? r.id);
      const row = el("div", "rs-row rs-look");
      const c = el("div", "rs-ctl");
      c.append(lookSel, col, reset);
      row.append(name, c);
      b.append(row);
    }
    if (Object.keys(looks).length) b.append(button("All bodies by their material", () => (this.app.store.commit((d) => (d.render = withRender(d, shotsOf(d), {}))), this.fill())));
  }

  private commitShots(shots: RenderShot[]): void {
    this.app.store.commit((d) => (d.render = withRender(d, shots, looksOf(d))));
    this.fill();
    this.fillActions();
  }

  private fillShots(): void {
    const b = this.body;
    const doc = this.app.store.doc;
    const shots = shotsOf(doc);
    const add = (more: RenderShot[]) => more.length && this.commitShots([...shotsOf(this.app.store.doc), ...more]);
    const bounds = () => {
      const box = this.app.view.bounds();
      if (box.isEmpty()) return null;
      const c = box.getCenter(box.min.clone());
      return { centre: [c.x, c.y, c.z] as [number, number, number], radius: box.min.distanceTo(box.max) / 2 };
    };
    const standard = (ids: string[]) => {
      const bb = bounds();
      if (!bb) return this.app.ui.toast("Nothing to render: no body is shown", "error");
      const taken = new Set(shotsOf(this.app.store.doc).map((s) => s.name));
      // (Named in the app's language - a shot keeps the name it is made with: "Widok z tyłu", not "Back".)
      const VIEW: Record<string, string> = { Front: "Front view", Back: "Back view", Left: "Left view", Right: "Right view", Top: "Top view", Bottom: "Bottom view" };
      const named = ids.map((id) => standardShot(id, bb.centre, bb.radius, nid())).filter((s): s is RenderShot => !!s).map((s) => ({ ...s, name: tr(VIEW[s.name] ?? s.name) }));
      add(named.filter((s) => !taken.has(s.name)));
    };
    /** A new shot's name, in the app's language: "Ujęcie 3". */
    const shotName = () => {
      const taken = new Set(shotsOf(this.app.store.doc).map((s) => s.name));
      for (let i = 1; ; i++) if (!taken.has(tr(`Shot ${i}`))) return tr(`Shot ${i}`);
    };
    const tools = el("div", "rs-buttons");
    tools.append(
      button("Add this view", () => add([shotOfView(this.app.view.cam.savedView(""), nid(), shotName())]), "text-btn primary"),
      button("Add the usual four", () => standard(["iso", "front", "top", "right"])),
      button("From saved views", () => {
        const taken = new Set(shotsOf(this.app.store.doc).map((s) => s.name));
        // (Named as the app shows the view: "Widok 1", not "View 1".)
        const views = this.app.store.doc.views.filter((v) => !taken.has(tr(v.name)));
        if (!views.length) return this.app.ui.toast("No saved view to add (save views with the view cube's menu)");
        add(views.map((v) => shotOfView(v, nid(), tr(v.name))));
      }),
    );
    // (Back to "Add a standard view…" after each pick: a view already among the shots left it showing that view, and
    // the same view picked again - once its shot was deleted - did nothing.)
    const std = this.select("", [["", "Add a standard view…"], ...STANDARD_VIEWS.map((s): [string, string] => [s.id, s.name])], (v) => (v && standard([v]), (std.value = "")));
    b.append(tools, this.row("Standard view", std));
    if (!shots.length) {
      b.append(this.note("No shots yet. A shot keeps a place for the camera in the project: render it again any time, or all the ticked shots at once."));
      return;
    }
    const all = el("div", "rs-buttons");
    all.append(
      button("Tick all", () => this.commitShots(shotsOf(this.app.store.doc).map((s) => ({ ...s, on: true })))),
      button("Tick none", () => this.commitShots(shotsOf(this.app.store.doc).map((s) => ({ ...s, on: false })))),
    );
    b.append(all);
    const list = el("div", "rs-shots");
    shots.forEach((s, i) => {
      const r = el("div", "rs-shot");
      const on = this.check(s.on, (v) => this.commitShots(shotsOf(this.app.store.doc).map((x) => (x.id === s.id ? { ...x, on: v } : x))));
      on.title = "Rendered with the others";
      const name = button(s.name, () => this.app.view.cam.restore(s), "rs-shot-name no-tr");
      name.title = "Show this shot on the view";
      const how = el("span", "rs-shot-how");
      // (Each piece on its own: each is translated.)
      [s.ortho ? "Flat" : "Perspective", s.fit ? "fitted" : "", s.lens ? `${s.lens} mm` : ""].filter(Boolean).forEach((t, k) => how.append(...(k ? [el("span", undefined, " · ")] : []), el("span", undefined, t)));
      const ic = (icon: keyof typeof icons, title: string, run: () => void, disabled = false) => {
        const x = button("", run, "icon-btn rs-mini");
        x.innerHTML = icons[icon];
        x.title = title;
        x.disabled = disabled;
        return x;
      };
      const btns = el("div", "rs-shot-btns");
      btns.append(
        ic("play", "Render this shot", () => void this.run([this.jobOf(s)])),
        ic("camera", "Take the view as it is now", () =>
          this.commitShots(shotsOf(this.app.store.doc).map((x) => (x.id === s.id ? { ...x, ...this.app.view.cam.savedView(x.name), id: x.id, on: x.on, fit: false, lens: x.lens } : x))),
        ),
        ic("rename", "Rename", async () => {
          const n = (await this.app.ui.dialog("Rename the shot", [{ key: "name", label: "Name", value: s.name }]))?.name;
          if (n?.trim()) this.commitShots(shotsOf(this.app.store.doc).map((x) => (x.id === s.id ? { ...x, name: n.trim() } : x)));
        }),
        ic("foldUp", "Earlier", () => {
          const l = [...shotsOf(this.app.store.doc)];
          [l[i - 1], l[i]] = [l[i], l[i - 1]];
          this.commitShots(l);
        }, i === 0),
        ic("trash", "Delete", () => this.commitShots(shotsOf(this.app.store.doc).filter((x) => x.id !== s.id))),
      );
      const lens = this.select(String(s.lens ?? 0), LENSES.map((mm) => [String(mm), mm ? `${mm} mm` : "Lens: as set"]), (v) =>
        this.commitShots(shotsOf(this.app.store.doc).map((x) => (x.id === s.id ? { ...x, lens: Number(v) || undefined } : x))),
      );
      lens.classList.add("rs-shot-lens");
      const fit = el("label", "rs-shot-fit");
      fit.append(
        this.check(!!s.fit, (v) => this.commitShots(shotsOf(this.app.store.doc).map((x) => (x.id === s.id ? { ...x, fit: v } : x)))),
        document.createTextNode("Fitted"),
      );
      const flat = el("label", "rs-shot-fit");
      flat.append(
        this.check(s.ortho, (v) => this.commitShots(shotsOf(this.app.store.doc).map((x) => (x.id === s.id ? { ...x, ortho: v } : x)))),
        document.createTextNode("Flat"),
      );
      const line = el("div", "rs-shot-line");
      line.append(on, name, how);
      const more = el("div", "rs-shot-line rs-shot-more");
      more.append(fit, flat, lens, btns);
      r.append(line, more);
      list.append(r);
    });
    b.append(list);
  }

  private fillOutput(): void {
    const b = this.body;
    const p = this.p;
    b.append(
      this.row("File type", this.select(p.format, [["png", "PNG (exact, can be transparent)"], ["jpeg", "JPEG (small)"], ["webp", "WebP (small, can be transparent)"]], (v) => this.set("format", v as RenderPrefs["format"], true))),
    );
    if (p.format !== "png") b.append(this.row("File quality", this.range(p.jpegQuality, 0.5, 1, 0.01, (v) => this.set("jpegQuality", v), (v) => `${Math.round(v * 100)} %`)));
    b.append(
      this.row("File names", this.select(p.naming, [["shot", "Project - shot"], ["shotDate", "Project - shot - date"], ["number", "Project 001, 002…"]], (v) => this.set("naming", v as RenderPrefs["naming"]))),
      this.row("Caption in the corner", this.check(p.caption, (v) => this.set("caption", v, true))),
    );
    if (p.caption) {
      const t = el("input", "rs-text");
      t.value = p.captionText;
      t.placeholder = this.app.store.doc.name || "Caption";
      t.addEventListener("change", () => this.set("captionText", t.value));
      b.append(this.row("Caption", t));
    }
    b.append(
      this.row("Keep in the gallery", this.check(p.keep, (v) => this.set("keep", v))),
      this.note("The gallery keeps the project's pictures on this device (the newest 80): look at them full size, compare them, save one or many at once."),
      button("Open the gallery", () => void this.openGallery()),
      this.section("Turntable"),
      this.note("The model turning round, a picture every few degrees: as a video and/or its pictures in a ZIP. Starts from the view as it is."),
      this.row("Pictures", this.num(p.turnFrames, 2, 720, 1, (v) => this.set("turnFrames", v, true))),
      this.row("Turn", this.num(p.turnDegrees, -720, 720, 5, (v) => this.set("turnDegrees", v, true), "°")),
      this.row("Pictures a second", this.num(p.turnFps, 1, 60, 1, (v) => this.set("turnFps", v, true))),
    );
    const vk = videoKind();
    const video = this.check(p.turnVideo && !!vk, (v) => this.set("turnVideo", v));
    video.disabled = !vk;
    b.append(this.row(vk ? `Video (${vk[1].toUpperCase()})` : "Video (this browser can't make one)", video), this.row("Pictures in a ZIP", this.check(p.turnZip, (v) => this.set("turnZip", v))));
    const secs = p.turnFrames / Math.max(1, p.turnFps);
    b.append(this.note(`${p.turnFrames} pictures, ${(p.turnDegrees / p.turnFrames).toFixed(1)}° apart: ${secs.toFixed(1)} s of video.`), button("Render the turntable", () => void this.turntable(), "text-btn primary"));
  }

  // ------------------------------------------------------------------ the buttons below

  private fillActions(): void {
    const a = this.actions;
    if (!a) return;
    a.replaceChildren();
    if (this.busy) {
      a.append(el("div", "rs-status", this.status), button("Stop", () => (this.stop = true), "text-btn danger"));
      return;
    }
    const [w, h] = this.size();
    const picked = shotsOf(this.app.store.doc).filter((s) => s.on);
    const one = button(`Render this view (${w} × ${h})`, () => void this.run([this.viewJob()]), "text-btn primary");
    one.innerHTML = `${icons.play}<span>Render this view</span><span class="rs-dim no-tr">${w} × ${h}</span>`;
    const many = button(`Render the ticked shots (${picked.length})`, () => void this.run(picked.map((s) => this.jobOf(s))));
    many.disabled = !picked.length;
    many.title = picked.length ? picked.map((s) => s.name).join(", ") : "Tick shots in Shots";
    a.append(one);
    const row = el("div", "rs-buttons");
    row.append(many, button("Gallery…", () => void this.openGallery()));
    a.append(row);
    if (this.made.length) {
      const row = el("div", "rs-buttons");
      row.append(button(this.made.length > 1 ? "Save the last" : "Save", () => void this.saveMade(this.made.length - 1)));
      if (this.made.length > 1) row.append(button(`Save all ${this.made.length} (ZIP)`, () => void this.saveAll()));
      row.append(button("Copy", () => void this.copy(this.made[this.made.length - 1].canvas)));
      a.append(row);
    }
    if (this.status) a.append(el("div", "rs-status", this.status));
  }

  // ------------------------------------------------------------------ the picture shown

  private size(): [number, number] {
    const c = this.app.view.canvas;
    return pictureSize(this.p, [c.clientWidth || 800, c.clientHeight || 600]);
  }

  private drawThumb(): void {
    const t = this.thumb;
    const g = t.getContext("2d")!;
    const [w, h] = this.current ? [this.current.width, this.current.height] : this.size();
    // The box keeps the picture's shape (at most 16:9 wide or square tall).
    t.width = 320;
    t.height = Math.round(Math.max(120, Math.min(320, (320 * h) / w)));
    g.clearRect(0, 0, t.width, t.height);
    if (!this.current) {
      g.fillStyle = "rgba(255,255,255,0.05)";
      g.fillRect(0, 0, t.width, t.height);
      return;
    }
    const k = Math.min(t.width / w, t.height / h);
    g.drawImage(this.current, (t.width - w * k) / 2, (t.height - h * k) / 2, w * k, h * k);
  }

  private showPicture(c: HTMLCanvasElement): void {
    this.current = c;
    this.drawThumb();
    this.placeBig();
  }

  /** The picture big over the view's free side (as it is made). */
  private placeBig(): void {
    const want = this.p.preview !== "off" && this.current;
    if (!want) {
      this.big?.remove();
      this.big = null;
      this.bigCanvas = null;
      return;
    }
    if (!this.big) {
      this.big = el("div", "render-preview");
      const x = button("", () => (this.set("preview", "off"), this.placeBig()), "icon-btn render-preview-x");
      x.innerHTML = icons.close;
      x.title = "Hide (Picture → Picture over the view)";
      this.bigCanvas = el("canvas");
      this.bigCanvas.title = "Open the picture big";
      this.bigCanvas.addEventListener("click", () => this.current && this.viewMade(this.made.findIndex((m) => m.canvas === this.current)));
      this.big.append(this.bigCanvas, x);
      document.body.append(this.big);
    }
    this.big.classList.toggle("small", this.p.preview === "small");
    const c = this.current!;
    const bc = this.bigCanvas!;
    const maxW = this.p.preview === "small" ? 320 : 900;
    const k = Math.min(1, maxW / c.width);
    bc.width = Math.round(c.width * k);
    bc.height = Math.round(c.height * k);
    const g = bc.getContext("2d")!;
    g.clearRect(0, 0, bc.width, bc.height);
    g.drawImage(c, 0, 0, bc.width, bc.height);
  }

  /** The frame of the picture on the view: what of it will be in the picture. */
  private placeFrame(): void {
    const f = this.frame;
    if (!f) return;
    const r = this.app.view.canvas.getBoundingClientRect();
    const [w, h] = this.size();
    const hide = !this.p.frame || r.width < 10;
    f.hidden = hide;
    if (hide) return;
    Object.assign(f.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    const box = frameIn(r.width, r.height, w / h);
    // A lens of its own: more (or less) than the view shows.
    const persp = (this.app.view.camera as PerspectiveCamera).isPerspectiveCamera && this.p.projection !== "flat";
    const s = persp && this.p.lens ? Math.tan(rad(lensFov(this.p.lens)) / 2) / Math.tan(rad(CameraController.FOV) / 2) : 1;
    const bw = box.w / s;
    const bh = box.h / s;
    Object.assign(this.frameBox.style, { left: `${(r.width - bw) / 2}px`, top: `${(r.height - bh) / 2}px`, width: `${bw}px`, height: `${bh}px` });
    this.frameBox.classList.toggle("fit", this.p.framing === "fit");
    this.frameLabel.textContent = `${w} × ${h}${this.p.framing === "fit" ? " · fitted" : ""}${this.p.lens ? ` · ${this.p.lens} mm` : ""}`;
  }

  // ------------------------------------------------------------------ rendering

  private parts(): RenderPart[] {
    const doc = this.app.store.doc;
    const looks = looksOf(doc);
    const shown = this.app.view.renderables();
    const parts: RenderPart[] = shown.map((r) => {
      const l = looks[r.id];
      const named = l && l.look !== "auto" ? namedLook(l.look, r.color, r.opacity, l.color) : null;
      const base = lookOf(r.color, r.opacity, materialOf(doc, r.id), this.p.finish);
      return { geometry: r.geometry, matrix: r.matrix, look: named ?? (l?.color ? { ...base, color: l.color } : base) };
    });
    // Faces with a look of their own: their colour, or a decal's picture, on the body's surface (its shine kept).
    const byId = new Map(shown.map((r, i) => [r.id, parts[i]]));
    for (const f of this.app.view.renderLooks()) {
      const body = byId.get(f.body);
      if (!body) continue;
      parts.push({ geometry: f.geometry, matrix: f.matrix, look: { ...body.look, color: f.color ?? "#ffffff", transmission: 0, opacity: 1 }, overlay: { image: f.image } });
    }
    return parts;
  }

  private viewAspect(): number {
    const c = this.app.view.canvas;
    return Math.max(1, c.clientWidth) / Math.max(1, c.clientHeight);
  }

  /** A shot's camera, with the studio's projection and lens over it. */
  private cameraOf(v: SavedView, lens?: number): Cam {
    const ortho = this.p.projection === "flat" ? true : this.p.projection === "perspective" ? false : v.ortho;
    const mm = lens || this.p.lens;
    return this.app.view.cam.cameraAt({ ...v, ortho }, this.viewAspect(), mm ? lensFov(mm) : CameraController.FOV);
  }

  private viewJob(): Job {
    // The view's own camera where nothing is changed (its roll kept), else the same place through the studio's lens.
    const plain = this.p.projection === "view" && !this.p.lens;
    return { shot: "View", camera: () => (plain ? this.app.view.camera : this.cameraOf(this.app.view.cam.savedView("View"))), fit: this.p.framing === "fit" };
  }

  private jobOf(s: RenderShot): Job {
    return { shot: s.name, camera: () => this.cameraOf(s, s.lens), fit: this.p.framing === "fit" || !!s.fit };
  }

  private how(): string {
    const q = QUALITY.find((x) => x.id === this.p.quality)?.name ?? "";
    const l = LIGHTS.find((x) => x.id === this.p.light)?.name ?? "";
    return [q, this.p.raytrace ? "ray traced" : "", this.p.style === "photo" ? "" : this.p.style, l, this.p.lens ? `${this.p.lens} mm` : ""].filter(Boolean).join(" · ");
  }

  private progress(text: string, d: number): void {
    this.status = text;
    this.bar.style.width = `${Math.round(d * 100)}%`;
    this.bar.hidden = false;
    const s = this.actions.querySelector(".rs-status");
    if (s) s.textContent = text;
    this.app.ui.setHint(text);
  }

  private async picture(job: Job, label: string, of: [number, number]): Promise<HTMLCanvasElement | null> {
    const p = this.p;
    const [w, h] = this.size();
    const parts = this.parts();
    const doc = this.app.store.doc;
    const [k, n] = of;
    return (p.raytrace ? raytracePicture : renderPicture)(parts, {
      width: w,
      height: h,
      samples: samplesOf(p),
      backdrop: p.backdrop,
      background: p.background,
      background2: p.background2,
      floor: p.floor,
      reflection: p.reflection,
      camera: job.camera(),
      fit: job.fit,
      margin: p.margin,
      style: p.style,
      light: lightingOf(p),
      aperture: p.aperture,
      focus: p.focus,
      caption: p.caption ? p.captionText.trim() || doc.name || "" : undefined,
      progress: (d) => {
        this.progress(`${label} ${Math.round(d * 100)} %`, (k + d) / n);
        return !this.stop && !this.gone;
      },
      preview: (c) => this.showPicture(c),
    });
  }

  private async keep(c: HTMLCanvasElement, shot: string): Promise<void> {
    const mime = mimeOf(this.p.format);
    const e = await keepRender(this.project(), { name: `${this.app.store.doc.name || "Render"} - ${shot}`, shot, width: c.width, height: c.height, mime, thumb: thumbOf(c), how: this.how() }, c.toDataURL(mime, this.p.jpegQuality));
    if (!e) this.app.ui.toast("The gallery is full on this device: the picture was not kept (save it, or delete some in the gallery)", "error");
  }

  private project(): string {
    return this.app.projectKey?.() ?? "unsaved";
  }

  private begin(): boolean {
    if (this.busy) return false;
    if (!this.app.view.renderables().length) {
      this.app.ui.toast("Nothing to render: no body is shown", "error");
      return false;
    }
    this.busy = true;
    this.stop = false;
    this.made = [];
    this.status = "";
    this.fillActions();
    return true;
  }
  private end(text: string): void {
    this.busy = false;
    this.bar.hidden = true;
    this.status = text;
    this.app.ui.setHint(text);
    this.fillActions();
  }

  private async run(jobs: Job[]): Promise<void> {
    if (!jobs.length || !this.begin()) return;
    const t0 = performance.now();
    try {
      for (let k = 0; k < jobs.length; k++) {
        const j = jobs[k];
        const label = jobs.length > 1 ? `${j.shot} (${k + 1} of ${jobs.length})…` : `Rendering ${j.shot}…`;
        const c = await this.picture(j, label, [k, jobs.length]);
        if (this.gone) return;
        if (!c) break;
        this.made.push({ shot: j.shot, canvas: c });
        this.showPicture(c);
        if (this.p.keep) await this.keep(c, j.shot);
        if (this.stop) break;
      }
    } catch (err) {
      this.app.ui.toast(`Could not render: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
    if (this.gone) return;
    const s = ((performance.now() - t0) / 1000).toFixed(1);
    const c = this.current;
    this.end(this.stop ? `Stopped: ${this.made.length} done.` : this.made.length === 1 && c ? `Done: ${c.width} × ${c.height} px in ${s} s. Save it, or turn the view and render again.` : `Done: ${this.made.length} pictures in ${s} s.`);
  }

  private async turntable(): Promise<void> {
    const p = this.p;
    if (!p.turnVideo && !p.turnZip) return this.app.ui.toast("Choose a video or the pictures in a ZIP (or both)", "error");
    const box = this.app.view.bounds();
    if (box.isEmpty()) return this.app.ui.toast("Nothing to render: no body is shown", "error");
    const base = this.app.view.cam.savedView("Turn");
    const c = box.getCenter(box.min.clone());
    const steps = turnSteps(p.turnFrames, p.turnDegrees);
    const jobs = steps.map((deg, k) => this.jobOf({ ...base, id: `t${k}`, on: true, name: `${String(k + 1).padStart(3, "0")}`, target: [c.x, c.y, c.z], azimuth: base.azimuth + rad(deg) }));
    // (Not kept in the gallery one by one: the turntable is its own file.)
    const keep = p.keep;
    this.p = { ...p, keep: false };
    await this.run(jobs);
    this.p = { ...this.p, keep };
    if (this.gone || !this.made.length) return;
    // (Named in the app's language, as exported files are: "Bez nazwy - obrotnica", not "Untitled - turntable".)
    const name = projectFileName(this.app.store.doc.name, "turntable");
    if (p.turnZip) {
      const files = await Promise.all(this.made.map(async (m, i) => ({ name: `${tr("frame")} ${String(i + 1).padStart(3, "0")}.${p.format === "jpeg" ? "jpg" : p.format}`, blob: await canvasBlob(m.canvas, mimeOf(p.format), p.jpegQuality) })));
      saveFile(await zipFiles(files), `${name}.zip`);
    }
    if (p.turnVideo && this.made.length > 1) {
      this.app.ui.setHint("Making the video…");
      this.status = "Making the video…";
      this.fillActions();
      const v = await framesVideo(
        this.made.map((m) => m.canvas),
        p.turnFps,
      );
      if (this.gone) return;
      if (v) saveFile(v.blob, `${name}.${v.ext}`);
      else this.app.ui.toast("This browser can't make a video: save the pictures in a ZIP instead", "error");
      this.end(v ? `Turntable done: ${this.made.length} pictures, a ${v.ext.toUpperCase()} video.` : this.status);
    }
  }

  // ------------------------------------------------------------------ files

  private names(): string[] {
    // (The project and the shot as the app shows them: "Bez nazwy - Widok.png", not "Untitled - View.png".)
    const doc = this.app.store.doc.name;
    const proj = !doc || /^untitled$/i.test(doc) ? tr("Untitled") : doc;
    return uniqueNames(this.made.map((m, i) => fileName(this.p, proj, tr(m.shot), i + 1)));
  }

  private async saveMade(i: number): Promise<void> {
    const m = this.made[i];
    if (!m) return;
    saveFile(await canvasBlob(m.canvas, mimeOf(this.p.format), this.p.jpegQuality), this.names()[i]);
  }

  private async saveAll(): Promise<void> {
    const names = this.names();
    const files = await Promise.all(this.made.map(async (m, i) => ({ name: names[i], blob: await canvasBlob(m.canvas, mimeOf(this.p.format), this.p.jpegQuality) })));
    saveFile(await zipFiles(files), `${projectFileName(this.app.store.doc.name, "renders")}.zip`);
  }

  private async copy(src: HTMLCanvasElement | Blob): Promise<void> {
    try {
      const blob = src instanceof Blob ? src : await canvasBlob(src, "image/png");
      const png = blob.type === "image/png" ? blob : await canvasBlob(await blobCanvas(blob), "image/png");
      await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
      this.app.ui.toast("Copied: paste it where you want it");
    } catch {
      this.app.ui.toast("This browser didn't let the picture be copied: save it instead", "error");
    }
  }

  // ------------------------------------------------------------------ looking at pictures

  /** The pictures just made, big (one after another). */
  private viewMade(start: number): void {
    if (start < 0 || !this.made.length) return;
    const names = this.names();
    openViewer(
      this.made.map((m, i) => ({
        name: names[i],
        info: `${m.canvas.width} × ${m.canvas.height}`,
        src: async () => m.canvas.toDataURL("image/png"),
        save: () => void this.saveMade(i),
        copy: () => void this.copy(m.canvas),
      })),
      start,
    );
  }

  private async openGallery(): Promise<void> {
    await openGallery({
      project: this.project(),
      projectName: this.app.store.doc.name || "Render",
      toast: (t, e) => this.app.ui.toast(t, e ? "error" : undefined),
      ask: (t, n, l) => this.app.ui.ask(t, n, [{ id: "y", label: l, primary: true }]).then((r) => r === "y"),
      askName: async (t, c) => (await this.app.ui.dialog(t, [{ key: "name", label: "Name", value: c }]))?.name ?? null,
      copy: (b) => this.copy(b),
    });
  }

  key(e: KeyboardEvent): boolean {
    if (e.key !== "Escape") return false;
    this.app.setTool(null);
    return true;
  }

  exit(): void {
    this.gone = true;
    this.root?.remove();
    this.root = null;
    this.big?.remove();
    this.big = null;
    this.frame?.remove();
    this.frame = null;
    this.ro?.disconnect();
    window.removeEventListener("resize", this.onResize);
    this.app.ui.showPanel(null);
    this.app.ui.setHint(null);
  }
}

async function blobCanvas(b: Blob): Promise<HTMLCanvasElement> {
  const img = await createImageBitmap(b);
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  c.getContext("2d")!.drawImage(img, 0, 0);
  return c;
}

// ------------------------------------------------------------------ the viewer

interface ViewerItem {
  name: string;
  info?: string;
  src: () => Promise<string | null>;
  save?: () => void;
  copy?: () => void;
  remove?: () => Promise<boolean>;
}

/** Pictures full size: zoom (wheel, pinch, double tap), pan (drag), the previous and next (arrows), save, copy. */
export function openViewer(items: ViewerItem[], start: number): void {
  if (!items.length) return;
  let at = Math.max(0, Math.min(items.length - 1, start));
  const back = el("div", "render-viewer");
  back.tabIndex = -1;
  const top = el("div", "rv-top");
  const name = el("div", "rv-name no-tr");
  const info = el("div", "rv-info no-tr");
  const close = button("", () => done(), "icon-btn");
  close.innerHTML = icons.close;
  close.title = "Close";
  const tools = el("div", "rv-tools");
  top.append(name, info, tools, close);
  const stage = el("div", "rv-stage");
  const img = el("img", "rv-img");
  img.alt = "";
  img.draggable = false;
  stage.append(img);
  const prev = button("‹", () => go(at - 1), "rv-nav rv-prev");
  const next = button("›", () => go(at + 1), "rv-nav rv-next");
  prev.title = "The one before";
  next.title = "The next";
  back.append(top, stage, prev, next);
  document.body.append(back);
  back.focus();

  let zoom = 1;
  let px = 0;
  let py = 0;
  const apply = () => (img.style.transform = `translate(${px}px, ${py}px) scale(${zoom})`);
  const reset = () => ((zoom = 1), (px = py = 0), apply());
  const go = async (i: number) => {
    if (i < 0 || i >= items.length) return;
    at = i;
    const it = items[i];
    name.textContent = it.name;
    info.textContent = `${it.info ?? ""}${items.length > 1 ? `  ·  ${i + 1} / ${items.length}` : ""}`;
    prev.hidden = i === 0;
    next.hidden = i === items.length - 1;
    tools.replaceChildren();
    if (it.save) tools.append(button("Save", it.save));
    if (it.copy) tools.append(button("Copy", it.copy));
    tools.append(button("1:1", () => setZoom(img.naturalWidth / Math.max(1, img.getBoundingClientRect().width / zoom))));
    tools.append(button("Whole", reset));
    if (it.remove)
      tools.append(
        button("Delete", async () => {
          if (!(await it.remove!())) return;
          items.splice(at, 1);
          if (!items.length) return done();
          void go(Math.min(at, items.length - 1));
        }),
      );
    reset();
    img.src = (await it.src()) ?? "";
  };
  const setZoom = (z: number, cx = 0, cy = 0) => {
    const nz = Math.max(0.2, Math.min(16, z));
    // Zoomed about the point (cx, cy) from the stage's middle: it stays where it is.
    px = cx - ((cx - px) * nz) / zoom;
    py = cy - ((cy - py) * nz) / zoom;
    zoom = nz;
    apply();
  };
  const mid = (e: { clientX: number; clientY: number }) => {
    const r = stage.getBoundingClientRect();
    return [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2] as const;
  };
  stage.addEventListener("wheel", (e) => {
    e.preventDefault();
    const [cx, cy] = mid(e);
    setZoom(zoom * Math.exp(-e.deltaY * 0.0015), cx, cy);
  }, { passive: false });
  stage.addEventListener("dblclick", (e) => {
    if (zoom > 1.01) return reset();
    const [cx, cy] = mid(e);
    setZoom(3, cx, cy);
  });
  const ptrs = new Map<number, { x: number; y: number }>();
  let pinch = 0;
  stage.addEventListener("pointerdown", (e) => {
    stage.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      pinch = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });
  stage.addEventListener("pointermove", (e) => {
    const was = ptrs.get(e.pointerId);
    if (!was) return;
    const now = { x: e.clientX, y: e.clientY };
    ptrs.set(e.pointerId, now);
    if (ptrs.size === 1) {
      px += now.x - was.x;
      py += now.y - was.y;
      apply();
    } else if (ptrs.size === 2 && pinch) {
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const [cx, cy] = mid({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 });
      setZoom((zoom * d) / pinch, cx, cy);
      pinch = d;
    }
  });
  const up = (e: PointerEvent) => {
    ptrs.delete(e.pointerId);
    if (ptrs.size < 2) pinch = 0;
  };
  stage.addEventListener("pointerup", up);
  stage.addEventListener("pointercancel", up);
  back.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Escape") done();
    else if (e.key === "ArrowLeft") void go(at - 1);
    else if (e.key === "ArrowRight") void go(at + 1);
    else if (e.key === "+" || e.key === "=") setZoom(zoom * 1.25);
    else if (e.key === "-") setZoom(zoom / 1.25);
    else if (e.key === "0") reset();
  });
  const done = () => back.remove();
  void go(at);
}

// ------------------------------------------------------------------ the gallery

interface GalleryHost {
  project: string;
  projectName: string;
  toast(text: string, error?: boolean): void;
  ask(title: string, note: string, yes: string): Promise<boolean>;
  askName(title: string, current: string): Promise<string | null>;
  copy(b: Blob): Promise<void>;
}

const ext = (mime: string) => (mime === "image/jpeg" ? "jpg" : mime === "image/webp" ? "webp" : "png");
const stamp = (t: number) => new Date(t).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

/** The project's pictures: a grid of them; open one big, tick some to save in one ZIP or delete. */
export async function openGallery(host: GalleryHost): Promise<void> {
  const back = el("div", "dialog-back");
  const box = el("div", "dialog render-gallery");
  const head = el("div", "library-head");
  const title = el("div", "panel-title", "Gallery");
  const x = button("", () => back.remove(), "icon-btn library-close");
  x.innerHTML = icons.close;
  x.title = "Close";
  head.append(title, x);
  const bar = el("div", "rs-buttons rg-bar");
  const grid = el("div", "rg-grid");
  box.append(head, bar, grid);
  back.append(box);
  back.addEventListener("pointerdown", (e) => e.target === back && back.remove());
  box.addEventListener("keydown", (e) => e.key === "Escape" && back.remove());
  document.body.append(back);
  const picked = new Set<string>();
  let list: GalleryEntry[] = [];

  const blobOf = async (e: GalleryEntry) => {
    const d = await renderData(host.project, e.id);
    return d ? dataUrlBlob(d) : null;
  };
  const fileOf = (e: GalleryEntry) => `${e.name.replace(/[\\/:*?"<>|]+/g, "_")}.${ext(e.mime)}`;
  const save = async (e: GalleryEntry) => {
    const b = await blobOf(e);
    if (b) saveFile(b, fileOf(e));
  };
  const remove = async (ids: string[]) => {
    if (!(await host.ask(ids.length > 1 ? `Delete ${ids.length} pictures?` : "Delete this picture?", "They cannot be brought back.", "Delete"))) return false;
    await deleteRenders(host.project, ids);
    ids.forEach((i) => picked.delete(i));
    void fill();
    return true;
  };

  const fillBar = () => {
    bar.replaceChildren();
    const n = picked.size;
    const zip = button(n ? `Save ${n} (ZIP)` : "Save the ticked (ZIP)", async () => {
      const chosen = list.filter((e) => picked.has(e.id));
      const names = uniqueNames(chosen.map(fileOf));
      const files: { name: string; blob: Blob }[] = [];
      for (let i = 0; i < chosen.length; i++) {
        const b = await blobOf(chosen[i]);
        if (b) files.push({ name: names[i], blob: b });
      }
      if (files.length) saveFile(await zipFiles(files), `${projectFileName(host.projectName, "renders")}.zip`);
    }, "text-btn primary");
    zip.disabled = !n;
    const del = button("Delete the ticked", () => void remove([...picked]));
    del.disabled = !n;
    bar.append(
      button(n === list.length && n ? "Tick none" : "Tick all", () => {
        if (picked.size === list.length) picked.clear();
        else list.forEach((e) => picked.add(e.id));
        void fill();
      }),
      zip,
      del,
      el("span", "rs-dim", `${list.length} pictures`),
    );
  };

  const fill = async () => {
    list = await listRenders(host.project);
    for (const id of [...picked]) if (!list.some((e) => e.id === id)) picked.delete(id);
    grid.replaceChildren();
    fillBar();
    if (!list.length) {
      grid.append(el("div", "rs-note", "No pictures yet. Render one: it is kept here (Output → Keep in the gallery)."));
      return;
    }
    list.forEach((e, i) => {
      const card = el("div", "rg-card" + (picked.has(e.id) ? " on" : ""));
      const im = el("img", "rg-thumb");
      im.src = e.thumb;
      im.alt = e.name;
      im.addEventListener("click", () =>
        openViewer(
          list.map((g) => ({
            name: g.name,
            info: `${g.width} × ${g.height} · ${stamp(g.time)}${g.how ? ` · ${g.how}` : ""}`,
            src: () => renderData(host.project, g.id),
            save: () => void save(g),
            copy: () => void blobOf(g).then((b) => b && host.copy(b)),
            remove: () => remove([g.id]),
          })),
          i,
        ),
      );
      const tick = el("input", "rg-tick");
      tick.type = "checkbox";
      tick.checked = picked.has(e.id);
      tick.title = "Tick (to save or delete with others)";
      tick.addEventListener("change", () => {
        if (tick.checked) picked.add(e.id);
        else picked.delete(e.id);
        card.classList.toggle("on", tick.checked);
        fillBar();
      });
      const nm = el("div", "rg-name no-tr", e.name);
      const sub = el("div", "rg-sub no-tr", `${e.width} × ${e.height} · ${stamp(e.time)}`);
      const btns = el("div", "rg-btns");
      const ib = (icon: keyof typeof icons, t: string, run: () => void) => {
        const b = button("", run, "icon-btn rs-mini");
        b.innerHTML = icons[icon];
        b.title = t;
        return b;
      };
      btns.append(
        ib("file", "Save", () => void save(e)),
        ib("copy", "Copy", () => void blobOf(e).then((b) => b && host.copy(b))),
        ib("rename", "Rename", async () => {
          const n = await host.askName("Picture's name", e.name);
          if (n?.trim()) {
            await renameRender(host.project, e.id, n);
            void fill();
          }
        }),
        ib("trash", "Delete", () => void remove([e.id])),
      );
      card.append(im, tick, nm, sub, btns);
      grid.append(card);
    });
  };
  await fill();
}
