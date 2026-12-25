// The drawing workspace: the sheet in the middle; its tools at the left
// (views, dimensions, notes, delete, exit); its properties at the right
// (sheet, scale, projection, title block, dimension style, line widths).
// Tap an edge with a dimension tool and its dimension is there; drag a view,
// a dimension or a note to move it. Everything is saved with the project and
// undoes like any other change. The sheet itself is made in drawingSheet.ts.

import { threadLabel } from "../kernel/threads";
import { fileNameOf, projectFileName } from "../doc/exportName";
import type { DimText, DrawingDim, DrawingMark, DrawingNote, DrawingOptions, DrawingShape, GdtKind, LineType, ProjectDoc, ProjectInfo, ViewOrient } from "../doc/types";
import type { ProjectedView, ViewSpec } from "../kernel/protocol";
import { icons, type IconName } from "../ui/icons";
import { enterPresses } from "../ui/choices";
import { el, textButton, type MenuRow } from "../ui/ui";
import { settings } from "../settings";
import { scaleWord, tr } from "../i18n";
import { sheetLookFilter } from "./sheetLook";
import { textField as typingBox } from "../ui/textField";
import { UNIT_MM } from "../units";
import type { AppContext } from "../tools/tool";
import { measureBodies } from "./bimTool";
import { SheetCamera } from "./sheetCamera";
import { sheetToDXF } from "../io/sheetDxf";
import { zip } from "../io/threemf";
import { partsList, printPage, type PartRow } from "./sheet";
import { openPlot } from "../ui/plot";
import {
  shapeSVG,
  arrangeDims,
  drawnParts,
  drawingsOf,
  putDrawing,
  sheetSettings,
  sheetViewSpecs,
  isOverall,
  isAutoDim,
  autoDims,
  overallDims,
  annId,
  drawingOptions,
  drawingSVG,
  dateText,
  edgeAt,
  extent,
  fromPaper,
  moveKey,
  nextLetter,
  outward,
  placeDir,
  pointAt,
  scaleLabel,
  SCALES,
  extraName,
  cloudPath,
  cloudPolyPath,
  GDT_NAMES,
  WELD_NAMES,
  holeRows,
  lengthText,
  isIsoView,
  minMax,
  ORIENTS,
  ownIds,
  SHEETS,
  type Ent,
  sheetSize,
  spacedOffset,
  specOf,
  toPaper,
  VIEW_NAMES,
  VIEW_SPECS,
  type EdgeHit,
  type Layout,
  type Opts,
  type SheetSize,
  dimValue,
} from "./drawingSheet";
import { zone } from "../doc/iso286";

type ToolId =
  | "length"
  | "distance"
  | "pointLine"
  | "lineLine"
  | "angle"
  | "angle3"
  | "arcAngle"
  | "minmax"
  | "radius"
  | "diameter"
  | "note"
  | "section"
  | "detail"
  | "base"
  | "projection"
  | "center"
  | "cline"
  | "clineLines"
  | "cross"
  | "leader"
  | "polyline"
  | "spline"
  | "cloud"
  | "surface"
  | "datum"
  | "fcf"
  | "weld"
  | "baseline"
  | "chain"
  | "ordinate"
  | "arcLength"
  | "holeNote"
  | "holeTable"
  | "aux"
  | "crop"
  | "breakView"
  | "brokenOut";
/** The tools that draw by hand on the sheet, a point at a time. */
const SHAPE_TOOLS: ToolId[] = ["leader", "polyline", "spline", "cloud", "surface", "datum", "fcf", "weld"];
/** The symbols put on a leader: the point it points at, then where the symbol goes. */
const SYMBOL_TOOLS: ToolId[] = ["surface", "datum", "fcf", "weld"];
type SymbolKind = "surface" | "datum" | "fcf" | "weld";
const TOOL_HINT: Record<ToolId, string> = {
  arcAngle: "Tap an arc for the angle it goes round",
  minmax: "Tap a point, an edge or a circle, then another: the distance between them (nearest; Max in the bar for the farthest)",
  base: "Tap where the view goes",
  projection: "Tap the view to project from (not an isometric one or a detail)",
  length: "Tap a straight edge to dimension its length",
  distance: "Tap a point (a corner, the middle of an edge, a centre), then another: the distance between them",
  pointLine: "Tap a point, then a straight edge: the distance square to it",
  lineLine: "Tap a straight edge, then one parallel to it: the distance between them",
  angle: "Tap a straight edge, then another: the angle between them",
  angle3: "Tap a point, then the corner the angle is at, then another point",
  radius: "Tap a circle or an arc for its radius",
  diameter: "Tap a circle or an arc for its diameter",
  note: "Tap an edge for a note that points at it, or the empty paper for a note on its own",
  section: "Tap where the cut line starts on a view (corners, middles and centres snap)",
  detail: "Tap the middle of the area to show bigger",
  center: "Tap a circle or an arc for its centre mark",
  cline: "Tap a point, then another: a centreline through them",
  clineLines: "Tap a straight edge, then the one opposite it: the centreline between them",
  cross: "Tap a straight edge, then another: a mark where they'd meet (a rounded corner's sharp corner)",
  leader: "Tap where the arrow points, then where it bends and ends - Enter, Finish (or a double tap) to write its words",
  polyline: "Tap point after point - Finish (or a double tap) ends the line",
  spline: "Tap the points the curve goes through - Finish (or a double tap) ends it",
  cloud: "Tap one corner of the area to mark, then the opposite one (or drag across it): a revision cloud round it, shown as you go",
  surface: "Tap the edge the surface texture is for, then where the symbol goes (a double tap: on the edge itself)",
  datum: "Tap the feature that is the datum, then where its letter goes",
  fcf: "Tap what the tolerance is for, then where its frame goes",
  weld: "Tap the joint the weld is at, then where its reference line starts",
  baseline: "Tap a straight dimension to start from, then point after point: each measured from its first point",
  chain: "Tap a straight dimension to start from, then point after point: each measured from the one before",
  ordinate: "Tap the origin (0, 0) on a view, then point after point: each one's distance from it",
  arcLength: "Tap an arc for its length",
  holeNote: "Tap a hole (a circle) for a note of its size and how many there are",
  holeTable: "Tap the origin on a view, then where the table goes: its holes tagged and listed with where they are",
  aux: "Tap a slanted straight edge on a view (the face seen edge on), then where its auxiliary view goes",
  crop: "Tap one corner of what to keep of a view, then the opposite corner",
  breakView: "Tap where the stretch to take out of a long view starts, then where it ends (across: an upright break; up and down: a level one)",
  brokenOut: "Tap round the area to cut open on a view, point by point - tap the first point again to close it",
};
/** What a tool asks for (a cloud: as it is drawn now). */
const hintOf = (t: ToolId): string => (t === "cloud" ? CLOUD_HINT[cloudModeNow] : TOOL_HINT[t]);
let cloudModeNow: keyof typeof CLOUD_HINT = "rect";
/** A revision cloud's ways of being drawn (as AutoCAD's REVCLOUD): a box, a polygon, freehand. */
const CLOUD_HINT = {
  rect: "Tap one corner of the area to mark, then the opposite one (or drag across it): a revision cloud round it, shown as you go",
  poly: "Tap the corners of the area one by one - Finish (Enter, a double tap) closes the cloud",
  free: "Press and draw round the area - the cloud closes where you let go",
};

type P2 = [number, number];
/** A point or an edge picked on a view, on the way to a dimension, a section, a centreline. */
type Pick = { view: string; p: P2; line?: { a: P2; b: P2 }; ent?: Ent };
const sub2 = (a: P2, b: P2): P2 => [a[0] - b[0], a[1] - b[1]];
const len2 = (a: P2) => Math.hypot(a[0], a[1]);
const unit2 = (a: P2): P2 => {
  const l = len2(a) || 1;
  return [a[0] / l, a[1] / l];
};
/** The point of the line through a and b nearest p. */
const foot = (p: P2, a: P2, b: P2): P2 => {
  const ab = sub2(b, a);
  const t = ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1]) / (ab[0] * ab[0] + ab[1] * ab[1] || 1);
  return [a[0] + ab[0] * t, a[1] + ab[1] * t];
};
const cross2 = (a: P2, b: P2) => a[0] * b[1] - a[1] * b[0];
/** Two edges this close to parallel (sin of 1°) are taken as parallel. */
const PARALLEL = Math.sin(Math.PI / 180);

/** The drawing open last (Drawings opens it again). */
let lastOpened: string | null = null;

/**
 * A drawing of the project: `which` (an id), or "new" for one more, or the
 * one open last (else the first; a project with none: its first, new).
 */
export async function openDrawing(app: AppContext, which?: string): Promise<void> {
  document.querySelector(".bim-sheet")?.remove();
  const store = app.store;
  const existing = drawingsOf(store.doc);
  // Bodies picked as Drawings is tapped: their drawing (the one of just them; a new one if there's none).
  const picked = which ? [] : [...new Set(app.selection.flatMap((s) => ("body" in s ? [s.body] : [])))];
  const bodyName = (id: string) => store.doc.names?.[id] ?? app.view.bodyList.find((b) => b.id === id)?.name ?? "Body";
  const pickedTitle = picked.length ? picked.map(bodyName).join(", ") : "";
  const ofPicked = picked.length ? existing.find((d) => d.bodies?.length === picked.length && picked.every((id) => d.bodies!.includes(id))) : undefined;
  const want = which === "new" ? null : picked.length ? (ofPicked ?? null) : (existing.find((d) => d.id === (which ?? lastOpened)) ?? existing[0] ?? null);
  /** Which drawing this is. */
  const current = want?.id ?? annId("drawing");
  // Picked bodies with no drawing of their own, beside other drawings: one made now, set out like the last one.
  if (!want && picked.length && existing.length) {
    const like = existing.find((d) => d.id === lastOpened) ?? existing[existing.length - 1];
    store.commit((d) => putDrawing(d, current, { ...sheetSettings(like), title: pickedTitle, bodies: picked }));
    app.ui.toast(`A new drawing of ${pickedTitle}`);
  }
  lastOpened = current;
  const curDrawing = (): DrawingOptions | undefined => drawingsOf(store.doc).find((d) => d.id === current);

  // A new drawing: its preferences asked first (and nothing kept if they're cancelled).
  const fresh = !curDrawing();
  /** A new drawing: its own title to start with (the picked bodies', or the project's and its number). */
  const startTitle = fresh ? pickedTitle || (existing.length ? `${store.doc.name && store.doc.name !== "Untitled" ? store.doc.name : tr("Untitled")} ${existing.length + 1}` : undefined) : undefined;

  // ---- The workspace
  const back = el("div", "bim-sheet bim-drawing");
  const bar = el("div", "bim-sheet-bar");
  const name = el("span", "bim-sheet-name", "Drawing");
  // "Drawing · its title": the word in the app's language, the title as it was typed. (Together they were one text,
  // and a title with no Polish of its own left "Drawing" in English as well.)
  const showName = (title: string) => name.replaceChildren(el("span", "", "Drawing"), el("span", "no-tr", ` · ${title}`));
  const print = el("button", "text-btn", "Print / PDF");
  const svgBtn = el("button", "text-btn", "SVG");
  const dxfBtn = el("button", "text-btn", "DXF");
  dxfBtn.title = "This drawing as a DXF file (for CAD programs)";
  const propsBtn = el("button", "text-btn on", "Properties");
  const toolsBtn = el("button", "text-btn on bim-tools-btn", "Tools");
  toolsBtn.title = "Show or hide the tools at the left (or swipe from the left edge)";
  const close = el("button", "bim-close");
  close.innerHTML = icons.close;
  close.title = "Exit Drawing";
  close.setAttribute("aria-label", "Exit Drawing");
  const lookBtn = el("button", "text-btn bim-look-btn");
  lookBtn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/></svg>';
  lookBtn.title = "The sheet's colours on the screen (printing and files stay black on white)";
  bar.append(toolsBtn, name, print, svgBtn, dxfBtn, lookBtn, propsBtn, close);
  const work = el("div", "bim-dwork");
  const tools = el("div", "bim-dtools");
  const stage = el("div", "bim-dstage");
  const paper = el("div", "bim-drawing-paper");
  const hint = el("div", "bim-dhint");
  hint.hidden = true;
  stage.append(paper, hint);
  const props = el("div", "bim-props");
  work.append(tools, stage, props);
  // ---- The tools at the left fold away and come back: the Tools button, a tab at the sheet's left edge, a swipe
  // from that edge (or back over the tools). A narrow screen folds them while a tool is used and brings them back
  // when it is done.
  const narrowScreen = () => window.matchMedia("(max-width: 700px)").matches || document.documentElement.dataset.screen === "phone";
  const toolsTab = el("button", "bim-dtools-tab");
  toolsTab.innerHTML = "›";
  toolsTab.title = "Tools";
  stage.append(toolsTab);
  /** The drawing closed: what it listened to on the window is let go of. */
  const closed = new AbortController();
  const setToolsShown = (show: boolean) => {
    work.classList.toggle("tools-folded", !show);
    toolsBtn.classList.toggle("on", show);
  };
  toolsBtn.addEventListener("click", () => setToolsShown(work.classList.contains("tools-folded")));
  toolsTab.addEventListener("click", () => setToolsShown(true));
  {
    let swipe: { x: number; y: number; open: boolean } | null = null;
    const down = (open: boolean) => (e: PointerEvent) => {
      const r = stage.getBoundingClientRect();
      if (open && e.clientX - r.left > 24) return;
      swipe = { x: e.clientX, y: e.clientY, open };
    };
    stage.addEventListener("pointerdown", down(true), true);
    tools.addEventListener("pointerdown", down(false), true);
    // (Off the window as the drawing closes: each one closed was held by them, with all it showed.)
    window.addEventListener("pointermove", (e) => {
      if (!swipe) return;
      const dx = e.clientX - swipe.x;
      if (Math.abs(e.clientY - swipe.y) > 40) return void (swipe = null);
      if (swipe.open && dx > 40) (setToolsShown(true), (swipe = null));
      else if (!swipe.open && dx < -50) (setToolsShown(false), (swipe = null));
    }, { signal: closed.signal });
    window.addEventListener("pointerup", () => (swipe = null), { signal: closed.signal });
  }

  // ---- The sheet's colours on the screen: as the app's theme (dark: light lines on a dark sheet), white paper,
  // dark, blueprint, or two colours of one's own. Only what is shown changes - printing, PDF, SVG and DXF stay
  // black on white. (An SVG filter maps white to the paper's colour and black to the lines'.)
  const applyLook = () => {
    const look = settings.value.sheetLook;
    const th = document.documentElement.dataset.theme;
    const dark = th !== "light";
    const pair: [string, string] | null =
      look === "paper" ? null
      : look === "dark" || (look === "theme" && dark) ? [th === "amoled" ? "#050505" : "#1e2126", "#e4e7ec"]
      : look === "blueprint" ? ["#0f3460", "#e8f1ff"]
      : look === "custom" ? [settings.value.sheetPaper, settings.value.sheetInk]
      : null;
    sheetLookFilter(pair);
    paper.classList.toggle("sheet-tinted", !!pair);
  };
  applyLook();
  const onLook = () => applyLook();
  settings.onChange(onLook);
  lookBtn.addEventListener("click", (e) => {
    const r = lookBtn.getBoundingClientRect();
    const LOOKS: [typeof settings.value.sheetLook, string][] = [["theme", "As the app's theme"], ["paper", "White paper"], ["dark", "Dark"], ["blueprint", "Blueprint"], ["custom", "My own colours…"]];
    app.ui.menu(r.left, r.bottom + 4, LOOKS.map(([k, label]) => ({
      label,
      checked: settings.value.sheetLook === k,
      run: () => {
        if (k !== "custom") return void (settings.set("sheetLook", k), applyLook());
        void pickColours();
      },
    })));
    e.stopPropagation();
  });
  const pickColours = async () => {
    const paperC = document.createElement("input");
    paperC.type = "color";
    paperC.value = settings.value.sheetPaper;
    const inkC = document.createElement("input");
    inkC.type = "color";
    inkC.value = settings.value.sheetInk;
    const live = () => (settings.set("sheetPaper", paperC.value), settings.set("sheetInk", inkC.value), settings.set("sheetLook", "custom"), applyLook());
    paperC.addEventListener("input", live);
    inkC.addEventListener("input", live);
    await form("The sheet's colours", [["Paper", paperC], ["Lines and text", inkC]], "Only on the screen: printing and files stay black on white.");
    live();
  };
  back.append(bar, work);
  document.body.append(back);
  paper.append(el("div", "bim-sub", "Drawing the views…"));

  // ---- Zoom and move round the sheet: the wheel or two fingers zoom where
  // they are; dragging the empty paper (or with the middle or right button)
  // moves it; a double tap on the empty paper goes closer there, or back to
  // all of it. Only the SVG's viewBox changes (the sheet isn't drawn again).
  const camera = new SheetCamera();
  const zoomBox = el("div", "bim-dzoom");
  const zoomOut = el("button", "bim-dzoom-btn", "−");
  const zoomLabel = el("button", "bim-dzoom-btn bim-dzoom-fit", "100%");
  const zoomIn = el("button", "bim-dzoom-btn", "+");
  zoomOut.title = "Zoom out (−)";
  zoomLabel.title = "All of the sheet (F)";
  zoomIn.title = "Zoom in (+)";
  zoomBox.append(zoomOut, zoomLabel, zoomIn);
  stage.append(zoomBox);
  const applyCamera = () => {
    paper.querySelector("svg")?.setAttribute("viewBox", camera.viewBox());
    zoomLabel.textContent = `${Math.round(camera.ratio() * 100)}%`;
    placeHandle();
    drawHover();
  };
  /** A screen point (px) in the paper's area. */
  const local = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = paper.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const copyCamera = () => Object.assign(new SheetCamera(), { vw: camera.vw, vh: camera.vh, W: camera.W, H: camera.H, z: camera.z, cx: camera.cx, cy: camera.cy });
  let glide = 0;
  /** To another zoom smoothly (a fifth of a second). */
  const glideTo = (to: { z: number; cx: number; cy: number }, fitted = false) => {
    cancelAnimationFrame(glide);
    const from = camera.state;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 180);
      camera.blend(from, to, 1 - Math.pow(1 - k, 3));
      camera.fitted = fitted && k === 1;
      applyCamera();
      if (k < 1) glide = requestAnimationFrame(step);
    };
    glide = requestAnimationFrame(step);
  };
  const fitAll = () => {
    const c = copyCamera();
    c.fit();
    glideTo(c.state, true);
  };
  const zoomBy = (k: number, at: [number, number] = [camera.vw / 2, camera.vh / 2]) => {
    const c = copyCamera();
    c.zoomAt(at[0], at[1], k);
    glideTo(c.state);
  };
  zoomOut.addEventListener("click", () => zoomBy(1 / 1.5));
  zoomIn.addEventListener("click", () => zoomBy(1.5));
  zoomLabel.addEventListener("click", fitAll);
  /** The area's exact size (not rounded to whole pixels: the paper under the cursor would creep). */
  const sizeCamera = () => {
    const r = paper.getBoundingClientRect();
    camera.resize(r.width, r.height);
  };
  const resized = new ResizeObserver(() => {
    sizeCamera();
    applyCamera();
  });
  resized.observe(paper);
  paper.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      cancelAnimationFrame(glide);
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const at = local(e);
      // A touchpad swiped sideways moves the sheet; a wheel (or a touchpad pinch: ctrl) zooms, about 8 % a notch.
      if (!e.ctrlKey && !e.metaKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) camera.panBy(-e.deltaX * unit, -e.deltaY * unit);
      else camera.zoomAt(at[0], at[1], Math.exp(-e.deltaY * unit * (e.ctrlKey ? 0.01 : 0.0008)));
      applyCamera();
    },
    { passive: false },
  );
  // The right button moves the sheet (no menu).
  paper.addEventListener("contextmenu", (e) => e.preventDefault());

  // ---- A picked view: a handle in its middle to move it by, and its scale
  // under it (tap for the list). Screen-sized, whatever the zoom; it rides
  // on the paper (put back after each redraw) and follows the camera.
  const handle = el("div", "bim-dhandle");
  const grip = el("div", "bim-dhandle-grip");
  grip.innerHTML = icons.move;
  grip.title = "Drag to move the view";
  const chip = el("select", "bim-dhandle-scale");
  chip.title = "The view's scale";
  handle.append(grip, chip);
  handle.hidden = true;
  const placeHandle = () => {
    const id = !tool && selected?.startsWith("view:") ? selected.slice(5) : null;
    const p = id ? layout?.views.find((x) => x.id === id) : undefined;
    if (!p) {
      handle.hidden = true;
      return;
    }
    const r = extent(p);
    const [x, y] = camera.toScreen((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2);
    handle.hidden = false;
    handle.style.transform = `translate(${x}px, ${y}px)`;
  };

  let views = new Map<string, ProjectedView>();
  /** The views as on the sheet (cropped, broken, sections broken out): what is picked and measured on. */
  let onSheet = new Map<string, ProjectedView>();
  let parts: PartRow[] = [];
  let allParts: PartRow[] = [];
  let layout: Layout | null = null;
  let tool: ToolId | null = null;
  let selected: string | null = null;
  let picks: Pick[] = [];
  /** The points of a line being drawn by hand (paper mm). */
  let shapePts: P2[] = [];
  /** While dragging: the drawing as it would be (committed when let go). */
  let draft: DrawingOptions | null = null;
  /** Where each item number's circle is drawn now (dragged from there). */
  let balloonsNow: { id: string; x: number; y: number }[] = [];
  /** Where the one being dragged started. */
  let balloonFrom: [number, number] | null = null;
  const date = new Date();
  /** The sheet as printed or saved (made then: each redraw needn't). */
  const sheetOut = () => drawingSVG({ doc: docNow(), views, parts, date }).svg;

  /** The project as this drawing sees it: this drawing as its one (while dragging: as it would be). */
  const docNow = (): ProjectDoc => ({ ...store.doc, drawing: draft ?? curDrawing() ?? (startTitle ? { title: startTitle } : {}) });
  const opts = (): Opts => drawingOptions(docNow());
  const set = (patch: Partial<DrawingOptions>) =>
    store.commit((d) => {
      const now = drawingsOf(d).find((x) => x.id === current) ?? (startTitle ? { title: startTitle } : {});
      const next: DrawingOptions = { ...now, ...patch };
      for (const k of Object.keys(next) as (keyof DrawingOptions)[]) if (next[k] === undefined) delete next[k];
      putDrawing(d, current, next);
    });

  const shut = () => {
    closed.abort();
    settings.offChange(onLook);
    resized.disconnect();
    cancelAnimationFrame(glide);
    back.remove();
    window.removeEventListener("keydown", onKey, true);
    off();
  };
  close.addEventListener("click", shut);

  // ---- Kernel: the views of the bodies drawn.
  /** The model the views are drawn from (its steps, variables and hidden bodies), and which drawing of them is the latest. */
  const modelKey = () => JSON.stringify([store.doc.features, store.doc.variables, store.doc.hidden]);
  let drawnFrom = "";
  let loading = 0;
  const load = async () => {
    const gen = ++loading;
    drawnFrom = modelKey();
    paper.innerHTML = "";
    const status = el("div", "bim-sub", "Measuring the bodies…");
    paper.append(status);
    try {
      const props = await measureBodies(app);
      if (gen !== loading) return;
      allParts = partsList(app, props);
      parts = drawnParts(allParts, opts().bodies);
      if (!parts.length && allParts.length) {
        // (Made for bodies that were all deleted or hidden since: every body was drawn instead.)
        paper.innerHTML = "";
        const all = el("button", "text-btn", "Draw all");
        all.addEventListener("click", () => (set({ bodies: undefined }), void load()));
        paper.append(el("div", "bim-sub", "The bodies this drawing was made for are deleted or hidden: show them again, or draw all the bodies."), all);
        return;
      }
      if (!parts.length) {
        paper.innerHTML = "";
        paper.append(el("div", "bim-sub", "No bodies to draw: make one first (hidden bodies are left off the drawing)."));
        return;
      }
      views = new Map();
      failed.clear();
      // One view at a time, saying how far it got (a big assembly takes seconds a view).
      const first = wanted();
      const list = first.length ? first : VIEW_SPECS.slice(0, 1);
      const got: ProjectedView[] = [];
      for (const [i, v] of list.entries()) {
        status.textContent = `Drawing the views: ${i + 1} of ${list.length}…`;
        got.push(...(await app.kernel.drawing(store.doc.features as never, [v], parts.map((p) => p.id))));
        if (gen !== loading) return;
      }
      views = new Map(got.map((v) => [v.id, v]));
      sayUncut(got);
      drawnAs.clear();
      for (const v of list) drawnAs.set(v.id, JSON.stringify(v));
    } catch (err) {
      if (gen !== loading) return;
      paper.innerHTML = "";
      paper.append(el("div", "bim-sub", `The views could not be drawn: ${err instanceof Error ? err.message : String(err)}`));
      return;
    }
    render();
  };

  // ---- Only the views the sheet shows are drawn (a big assembly takes seconds
  // a view); one switched on later, the other side view, a section, is drawn then.
  const failed = new Set<string>();
  /** What each drawn view was drawn as (a section flipped is drawn again). */
  const drawnAs = new Map<string, string>();
  let fetching = false;
  /** Bodies a section could not cut are not in it: said, by name. */
  const sayUncut = (got: ProjectedView[]) => {
    const names = [...new Set(got.flatMap((v) => v.uncut ?? []))].map((id) => parts.find((p) => p.id === id)?.name ?? id);
    if (names.length) app.ui.toast(`Not in the section, it could not be cut there: ${names.join(", ")}. Move the cut a little`, "error");
  };
  const wanted = (): ViewSpec[] => sheetViewSpecs(opts());
  const fetchMissing = async () => {
    const miss = wanted().filter((v) => (!views.has(v.id) || drawnAs.get(v.id) !== JSON.stringify(v)) && !failed.has(JSON.stringify(v)));
    if (!miss.length || fetching) return;
    fetching = true;
    const of = views;
    name.textContent = `Drawing · ${opts().title} · drawing the views…`;
    try {
      const got = await app.kernel.drawing(store.doc.features as never, miss, parts.map((p) => p.id));
      if (of !== views) return;
      for (const v of got) views.set(v.id, v);
      sayUncut(got);
      for (const v of miss) drawnAs.set(v.id, JSON.stringify(v));
    } catch {
      for (const v of miss) failed.add(JSON.stringify(v));
    } finally {
      fetching = false;
    }
    if (of === views) render();
    else void fetchMissing();
  };

  // ---- The sheet
  /** The dimensions put on by hand that no longer fit what their view shows (drawn in red). */
  let looseNow: string[] = [];
  const render = () => {
    if (!views.size) return;
    void fetchMissing();
    const doc = docNow();
    const made = drawingSVG({ doc, views, parts, date, interactive: true, selected });
    onSheet = made.views;
    layout = made.layout;
    balloonsNow = made.balloons;
    if (made.loose.length > looseNow.length && !tool) {
      const n = made.loose.length;
      app.ui.toast(`${n === 1 ? "A dimension in red no longer fits" : `${n} dimensions in red no longer fit`} the model: delete ${n === 1 ? "it and put it" : "them and put them"} on again`);
    }
    looseNow = made.loose;
    paper.innerHTML = made.svg;
    const s = paper.querySelector("svg");
    if (s) {
      // The sheet fills the area; what of it is seen is the camera's.
      const vb = s.viewBox.baseVal;
      camera.setSheet(vb.width, vb.height);
      if (camera.vw <= 1) sizeCamera();
      s.setAttribute("width", "100%");
      s.setAttribute("height", "100%");
      s.setAttribute("preserveAspectRatio", "xMidYMid meet");
      s.classList.add("bim-drawing-svg");
      paper.append(handle);
      applyCamera();
    }
    if (!fetching) showName(drawingOptions(doc).title);
    // Its number or its words are what a dimension or a note is grabbed by: a see-through pad round each, a finger
    // wide on the screen (the text of a dimension is 3 mm tall on the paper - a few pixels with the sheet all in view).
    if (s) {
      const pad = Math.max(1.2, tolerance() * 0.6);
      for (const g of Array.from(s.querySelectorAll<SVGGElement>("[data-ann]"))) {
        for (const tx of Array.from(g.querySelectorAll<SVGTextElement>("text"))) {
          let b: DOMRect;
          try {
            b = tx.getBBox();
          } catch {
            continue;
          }
          if (!b.width && !b.height) continue;
          const r = document.createElementNS("http://www.w3.org/2000/svg", "rect");
          r.setAttribute("x", String(b.x - pad));
          r.setAttribute("y", String(b.y - pad));
          r.setAttribute("width", String(b.width + pad * 2));
          r.setAttribute("height", String(b.height + pad * 2));
          r.setAttribute("fill", "transparent");
          r.setAttribute("class", "bim-ann-pad");
          const tf = tx.getAttribute("transform");
          if (tf) r.setAttribute("transform", tf);
          tx.before(r);
        }
      }
    }
    if (s) s.insertAdjacentHTML("beforeend", picksSVG());
    hoverKey = "";
    drawHover();
    if (!draft) (renderTools(), renderProps(), showSelection());
  };
  /** What the tool has picked so far, shown on the sheet. */
  const picksSVG = (): string => {
    if (tool && SHAPE_TOOLS.includes(tool) && shapePts.length) {
      const kind = tool === "leader" ? "leader" : tool === "spline" ? "spline" : tool === "cloud" && shapePts.length > 2 ? "cloud" : "line";
      const dots = tool === "cloud" && cloudMode === "free" ? "" : shapePts.map((P) => `<circle cx="${P[0]}" cy="${P[1]}" r="0.8" fill="#1a73e8"/>`).join("");
      return (shapePts.length > 1 ? shapeSVG({ id: "draft", kind, pts: shapePts, ...(kind === "cloud" ? { arc: cloudArc } : {}) }, 0.35, "#1a73e8") : "") + dots;
    }
    if (!tool || !picks.length || !layout) return "";
    const at = (k: Pick) => {
      const p = layout!.views.find((v) => v.id === k.view);
      return p ? toPaper(p, k.p) : null;
    };
    const blue = `stroke="#1a73e8" stroke-width="0.5" fill="none"`;
    let out = "";
    if (tool === "detail" && picks.length === 2) {
      const c = at(picks[0]);
      const p = layout.views.find((v) => v.id === picks[0].view);
      if (c && p) out += `<circle cx="${c[0]}" cy="${c[1]}" r="${picks[1].p[0] * p.s}" ${blue} stroke-dasharray="2 1"/>`;
    }
    if ((tool === "brokenOut" || tool === "crop" || tool === "breakView") && picks.length >= 2) {
      const pts = picks.map(at).filter((x): x is [number, number] => !!x);
      if (tool === "crop") out += `<rect x="${Math.min(pts[0][0], pts[1][0])}" y="${Math.min(pts[0][1], pts[1][1])}" width="${Math.abs(pts[1][0] - pts[0][0])}" height="${Math.abs(pts[1][1] - pts[0][1])}" ${blue} stroke-dasharray="2 1"/>`;
      else out += `<path d="${pts.map((P, i) => `${i ? "L" : "M"}${P[0]} ${P[1]}`).join("")}" ${blue}/>`;
    }
    if (tool === "section" && picks.length === 2) {
      const a = at(picks[0]);
      const b = at(picks[1]);
      if (a && b) out += `<path d="M${a[0]} ${a[1]}L${b[0]} ${b[1]}" ${blue} stroke-dasharray="4 1 1 1"/>`;
    }
    for (const k of picks) {
      if (tool === "detail" && k === picks[1]) continue;
      const p = layout.views.find((v) => v.id === k.view);
      if (k.line && p) {
        const a = toPaper(p, k.line.a);
        const b = toPaper(p, k.line.b);
        out += `<path d="M${a[0]} ${a[1]}L${b[0]} ${b[1]}" stroke="#1a73e8" stroke-width="0.8"/>`;
      } else {
        const c = at(k);
        if (c) out += `<circle cx="${c[0]}" cy="${c[1]}" r="1" fill="#1a73e8"/>`;
      }
    }
    return out;
  };
  const off = store.onChange(() => {
    if (draft) return;
    // The model changed under the sheet (Ctrl+Z here undoes a modelling step too): its views drawn again. They were
    // left as they were, showing what had been undone until the drawing was opened again.
    if (drawnFrom && modelKey() !== drawnFrom) return void load();
    render();
  });

  // ---- Where the pointer is on the paper (mm)
  const sheetPoint = (e: { clientX: number; clientY: number }): [number, number] | null => {
    const s = paper.querySelector("svg");
    const m = s?.getScreenCTM();
    if (!s || !m) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return [p.x, p.y];
  };
  /** A point on the paper, on the screen. */
  const clientOf = (q: P2): P2 => {
    const m = paper.querySelector("svg")?.getScreenCTM();
    if (!m) return [0, 0];
    const p = new DOMPoint(q[0], q[1]).matrixTransform(m);
    return [p.x, p.y];
  };
  /** 12 screen pixels, in mm on the paper. */
  const tolerance = () => 12 / camera.z;

  // ---- Tapping and dragging on the sheet
  let frame = 0;
  let drag: { id: number; x: number; y: number; target: string; moved: boolean; start: DrawingOptions; tap?: { q: P2; e: PointerEvent } } | null = null;
  /** The fingers (or the mouse) down on the paper, where they are (px). */
  const fingers = new Map<number, [number, number]>();
  let pinch: { d: number; mid: [number, number] } | null = null;
  let pan: { id: number; x: number; y: number; moved: boolean; deselect: boolean; ann?: string; cx?: number; cy?: number; right?: boolean } | null = null;
  /** A revision cloud drawn by a press dragged across (a finger has no hover): its first corner put down at the press. */
  let cloudPress: { id: number; x: number; y: number } | null = null;
  /** How the next revision cloud is drawn (a box, a polygon, freehand), and how long its arcs are. */
  let cloudMode: keyof typeof CLOUD_HINT = cloudModeNow;
  const setCloudMode = (m: keyof typeof CLOUD_HINT) => ((cloudMode = cloudModeNow = m), (shapePts = []), showHint(hintOf("cloud")), render());
  let cloudArc = 5;
  /** A cloud being drawn freehand: the press drawing it. */
  let freehand: number | null = null;
  /** A leader getting another arrow (as AutoCAD's Add Leader): the next tap is where it points. */
  let addingLeader: string | null = null;
  /** Leaders being lined up with one (as AutoCAD's MLEADERALIGN): their words in a column or a row with its. */
  let aligning: { ref: string; how: "column" | "row" } | null = null;
  /** A distance measured aligned, across only or up and down only (as AutoCAD's DIMALIGNED / DIMLINEAR). */
  let distDir: "" | "h" | "v" = "";
  /** An ordinate's directions: X, Y or both. */
  let ordDir: "both" | "h" | "v" = "both";
  /** Baseline and chain dimensions: the one started from, the last point, how many made. */
  let series: { base: DrawingDim; last: P2; n: number } | null = null;
  /** Properties copied from one (as AutoCAD's Match Properties), to put on others. */
  let propClip: Partial<DrawingShape & DrawingNote> | null = null;
  /** A finger's tap with a tool on, waiting for the finger to lift (a second finger down makes it a pinch, no tap). */
  let fingerTap: { id: number; q: P2; e: PointerEvent; at: [number, number] } | null = null;
  /** The drag taken back: what it held stays where it was. */
  const dropDrag = () => {
    drag = null;
    draft = null;
    render();
  };
  const pair = (): [[number, number], [number, number]] => {
    const [a, b] = [...fingers.values()];
    return [a, b];
  };
  const startPan = (e: PointerEvent, deselect: boolean) => {
    const [x, y] = local(e);
    pan = { id: e.pointerId, x, y, moved: false, deselect };
  };
  let lastPress: { ann: string; t: number; x: number; y: number } | null = null;
  let pressEdited = -1e9;
  paper.addEventListener("pointerdown", (e) => {
    // The scale chip opens its own list.
    if ((e.target as Element).closest?.(".bim-dhandle-scale")) return;
    fingers.set(e.pointerId, local(e));
    try {
      paper.setPointerCapture(e.pointerId);
    } catch {
      // Already let go.
    }
    if (fingers.size >= 2) {
      // A second finger: no dragging of what the first one held; the two zoom and move the sheet.
      if (drag) dropDrag();
      pan = null;
      fingerTap = null;
      const [a, b] = pair();
      pinch = { d: Math.hypot(b[0] - a[0], b[1] - a[1]), mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
      cancelAnimationFrame(glide);
      return;
    }
    // The middle or right button: the sheet moves, whatever is under it. (The right one let go where it was pressed,
    // on a note, a leader, a line or a cloud: its list of properties.)
    if (e.button === 1 || e.button === 2) {
      e.preventDefault();
      startPan(e, false);
      const ann = e.button === 2 ? (e.target as Element).closest?.("[data-ann]")?.getAttribute("data-ann") : null;
      if (pan && ann) Object.assign(pan, { ann, cx: e.clientX, cy: e.clientY });
      else if (pan && e.button === 2) Object.assign(pan, { right: true, cx: e.clientX, cy: e.clientY });
      return;
    }
    const q = sheetPoint(e);
    if (!q || !layout) return;
    if (addingLeader && !tool) {
      // Another arrow for a leader: from here to where its words are.
      e.preventDefault();
      const id = addingLeader;
      addingLeader = null;
      hint.hidden = true;
      const snap = pointAt(onSheet, layout, q, tolerance());
      const at: P2 = snap ? toPaper(placedOf(snap.view), snap.p) : q;
      selected = id;
      return void set({ shapes: opts().shapes.map((v) => (v.id === id ? { ...v, more: [...(v.more ?? []), [at]] } : v)) });
    }
    if (aligning && !tool) {
      e.preventDefault();
      const id = (e.target as Element).closest?.("[data-ann]")?.getAttribute("data-ann");
      const o = opts();
      const ref = o.shapes.find((v) => v.id === aligning!.ref);
      const sh = o.shapes.find((v) => v.id === id && v.kind === "leader" && v.id !== aligning!.ref);
      if (!ref || !sh) return void app.ui.toast("Tap another leader (Done when finished)");
      const R = ref.pts[ref.pts.length - 1];
      const n = sh.pts.length;
      const E = sh.pts[n - 1];
      // Its words moved to the line; the bend before them with them, so the last part keeps its slant.
      const by: P2 = aligning.how === "column" ? [R[0] - E[0], 0] : [0, R[1] - E[1]];
      const pts = sh.pts.map((v, k): P2 => (k === n - 1 || (k === n - 2 && n > 2) ? [v[0] + by[0], v[1] + by[1]] : v));
      selected = sh.id;
      return void set({ shapes: o.shapes.map((v) => (v === sh ? { ...v, pts } : v)) });
    }
    if (tool) {
      // A dimension, a note or a picture already on the sheet, pressed with a tool still on: dragged from there it
      // moves (the tool stays on); just tapped, the tap is the tool's as ever. (A dimension is put on, and the next
      // thing a hand does is drag it where it reads well - which put on another, or did nothing.)
      const there = (e.target as Element).closest?.("[data-ann]")?.getAttribute("data-ann");
      if (there && !picks.length) {
        e.preventDefault();
        drag = { id: e.pointerId, x: q[0], y: q[1], target: there, moved: false, start: structuredClone(curDrawing() ?? {}), tap: { q, e } };
        return;
      }
      // Off the paper (the grey round it): nothing to pick, no note out there.
      const [W, H] = sheetSize(opts());
      if (q[0] < 0 || q[1] < 0 || q[0] > W || q[1] > H) return;
      // (A cloud's first corner: dragged from there, it is drawn as the press moves and put down where it is let go.)
      if (tool === "cloud" && cloudMode === "free") {
        // Freehand: drawn as the press moves, closed where it is let go.
        e.preventDefault();
        freehand = e.pointerId;
        cloudPress = { id: e.pointerId, x: e.clientX, y: e.clientY };
        shapePts = [q];
        return render();
      }
      if (tool === "cloud" && cloudMode === "rect" && !shapePts.length) cloudPress = { id: e.pointerId, x: e.clientX, y: e.clientY };
      // (A finger's tap is the tool's when it lifts: the first finger of a pinch put a pick or a dimension where it
      // came down.)
      if (e.pointerType === "touch") return void (fingerTap = { id: e.pointerId, q, e, at: local(e) });
      return void useTool(q, e);
    }
    const t = e.target as Element;
    // (A second press on the same note, dimension or symbol, quick and in place - on it or on a grip it shows once
    // picked: its editing, as a double-click. The first press redraws the sheet under the pointer and the browser
    // makes no click of it, so no double-click either - "Double-click a text to edit it" did nothing.)
    const pressed = t.closest?.("[data-ann]")?.getAttribute("data-ann");
    if (pressed && lastPress?.ann === pressed && performance.now() - lastPress.t < 500 && Math.hypot(e.clientX - lastPress.x, e.clientY - lastPress.y) < 6) {
      lastPress = null;
      if (editAnn(pressed, e.clientX, e.clientY)) return void (e.preventDefault(), (pressEdited = performance.now()));
    }
    lastPress = pressed ? { ann: pressed, t: performance.now(), x: e.clientX, y: e.clientY } : null;
    // A grip of the picked line (its points, its middles): that point dragged alone, or a new bend made there.
    const grip = t.closest?.("[data-vertex],[data-mid],[data-more]");
    const gripOf = t.closest?.("[data-ann]")?.getAttribute("data-ann");
    if (grip && gripOf && gripOf === selected) {
      e.preventDefault();
      const v = grip.getAttribute("data-vertex");
      const more = grip.getAttribute("data-more");
      const target = v !== null ? `grip:v:${v}:${gripOf}` : more !== null ? `grip:e:${more}:${gripOf}` : `grip:m:${grip.getAttribute("data-mid")}:${gripOf}`;
      drag = { id: e.pointerId, x: q[0], y: q[1], target, moved: false, start: structuredClone(curDrawing() ?? {}) };
      return;
    }
    const onGrip = !!t.closest(".bim-dhandle-grip");
    const ann = t.closest("[data-ann]")?.getAttribute("data-ann");
    const view = t.closest("[data-view]")?.getAttribute("data-view");
    const target = onGrip ? selected : (ann ?? (view ? `view:${view}` : null));
    if (!target) {
      // The empty paper: dragged, it moves; tapped, nothing is picked any more.
      e.preventDefault();
      return startPan(e, true);
    }
    e.preventDefault();
    if (target !== selected) {
      // A tap picks it. A view: a drag from there moves the sheet, not it
      // (nothing big moves by accident while looking round); picked, it moves
      // by its handle. A dimension or note moves as soon as it's dragged.
      selected = target;
      if (!ann) {
        render();
        return startPan(e, false);
      }
    }
    // A picked view held anywhere but its handle: the sheet moves.
    if (target.startsWith("view:") && !onGrip) return startPan(e, false);
    drag = { id: e.pointerId, x: q[0], y: q[1], target, moved: false, start: structuredClone(curDrawing() ?? {}) };
    try {
      paper.setPointerCapture(e.pointerId);
    } catch {
      // Already let go.
    }
    render();
  });
  paper.addEventListener("pointermove", (e) => {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, local(e));
    // (A finger slid away from where it came down: no tap.)
    if (fingerTap && e.pointerId === fingerTap.id && Math.hypot(local(e)[0] - fingerTap.at[0], local(e)[1] - fingerTap.at[1]) >= 10) fingerTap = null;
    // A mouse or pen over the sheet with a tool on: what a tap would take lights up.
    if (freehand === e.pointerId && tool === "cloud") {
      const q = sheetPoint(e);
      const last = shapePts[shapePts.length - 1];
      if (q && last && Math.hypot(q[0] - last[0], q[1] - last[1]) >= cloudArc * 0.7) (shapePts.push(q), render());
      return;
    }
    if (tool && !pan && !pinch && (e.pointerType !== "touch" || (cloudPress && cloudPress.id === e.pointerId))) {
      hoverClient = { clientX: e.clientX, clientY: e.clientY };
      drawHover();
    }
    if (pinch && fingers.size >= 2) {
      const [a, b] = pair();
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const mid: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      camera.panBy(mid[0] - pinch.mid[0], mid[1] - pinch.mid[1]);
      if (pinch.d > 0 && d > 0) camera.zoomAt(mid[0], mid[1], d / pinch.d);
      pinch = { d, mid };
      applyCamera();
      return;
    }
    if (pan && e.pointerId === pan.id) {
      const [x, y] = local(e);
      if (!pan.moved && Math.hypot(x - pan.x, y - pan.y) < 4) return;
      if (!pan.moved) cancelAnimationFrame(glide);
      pan.moved = true;
      paper.classList.add("panning");
      camera.panBy(x - pan.x, y - pan.y);
      pan.x = x;
      pan.y = y;
      applyCamera();
      return;
    }
    if (!drag || e.pointerId !== drag.id || !layout) return;
    const q = sheetPoint(e);
    if (!q) return;
    // (A dimension, a note or a picture stays on the paper: dragged past its edge it stops there - one pulled off
    // the sheet was out of the print, and with a tool on could not be got back.)
    if (drag.target.startsWith("grip:")) {
      // A grip dragged: that point where the pointer is (on a corner, a middle or a centre of a view when near one).
      const [, kind, n, ...rest] = drag.target.split(":");
      const id = rest.join(":");
      const i = Number(n);
      if (!drag.moved && Math.hypot(q[0] - drag.x, q[1] - drag.y) < tolerance() / 4) return;
      drag.moved = true;
      lastPress = null;
      const snap = pointAt(onSheet, layout, q, tolerance());
      const at: P2 = snap ? toPaper(placedOf(snap.view), snap.p) : q;
      const o = drawingOptions({ ...store.doc, drawing: drag.start });
      const next: DrawingOptions = structuredClone(drag.start);
      next.shapes = o.shapes.map((sh) => {
        if (sh.id !== id) return sh;
        const pts = sh.pts.map((P): P2 => [P[0], P[1]]);
        if (kind === "e") return { ...sh, more: (sh.more ?? []).map((m, k) => (k === i ? [at, ...m.slice(1)] : m)) };
        if (sh.kind === "cloud" && pts.length === 2) {
          const [a, b] = [pts[0], pts[pts.length - 1]];
          if (i === 0) a.splice(0, 2, at[0], at[1]);
          else if (i === 2) b.splice(0, 2, at[0], at[1]);
          else if (i === 1) ((b[0] = at[0]), (a[1] = at[1]));
          else ((a[0] = at[0]), (b[1] = at[1]));
          return { ...sh, pts: [a, b] };
        }
        if (kind === "v") pts[i] = at;
        else pts.splice(i + 1, 0, at);
        return { ...sh, pts };
      });
      draft = next;
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          if (draft) render();
        });
      return;
    }
    if (!drag.target.startsWith("view:")) {
      const [W, H] = sheetSize(opts());
      q[0] = Math.min(W - 2, Math.max(2, q[0]));
      q[1] = Math.min(H - 2, Math.max(2, q[1]));
    }
    const dx = q[0] - drag.x;
    const dy = q[1] - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < tolerance() / 4) return;
    if (!drag.moved) balloonFrom = null;
    drag.moved = true;
    // (A drag is no first half of a double-click: dragged again from where it was let go, it moves again.)
    lastPress = null;
    const next: DrawingOptions = structuredClone(drag.start);
    const o = drawingOptions({ ...store.doc, drawing: drag.start });
    if (drag.target.startsWith("view:")) {
      const v = drag.target.slice(5);
      const sec = o.sections.find((x) => x.id === v);
      const det = o.details.find((x) => x.id === v);
      const ex = o.extra.find((x) => x.id === v);
      const placed = layout.views.find((x) => x.id === v);
      if (ex && (ex.orient || isIsoView(ex))) {
        // A base view or an isometric projection: anywhere.
        const at: P2 = ex.at ?? (placed ? [placed.x + ((placed.box[1][0] - placed.box[0][0]) * placed.s) / 2, placed.y + ((placed.box[1][1] - placed.box[0][1]) * placed.s) / 2] : [0, 0]);
        next.extra = o.extra.map((x) => (x === ex ? { ...x, at: [at[0] + dx, at[1] + dy] } : x));
      } else if (ex && ex.dir && placed) {
        // A projection square on: along its line from its view only (it stays lined up).
        const vert = Math.abs(ex.dir[1]) >= Math.abs(ex.dir[0]);
        const along = vert ? dy * Math.sign(ex.dir[1]) : dx * Math.sign(ex.dir[0]);
        const half = (vert ? placed.box[1][1] - placed.box[0][1] : placed.box[1][0] - placed.box[0][0]) * placed.s * 0.5 + 8;
        next.extra = o.extra.map((x) => (x === ex ? { ...x, gap: Math.max(half, ex.gap ?? 0) + along } : x));
      } else if (sec) {
        // A section slides along its line from its view only (it stays lined up).
        const pl = placeDir(sec, o);
        const along = Math.abs(pl[1]) >= Math.abs(pl[0]) ? dy * Math.sign(pl[1]) : dx * Math.sign(pl[0]);
        const placed = layout.views.find((x) => x.id === sec.id);
        const half = placed ? (Math.abs(pl[1]) >= Math.abs(pl[0]) ? placed.box[1][1] - placed.box[0][1] : placed.box[1][0] - placed.box[0][0]) * placed.s * 0.5 + 16 : 0;
        // Where it is drawn, which may be past another view in its way: the drag starts from there.
        const from = layout.views.find((x) => x.id === sec.view);
        let now = Math.max(half, sec.gap);
        if (placed && from) {
          const [a, b] = [extent(from), extent(placed)];
          now = Math.abs(pl[1]) >= Math.abs(pl[0]) ? (pl[1] > 0 ? (b.y0 + b.y1) / 2 - a.y1 : a.y0 - (b.y0 + b.y1) / 2) : pl[0] > 0 ? (b.x0 + b.x1) / 2 - a.x1 : a.x0 - (b.x0 + b.x1) / 2;
        }
        next.sections = o.sections.map((x) => (x === sec ? { ...x, gap: Math.max(half, now) + along } : x));
      } else if (det) next.details = o.details.map((x) => (x === det ? { ...x, at: [det.at[0] + dx, det.at[1] + dy] } : x));
      else {
        const k = moveKey(v);
        const [mx, my] = o.moved[k] ?? [0, 0];
        next.moved = { ...o.moved, [k]: [mx + dx, my + dy] };
      }
    } else {
      const id = drag.target;
      if (id.startsWith("balloon:")) {
        // An item number: its circle goes where it is dragged (its line still runs to its part).
        if (!drag.moved || !balloonFrom) {
          const b = balloonsNow.find((x) => x.id === id);
          balloonFrom = b ? [b.x, b.y] : [drag.x, drag.y];
        }
        next.balloonAt = { ...o.balloonAt, [id.slice(8)]: [balloonFrom[0] + dx, balloonFrom[1] + dy] };
      }
      const dim = dimsOf(o).find((d) => d.id === id);
      const note = o.notes.find((n) => n.id === id);
      const img = o.images.find((m) => m.id === id);
      if (note) next.notes = o.notes.map((n) => (n === note ? { ...n, x: note.x + dx, y: note.y + dy } : n));
      if (img) next.images = o.images.map((m) => (m === img ? { ...m, x: img.x + dx, y: img.y + dy } : m));
      const ht = o.holeTables.find((t) => t.id === id);
      if (ht) next.holeTables = o.holeTables.map((t) => (t === ht ? { ...t, at: [ht.at[0] + dx, ht.at[1] + dy] } : t));
      const shp = o.shapes.find((s) => s.id === id);
      if (shp) next.shapes = o.shapes.map((s) => (s === shp ? { ...s, pts: s.pts.map((P): P2 => [P[0] + dx, P[1] + dy]), ...(s.more ? { more: s.more.map((m) => m.map((P): P2 => [P[0] + dx, P[1] + dy])) } : {}) } : s));
      if (dim) {
        const p = layout.views.find((v) => v.id === dim.view);
        if (p) Object.assign(next, withDim(o, movedDim(dim, p, q, [dx, dy], dimsOf(o))));
      }
    }
    draft = next;
    // Once a frame at most (a mouse moves more often than the screen shows).
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (draft) render();
      });
  });
  const endDrag = (e: PointerEvent) => {
    fingers.delete(e.pointerId);
    if (fingerTap && e.pointerId === fingerTap.id) {
      const t = fingerTap;
      fingerTap = null;
      if (tool && e.type !== "pointercancel") useTool(t.q, t.e);
      return;
    }
    if (pinch) {
      // The pinch is over once a finger lifts (the other doesn't start a drag).
      if (fingers.size < 2) pinch = null;
      return;
    }
    if (freehand !== null && e.pointerId === freehand) {
      freehand = null;
      cloudPress = null;
      const pts = shapePts;
      shapePts = [];
      if (pts.length >= 3) set({ shapes: [...opts().shapes, { id: annId("shape"), kind: "cloud", pts, ...(cloudArc !== 5 ? { arc: cloudArc } : {}) }] });
      else render();
      return;
    }
    if (cloudPress && e.pointerId === cloudPress.id) {
      const c = cloudPress;
      cloudPress = null;
      // (Dragged across: the second corner is where it was let go. Just tapped: the next tap is.)
      if (tool === "cloud" && shapePts.length === 1 && Math.hypot(e.clientX - c.x, e.clientY - c.y) > 12) {
        const q = sheetPoint(e);
        if (q) useTool(q, e);
      }
      if (e.pointerType === "touch") ((hoverClient = null), drawHover());
    }
    if (pan && e.pointerId === pan.id) {
      const p = pan;
      pan = null;
      paper.classList.remove("panning");
      if (!p.moved && p.ann && e.type === "pointerup") return annMenu(p.ann, p.cx ?? e.clientX, p.cy ?? e.clientY);
      if (!p.moved && p.right && e.type === "pointerup" && !tool) return void viewMenu(p.cx ?? e.clientX, p.cy ?? e.clientY);
      if (!p.moved && p.deselect && selected) (selected = null), render();
      return;
    }
    if (!drag || e.pointerId !== drag.id) return;
    // Cut short by the system (a call, a swipe from the edge): the drag is taken back and a tap is no tap. (What was
    // dragged stayed where the drag broke off, and a dimension pressed with a tool on gave the tool a pick.)
    if (e.type === "pointercancel") return dropDrag();
    const moved = drag.moved;
    const tap = drag.tap;
    drag = null;
    const d = draft;
    draft = null;
    if (moved && d) store.commit((doc) => putDrawing(doc, current, d));
    else if (tap && tool) useTool(tap.q, tap.e);
    else render();
  };
  paper.addEventListener("pointerup", endDrag);
  paper.addEventListener("pointercancel", endDrag);
  // A double tap: on a note, write it again; on a dimension, its text and tolerance; on the empty paper, see it closer (or all of it again).
  /** A note's, dimension's, leader's, symbol's or cloud's editing (a double-click on it); false: none of those. */
  const editAnn = (id: string | null | undefined, x: number, y: number): boolean => {
    const sh = opts().shapes.find((v) => v.id === id);
    if (sh?.kind === "leader") return (wordsInput(sh.id, x, y), true);
    if (sh && SYMBOL_TOOLS.includes(sh.kind as ToolId)) return (void symbolForm(sh.id), true);
    if (sh?.kind === "cloud") return (void cloudTag(sh.id), true);
    const n = opts().notes.find((v) => v.id === id);
    if (n) return (noteInput([n.x, n.y], x, y, n), true);
    const d = dimsOf(opts()).find((v) => v.id === id);
    if (d) return (void editDim(d), true);
    return false;
  };
  paper.addEventListener("dblclick", (e) => {
    if (tool && SHAPE_TOOLS.includes(tool) && (tool !== "cloud" || cloudMode === "poly")) {
      // (The double tap put the same point on twice: once.)
      const n = shapePts.length;
      if (n >= 2 && len2(sub2(shapePts[n - 1], shapePts[n - 2])) < 1) shapePts.pop();
      return finishShape(true);
    }
    if (tool) return;
    const id = (e.target as Element).closest("[data-ann]")?.getAttribute("data-ann");
    // (Opened by the second press already - where the browser does make a double-click of it as well.)
    if (performance.now() - pressEdited < 700) return;
    if (editAnn(id, e.clientX, e.clientY)) return;
    if ((e.target as Element).closest("[data-ann],[data-view],.bim-dhandle")) return;
    if (camera.ratio() < 1.5) zoomBy(2.5, local(e));
    else fitAll();
  });

  /**
   * A dimension dragged by (dx, dy) to q: a length's line out or in by as much
   * as the pointer went across it, its value along by as much as it went
   * along (back in the middle when near it); an angle's arc through q; a
   * circle's leader towards q.
   */
  const movedDim = (d: DrawingDim, p: Layout["views"][number], q: [number, number], by: [number, number], others: DrawingDim[] = []): DrawingDim => {
    if ((d.kind === "angle" || d.kind === "arclen") && d.c) {
      const c = toPaper(p, d.c);
      return { ...d, offset: Math.max(3, Math.hypot(q[0] - c[0], q[1] - c[1])) };
    }
    if (d.kind === "ordinate") {
      // Its line longer or shorter, across the way it measures.
      return { ...d, offset: d.offset + (d.dir === "v" ? by[0] : -by[1]) };
    }
    if (d.c && d.r !== undefined) {
      const c = toPaper(p, d.c);
      return { ...d, angle: Math.atan2(q[1] - c[1], q[0] - c[0]), offset: Math.max(2, Math.hypot(q[0] - c[0], q[1] - c[1]) - d.r * p.s) };
    }
    if (!d.b) return d;
    const A = toPaper(p, d.a);
    const B0 = toPaper(p, d.b);
    // (Across or up and down only: measured along that way.)
    const B: P2 = d.dir === "h" ? [B0[0], A[1]] : d.dir === "v" ? [A[0], B0[1]] : B0;
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
    const u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L];
    const n = [u[1], -u[0]];
    const offset = d.offset + by[0] * n[0] + by[1] * n[1];
    let slide = (d.slide ?? 0) + by[0] * u[0] + by[1] * u[1];
    if (Math.abs(slide) < 2) slide = 0;
    // Never across what it measures (it flips side instead of sitting on it).
    const moved = { ...d, offset: Math.abs(offset) < 2 ? 2 * (Math.sign(offset) || Math.sign(d.offset) || 1) : offset, slide: slide || undefined };
    // In line with a parallel dimension, or evenly spaced from it.
    return d.dir ? moved : { ...moved, offset: spacedOffset(moved, others, p) };
  };

  // ---- The dimension and note tools
  const startTool = (t: ToolId | null) => {
    // A line drawn by hand, left half way: kept as it is (two points or more).
    if (tool && SHAPE_TOOLS.includes(tool) && t !== tool) finishShape(false);
    tool = t;
    picks = [];
    shapePts = [];
    series = null;
    // (A leader's Add leader or Align leaders left waiting: ended - the tool's hint took its place, and the next tap
    // with the tool done still added an arrow to that leader, or moved the leader tapped.)
    addingLeader = null;
    aligning = null;
    // A narrow screen: the tools fold away while one is used, and come back when it is done.
    if (narrowScreen()) setToolsShown(!t);
    selected = null;
    hint.hidden = !t;
    paper.classList.toggle("picking", !!t);
    if (t) showHint(hintOf(t));
    render();
  };
  const showHint = (msg: string) => {
    hint.innerHTML = "";
    const done = el("button", "text-btn on", "Done");
    done.addEventListener("click", () => startTool(null));
    hint.append(el("span", "", msg));
    if (tool === "distance") {
      // As AutoCAD's DIMALIGNED and DIMLINEAR: along the line between the points, or across / up and down only.
      const dir = select(distDir, [["", "Aligned"], ["h", "Horizontal"], ["v", "Vertical"]]);
      dir.classList.add("bim-dim-arrow");
      dir.addEventListener("change", () => (distDir = dir.value as typeof distDir));
      hint.append(dir);
    }
    if (tool === "ordinate") {
      const dir = select(ordDir, [["both", "X and Y"], ["h", "X"], ["v", "Y"]]);
      dir.classList.add("bim-dim-arrow");
      dir.addEventListener("change", () => (ordDir = dir.value as typeof ordDir));
      hint.append(dir);
    }
    if (tool === "cloud") {
      // As AutoCAD's REVCLOUD: a box, a polygon or freehand, and how long its arcs are.
      const mode = select(cloudMode, [["rect", "Rectangular"], ["poly", "Polygonal"], ["free", "Freehand"]]);
      mode.classList.add("bim-dim-arrow");
      mode.title = "How the cloud is drawn";
      mode.addEventListener("change", () => setCloudMode(mode.value as typeof cloudMode));
      const arc = select(String(cloudArc), [2, 3, 5, 8, 12].map((v): [string, string] => [String(v), `${tr("Arc")} ${v} mm`]));
      arc.classList.add("bim-dim-arrow");
      arc.title = "How long each arc is";
      arc.addEventListener("change", () => (cloudArc = Number(arc.value)));
      hint.append(mode, arc);
    }
    if (tool && SHAPE_TOOLS.includes(tool) && (tool !== "cloud" || cloudMode === "poly")) {
      const fin = el("button", "text-btn", "Finish");
      fin.title = "End this one (Enter, or a double tap) - the tool stays on for the next";
      (fin as HTMLButtonElement).disabled = shapePts.length < (SYMBOL_TOOLS.includes(tool) ? 1 : tool === "cloud" ? 3 : 2);
      fin.addEventListener("click", () => finishShape(true));
      const undo = el("button", "text-btn", "↶");
      undo.title = "Take the last point back";
      (undo as HTMLButtonElement).disabled = !shapePts.length;
      undo.addEventListener("click", () => (shapePts.pop(), showHint(hintOf(tool!)), render()));
      hint.append(undo, fin);
    }
    hint.append(done);
  };
  /** The line being drawn by hand ends here: kept (two points or more); a leader asks for its words. */
  const finishShape = (ask: boolean) => {
    const sym = tool && SYMBOL_TOOLS.includes(tool) ? (tool as SymbolKind) : null;
    const kind = tool === "leader" ? "leader" : tool === "spline" ? "spline" : tool === "polyline" ? "line" : tool === "cloud" && cloudMode === "poly" ? "cloud" : sym;
    let pts = shapePts;
    shapePts = [];
    // A symbol with one point: right on the edge, no leader.
    if (sym && pts.length === 1) pts = [pts[0], [pts[0][0], pts[0][1]]];
    if (!kind || pts.length < (kind === "cloud" ? 3 : 2)) return void (tool && showHint(hintOf(tool)), render());
    const id = annId("shape");
    const o = opts();
    if (sym) return void addSymbol(sym, pts);
    set({ shapes: [...o.shapes, { id, kind, pts, ...(kind === "cloud" && cloudArc !== 5 ? { arc: cloudArc } : {}), ...(kind === "leader" && o.textHeight ? { size: o.textHeight } : {}) }] });
    if (kind === "leader" && ask) {
      const E = pts[pts.length - 1];
      const [cx, cy] = clientOf(E);
      wordsInput(id, cx, cy);
    }
    if (tool) showHint(hintOf(tool));
  };
  /** A leader's words, typed where it ends (empty: just the arrow). */
  const wordsInput = (id: string, cx: number, cy: number) => {
    closeNote?.();
    const s = opts().shapes.find((x) => x.id === id);
    if (!s) return;
    const input = typingBox("bim-note-input", { multiline: true });
    input.placeholder = "Text (Shift+Enter: a new line)";
    input.value = s.text ?? "";
    const r = stage.getBoundingClientRect();
    stage.append(input);
    input.style.left = `${Math.max(4, Math.min(cx - r.left + 8, r.width - input.offsetWidth - 4))}px`;
    input.style.top = `${Math.max(4, Math.min(cy - r.top - 14, r.height - input.offsetHeight - 4))}px`;
    const noSymbols = withSymbols(input);
    setTimeout(() => input.focus(), 0);
    let done = false;
    const finish = (keep: boolean) => {
      if (done) return;
      done = true;
      closeNote = null;
      input.remove();
      noSymbols();
      if (!keep) return;
      const o = opts();
      const words = input.value.trim();
      set({ shapes: o.shapes.map((x) => (x.id === id ? { ...x, text: words || undefined } : x)) });
    };
    input.addEventListener("keydown", (e) => {
      e.stopPropagation();
      // Enter (or Ctrl+Enter) writes it; Shift+Enter starts a new line, as in AutoCAD's text.
      if (e.key === "Enter" && !e.shiftKey) (e.preventDefault(), finish(true));
      if (e.key === "Escape") finish(false);
    });
    closeNote = () => finish(true);
    // (Deferred: a tool button tapped while writing is pressed before the tools are drawn again.)
    input.addEventListener("blur", () => setTimeout(() => finish(true), 250));
  };
  const addDim = (d: DrawingDim) => {
    // The same edge (or circle) dimensioned again: the one it has is picked instead.
    const straight = (k: string) => k === "length" || k === "distance";
    const near = (p?: [number, number], q?: [number, number]) => (!p && !q) || (!!p && !!q && Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-3);
    const same = opts().dims.find(
      (x) =>
        x.view === d.view &&
        (x.kind === d.kind || (straight(x.kind) && straight(d.kind))) &&
        (d.kind === "radius" || d.kind === "diameter"
          ? near(x.c, d.c) && Math.abs((x.r ?? 0) - (d.r ?? 0)) < 1e-3
          : near(x.c, d.c) && ((near(x.a, d.a) && near(x.b, d.b)) || (near(x.a, d.b) && near(x.b, d.a)))),
    );
    if (same) {
      selected = same.id;
      render();
      return app.ui.toast("That one is dimensioned already");
    }
    set({ dims: [...opts().dims, d] });
  };
  const placedOf = (id: string) => layout!.views.find((v) => v.id === id)!;
  /** A point of a view as drawn, in the view as it was before its breaks (what its edits are given in). */
  const rawPoint = (id: string, p: P2): P2 => {
    const out: P2 = [p[0], p[1]];
    const gaps = [...(placedOf(id)?.gaps ?? [])].sort((a, b) => b.at - a.at);
    for (const g of gaps) if (p[g.axis] > g.at) out[g.axis] += g.len;
    return out;
  };
  /** A point picked: a corner, a middle or a centre near the tap (in `view` if given). */
  const pointPick = (q: P2, view?: string): Pick | null => pointAt(onSheet, layout!, q, tolerance() * 1.5, view);
  /** A point picked, or where the tap is on the view under it (not the isometric one, not a detail). */
  const freePick = (q: P2, view?: string): Pick | null => {
    const hit = pointPick(q, view);
    if (hit && !placedOf(hit.view).clip) return hit;
    for (const p of layout!.views) {
      if (p.iso || p.clip || (view && p.id !== view)) continue;
      const r = extent(p);
      if (q[0] > r.x0 - 3 && q[0] < r.x1 + 3 && q[1] > r.y0 - 3 && q[1] < r.y1 + 3) return { view: p.id, p: fromPaper(p, q) };
    }
    return null;
  };
  const linePick = (q: P2, view?: string): (EdgeHit & { line: { a: P2; b: P2 } }) | null => {
    const hit = edgeAt(onSheet, layout!, q, tolerance(), "line");
    return hit && (!view || hit.view === view) ? { ...hit, line: { a: hit.a, b: hit.b } } : null;
  };
  const step = (msg: string) => (showHint(msg), render());

  // ---- What the tool would take, lit up under the pointer before the tap:
  // the edge, the circle or arc, the point (a corner, a middle, a centre), the view.
  const HOVER = "#2f8cff";
  /** Where the pointer is (screen), while it's over the sheet with a tool on. */
  let hoverClient: { clientX: number; clientY: number } | null = null;
  /** What is lit now (redrawn only when it changes). */
  let hoverKey = "";
  const hoverSVG = (q: P2): string => {
    if (!layout || !tool) return "";
    const view = picks[0]?.view;
    const px = 1 / camera.z;
    const f = (v: number) => Math.round(v * 1000) / 1000;
    const polyline = (pts: P2[]) => `<path d="${pts.map((P, i) => `${i ? "L" : "M"}${f(P[0])} ${f(P[1])}`).join("")}" stroke="${HOVER}" stroke-width="${f(3.5 * px)}" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity="0.85"/>`;
    const lineOf = (v: string, a: P2, b: P2) => {
      const p = placedOf(v);
      return polyline([toPaper(p, a), toPaper(p, b)]);
    };
    const dot = (v: string, pt: P2) => {
      const P = toPaper(placedOf(v), pt);
      return `<circle cx="${f(P[0])}" cy="${f(P[1])}" r="${f(5 * px)}" fill="${HOVER}" stroke="#fff" stroke-width="${f(1.5 * px)}"/>`;
    };
    /** A circle, or an arc from a through m to b, in the view's own units. */
    const arc = (h: EdgeHit) => {
      const c = h.c!;
      const ang = (x: P2) => Math.atan2(x[1] - c[1], x[0] - c[0]);
      const TAU = Math.PI * 2;
      const turn = (t: number) => ((t % TAU) + TAU) % TAU;
      const whole = len2(sub2(h.a, h.b)) < 1e-12;
      const a0 = ang(h.a);
      const tm = h.m ? turn(ang(h.m) - a0) : 0;
      const tb = whole ? TAU : turn(ang(h.b) - a0);
      const sweep = whole || tm <= tb ? tb : tb - TAU;
      const n = Math.max(12, Math.ceil((Math.abs(sweep) / TAU) * 72));
      const p = placedOf(h.view);
      const pts: P2[] = [];
      for (let i = 0; i <= n; i++) {
        const t = a0 + (sweep * i) / n;
        pts.push(toPaper(p, [c[0] + h.r! * Math.cos(t), c[1] + h.r! * Math.sin(t)]));
      }
      return polyline(pts);
    };
    const edge = (h: EdgeHit | null) => (!h ? "" : h.kind === "circle" && h.c && h.r !== undefined ? arc(h) : lineOf(h.view, h.a, h.b));
    const tol = tolerance();
    switch (tool) {
      case "length":
        return edge(edgeAt(onSheet, layout, q, tol, "line"));
      case "lineLine":
      case "angle":
      case "clineLines":
      case "cross": {
        const h = linePick(q, view);
        return h ? lineOf(h.view, h.a, h.b) : "";
      }
      case "ordinate":
      case "holeTable":
        if (tool === "holeTable" && picks.length) return "";
      // falls through
      case "baseline":
      case "chain":
        if ((tool === "baseline" || tool === "chain") && !series) return "";
      // falls through
      case "distance":
      case "cline":
      case "angle3": {
        const h = pointPick(q, view);
        return h ? dot(h.view, h.p) : "";
      }
      case "pointLine": {
        if (!picks.length) {
          const h = pointPick(q);
          return h ? dot(h.view, h.p) : "";
        }
        const h = linePick(q, view);
        return h ? lineOf(h.view, h.a, h.b) : "";
      }
      case "arcAngle":
      case "arcLength":
      case "holeNote":
      case "radius":
      case "diameter":
      case "center":
        return edge(edgeAt(onSheet, layout, q, tol, "circle"));
      case "minmax": {
        const pt = pointAt(onSheet, layout, q, tol * 0.7, view);
        if (pt) return dot(pt.view, pt.p);
        const e = edgeAt(onSheet, layout, q, tol);
        return e && (!view || e.view === view) ? edge(e) : "";
      }
      case "section": {
        if (picks.length >= 2) return "";
        const h = pointPick(q, view);
        return h && !placedOf(h.view).clip ? dot(h.view, h.p) : "";
      }
      case "projection": {
        if (picks.length) return "";
        const p = layout.views.find((v) => {
          const r = extent(v);
          return q[0] >= r.x0 - 2 && q[0] <= r.x1 + 2 && q[1] >= r.y0 - 2 && q[1] <= r.y1 + 2;
        });
        if (!p || !specOf(p.id, opts())) return "";
        const r = extent(p);
        return `<rect x="${f(r.x0 - 2)}" y="${f(r.y0 - 2)}" width="${f(r.x1 - r.x0 + 4)}" height="${f(r.y1 - r.y0 + 4)}" fill="${HOVER}" fill-opacity="0.08" stroke="${HOVER}" stroke-width="${f(2 * px)}"/>`;
      }
      case "leader":
      case "polyline":
      case "spline":
      case "surface":
      case "datum":
      case "fcf":
      case "cloud": {
        // What it will be, drawn to the pointer as it moves (the next point snapped to a corner, a middle or a centre).
        const snap = pointAt(onSheet, layout, q, tol);
        const at: P2 = snap ? toPaper(placedOf(snap.view), snap.p) : q;
        const mark = snap ? `<circle cx="${f(at[0])}" cy="${f(at[1])}" r="${f(4 * px)}" fill="none" stroke="${HOVER}" stroke-width="${f(1.5 * px)}"/>` : "";
        if (!shapePts.length) return mark;
        const area = (d: string) => `<path d="${d}" stroke="${HOVER}" stroke-width="0.5" fill="${HOVER}" fill-opacity="0.05" opacity="0.9"/>`;
        if (tool === "cloud" && cloudMode === "free") return freehand !== null && shapePts.length > 2 ? area(cloudPolyPath(shapePts, cloudArc)) : "";
        if (tool === "cloud" && cloudMode === "poly") return (shapePts.length > 1 ? area(cloudPolyPath([...shapePts, at], cloudArc)) : shapeSVG({ id: "rubber", kind: "line", pts: [...shapePts, at] }, 0.35, HOVER)) + mark;
        if (tool === "cloud") return area(cloudPath(shapePts[0], at, cloudArc)) + mark;
        if (SYMBOL_TOOLS.includes(tool)) return shapeSVG({ id: "rubber", ...symbolDefaults(tool as SymbolKind), pts: [...shapePts, at] }, 0.35, HOVER) + mark;
        const kind = tool === "leader" ? "leader" : tool === "spline" ? "spline" : "line";
        return shapeSVG({ id: "rubber", kind, pts: [...shapePts, at] }, 0.35, HOVER) + mark;
      }
      default:
        return "";
    }
  };
  /** Light up what's under the pointer now (nothing when it has left, or no tool is on). */
  const drawHover = () => {
    const s = paper.querySelector("svg");
    if (!s) return;
    const q = tool && hoverClient ? sheetPoint(hoverClient) : null;
    const svg = q ? hoverSVG(q) : "";
    let g = s.querySelector<SVGGElement>("#d-hover");
    if (svg === hoverKey && (g || !svg)) return;
    hoverKey = svg;
    if (!g) {
      g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g.id = "d-hover";
      g.setAttribute("pointer-events", "none");
      s.append(g);
    }
    g.innerHTML = svg;
    paper.classList.toggle("can-pick", !!svg);
  };
  paper.addEventListener("pointerleave", () => {
    hoverClient = null;
    drawHover();
  });
  const addMark = (m: DrawingMark) => {
    const near = (p?: P2, q?: P2) => (!p && !q) || (!!p && !!q && len2(sub2(p, q)) < 1e-3);
    const o = opts();
    const same = o.marks.find((x) => x.view === m.view && x.kind === m.kind && near(x.c, m.c) && ((near(x.a, m.a) && near(x.b, m.b)) || (near(x.a, m.b) && near(x.b, m.a))));
    if (same) {
      selected = same.id;
      render();
      return app.ui.toast("That one is there already");
    }
    set({ marks: [...o.marks, m] });
  };
  /** A dimension's arc for an angle: half the shorter ray, on the paper, 8 to 30 mm. */
  const arcFor = (view: string, c: P2, a: P2, b: P2) => Math.min(30, Math.max(8, 0.5 * Math.min(len2(sub2(a, c)), len2(sub2(b, c))) * placedOf(view).s));

  const useTool = (q: [number, number], e: PointerEvent) => {
    if (!layout) return;
    const tol = tolerance();
    const view = picks[0]?.view;
    const again = (msg: string) => app.ui.toast(picks.length ? `${msg} in the same view` : msg);
    if (tool === "length") {
      const hit = edgeAt(onSheet, layout, q, tol, "line");
      if (!hit) return app.ui.toast("Tap right on a straight edge of a view");
      const p = layout.views.find((v) => v.id === hit.view)!;
      addDim({ id: annId("dim"), view: hit.view, kind: "length", a: hit.a, b: hit.b, offset: outward(p, hit.a, hit.b) });
    } else if (tool === "distance" || tool === "cline") {
      const hit = pointPick(q, view);
      if (!hit) return again("Tap a corner, the middle of an edge or a centre");
      if (!picks.length) return (picks.push(hit), step("Now tap the second point"));
      if (len2(sub2(hit.p, picks[0].p)) < 1e-6) return;
      const a = picks[0].p;
      picks = [];
      if (tool === "cline") addMark({ id: annId("mark"), view: hit.view, kind: "line", a, b: hit.p });
      else if (distDir) {
        const across = distDir === "h" ? Math.abs(hit.p[0] - a[0]) : Math.abs(hit.p[1] - a[1]);
        if (across < 1e-6) return (app.ui.toast(distDir === "h" ? "Those points are one above the other: nothing across" : "Those points are level: nothing up and down"), showHint(hintOf(tool)));
        const b2: P2 = distDir === "h" ? [hit.p[0], a[1]] : [a[0], hit.p[1]];
        addDim({ id: annId("dim"), view: hit.view, kind: "distance", dir: distDir, a, b: hit.p, offset: outward(placedOf(hit.view), a, b2) });
      } else addDim({ id: annId("dim"), view: hit.view, kind: "distance", a, b: hit.p, offset: outward(placedOf(hit.view), a, hit.p) });
      showHint(hintOf(tool));
    } else if (tool === "pointLine") {
      if (!picks.length) {
        const hit = pointPick(q);
        if (!hit) return app.ui.toast("Tap a corner, the middle of an edge or a centre");
        return (picks.push(hit), step("Now tap a straight edge"));
      }
      const hit = linePick(q, view);
      if (!hit) return again("Tap a straight edge");
      const a = picks[0].p;
      const b = foot(a, hit.a, hit.b);
      picks = [];
      if (len2(sub2(a, b)) < 1e-6) return (app.ui.toast("That point is on the edge"), step(TOOL_HINT.pointLine));
      addDim({ id: annId("dim"), view: hit.view, kind: "distance", a, b, offset: outward(placedOf(hit.view), a, b) });
      showHint(TOOL_HINT.pointLine);
    } else if (tool === "lineLine" || tool === "angle" || tool === "clineLines" || tool === "cross") {
      const hit = linePick(q, view);
      if (!hit) return again("Tap a straight edge");
      if (!picks.length) return (picks.push({ view: hit.view, p: foot(fromPaper(placedOf(hit.view), q), hit.a, hit.b), line: hit.line }), step("Now tap the second edge"));
      const first = picks[0];
      const l1 = first.line!;
      const u1 = unit2(sub2(l1.b, l1.a));
      const u2 = unit2(sub2(hit.b, hit.a));
      const parallel = Math.abs(cross2(u1, u2)) < PARALLEL;
      picks = [];
      if (tool === "cross") {
        if (parallel) return (app.ui.toast("Those edges are parallel: they don't meet"), step(TOOL_HINT.cross));
        const t = cross2(sub2(hit.a, l1.a), u2) / cross2(u1, u2);
        const c: P2 = [l1.a[0] + u1[0] * t, l1.a[1] + u1[1] * t];
        const nearer = (l: { a: P2; b: P2 }): P2 => (len2(sub2(l.a, c)) < len2(sub2(l.b, c)) ? l.a : l.b);
        addMark({ id: annId("mark"), view: hit.view, kind: "cross", c, a: nearer(l1), b: nearer(hit) });
        return showHint(TOOL_HINT.cross);
      }
      if (tool === "angle") {
        if (parallel) return (app.ui.toast("Those edges are parallel: they make no angle"), step(TOOL_HINT.angle));
        // Where they meet, and a point on each the side tapped.
        const d = sub2(hit.a, l1.a);
        const t = cross2(d, u2) / cross2(u1, u2);
        const c: P2 = [l1.a[0] + u1[0] * t, l1.a[1] + u1[1] * t];
        const far = (l: { a: P2; b: P2 }, tap: P2): P2 => {
          const f = foot(tap, l.a, l.b);
          if (len2(sub2(f, c)) > 1e-6) return f;
          return len2(sub2(l.a, c)) > len2(sub2(l.b, c)) ? l.a : l.b;
        };
        const a = far(l1, first.p);
        const b = far(hit.line, foot(fromPaper(placedOf(hit.view), q), hit.a, hit.b));
        addDim({ id: annId("dim"), view: hit.view, kind: "angle", c, a, b, offset: arcFor(hit.view, c, a, b) });
      } else {
        if (!parallel) return (app.ui.toast(tool === "lineLine" ? "Those edges aren't parallel: use Line-to-Line Angle" : "Those edges aren't parallel"), step(hintOf(tool)));
        if (tool === "lineLine") {
          const a: P2 = [(l1.a[0] + l1.b[0]) / 2, (l1.a[1] + l1.b[1]) / 2];
          const b = foot(a, hit.a, hit.b);
          if (len2(sub2(a, b)) < 1e-6) return (app.ui.toast("Those edges are on one line"), step(TOOL_HINT.lineLine));
          addDim({ id: annId("dim"), view: hit.view, kind: "distance", a, b, offset: outward(placedOf(hit.view), a, b) });
        } else {
          // Midway between them, from the first end to the last of the two.
          const n: P2 = [-u1[1], u1[0]];
          const dot = (p: P2, v: P2) => p[0] * v[0] + p[1] * v[1];
          const dm = (dot(l1.a, n) + dot(hit.a, n)) / 2;
          const ts = [l1.a, l1.b, hit.a, hit.b].map((p) => dot(p, u1));
          const at = (t: number): P2 => [u1[0] * t + n[0] * dm, u1[1] * t + n[1] * dm];
          addMark({ id: annId("mark"), view: hit.view, kind: "line", a: at(Math.min(...ts)), b: at(Math.max(...ts)) });
        }
      }
      showHint(hintOf(tool));
    } else if (tool === "angle3") {
      const hit = pointPick(q, view);
      if (!hit) return again("Tap a corner, the middle of an edge or a centre");
      if (picks.some((k) => len2(sub2(k.p, hit.p)) < 1e-6)) return;
      picks.push(hit);
      if (picks.length === 1) return step("Now tap the corner the angle is at");
      if (picks.length === 2) return step("Now tap the third point");
      const [a, c, b] = picks.map((k) => k.p);
      picks = [];
      if (Math.abs(cross2(unit2(sub2(a, c)), unit2(sub2(b, c)))) < 1e-9) return (app.ui.toast("Those points are on one line"), step(TOOL_HINT.angle3));
      addDim({ id: annId("dim"), view: hit.view, kind: "angle", c, a, b, offset: arcFor(hit.view, c, a, b) });
      showHint(TOOL_HINT.angle3);
    } else if (tool === "baseline" || tool === "chain") {
      // As Fusion's Baseline and Chain: from a straight dimension, the next ones in a row from its first point, or end to end.
      if (!series) {
        const id = (e.target as Element)?.closest?.("[data-ann]")?.getAttribute("data-ann");
        const base = dimsOf(opts()).find((x) => x.id === id && (x.kind === "length" || x.kind === "distance") && x.b);
        if (!base) return app.ui.toast("Tap a straight dimension first (a length or a distance)");
        const p = placedOf(base.view);
        const [A, B] = [toPaper(p, base.a), toPaper(p, base.b!)];
        // (Straight across or up and down on the paper: kept so; slanting: along it.)
        const dir = base.dir ?? (Math.abs(A[1] - B[1]) < 1e-3 ? "h" : Math.abs(A[0] - B[0]) < 1e-3 ? "v" : undefined);
        series = { base: { ...base, ...(dir ? { dir } : {}) }, last: base.b!, n: 0 };
        selected = base.id;
        render();
        return step("Now tap the next point (Done when finished)");
      }
      const hit = pointPick(q, series.base.view);
      if (!hit) return app.ui.toast("Tap a corner, the middle of an edge or a centre in the same view");
      const { base } = series;
      const from = tool === "baseline" ? base.a : series.last;
      if (len2(sub2(hit.p, from)) < 1e-6) return;
      series.n++;
      const sg = Math.sign(base.offset) || 1;
      const offset = tool === "baseline" ? base.offset + sg * 7 * series.n : base.offset;
      series.last = hit.p;
      const { tol: _t, prefix: _p, suffix: _s, slide: _sl, minmax: _m, max: _x, ...plain } = base;
      void _t, _p, _s, _sl, _m, _x;
      addDim({ ...plain, id: annId("dim"), kind: "distance", a: from, b: hit.p, offset });
      step("Tap the next point (Done when finished)");
    } else if (tool === "ordinate") {
      const hit = pointPick(q, view);
      if (!hit) return again("Tap a corner, the middle of an edge or a centre");
      const p = placedOf(hit.view);
      const r = extent(p);
      const P = toPaper(p, hit.p);
      // (Below the view and right of it: the overall sizes are over it and left of it.)
      const make = (origin: P2, at: P2, dir: "h" | "v"): DrawingDim => ({ id: annId("dim"), view: hit.view, kind: "ordinate", dir, a: origin, b: at, offset: dir === "h" ? P[1] - (r.y1 + 6) : r.x1 + 6 - P[0] });
      const dirs: ("h" | "v")[] = ordDir === "both" ? ["h", "v"] : [ordDir];
      if (!picks.length) {
        picks.push(hit);
        const o = opts();
        set({ dims: [...o.dims, ...dirs.map((d) => make(hit.p, hit.p, d))] });
        return step("Now tap point after point (Done when finished)");
      }
      const o = opts();
      set({ dims: [...o.dims, ...dirs.map((d) => make(picks[0].p, hit.p, d))] });
    } else if (tool === "arcLength") {
      const hit = edgeAt(onSheet, layout, q, tol, "circle");
      if (!hit || !hit.c || hit.r === undefined || !hit.m) return app.ui.toast("Tap right on an arc of a view (seen face on)");
      if (len2(sub2(hit.a, hit.b)) < 1e-6 * Math.max(1, hit.r)) return app.ui.toast("That is a whole circle: tap an arc");
      addDim({ id: annId("dim"), view: hit.view, kind: "arclen", c: hit.c, a: hit.a, b: hit.b, through: hit.m, offset: hit.r * placedOf(hit.view).s + 6 });
    } else if (tool === "holeNote") {
      // As Fusion's Hole and Thread note: the hole's size, and how many of that size the view has; written on a leader.
      const hit = edgeAt(onSheet, layout, q, tol, "circle");
      if (!hit || !hit.c || hit.r === undefined) return app.ui.toast("Tap right on a hole (a circle) of a view");
      const p = placedOf(hit.view);
      const same = holeRows(onSheet.get(hit.view), [0, 0]).filter((x) => Math.abs(x.r - hit.r!) < 1e-3).length;
      const C = toPaper(p, hit.c);
      const R = hit.r * p.s;
      const tip: P2 = [C[0] + R * Math.SQRT1_2, C[1] - R * Math.SQRT1_2];
      const end: P2 = [tip[0] + 10, tip[1] - 10];
      const id = annId("shape");
      // A thread made on a round face of that size (drawn only, or cut): its size and pitch written instead.
      const th = app.store.doc.features.find((f) => f.type === "thread" && !f.suppressed && f.round && Math.abs(f.round.r - hit.r!) < (f.cosmetic ? 1e-3 : 0.15 * hit.r!));
      // A hole made as a tapped one (its drill's size) or for a dowel pin: what it is for.
      const hole = app.store.doc.features.find((f) => f.type === "hole" && !f.suppressed && (f.fit === "tap" || f.fit === "dowel") && Math.abs(f.diameter / 2 - hit.r!) < 1e-3);
      const size =
        hole?.type === "hole" && hole.fit === "tap" && hole.thread
          ? hole.thread.name
          : hole?.type === "hole" && hole.fit === "dowel"
            ? `Ø${lengthText(2 * hit.r, opts())} H7`
            : th?.type === "thread" && th.round
              ? (th.spec ?? threadLabel(2 * th.round.r, th.round.hole, th.pitch))
              : `Ø${lengthText(2 * hit.r, opts())}`;
      set({ shapes: [...opts().shapes, { id, kind: "leader", pts: [tip, end], text: `${same > 1 ? `${same}× ` : ""}${size}` }] });
      startTool(null);
      selected = id;
      render();
      const [cx, cy] = clientOf(end);
      wordsInput(id, cx, cy);
    } else if (tool === "holeTable") {
      if (!picks.length) {
        const hit = pointPick(q, view);
        if (!hit) return app.ui.toast("Tap the origin: a corner, the middle of an edge or a centre of a view");
        if (!holeRows(onSheet.get(hit.view), hit.p).length) return app.ui.toast("That view has no holes seen face on");
        picks.push(hit);
        return step("Now tap where the table goes (its top left corner)");
      }
      const id = annId("htable");
      const o = opts();
      set({ holeTables: [...o.holeTables, { id, view: picks[0].view, origin: picks[0].p, at: q }] });
      picks = [];
      startTool(null);
      selected = id;
      render();
    } else if (tool === "arcAngle") {
      const hit = edgeAt(onSheet, layout, q, tol, "circle");
      if (!hit || !hit.c || hit.r === undefined || !hit.m) return app.ui.toast("Tap right on an arc of a view (seen face on)");
      if (len2(sub2(hit.a, hit.b)) < 1e-6 * Math.max(1, hit.r)) return app.ui.toast("That is a whole circle (360°): tap an arc");
      addDim({ id: annId("dim"), view: hit.view, kind: "angle", c: hit.c, a: hit.a, b: hit.b, through: hit.m, offset: hit.r * placedOf(hit.view).s + 6 });
    } else if (tool === "minmax") {
      // A point when the tap is right on one (a corner, a centre), else the edge or circle under it.
      const pt = pointAt(onSheet, layout, q, tol * 0.7, view);
      const edge = pt ? null : edgeAt(onSheet, layout, q, tol);
      const ent: (Ent & { view: string }) | null = pt
        ? { kind: "point", p: pt.p, view: pt.view }
        : edge && (!view || edge.view === view)
          ? edge.kind === "circle" && edge.c && edge.r !== undefined && edge.m
            ? { kind: "circle", c: edge.c, r: edge.r, a: edge.a, m: edge.m, b: edge.b, view: edge.view }
            : { kind: "line", a: edge.a, b: edge.b, view: edge.view }
          : null;
      if (!ent) return again("Tap a point, an edge or a circle");
      if (!picks.length) return (picks.push({ view: ent.view, p: [0, 0], ent }), step("Now tap the second one"));
      const first = picks[0].ent!;
      picks = [];
      const mm = minMax(first, ent);
      const gap = (pr: [P2, P2]) => len2(sub2(pr[0], pr[1]));
      const max = gap(mm.min) < 1e-6;
      const [a, b] = max ? mm.max : mm.min;
      if (gap([a, b]) < 1e-6) return (app.ui.toast("Those two meet: there is no distance between them"), step(TOOL_HINT.minmax));
      addDim({ id: annId("dim"), view: ent.view, kind: "distance", a, b, minmax: mm, ...(max ? { max } : {}), offset: outward(placedOf(ent.view), a, b) });
      showHint(TOOL_HINT.minmax);
    } else if (tool === "base") {
      const o = opts();
      const id = annId("view");
      set({ extra: [...o.extra, { id, orient: pendingBase.orient, at: q, ...(pendingBase.scale ? { scale: pendingBase.scale } : {}), ...(pendingBase.explode ? { explode: pendingBase.explode } : {}) }] });
      startTool(null);
      selected = `view:${id}`;
      render();
    } else if (tool === "projection") {
      if (!picks.length) {
        const p = layout.views.find((v) => {
          const r = extent(v);
          return q[0] >= r.x0 - 2 && q[0] <= r.x1 + 2 && q[1] >= r.y0 - 2 && q[1] <= r.y1 + 2;
        });
        if (!p) return app.ui.toast("Tap on a view");
        if (!specOf(p.id, opts())) return app.ui.toast("Views are projected from the front, top and side views, added ones and sections (not an isometric one or a detail)");
        return (picks.push({ view: p.id, p: [0, 0] }), step("Tap beside it (left, right, above, below) for a view square on, or past a corner for an isometric one"));
      }
      const p = placedOf(picks[0].view);
      const r = extent(p);
      const dir: P2 = [q[0] > r.x1 ? 1 : q[0] < r.x0 ? -1 : 0, q[1] > r.y1 ? 1 : q[1] < r.y0 ? -1 : 0];
      if (!dir[0] && !dir[1]) return app.ui.toast("Tap outside the view: beside it, or past a corner");
      const o = opts();
      const id = annId("view");
      const corner = dir[0] && dir[1];
      const gap = dir[1] ? (dir[1] > 0 ? q[1] - r.y1 : r.y0 - q[1]) : dir[0] > 0 ? q[0] - r.x1 : r.x0 - q[0];
      picks = [];
      set({ extra: [...o.extra, corner ? { id, view: p.id, dir, at: q } : { id, view: p.id, dir, gap: Math.max(0, gap) }] });
      startTool(null);
      selected = `view:${id}`;
      render();
    } else if (tool === "radius" || tool === "diameter" || tool === "center") {
      const hit = edgeAt(onSheet, layout, q, tol, "circle");
      if (!hit || !hit.c || hit.r === undefined) return app.ui.toast("Tap right on a circle or an arc of a view (seen face on)");
      const p = layout.views.find((v) => v.id === hit.view)!;
      const c = toPaper(p, hit.c);
      if (tool === "center") addMark({ id: annId("mark"), view: hit.view, kind: "center", c: hit.c, r: hit.r });
      else addDim({ id: annId("dim"), view: hit.view, kind: tool, a: hit.a, c: hit.c, r: hit.r, offset: 6, angle: Math.atan2(q[1] - c[1], q[0] - c[0]) || -Math.PI / 4 });
    } else if (tool === "section") {
      if (picks.length < 2) {
        const hit = freePick(q, view);
        if (!hit) return again("Tap on a view (not the isometric one or a detail)");
        if (!specOf(hit.view, opts())) return app.ui.toast("Sections are cut from the front, top and side views, or from another section");
        picks.push(hit);
        if (picks.length === 1) return step("Now tap where the cut line ends");
        // Nearly level or upright: made exactly so.
        const [a, b] = [picks[0].p, picks[1].p];
        const ang = Math.abs(Math.atan2(b[1] - a[1], b[0] - a[0]));
        if (Math.abs(Math.sin(ang)) < Math.sin((3 * Math.PI) / 180)) picks[1].p = [b[0], a[1]];
        else if (Math.abs(Math.cos(ang)) < Math.sin((3 * Math.PI) / 180)) picks[1].p = [a[0], b[1]];
        if (len2(sub2(picks[1].p, a)) * placedOf(hit.view).s < 2) return (picks.pop(), app.ui.toast("Draw a longer line"));
        return step("Tap the side of the line the section view goes on");
      }
      const [a, b] = [picks[0].p, picks[1].p];
      const p = placedOf(picks[0].view);
      const A = toPaper(p, a);
      const u = unit2(sub2(toPaper(p, b), A));
      const n: P2 = [-u[1], u[0]];
      const sg = Math.sign((q[0] - A[0]) * n[0] + (q[1] - A[1]) * n[1]) || 1;
      const place: P2 = [n[0] * sg, n[1] * sg];
      const o = opts();
      const look: P2 = o.angle === "first" ? place : [-place[0], -place[1]];
      const r = extent(p);
      const vertical = Math.abs(place[1]) >= Math.abs(place[0]);
      const gap = vertical ? (place[1] > 0 ? q[1] - r.y1 : r.y0 - q[1]) : place[0] > 0 ? q[0] - r.x1 : r.x0 - q[0];
      const id = annId("sec");
      picks = [];
      set({ sections: [...o.sections, { id, letter: nextLetter(o), view: p.id, a, b, look, gap: Math.max(0, gap) }] });
      startTool(null);
      selected = `view:${id}`;
      render();
    } else if (tool === "aux") {
      if (!picks.length) {
        const hit = linePick(q);
        if (!hit) return app.ui.toast("Tap right on a straight edge of a view");
        if (!specOf(hit.view, opts())) return app.ui.toast("Auxiliary views are taken from the front, top and side views, added ones and sections");
        if (Math.abs(hit.line.a[0] - hit.line.b[0]) < 1e-6 || Math.abs(hit.line.a[1] - hit.line.b[1]) < 1e-6)
          app.ui.toast("That edge is square on: a projected view shows the same - a slanted edge gives a new view");
        picks.push({ view: hit.view, p: hit.line.a, line: hit.line });
        return step("Tap where the auxiliary view goes (the side of the edge it is seen from)");
      }
      const k = picks[0];
      const p = placedOf(k.view);
      const A = toPaper(p, k.line!.a);
      const u = unit2(sub2(toPaper(p, k.line!.b), A));
      const n: P2 = [-u[1], u[0]];
      const sg = Math.sign((q[0] - A[0]) * n[0] + (q[1] - A[1]) * n[1]) || 1;
      const o = opts();
      const id = annId("view");
      picks = [];
      set({ extra: [...o.extra, { id, view: p.id, aux: { a: rawPoint(p.id, k.line!.a), b: rawPoint(p.id, k.line!.b), look: [n[0] * sg, n[1] * sg] }, at: q }] });
      startTool(null);
      selected = `view:${id}`;
      render();
    } else if (tool === "crop" || tool === "breakView") {
      const hit = freePick(q, view);
      if (!hit) return again("Tap on a view");
      if (placedOf(hit.view).iso && tool === "breakView") return app.ui.toast("Break a front, top, side or section view");
      picks.push(hit);
      if (picks.length === 1) return step(tool === "crop" ? "Now tap the opposite corner" : "Now tap where the stretch taken out ends");
      const [a, b] = picks.map((x) => rawPoint(x.view, x.p));
      const id = picks[0].view;
      picks = [];
      const o = opts();
      const had = o.viewEdits[id] ?? {};
      if (tool === "crop") {
        if (Math.abs(a[0] - b[0]) < 1e-3 || Math.abs(a[1] - b[1]) < 1e-3) return app.ui.toast("Tap two opposite corners");
        set({ viewEdits: { ...o.viewEdits, [id]: { ...had, crop: [a, b] } } });
      } else {
        const across = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]);
        const [from, to] = across ? [a[0], b[0]] : [a[1], b[1]];
        if (Math.abs(to - from) < 1e-3) return app.ui.toast("Tap two places apart along the view");
        set({ viewEdits: { ...o.viewEdits, [id]: { ...had, breaks: [...(had.breaks ?? []), { dir: across ? "v" : "h", from, to }] } } });
      }
      startTool(null);
      selected = `view:${id}`;
      render();
    } else if (tool === "brokenOut") {
      const hit = freePick(q, view);
      if (!hit) return again("Tap on a view");
      const p = placedOf(hit.view);
      if (p.iso || !specOf(p.id, opts()) || opts().sections.some((x) => x.id === p.id)) return app.ui.toast("Break out a section on a front, top, side or added view");
      const first = picks[0];
      if (first && picks.length >= 3 && len2(sub2(toPaper(p, first.p), q)) < 3) {
        const pts = picks.map((x) => rawPoint(x.view, x.p));
        const id = first.view;
        picks = [];
        const depthIn = el("input", "");
        depthIn.value = "5";
        depthIn.inputMode = "decimal";
        void (async () => {
          if (!(await form("Broken-out Section", [["Depth (mm below the nearest point)", depthIn]]))) return startTool(null);
          const depth = Math.max(0.01, Number(depthIn.value.replace(",", ".")) || 5);
          const o = opts();
          const had = o.viewEdits[id] ?? {};
          set({ viewEdits: { ...o.viewEdits, [id]: { ...had, brokenOut: [...(had.brokenOut ?? []), { pts, depth }] } } });
          startTool(null);
          selected = `view:${id}`;
          render();
        })();
        return;
      }
      picks.push(hit);
      return step(picks.length < 3 ? "Tap the next point round the area" : "Tap the next point - or the first one again to close it");
    } else if (tool === "detail") {
      if (!picks.length) {
        const hit = freePick(q);
        if (!hit) return app.ui.toast("Tap on a view (not the isometric one or a detail)");
        return (picks.push(hit), step("Now tap how far round it goes"));
      }
      const p = placedOf(picks[0].view);
      if (picks.length === 1) {
        const R = len2(sub2(q, toPaper(p, picks[0].p)));
        if (R < 2) return app.ui.toast("Make the circle bigger");
        return (picks.push({ view: p.id, p: [R / p.s, 0] }), step("Tap where the detail view goes"));
      }
      const o = opts();
      const id = annId("det");
      const det = { id, letter: nextLetter(o), view: p.id, c: picks[0].p, r: picks[1].p[0], at: q };
      picks = [];
      set({ details: [...o.details, det] });
      startTool(null);
      selected = `view:${id}`;
      render();
    } else if (tool && SHAPE_TOOLS.includes(tool)) {
      // A point of a line drawn by hand: on a corner, a middle or a centre of a view when near one.
      const snap = pointAt(onSheet, layout, q, tol);
      const at: P2 = snap ? toPaper(placedOf(snap.view), snap.p) : q;
      if (tool === "cloud" && cloudMode === "free") return;
      shapePts.push(at);
      if (SYMBOL_TOOLS.includes(tool) && shapePts.length === 2) return finishShape(true);
      if (tool === "cloud" && cloudMode === "rect" && shapePts.length === 2) {
        const [a, b] = shapePts;
        shapePts = [];
        if (Math.abs(a[0] - b[0]) < 2 || Math.abs(a[1] - b[1]) < 2) return app.ui.toast("Tap two opposite corners of the area");
        set({ shapes: [...opts().shapes, { id: annId("shape"), kind: "cloud", pts: [a, b], ...(cloudArc !== 5 ? { arc: cloudArc } : {}) }] });
        return showHint(hintOf("cloud"));
      }
      showHint(hintOf(tool));
      render();
    } else if (tool === "note") {
      // On an edge: a note pointing at it, a little up and out from it.
      const hit = edgeAt(onSheet, layout, q, tol);
      if (!hit) return noteInput(q, e.clientX, e.clientY);
      const p = placedOf(hit.view);
      const v = fromPaper(p, q);
      let at: P2;
      if (hit.kind === "circle" && hit.c && hit.r !== undefined) {
        const d = unit2(sub2(v, hit.c));
        at = [hit.c[0] + d[0] * hit.r, hit.c[1] + d[1] * hit.r];
      } else {
        const ab = sub2(hit.b, hit.a);
        const t = Math.max(0, Math.min(1, ((v[0] - hit.a[0]) * ab[0] + (v[1] - hit.a[1]) * ab[1]) / (ab[0] * ab[0] + ab[1] * ab[1] || 1)));
        at = [hit.a[0] + ab[0] * t, hit.a[1] + ab[1] * t];
      }
      const P = toPaper(p, at);
      const c = [p.x + ((p.box[1][0] - p.box[0][0]) * p.s) / 2, p.y + ((p.box[1][1] - p.box[0][1]) * p.s) / 2];
      const out = P[0] >= c[0] ? 1 : -1;
      const spot: P2 = [P[0] + out * 12 - (out < 0 ? 20 : 0), P[1] - 10];
      const [cx, cy] = clientOf(spot);
      noteInput(spot, cx, cy, undefined, { view: hit.view, p: at });
    }
  };
  /** Ends the note being written (kept). */
  let closeNote: (() => void) | null = null;
  const noteInput = (q: [number, number], cx: number, cy: number, edit?: DrawingNote, to?: DrawingNote["to"]) => {
    // One being written already: kept as it is.
    closeNote?.();
    const input = typingBox("bim-note-input", { multiline: true });
    input.placeholder = "Note (Shift+Enter: a new line)";
    input.value = edit?.text ?? "";
    const r = stage.getBoundingClientRect();
    stage.append(input);
    // On the screen whole (a phone is narrow): moved in from the right edge when it would run off.
    input.style.left = `${Math.max(4, Math.min(cx - r.left, r.width - input.offsetWidth - 4))}px`;
    input.style.top = `${Math.max(4, Math.min(cy - r.top - 14, r.height - input.offsetHeight - 4))}px`;
    const noSymbols = withSymbols(input);
    setTimeout(() => input.focus(), 0);
    let done = false;
    const finish = (keep: boolean) => {
      if (done) return;
      done = true;
      closeNote = null;
      const t = input.value.trim();
      input.remove();
      noSymbols();
      if (keep) {
        const o = opts();
        if (edit) set({ notes: t ? o.notes.map((n) => (n.id === edit.id ? { ...n, text: t } : n)) : o.notes.filter((n) => n.id !== edit.id) });
        else if (t) set({ notes: [...o.notes, { id: annId("note"), x: q[0], y: q[1], text: t, ...(to ? { to } : {}), ...(o.textHeight ? { size: o.textHeight } : {}) }] });
      }
      if (tool === "note") startTool(null);
    };
    input.addEventListener("keydown", (e) => {
      e.stopPropagation();
      // Enter writes it; Shift+Enter starts a new line (as AutoCAD's text).
      if (e.key === "Enter" && !e.shiftKey) (e.preventDefault(), finish(true));
      if (e.key === "Escape") finish(false);
    });
    closeNote = () => finish(true);
    // (Deferred: a symbol tapped under it, or a tool button, is pressed before it goes.)
    input.addEventListener("blur", () => setTimeout(() => finish(true), 250));
  };

  /** The colours a note, a leader, a line or a cloud can have (as AutoCAD's first ones). */
  const COLORS: [string, string][] = [["", "Black"], ["#d32f2f", "Red"], ["#f57c00", "Orange"], ["#c9a400", "Yellow"], ["#2e7d32", "Green"], ["#00838f", "Cyan"], ["#1565c0", "Blue"], ["#8e24aa", "Magenta"], ["#757575", "Grey"]];
  const LEADER_SIZES = [1.8, 2.5, 3.5, 5, 7, 10, 14];
  /** A text height typed in (as AutoCAD's: any height, mm on the paper). */
  const askHeight = async (now: number, apply: (v: number) => void) => {
    const r = await app.ui.dialog("Text height", [{ key: "h", label: "Height (mm on the paper)", value: String(now) }], "Any height from 0.5 to 100 mm.");
    if (!r) return;
    const v = Number(String(r.h).replace(",", "."));
    if (!(v >= 0.5 && v <= 100)) return app.ui.toast("Type a height from 0.5 to 100 mm", "error");
    apply(Math.round(v * 100) / 100);
  };
  /** The heights to pick from, with the one it has (if its own) and a typed one. */
  const heightRows = (now: number, apply: (v: number) => void): MenuRow[] => {
    const list = LEADER_SIZES.includes(now) ? LEADER_SIZES : [...LEADER_SIZES, now].sort((a, b) => a - b);
    return [...list.map((v): MenuRow => ({ label: `${v} mm`, checked: Math.abs(v - now) < 1e-6, run: () => apply(v) })), { label: "Other height…", run: () => void askHeight(now, apply) }];
  };
  /** Pick a colour of one's own (the system's colour window). */
  const ownColor = (now: string | undefined, put: (c: string) => void) => {
    const i = el("input", "") as HTMLInputElement;
    i.type = "color";
    i.value = now ?? "#000000";
    i.addEventListener("change", () => put(i.value));
    i.click();
  };
  /** The symbols typed into words (as AutoCAD's %%c, %%d, %%p and its Symbol list). */
  const SYMBOLS = ["Ø", "°", "±", "×", "≈", "≠", "≤", "≥", "²", "³", "µ", "Ω", "∠", "⊥", "∥", "△", "□", "⌴", "⌵", "↧", "Ⓜ", "Ⓛ", "Ⓔ", "Ⓟ"];
  const CODES: [RegExp, string][] = [[/%%c/gi, "Ø"], [/%%d/gi, "°"], [/%%p/gi, "±"]];
  /** A row of symbols under a typing box: a tap puts one where the caret is. Gone with the box. */
  const withSymbols = (input: HTMLElement & { value: string }) => {
    const bar = el("div", "bim-symbols");
    for (const c of SYMBOLS) {
      const b = el("button", "bim-symbol", c);
      b.title = c;
      // (Pressed without taking the caret from the box.)
      b.addEventListener("pointerdown", (e) => e.preventDefault());
      b.addEventListener("mousedown", (e) => e.preventDefault());
      b.addEventListener("click", () => {
        input.focus();
        if (!document.execCommand("insertText", false, c)) input.value += c;
      });
      bar.append(b);
    }
    // A stacked fraction (as AutoCAD's Stack): [a/b] over a bar, [a^b] without (a tolerance's limits).
    const frac = el("button", "bim-symbol", "a⁄b");
    frac.title = tr("Stacked fraction: [1/2] over a bar, [+0.1^-0.2] without");
    frac.addEventListener("pointerdown", (e) => e.preventDefault());
    frac.addEventListener("mousedown", (e) => e.preventDefault());
    frac.addEventListener("click", () => {
      input.focus();
      if (!document.execCommand("insertText", false, "[1/2]")) input.value += "[1/2]";
    });
    bar.append(frac);
    input.addEventListener("input", () => {
      if (!CODES.some(([r]) => (r.lastIndex = 0, r.test(input.value)))) return;
      let v = input.value;
      for (const [r, c] of CODES) v = v.replace(r, c);
      input.value = v;
      // The caret back at the end.
      const sel = getSelection();
      const r = document.createRange();
      r.selectNodeContents(input);
      r.collapse(false);
      sel?.removeAllRanges();
      sel?.addRange(r);
    });
    stage.append(bar);
    const place = () => {
      bar.style.left = input.style.left;
      bar.style.top = `${input.offsetTop + input.offsetHeight + 3}px`;
    };
    requestAnimationFrame(place);
    place();
    return () => bar.remove();
  };

  /** A new symbol's own defaults: a surface texture's Ra, the next datum letter, a position tolerance. */
  const symbolDefaults = (kind: SymbolKind): Omit<DrawingShape, "id" | "pts"> => {
    if (kind === "surface") return { kind, text: "Ra 3.2", surf: "removal" };
    if (kind === "fcf") return { kind, gdt: "position", text: "0.1", dia: true, datums: "A" };
    if (kind === "weld") return { kind, weld: "fillet", side: "arrow", text: "a5" };
    const used = new Set(opts().shapes.filter((x) => x.kind === "datum").map((x) => x.text));
    const letter = "ABCDEFGHJKLMNPRSTUVWXYZ".split("").find((c) => !used.has(c)) ?? "A";
    return { kind, text: letter };
  };
  const addSymbol = (kind: SymbolKind, pts: P2[]) => {
    const id = annId("shape");
    set({ shapes: [...opts().shapes, { id, ...symbolDefaults(kind), pts }] });
    if (tool) showHint(hintOf(tool));
    void symbolForm(id);
  };
  /** A symbol's own window: a surface texture's value and process, a datum's letter, a tolerance's characteristic, value and datums. */
  const symbolForm = async (id: string) => {
    const sh = opts().shapes.find((x) => x.id === id);
    if (!sh) return;
    const put = (patch: Partial<DrawingShape>) => set({ shapes: opts().shapes.map((v) => (v.id === id ? { ...v, ...patch } : v)) });
    if (sh.kind === "surface") {
      const value = input(sh.text ?? "", "Ra 3.2");
      const kind = select(sh.surf ?? "any", [["any", "Any process"], ["removal", "Material removed (machined)"], ["none", "No material removed"]]);
      const proc = input(sh.note ?? "", "Ground, milled…");
      const around = select(sh.around ? "1" : "", [["", "No"], ["1", "Yes"]]);
      if (!(await form("Surface Texture", [["Roughness", value], ["Process", kind], ["Written over it", proc], ["All around", around]], "As ISO 1302: the roughness under its line (Ra, Rz…), the process over it."))) return;
      return put({ text: value.value.trim() || undefined, surf: kind.value as DrawingShape["surf"], note: proc.value.trim() || undefined, around: around.value ? true : undefined });
    }
    if (sh.kind === "datum") {
      const letter = input(sh.text ?? "A", "A");
      if (!(await form("Datum Identifier", [["Letter", letter]]))) return;
      return put({ text: letter.value.trim().toUpperCase().slice(0, 3) || "A" });
    }
    if (sh.kind === "fcf") {
      const kind = select(sh.gdt ?? "position", GDT_NAMES.map(([k, n]): [string, string] => [k, n]));
      const dia = select(sh.dia ? "1" : "", [["", "No"], ["1", "Yes (Ø)"]]);
      const tol = input(sh.text ?? "0.1", "0.1");
      const datums = input(sh.datums ?? "", "A B C");
      const rows: [string, HTMLElement][] = [["Characteristic", kind], ["Tolerance", tol], ["Round zone", dia], ["Datums", datums]];
      if (!(await form("Feature Control Frame", rows, "A modifier goes after the value: Ⓜ, Ⓛ, Ⓟ (the symbols under the typing box)."))) return;
      return put({ gdt: kind.value as GdtKind, dia: dia.value ? true : undefined, text: tol.value.trim() || undefined, datums: datums.value.trim() || undefined });
    }
    if (sh.kind === "weld") {
      const kind = select(sh.weld ?? "fillet", WELD_NAMES.map(([k, n]): [string, string] => [k, n]));
      const side = select(sh.side ?? "arrow", [["arrow", "Arrow side"], ["other", "Other side"], ["both", "Both sides"]]);
      const size = input(sh.text ?? "", "a5");
      const len = input(sh.note ?? "", "4×50 (100)");
      const around = select(sh.around ? "1" : "", [["", "No"], ["1", "Yes"]]);
      const field = select(sh.field ? "1" : "", [["", "No"], ["1", "Yes"]]);
      const rows: [string, HTMLElement][] = [["Weld", kind], ["Side", side], ["Size", size], ["Length", len], ["All around", around], ["Field weld", field]];
      if (!(await form("Weld Symbol", rows, "As ISO 2553: the size before the sign (a: throat, z: leg), the length or count×length (pitch) after it."))) return;
      return put({ weld: kind.value as DrawingShape["weld"], side: side.value as DrawingShape["side"], text: size.value.trim() || undefined, note: len.value.trim() || undefined, around: around.value ? true : undefined, field: field.value ? true : undefined });
    }
  };
  /** A revision cloud's tag: the revision written in a triangle by it (empty: none). */
  const cloudTag = async (id: string) => {
    const sh = opts().shapes.find((x) => x.id === id);
    if (!sh) return;
    const revs = opts().revisions ?? [];
    const tag = input(sh.tag ?? revs[revs.length - 1]?.rev ?? "1", "1");
    if (!(await form("Revision Tag", [["Revision", tag]], "Written in a triangle by the cloud - empty: none."))) return;
    set({ shapes: opts().shapes.map((v) => (v.id === id ? { ...v, tag: tag.value.trim() || undefined } : v)) });
  };

  /** What Match Properties copies: how it looks, not what it says or where it is. */
  const LOOK_KEYS = ["color", "size", "bold", "italic", "underline", "align", "frame", "mask", "weight", "linetype", "dashed", "arrow", "landing", "attach", "arc", "inward"] as const;
  const lookOf = (x: Record<string, unknown>) => Object.fromEntries(LOOK_KEYS.filter((k) => k in x).map((k) => [k, x[k]])) as Partial<DrawingShape & DrawingNote>;
  const withLook = <T extends Record<string, unknown>>(x: T, look: Partial<DrawingShape & DrawingNote>): T => {
    const out: Record<string, unknown> = { ...x };
    for (const k of LOOK_KEYS) delete out[k];
    return { ...out, ...look } as T;
  };

  /**
   * A note's, a leader's, a line's, a cloud's or a symbol's properties, in a list at the pointer (the right button let
   * go on it, as AutoCAD's): its words and how they look, colour, line weight and type, arrowhead, landing, more
   * arrows, a cloud's arcs and tag, duplicate, match properties, delete. A dimension: its text and tolerance.
   */
  /**
   * The break of a view under the tap (its pair of zigzag lines), as the view's
   * own list has it: the view and which of its breaks.
   */
  const breakAt = (q: P2): { view: string; index: number } | null => {
    if (!layout) return null;
    const o = opts();
    for (const p of layout.views) {
      const breaks = o.viewEdits[p.id]?.breaks;
      if (!breaks?.length || !p.gaps?.length) continue;
      const r = extent(p);
      if (q[0] < r.x0 - 3 || q[0] > r.x1 + 3 || q[1] < r.y0 - 3 || q[1] > r.y1 + 3) continue;
      const v = fromPaper(p, q);
      let best: { index: number; d: number } | null = null;
      for (const g of p.gaps) {
        const a: P2 = [v[0], v[1]];
        a[g.axis] = g.at;
        const d = Math.hypot(...(sub2(toPaper(p, a), q) as [number, number]));
        if (d > tolerance() * 1.5 + 1.5) continue;
        // Where it is in the view as it was before the breaks: the break that holds it.
        const raw = rawPoint(p.id, a)[g.axis];
        const index = breaks.findIndex((b) => (b.dir === "v" ? 0 : 1) === g.axis && raw >= Math.min(b.from, b.to) - 1e-6 && raw <= Math.max(b.from, b.to) + 1e-6);
        if (index >= 0 && (!best || d < best.d)) best = { index, d };
      }
      if (best) return { view: p.id, index: best.index };
    }
    return null;
  };
  /** A view's edits put back as given (none left: the view as it was). */
  const putEdits = (id: string, patch: Partial<NonNullable<DrawingOptions["viewEdits"]>[string]>) => {
    const o = opts();
    const next = { ...(o.viewEdits[id] ?? {}), ...patch };
    for (const k of Object.keys(next) as (keyof typeof next)[]) {
      const v = next[k];
      if (v === undefined || (Array.isArray(v) && !v.length)) delete next[k];
    }
    const all = { ...o.viewEdits, [id]: next };
    if (!Object.keys(next).length) delete all[id];
    set({ viewEdits: Object.keys(all).length ? all : undefined });
  };
  /**
   * The right button let go on the sheet, on nothing of its own: on a break of a view,
   * what can be done to the break (take it away, or all of them); on a view, its
   * crop, breaks and broken-out sections taken away.
   */
  const viewMenu = (cx: number, cy: number) => {
    const q = sheetPoint({ clientX: cx, clientY: cy });
    if (!q || !layout) return;
    const o = opts();
    const brk = breakAt(q);
    const rows: (MenuRow | "-")[] = [];
    let id = brk?.view;
    if (brk) {
      const list = o.viewEdits[brk.view]?.breaks ?? [];
      rows.push({ label: "Delete break", shortcut: "Del", run: () => putEdits(brk.view, { breaks: list.filter((_, k) => k !== brk.index) }) });
      if (list.length > 1) rows.push({ label: "Delete all breaks of this view", run: () => putEdits(brk.view, { breaks: undefined }) });
    } else {
      const hit = freePick(q);
      id = hit?.view;
    }
    if (!id) return;
    const e = opts().viewEdits[id] ?? {};
    if (!brk && e.breaks?.length) rows.push({ label: e.breaks.length > 1 ? "Delete all breaks of this view" : "Delete break", run: () => putEdits(id!, { breaks: undefined }) });
    if (e.crop) rows.push({ label: "Delete crop", run: () => putEdits(id!, { crop: undefined }) });
    if (e.brokenOut?.length) rows.push({ label: "Delete broken-out sections", run: () => putEdits(id!, { brokenOut: undefined }) });
    if (!brk) {
      if (rows.length) rows.push("-");
      rows.push({ label: "Break view", run: () => startTool("breakView") });
      rows.push({ label: "Crop view", run: () => startTool("crop") });
    }
    selected = `view:${id}`;
    render();
    app.ui.menu(cx, cy, rows);
  };
  /** A dimension's own text height (the sheet's: back to it). */
  const putDimSize = (d: DrawingDim, v: number) => set(withDim(opts(), { ...d, size: Math.abs(v - (opts().dimText ?? 3.5)) < 1e-6 ? undefined : v }));
  const annMenu = (id: string, x: number, y: number) => {
    const o = opts();
    const sh = o.shapes.find((v) => v.id === id);
    const note = o.notes.find((v) => v.id === id);
    const dim = !sh && !note ? dimsOf(o).find((v) => v.id === id) : undefined;
    if (!sh && !note && !dim) return;
    selected = id;
    render();
    if (dim) {
      return app.ui.menu(x, y, [
        { label: "Text and tolerance…", run: () => void editDim(dim) },
        { label: "Text height", run: () => {}, kids: heightRows(dim.size ?? o.dimText ?? 3.5, (v) => putDimSize(dim, v)) },
        "-",
        { label: "Delete", shortcut: "Del", run: () => removeSelected() },
      ]);
    }
    const putShape = (patch: Partial<DrawingShape>) => set({ shapes: opts().shapes.map((v) => (v.id === id ? { ...v, ...patch } : v)) });
    const putNote = (patch: Partial<DrawingNote>) => set({ notes: opts().notes.map((v) => (v.id === id ? { ...v, ...patch } : v)) });
    const put = (patch: Partial<DrawingShape & DrawingNote>) => (sh ? putShape(patch as Partial<DrawingShape>) : putNote(patch as Partial<DrawingNote>));
    const it = (sh ?? note)!;
    const now = it.color;
    const paint = (c: string | undefined) => put({ color: c });
    const toggle = (label: string, k: "bold" | "italic" | "underline" | "mask", shortcut?: string): MenuRow => ({ label, shortcut, checked: !!it[k], run: () => put({ [k]: it[k] ? undefined : true }) });
    const choice = <V,>(label: string, list: [V | undefined, string][], cur: V | undefined, apply: (v: V | undefined) => void): MenuRow => ({
      label,
      run: () => {},
      kids: list.map(([v, name]): MenuRow => ({ label: name, checked: cur === v, run: () => apply(v) })),
    });
    const rows: (MenuRow | "-")[] = [];
    const words = sh?.kind === "leader" || !!note;
    if (words)
      rows.push({
        label: "Edit text",
        shortcut: "Enter",
        run: () => {
          if (sh) {
            const [cx, cy] = clientOf(sh.pts[sh.pts.length - 1]);
            wordsInput(id, cx, cy);
          } else if (note) {
            const [cx, cy] = clientOf([note.x, note.y]);
            noteInput([note.x, note.y], cx, cy, note);
          }
        },
      });
    if (sh && SYMBOL_TOOLS.includes(sh.kind as ToolId)) rows.push({ label: "Edit symbol…", shortcut: "Enter", run: () => void symbolForm(id) });
    if (sh?.kind === "cloud") rows.push({ label: "Revision tag…", run: () => void cloudTag(id) });
    rows.push({
      label: "Colour",
      run: () => {},
      kids: [...COLORS.map(([c, name]): MenuRow => ({ label: name, checked: (now ?? "") === c, run: () => paint(c || undefined) })), { label: "Other colour…", run: () => ownColor(now, (c) => paint(c)) }],
    });
    if (words || (sh && SYMBOL_TOOLS.includes(sh.kind as ToolId)) || sh?.tag) {
      const size = it.size ?? 3.5;
      rows.push({ label: "Text size", run: () => {}, kids: heightRows(size, (v) => put({ size: v })) });
    }
    if (words) {
      // As AutoCAD's text editor: bold, italic, underline, justification, a frame, a background mask.
      rows.push({
        label: "Text",
        run: () => {},
        kids: [
          toggle("Bold", "bold", "Ctrl+B"),
          toggle("Italic", "italic", "Ctrl+I"),
          toggle("Underline", "underline", "Ctrl+U"),
          ...([["left", "Align left"], ["center", "Centre"], ["right", "Align right"]] as const).map(([v, name]): MenuRow => ({ label: name, checked: (it.align ?? (note ? "left" : undefined)) === v, run: () => put({ align: v === "left" && note ? undefined : v }) })),
          toggle("Background mask", "mask"),
        ],
      });
      rows.push(choice("Frame", [[undefined, "None"], ["box", "Rectangle"], ["round", "Rounded"], ["circle", "Circle"]], it.frame, (v) => put({ frame: v as DrawingNote["frame"] })));
      if (note) rows.push(choice("Rotation", [[undefined, "0°"], [90, "90°"], [180, "180°"], [270, "270°"], [45, "45°"], [-45, "-45°"]], note.rotate, (v) => putNote({ rotate: v })));
    }
    if (sh?.kind === "leader") {
      rows.push(choice("Landing", [[0, "None"], [undefined, "2.5 mm"], [5, "5 mm"], [10, "10 mm"]], sh.landing, (v) => putShape({ landing: v })));
      rows.push(
        choice(
          "Text attachment",
          [[undefined, "Middle of the text"], ["top", "Middle of the top line"], ["bottom", "Middle of the bottom line"], ["underline", "Underline the bottom line"]],
          sh.attach,
          (v) => putShape({ attach: v as DrawingShape["attach"] }),
        ),
      );
    }
    if (sh && sh.kind !== "cloud" && sh.kind !== "datum") {
      const leader = sh.kind === "leader" || sh.kind === "surface" || sh.kind === "fcf";
      const kinds: [string, string][] = [["", leader ? "The drawing's" : "None"], ["filled", "Filled"], ["open", "Open"], ["dot", "Dot"], ["tick", "Tick"], ...(leader ? [["none", "None"] as [string, string]] : [])];
      rows.push({ label: "Arrowhead", run: () => {}, kids: kinds.map(([v, name]): MenuRow => ({ label: name, checked: (sh.arrow ?? "") === v, run: () => putShape({ arrow: (v || undefined) as typeof sh.arrow }) })) });
    }
    if (sh) {
      rows.push(choice("Line weight", [[undefined, "The drawing's"], [0.13, "0.13 mm"], [0.18, "0.18 mm"], [0.25, "0.25 mm"], [0.35, "0.35 mm"], [0.5, "0.5 mm"], [0.7, "0.7 mm"], [1, "1.0 mm"]], sh.weight, (v) => putShape({ weight: v })));
      const lt = sh.linetype ?? (sh.dashed ? "dashed" : undefined);
      rows.push(
        choice<LineType>("Line type", [[undefined, "Continuous"], ["dashed", "Dashed"], ["dotted", "Dotted"], ["dashdot", "Dash-dot"], ["center", "Centre"]], lt, (v) => putShape({ linetype: v, dashed: undefined })),
      );
      if (sh.kind === "line" || sh.kind === "spline") rows.push({ label: "Closed", checked: !!sh.closed, run: () => putShape({ closed: sh.closed ? undefined : true }) });
      if (sh.kind === "cloud") {
        rows.push(choice("Arc length", [[2, "2 mm"], [3, "3 mm"], [undefined, "5 mm"], [8, "8 mm"], [12, "12 mm"]], sh.arc, (v) => putShape({ arc: v })));
        rows.push({ label: "Reverse the arcs", checked: !!sh.inward, run: () => putShape({ inward: sh.inward ? undefined : true }) });
      }
      if (sh.kind === "leader") {
        rows.push("-");
        const align = (how: "column" | "row") => {
          aligning = { ref: id, how };
          hint.innerHTML = "";
          const done = el("button", "text-btn on", "Done");
          done.addEventListener("click", () => ((aligning = null), (hint.hidden = true)));
          hint.append(el("span", "", how === "column" ? "Tap the leaders to line up under this one" : "Tap the leaders to line up level with this one"), done);
          hint.hidden = false;
        };
        rows.push({
          label: "Align leaders",
          run: () => {},
          kids: [
            { label: "In a column with this one", run: () => align("column") },
            { label: "In a row with this one", run: () => align("row") },
          ],
        });
        rows.push({
          label: "Add leader",
          run: () => {
            addingLeader = id;
            hint.innerHTML = "";
            const cancel = el("button", "text-btn on", "Cancel");
            cancel.addEventListener("click", () => ((addingLeader = null), (hint.hidden = true)));
            hint.append(el("span", "", "Tap where the new arrow points"), cancel);
            hint.hidden = false;
          },
        });
        if (sh.more?.length)
          rows.push({
            label: "Remove leader",
            run: () => {},
            kids: [
              ...sh.more.map((_, k): MenuRow => ({ label: `${tr("Arrow")} ${k + 2}`, run: () => putShape({ more: sh.more!.filter((_m, j) => j !== k).length ? sh.more!.filter((_m, j) => j !== k) : undefined }) })),
              { label: "The first one (the next takes its place)", run: () => putShape({ pts: [...sh.more![0], ...sh.pts.slice(-1)], more: sh.more!.length > 1 ? sh.more!.slice(1) : undefined }) },
            ],
          });
      }
      if (sh.kind !== "cloud" || sh.pts.length > 2) {
        rows.push("-");
        rows.push({
          label: "Add a bend (in the middle of the last part)",
          run: () => {
            const n = sh.pts.length;
            const [A, B] = [sh.pts[n - 2], sh.pts[n - 1]];
            putShape({ pts: [...sh.pts.slice(0, n - 1), [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2 - 4], B] });
          },
        });
        rows.push({ label: "Remove the last bend", disabled: sh.pts.length < (sh.kind === "cloud" ? 4 : 3), run: () => putShape({ pts: [...sh.pts.slice(0, sh.pts.length - 2), sh.pts[sh.pts.length - 1]] }) });
        if (sh.kind !== "cloud") rows.push({ label: "Reverse (arrow at the other end)", run: () => putShape({ pts: [...sh.pts].reverse() }) });
      }
    }
    rows.push("-");
    rows.push({ label: "Duplicate", shortcut: "Ctrl+D", run: () => duplicate(id) });
    rows.push({ label: "Copy properties", run: () => ((propClip = lookOf(it as unknown as Record<string, unknown>)), app.ui.toast("Properties copied - right click another, Paste properties")) });
    rows.push({ label: "Paste properties", disabled: !propClip, run: () => propClip && (sh ? set({ shapes: opts().shapes.map((v) => (v.id === id ? withLook(v as unknown as Record<string, unknown>, propClip!) as unknown as DrawingShape : v)) }) : set({ notes: opts().notes.map((v) => (v.id === id ? withLook(v as unknown as Record<string, unknown>, propClip!) as unknown as DrawingNote : v)) })) });
    rows.push({ label: "Delete", shortcut: "Del", run: () => removeSelected() });
    app.ui.menu(x, y, rows);
  };
  /** A copy of a note or of something drawn by hand, a little down and right, picked (as AutoCAD's COPY). */
  const duplicate = (id: string) => {
    const o = opts();
    const sh = o.shapes.find((v) => v.id === id);
    const note = o.notes.find((v) => v.id === id);
    const by = 5;
    if (sh) {
      const nid = annId("shape");
      const move = (P: P2): P2 => [P[0] + by, P[1] + by];
      selected = nid;
      set({ shapes: [...o.shapes, { ...structuredClone(sh), id: nid, pts: sh.pts.map(move), ...(sh.more ? { more: sh.more.map((m) => m.map(move)) } : {}) }] });
    } else if (note) {
      const nid = annId("note");
      selected = nid;
      set({ notes: [...o.notes, { ...structuredClone(note), id: nid, x: note.x + by, y: note.y + by }] });
    }
  };
  const removeSelected = () => {
    const id = selected;
    if (!id) return;
    selected = null;
    const o = opts();
    if (id.startsWith("balloon:")) {
      // (An item number is the parts list's: it is not taken off here - Balloons, in Properties, does that for all
      // of them. One moved by hand goes back to where the sheet puts it.)
      const { [id.slice(8)]: _gone, ...rest } = o.balloonAt;
      return void set({ balloonAt: Object.keys(rest).length ? rest : undefined });
    }
    if (id.startsWith("view:")) {
      const v = id.slice(5);
      // A section, a detail or an added view: gone with what was put on it, and the views made from it.
      // A standard view taken off: the same for what was made from it (its switch in Views brings it back).
      const gone = new Set([v]);
      for (let grew = true; grew; ) {
        grew = false;
        for (const x of [...o.sections, ...o.details, ...o.extra]) if (!gone.has(x.id) && x.view && gone.has(x.view)) (gone.add(x.id), (grew = true));
      }
      const keep = <T extends { id: string; view?: string }>(list: T[]) => list.filter((x) => !gone.has(x.id) && !(x.view && gone.has(x.view)));
      const madeOf = gone.size > 1 || o.sections.some((x) => x.id === v) || o.details.some((x) => x.id === v) || o.extra.some((x) => x.id === v);
      if (madeOf) {
        set({
          ...(VIEW_SPECS.some((x) => x.id === v) ? { views: { ...o.views, [v === "left" || v === "right" ? "side" : v]: false } } : {}),
          sections: keep(o.sections),
          details: keep(o.details),
          extra: keep(o.extra),
          dims: keep(o.dims),
          marks: keep(o.marks),
          notes: o.notes.map((n) => (n.to && gone.has(n.to.view) ? { id: n.id, x: n.x, y: n.y, text: n.text, ...(n.size ? { size: n.size } : {}) } : n)),
        });
        return;
      }
      // A view taken off: back with its switch in Views.
      const key = v === "left" || v === "right" ? "side" : (v as "front" | "top" | "iso");
      set({ views: { ...o.views, [key]: false } });
    } else if (isOverall(id)) {
      set({ overallDims: { ...o.overallDims, [id]: { ...o.overallDims[id], hidden: true } } });
      app.ui.toast("Overall size taken off: Overall sizes, off and on again, brings it back");
    } else set({ dims: o.dims.filter((d) => d.id !== id), notes: o.notes.filter((n) => n.id !== id), marks: o.marks.filter((m) => m.id !== id), images: o.images.filter((m) => m.id !== id), shapes: o.shapes.filter((s) => s.id !== id), holeTables: o.holeTables.filter((t) => t.id !== id) });
  };
  /** Every dimension on the sheet laid out by the book: rows out from the views, shorter inside longer, values clear. */
  /** Auto Dimension (as SolidWorks'): what was put on by itself before goes, the new ones come, then all are arranged. */
  const autoDimension = () => {
    if (!layout) return app.ui.toast("The views are still being drawn - a moment");
    const s = settings.value;
    const o = opts();
    const made = autoDims(onSheet, layout, { holes: s.autoDimHoles, radii: s.autoDimRadii, positions: s.autoDimPositions });
    set({ dims: [...o.dims.filter((d) => !isAutoDim(d.id)), ...made], ...(s.autoDimOverall ? { overall: true } : {}) });
    arrange();
    app.ui.toast(made.length || s.autoDimOverall ? tr("Auto Dimension: {0} dimensions put on").replace("{0}", String(made.length + (s.autoDimOverall ? 3 : 0))) : "Nothing to dimension: turn more on in Auto Dimension's options");
  };
  const autoOptions = (at: HTMLElement) => {
    const r = at.getBoundingClientRect();
    const s = settings.value;
    const row = (label: string, k: "autoDimHoles" | "autoDimRadii" | "autoDimPositions" | "autoDimOverall") => ({ label, checked: s[k], run: () => (settings.set(k, !settings.value[k]), autoOptions(at)) });
    app.ui.menu(r.right, r.top, [row("Holes and shafts (Ø, counted)", "autoDimHoles"), row("Rounded corners (R)", "autoDimRadii"), row("Where the holes are", "autoDimPositions"), row("Overall sizes", "autoDimOverall")]);
  };
  const arrange = () => {
    if (!layout) return;
    const o = opts();
    const all = dimsOf(o);
    if (!all.length) return app.ui.toast("No dimensions to arrange");
    let cur = o;
    let patch: Partial<DrawingOptions> = {};
    for (const d of arrangeDims(all, layout, o)) {
      const p = withDim(cur, d);
      patch = { ...patch, ...p };
      cur = { ...cur, ...p } as typeof o;
    }
    set(patch);
    app.ui.toast(`${all.length} dimension${all.length === 1 ? "" : "s"} arranged`);
  };
  /** Every dimension on the sheet: the overall sizes, then those put on by hand. */
  const dimsOf = (o: ReturnType<typeof opts>): DrawingDim[] => [...(layout ? overallDims(o, layout) : []), ...o.dims];
  /** A dimension changed: one put on by hand in its list; an overall size, as what was changed on it. */
  const withDim = (o: ReturnType<typeof opts>, d: DrawingDim): Partial<DrawingOptions> => {
    if (!isOverall(d.id)) return { dims: o.dims.map((x) => (x.id === d.id ? d : x)) };
    // (Its text's height too: an overall size's Text height, from its list or its window, was dropped.)
    const edit: NonNullable<DrawingOptions["overallDims"]>[string] = { offset: d.offset, slide: d.slide, prefix: d.prefix, suffix: d.suffix, tol: d.tol, size: d.size };
    for (const k of Object.keys(edit) as (keyof typeof edit)[]) if (edit[k] === undefined) delete edit[k];
    return { overallDims: { ...o.overallDims, [d.id]: edit } };
  };

  /** With something picked and no tool on: what it is, and what can be done to it. */
  const showSelection = () => {
    chip.hidden = true;
    if (tool) return;
    hint.innerHTML = "";
    hint.hidden = false;
    if (!selected) {
      // Nothing picked, no tool on: what can be done from here (it said nothing, and the sheet looked like a picture).
      hint.append(el("span", "bim-idle-hint", "Drag a dimension or a note to move it. Tap a view for its handle. Double-tap text to edit it. Tools are on the left."));
      return;
    }
    const id = selected;
    const o = opts();
    const button = (label: string, run: () => void, on = false) => {
      const b = el("button", `text-btn${on ? " on" : ""}`, label);
      b.addEventListener("click", run);
      hint.append(b);
    };
    /** A view's scale, picked from the standard ones: on the chip under its handle. */
    const scaleSelect = (now: number, change: (s: number) => void) => {
      const s = chip;
      s.innerHTML = "";
      for (const sc of SCALES) {
        const op = el("option", "", scaleLabel(sc));
        op.value = String(sc);
        op.selected = Math.abs(sc - now) < 1e-9;
        s.append(op);
      }
      if (![...s.options].some((x) => x.selected)) {
        const op = el("option", "", scaleLabel(now));
        op.value = String(now);
        op.selected = true;
        s.prepend(op);
      }
      s.onchange = () => change(Number(s.value));
      s.hidden = false;
    };
    if (id.startsWith("view:")) {
      const v = id.slice(5);
      const sec = o.sections.find((x) => x.id === v);
      const det = o.details.find((x) => x.id === v);
      const ex = o.extra.find((x) => x.id === v);
      const now = layout?.views.find((x) => x.id === v)?.s ?? 1;
      if (ex) {
        hint.append(el("span", "", extraName(ex, o)));
        // A view lined up with another is at its scale (the lines run on from one to the other).
        if (ex.orient || isIsoView(ex)) scaleSelect(now, (s) => set({ extra: o.extra.map((x) => (x === ex ? { ...x, scale: s } : x)) }));
        else hint.append(el("span", "bim-sub", "Scale: its view's"));
      } else if (v === "iso") {
        hint.append(el("span", "", "Isometric view"));
        scaleSelect(now, (s) => set({ isoScale: s }));
      } else if (VIEW_SPECS.some((x) => x.id === v)) {
        // The front, top and side views share one scale: they line up.
        hint.append(el("span", "", VIEW_NAMES[v] ?? "View"));
        scaleSelect(now, (s) => set({ scale: s }));
      } else if (sec) {
        hint.append(el("span", "", `Section ${sec.letter}-${sec.letter}`));
        button("Flip", () => set({ sections: o.sections.map((x) => (x === sec ? { ...x, look: [-x.look[0], -x.look[1]] as P2 } : x)) }));
      } else if (det) {
        hint.append(el("span", "", `Detail ${det.letter}`));
        scaleSelect(now, (s) => set({ details: o.details.map((x) => (x === det ? { ...x, scale: s } : x)) }));
      } else hint.append(el("span", "", VIEW_NAMES[v] ?? "View"));
    } else {
      const d = dimsOf(o).find((x) => x.id === id);
      const n = o.notes.find((x) => x.id === id);
      const img = o.images.find((x) => x.id === id);
      if (id.startsWith("balloon:")) {
        hint.append(el("span", "", "Item number"));
        hint.append(el("span", "bim-sub", "Drag it where it reads well"));
        // (Put by hand: back to where the sheet puts it.)
        if (o.balloonAt[id.slice(8)]) {
          button("Put back", () => {
            const { [id.slice(8)]: _gone, ...rest } = o.balloonAt;
            selected = null;
            set({ balloonAt: Object.keys(rest).length ? rest : undefined });
          });
        }
        button("Done", () => ((selected = null), render()), true);
        return;
      }
      if (img) {
        hint.append(el("span", "", "Picture"));
        // Bigger or smaller about its middle.
        const resize = (k: number) => set({ images: o.images.map((x) => (x === img ? { ...x, x: img.x - (img.w * (k - 1)) / 2, y: img.y - (img.h * (k - 1)) / 2, w: img.w * k, h: img.h * k } : x)) });
        button("Smaller", () => resize(1 / 1.25));
        button("Bigger", () => resize(1.25));
      } else if (d) {
        hint.append(el("span", "", d.minmax ? "Min-Max Distance" : isOverall(d.id) ? "Overall size" : "Dimension"));
        if (looseNow.includes(d.id)) hint.append(el("span", "", "No longer fits the model: delete it and put it on again"));
        const mm = d.minmax;
        if (mm) {
          const pv = layout?.views.find((x) => x.id === d.view);
          const flip = (max: boolean) => {
            const [a, b] = max ? mm.max : mm.min;
            if (len2(sub2(a, b)) < 1e-6) return app.ui.toast("They meet: the nearest is no distance");
            set({ dims: o.dims.map((x) => (x === d ? { ...x, a, b, max: max || undefined, offset: pv ? outward(pv, a, b) : x.offset } : x)) });
          };
          button("Min", () => flip(false), !d.max);
          button("Max", () => flip(true), !!d.max);
        }
        // How far out from what it measures, typed (mm on the paper).
        const far = typingBox("bim-input bim-dim-far");
        far.inputMode = "decimal";
        far.value = String(Math.round(Math.abs(d.offset) * 10) / 10);
        far.title = "How far out from what it measures (mm on the paper)";
        far.addEventListener("change", () => {
          // (A comma as the decimal mark is read as a point, as in the tolerance boxes. Not a size on the sheet: said,
          // and the box shows the distance again. "1e999" was kept as no distance at all, and the dimension was saved
          // without one.)
          const v = Number(far.value.trim().replace(",", "."));
          const most = Math.max(...sheetSize(opts()));
          if (!(v > 0 && v <= most)) {
            far.value = String(Math.round(Math.abs(d.offset) * 10) / 10);
            return app.ui.toast(`The distance is a size above 0 and at most ${most} (mm on the paper)`);
          }
          set(withDim(o, { ...d, offset: (d.kind === "length" || d.kind === "distance" ? Math.sign(d.offset) || 1 : 1) * v }));
        });
        far.addEventListener("keydown", (e) => e.stopPropagation());
        const lab = el("label", "bim-dim-farlabel", "Distance");
        lab.append(far);
        hint.append(lab);
        if (d.slide) button("Centre text", () => set(withDim(o, { ...d, slide: undefined })));
        button("Text and tolerance", () => void editDim(d));
      } else if (n) {
        hint.append(el("span", "", "Note"));
        // How tall its letters are: a step smaller or bigger (2.5 to 14 mm on the paper).
        const SIZES = [2.5, 3.5, 5, 7, 10, 14];
        const now = n.size ?? 3.5;
        const at = SIZES.reduce((best, s, i) => (Math.abs(s - now) < Math.abs(SIZES[best] - now) ? i : best), 0);
        const resize = (to: number) => set({ notes: o.notes.map((x) => (x === n ? { ...x, size: SIZES[to] === 3.5 ? undefined : SIZES[to] } : x)) });
        const smaller = el("button", "text-btn", "A−");
        smaller.title = "Smaller text";
        (smaller as HTMLButtonElement).disabled = at === 0;
        smaller.addEventListener("click", () => resize(at - 1));
        const bigger = el("button", "text-btn", "A+");
        bigger.title = "Bigger text";
        (bigger as HTMLButtonElement).disabled = at === SIZES.length - 1;
        bigger.addEventListener("click", () => resize(at + 1));
        hint.append(smaller, el("span", "bim-sub", `${now} mm`), bigger);
        button("Edit", () => {
          const [cx, cy] = clientOf([n.x, n.y]);
          noteInput([n.x, n.y], cx, cy, n);
        });
      } else if (o.shapes.some((s) => s.id === id)) {
        const s = o.shapes.find((x) => x.id === id)!;
        const put = (patch: Partial<typeof s>) => set({ shapes: o.shapes.map((x) => (x === s ? { ...x, ...patch } : x)) });
        const names: Record<DrawingShape["kind"], string> = { leader: "Leader", spline: "Spline", cloud: "Revision cloud", line: "Line", surface: "Surface texture", datum: "Datum identifier", fcf: "Feature control frame", weld: "Weld symbol" };
        hint.append(el("span", "", names[s.kind]));
        if (SYMBOL_TOOLS.includes(s.kind as ToolId)) button("Edit", () => void symbolForm(s.id));
        if (s.kind === "cloud") button("Tag", () => void cloudTag(s.id));
        if (s.kind !== "cloud" && s.kind !== "datum") {
          // Its arrowhead: the drawing's, or one of its own.
          const kinds: [string, string][] = [["", s.kind === "leader" ? "Arrow: the drawing's" : "No arrow"], ["filled", "Arrow: filled"], ["open", "Arrow: open"], ["dot", "Arrow: dot"], ["tick", "Arrow: tick"], ...(s.kind === "leader" ? [["none", "No arrow"] as [string, string]] : [])];
          const sel = select(s.arrow ?? "", kinds);
          sel.classList.add("bim-dim-arrow");
          sel.addEventListener("change", () => put({ arrow: (sel.value || undefined) as typeof s.arrow }));
          hint.append(sel);
        }
        // Its colour (as AutoCAD's), and a leader's text size.
        const col = select(s.color ?? "", [...COLORS, ["own", "Other colour…"]]);
        col.classList.add("bim-dim-arrow");
        if (s.color && !COLORS.some(([c]) => c === s.color)) {
          const op = el("option", "", s.color);
          (op as HTMLOptionElement).value = s.color;
          (op as HTMLOptionElement).selected = true;
          col.prepend(op);
        }
        col.addEventListener("change", () => (col.value === "own" ? ownColor(s.color, (c) => put({ color: c })) : put({ color: col.value || undefined })));
        hint.append(col);
        if (s.kind === "leader") {
          const now = s.size ?? 3.5;
          const list = LEADER_SIZES.includes(now) ? LEADER_SIZES : [...LEADER_SIZES, now].sort((a, b) => a - b);
          const sz = select(String(now), [...list.map((v): [string, string] => [String(v), `${v} mm`]), ["own", "Other height…"]]);
          sz.classList.add("bim-dim-arrow");
          sz.title = "Text size";
          sz.addEventListener("change", () => (sz.value === "own" ? void askHeight(now, (v) => put({ size: v })).then(() => render()) : put({ size: Number(sz.value) })));
          hint.append(sz);
        }
        const dashedNow = (s.linetype ?? (s.dashed ? "dashed" : undefined)) === "dashed";
        button("Dashed", () => put({ linetype: dashedNow ? undefined : "dashed", dashed: undefined }), dashedNow);
        if (s.kind === "line" || s.kind === "spline") button("Closed", () => put({ closed: s.closed ? undefined : true }), !!s.closed);
        if (s.kind === "leader")
          button("Text", () => {
            const E = s.pts[s.pts.length - 1];
            const [cx, cy] = clientOf(E);
            wordsInput(s.id, cx, cy);
          });
      } else hint.append(el("span", "", "Centreline"));
    }
    if (selected && (opts().shapes.some((x) => x.id === selected) || opts().notes.some((x) => x.id === selected) || dimsOf(opts()).some((x) => x.id === selected))) {
      // Its properties (what the right button shows): for a finger too.
      const pid = selected;
      const more = el("button", "text-btn", "⋯");
      more.title = "Properties (as the right button)";
      more.addEventListener("click", () => {
        const r = more.getBoundingClientRect();
        annMenu(pid, r.left, r.bottom);
      });
      hint.append(more);
    }
    button("Delete", removeSelected);
    button("Done", () => ((selected = null), render()), true);
  };

  // ---- Base views: which way, at what scale, then where.
  let pendingBase: { orient: ViewOrient; scale?: number; explode?: number } = { orient: "front" };
  const chooseBase = async () => {
    const orient = select(pendingBase.orient, Object.entries(ORIENTS).map(([k, r]) => [k, r.name]));
    const scale = select(String(pendingBase.scale ?? ""), [["", `The sheet's (${scaleLabel(layout?.scale ?? 1)})`], ...SCALES.map((s): [string, string] => [String(s), scaleLabel(s)])]);
    if (!(await form("Base View", [["View from", orient], [scaleWord(), scale]]))) return;
    pendingBase = { orient: orient.value as ViewOrient, ...(scale.value ? { scale: Number(scale.value) } : {}) };
    startTool("base");
  };
  /** An exploded view: the parts moved apart from their middle (an assembly's, with its item balloons). */
  const chooseExploded = async () => {
    const orient = select("iso-fr", Object.entries(ORIENTS).map(([k, r]) => [k, r.name]));
    const spread = select("1", [["0.5", "A little"], ["1", "Apart"], ["2", "Far apart"], ["3", "Very far"]]);
    const scale = select("", [["", `The sheet's (${scaleLabel(layout?.scale ?? 1)})`], ...SCALES.map((s): [string, string] => [String(s), scaleLabel(s)])]);
    if (!(await form("Exploded View", [["View from", orient], ["Spread", spread], [scaleWord(), scale]]))) return;
    pendingBase = { orient: orient.value as ViewOrient, explode: Number(spread.value), ...(scale.value ? { scale: Number(scale.value) } : {}) };
    startTool("base");
  };

  // ---- Pictures: a file from the device, made small enough to keep in the project.
  const addImage = async () => {
    const input = el("input", "");
    input.type = "file";
    input.accept = "image/*";
    const file = await new Promise<File | null>((resolve) => {
      input.addEventListener("change", () => resolve(input.files?.[0] ?? null));
      input.click();
    });
    if (!file) return;
    try {
      const url = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = () => reject(r.error);
        r.readAsDataURL(file);
      });
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("not a picture"));
        img.src = url;
      });
      // At most 1200 pixels across: plenty on paper, and the project stays small.
      const k = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
      let src = url;
      if (k < 1 || file.size > 400_000) {
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.naturalWidth * k));
        c.height = Math.max(1, Math.round(img.naturalHeight * k));
        c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
        src = file.type === "image/png" || file.type === "image/svg+xml" ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.85);
      }
      const [W, H] = sheetSize(opts());
      const w = Math.min(60, W / 4);
      const h = (w * img.naturalHeight) / Math.max(1, img.naturalWidth);
      const id = annId("img");
      set({ images: [...opts().images, { id, x: (W - w) / 2, y: (H - h) / 2, w, h, src }] });
      startTool(null);
      selected = id;
      render();
    } catch {
      app.ui.toast("That file isn't a picture this can show");
    }
  };

  /** A small window of rows; resolves true on OK. */
  const form = (title: string, rows: [string, HTMLElement][], note?: string): Promise<boolean> =>
    new Promise((resolve) => {
      const back = el("div", "dialog-back over-sheet");
      const box = el("form", "dialog");
      // (A tap beside its boxes: the focus stays in the window, and Escape closes it - it went to the page, and Escape
      // there closed the sheet under it.)
      box.tabIndex = -1;
      box.append(el("div", "panel-title", title));
      if (note) box.append(el("div", "dialog-note", note));
      const list = el("div", "dialog-list");
      for (const [label, control] of rows) {
        const l = el("label", "dialog-field");
        l.append(el("span", "field-label", label), control);
        list.append(l);
      }
      box.append(list);
      const done = (ok: boolean) => {
        back.remove();
        resolve(ok);
      };
      const buttons = el("div", "panel-buttons");
      const ok = textButton("OK", "Enter", () => done(true), true);
      buttons.append(textButton("Cancel", "Esc", () => done(false)), ok);
      for (const b of buttons.querySelectorAll("button")) b.type = "button";
      box.append(buttons);
      box.addEventListener("submit", (e) => (e.preventDefault(), done(true)));
      box.addEventListener("keydown", (e) => {
        if (e.key === "Escape") done(false);
        if (e.key === "Enter" && !(e.target as HTMLElement).closest("select")) (e.preventDefault(), enterPresses(buttons, ok, document.activeElement).click());
        e.stopPropagation();
      });
      back.append(box);
      back.addEventListener("pointerdown", (e) => e.target === back && done(false));
      document.body.append(back);
      // (Focused when the press that opened it is over - opened by a tap on the sheet, that tap's own focus went to
      // the page after it, and "B" typed for a datum's letter, Enter and Esc all went nowhere. Its first box on
      // show - a list's stand-in, not the list it hides -, its value picked to be typed over; none: the window.)
      setTimeout(() => {
        const first = [...list.querySelectorAll<HTMLElement>("input, select, .text-field, button.sg-select")].find((c) => c.getClientRects().length);
        if (!first) return box.focus();
        first.focus();
        (first as unknown as { select?: () => void }).select?.();
      });
    });
  const select = (value: string, options: [string, string][]) => {
    const s = el("select", "bim-select");
    for (const [v, t] of options) {
      const op = el("option", "", t);
      op.value = v;
      op.selected = v === value;
      s.append(op);
    }
    return s;
  };
  const input = (value: string, placeholder = "") => {
    const i = typingBox();
    i.value = value;
    i.placeholder = placeholder;
    return i;
  };

  /** A dimension's text before and after its value, and its tolerance. */
  const editDim = async (d: DrawingDim) => {
    const o = opts();
    const angle = d.kind === "angle";
    // Tolerances are typed in the drawing's units (degrees for an angle), kept in mm (radians).
    const k = angle ? Math.PI / 180 : UNIT_MM[o.units];
    const shown = (v?: number) => (v === undefined ? "" : String(Math.round((v / k) * 1e6) / 1e6));
    const pre = input(d.prefix ?? "", "e.g. 4×");
    const post = input(d.suffix ?? "", "e.g. THRU");
    const kind = select(d.tol?.kind ?? "none", [
      ["none", "None"],
      ["sym", "Symmetrical (±)"],
      ["dev", "Deviation (+ / -)"],
      ["limits", "Limits (largest / smallest)"],
      ["basic", "Basic (boxed)"],
      ["fit", "Fit class (ISO 286)"],
    ]);
    const fitCode = input("", "e.g. H7 or g6");
    const up = input(shown(d.tol?.up), "0");
    const down = input(shown(d.tol?.down), "same as upper");
    const height = input(String(d.size ?? o.dimText ?? 3.5), "3.5");
    up.inputMode = down.inputMode = height.inputMode = "decimal";
    const unit = angle ? "°" : o.units;
    if (!(await form("Dimension text", [["Before the value", pre], ["After the value", post], ["Text height (mm)", height], ["Tolerance", kind], [`Upper (${unit})`, up], [`Lower (${unit})`, down], ["Fit class", fitCode]]))) return;
    const h = Number(height.value.trim().replace(",", "."));
    const ownSize = h >= 0.5 && h <= 100 && Math.abs(h - (o.dimText ?? 3.5)) > 1e-6 ? Math.round(h * 100) / 100 : undefined;
    d = { ...d, size: ownSize };
    if (d.size === undefined) delete d.size;
    if (kind.value === "fit") {
      // The zone's deviations at the dimension's own size, the class written after the value.
      const size = dimValue(d, layout?.views.find((x) => x.id === d.view)?.gaps);
      const z = size !== null && !angle ? zone(size, fitCode.value) : null;
      if (!z) return void app.ui.toast("Type a fit class the tables have for this size (e.g. H7, g6; sizes to 500 mm)");
      const next: DrawingDim = { ...d, prefix: pre.value || undefined, suffix: `${post.value ? `${post.value} ` : ""}${fitCode.value.trim()}`, tol: { kind: "dev", up: z.upper, down: -z.lower } };
      if (!next.prefix) delete next.prefix;
      set(withDim(opts(), next));
      return;
    }
    const num = (s: string) => {
      const v = Number(s.trim().replace(",", "."));
      return s.trim() && Number.isFinite(v) ? Math.abs(v) * k : undefined;
    };
    const t = kind.value as NonNullable<DimText["tol"]>["kind"] | "none";
    // A tolerance typed that is not a number ("1e999", "abc"): said, and nothing changed, as the Distance box does. (It
    // was dropped without a word, the dimension saved with no tolerance.)
    if (t !== "none") {
      const bad = ([["Upper", up], ["Lower", down]] as const).find(([, box]) => box.value.trim() && num(box.value) === undefined);
      if (bad) return app.ui.toast(`${bad[0]} tolerance: "${bad[1].value.trim()}" is not a size - type a number such as 0.1. Nothing was changed.`);
    }
    const next: DrawingDim = { ...d, prefix: pre.value || undefined, suffix: post.value || undefined, tol: t === "none" ? undefined : { kind: t, up: num(up.value), down: num(down.value) } };
    for (const key of ["prefix", "suffix", "tol"] as const) if (next[key] === undefined) delete next[key];
    set(withDim(opts(), next));
  };

  /** The first drawing: title, sheet, scale, views - then the sheet. */
  const preferences = async (): Promise<boolean> => {
    const o = opts();
    const title = input(o.title);
    const orient = select(o.portrait ? "portrait" : "landscape", [
      ["landscape", "Landscape"],
      ["portrait", "Portrait"],
    ]);
    const size = select(o.size, (Object.keys(SHEETS) as SheetSize[]).map((s) => [s, `${s.startsWith("ANSI") ? s : `ISO ${s}`} (${SHEETS[s][0]} × ${SHEETS[s][1]} mm)`]));
    const scale = select("auto", [["auto", "Largest that fits"], ...SCALES.map((s) => [String(s), scaleLabel(s)] as [string, string])]);
    const four = el("input", "");
    four.type = "checkbox";
    four.checked = true;
    const ok = await form(
      "Drawing preferences",
      [
        ["Drawing title", title],
        ["Orientation", orient],
        ["Sheet size", size],
        ["View-to-sheet scale", scale],
        ["Include 4 views: front, top, side, isometric", four],
      ],
      "All of these can be changed later in Properties.",
    );
    if (!ok) return false;
    set({
      title: title.value.trim() && (title.value.trim() !== o.title || startTitle) ? title.value.trim() : undefined,
      portrait: orient.value === "portrait" || undefined,
      size: size.value as SheetSize,
      scale: scale.value === "auto" ? undefined : Number(scale.value),
      views: four.checked ? undefined : { front: true, top: false, side: false, iso: false },
    });
    return true;
  };

  const onKey = (e: KeyboardEvent) => {
    // (Typing boxes are editable text, not inputs: an F, a 0, a minus or a plus typed into a note, the title or a
    // dimension's Distance zoomed the sheet instead, and Backspace there deleted what was picked on the sheet.)
    const into = e.target as HTMLElement;
    // (An open list's keys are its own - Esc closes it, the arrows walk it: its rows sit outside any window, and Esc
    // there went to the sheet instead, the list staying open over the window's buttons.)
    if (into.closest?.("input, textarea, .dialog, .sg-select-list") || into.isContentEditable) return;
    // The rest is the workspace's: the model's own keys behind it are not run from here (a letter opened a modelling
    // tool behind the sheet, Delete with nothing picked on it deleted the bodies picked in the model). Undo, redo and
    // save still are.
    if (!((e.ctrlKey || e.metaKey) && /^[zys]$/i.test(e.key))) e.stopPropagation();
    // In the middle of a drag: Escape, or Ctrl+Z once it has moved, takes back the drag alone. (It went on, and the
    // release put it down: after Escape where it was let go, after Ctrl+Z with what was undone back again.) Undo or
    // redo with nothing moved yet ends the drag and is the app's as ever.
    if (drag) {
      const undo = (e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key);
      if (e.key === "Escape" || (undo && drag.moved && e.key.toLowerCase() === "z" && !e.shiftKey)) {
        e.preventDefault();
        e.stopPropagation();
        return dropDrag();
      }
      if (undo) dropDrag();
    }
    if (into.closest?.("select")) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (aligning || addingLeader) (aligning = null), (addingLeader = null), (hint.hidden = true);
      else if (tool) startTool(null);
      else if (selected) (selected = null), render();
      else shut();
    } else if (e.key === "Enter" && tool && SHAPE_TOOLS.includes(tool)) {
      e.preventDefault();
      e.stopPropagation();
      finishShape(true);
    } else if ((e.ctrlKey || e.metaKey) && !e.altKey && selected && ["d", "b", "i", "u"].includes(e.key.toLowerCase())) {
      // Ctrl+D: a copy; Ctrl+B, I, U: a picked note's or leader's words bold, italic, underlined.
      const o = opts();
      const sh = o.shapes.find((v) => v.id === selected);
      const note = o.notes.find((v) => v.id === selected);
      if (!sh && !note) return;
      e.preventDefault();
      e.stopPropagation();
      const k = e.key.toLowerCase();
      if (k === "d") return duplicate(selected);
      const prop = k === "b" ? "bold" : k === "i" ? "italic" : "underline";
      if (sh && sh.kind !== "leader") return;
      const it = (sh ?? note)!;
      const patch = { [prop]: it[prop] ? undefined : true };
      if (sh) set({ shapes: o.shapes.map((v) => (v.id === sh.id ? { ...v, ...patch } : v)) });
      else set({ notes: o.notes.map((v) => (v.id === note!.id ? { ...v, ...patch } : v)) });
    } else if (e.key === "Enter" && !tool && selected && opts().shapes.some((v) => v.id === selected && (SYMBOL_TOOLS.includes(v.kind as ToolId) || v.kind === "cloud"))) {
      e.preventDefault();
      e.stopPropagation();
      const sh = opts().shapes.find((v) => v.id === selected)!;
      void (sh.kind === "cloud" ? cloudTag(sh.id) : symbolForm(sh.id));
    } else if (e.key === "Enter" && !tool && selected) {
      // Enter on a picked leader or note: its words written again (as a double click).
      const o = opts();
      const sh = o.shapes.find((v) => v.id === selected && v.kind === "leader");
      const note = o.notes.find((v) => v.id === selected);
      if (sh || note) {
        e.preventDefault();
        e.stopPropagation();
        if (sh) {
          const [cx, cy] = clientOf(sh.pts[sh.pts.length - 1]);
          wordsInput(sh.id, cx, cy);
        } else if (note) {
          const [cx, cy] = clientOf([note.x, note.y]);
          noteInput([note.x, note.y], cx, cy, note);
        }
      }
    } else if ((e.key === "Delete" || e.key === "Backspace") && selected) {
      e.preventDefault();
      e.stopPropagation();
      removeSelected();
    } else if (e.key.startsWith("Arrow") && selected && !tool && !selected.startsWith("view:")) {
      // The arrows nudge what is picked: half a millimetre on the paper (Shift: five). A note or a picture any
      // way; a dimension nearer to or further from what it measures (up and right: further).
      e.preventDefault();
      e.stopPropagation();
      const step = e.shiftKey ? 5 : 0.5;
      const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
      const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
      const o = opts();
      const id = selected;
      const note = o.notes.find((n) => n.id === id);
      const img = o.images.find((m) => m.id === id);
      const dim = dimsOf(o).find((d) => d.id === id);
      const ball = id.startsWith("balloon:") ? balloonsNow.find((b) => b.id === id) : undefined;
      if (ball) set({ balloonAt: { ...o.balloonAt, [id.slice(8)]: [ball.x + dx, ball.y + dy] } });
      else if (note) set({ notes: o.notes.map((n) => (n === note ? { ...n, x: note.x + dx, y: note.y + dy } : n)) });
      else if (img) set({ images: o.images.map((m) => (m === img ? { ...m, x: img.x + dx, y: img.y + dy } : m)) });
      else if (o.shapes.some((s) => s.id === id)) set({ shapes: o.shapes.map((s) => (s.id === id ? { ...s, pts: s.pts.map((P): P2 => [P[0] + dx, P[1] + dy]), ...(s.more ? { more: s.more.map((m) => m.map((P): P2 => [P[0] + dx, P[1] + dy])) } : {}) } : s)) });
      else if (dim) {
        const out = dx - dy;
        const far = Math.max(1, Math.abs(dim.offset) + out);
        set(withDim(o, { ...dim, offset: (Math.sign(dim.offset) || 1) * far }));
      }
    } else if (!e.ctrlKey && !e.metaKey && !e.altKey && ["+", "=", "-", "_", "f", "F", "0"].includes(e.key)) {
      // Zoom in / out, all of the sheet.
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "+" || e.key === "=") zoomBy(1.5);
      else if (e.key === "-" || e.key === "_") zoomBy(1 / 1.5);
      else fitAll();
    }
  };
  window.addEventListener("keydown", onKey, true);

  // ---- The tools at the left
  let open: "views" | "dims" | "marks" | "draw" | "symbols" | null = null;
  const renderTools = () => {
    // The tools at the top; the sheets (the project's drawings) in their own pane under them, scrolling by itself.
    const keptScroll = tools.querySelector(".bim-dsheets-list")?.scrollTop;
    tools.innerHTML = "";
    const main = el("div", "bim-dtools-main");
    const sheets = el("div", "bim-dsheets");
    tools.append(main, sheets);
    let into: HTMLElement = main;
    const o = opts();
    // (`demo`: the video guide's picture for it, shown with the pointer resting on it - or tapped, on a phone.)
    const button = (label: string, icon: IconName, run: () => void, opt: { on?: boolean; disabled?: boolean; sub?: boolean; demo?: string } = {}) => {
      const b = el("button", `bim-dtool${opt.on ? " on" : ""}${opt.sub ? " sub" : ""}`);
      b.innerHTML = icons[icon];
      b.append(el("span", "", label));
      b.title = label;
      if (opt.demo) b.dataset.demo = `dw-${opt.demo}`;
      b.disabled = !!opt.disabled;
      b.addEventListener("click", run);
      into.append(b);
    };
    button("Exit Drawing", "close", shut);
    // (A phone: a group's tools are listed by name over the sheet; one picked, the list folds away and the sheet is
    // clear to tap - the bar at the top says which tool is on.)
    const pick = (t: ToolId, label: string, icon: IconName) =>
      button(label, icon, () => {
        if (document.documentElement.dataset.screen === "phone" && tool !== t) open = null;
        startTool(tool === t ? null : t);
      }, { on: tool === t, sub: true, demo: t });
    button("Views", "views", () => ((open = open === "views" ? null : "views"), renderTools()), { on: open === "views" || tool === "section" || tool === "detail" || tool === "base" || tool === "projection", demo: "views" });
    if (open === "views") {
      const toggle = (k: "front" | "top" | "side" | "iso", label: string) =>
        button(label, o.views[k] ? "eye" : "eyeOff", () => set({ views: { ...o.views, [k]: !o.views[k] } }), { on: o.views[k], sub: true });
      toggle("front", "Front");
      toggle("top", "Top");
      toggle("side", o.angle === "first" ? "Side (from the left)" : "Side (from the right)");
      toggle("iso", "Isometric");
      button("Base View", "views", () => (tool === "base" ? startTool(null) : void chooseBase()), { on: tool === "base", sub: true, demo: "base" });
      pick("projection", "Projected View", "project");
      pick("section", "Section View", "section");
      pick("detail", "Detail View", "isolate");
      pick("aux", "Auxiliary View", "planeAngle");
      button("Exploded View", "move", () => (tool === "base" ? startTool(null) : void chooseExploded()), { sub: true });
      pick("crop", "Crop View", "scale");
      pick("breakView", "Break View", "breakLine");
      pick("brokenOut", "Broken-out Section", "section");
      {
        const id = selected?.startsWith("view:") ? selected.slice(5) : null;
        const has = !!id && !!o.viewEdits[id] && Object.keys(o.viewEdits[id]).length > 0;
        button("Undo Crop / Breaks", "undo", () => {
          if (!id) return;
          const rest = { ...o.viewEdits };
          delete rest[id];
          set({ viewEdits: Object.keys(rest).length ? rest : undefined });
        }, { sub: true, disabled: !has });
      }
      button("Hidden lines", o.hidden ? "eye" : "eyeOff", () => set({ hidden: !o.hidden }), { on: o.hidden, sub: true, demo: "hidden" });
      button("Put views back", "undo", () => set({ moved: undefined }), { sub: true, disabled: !Object.keys(o.moved).length });
    }
    const dimTools: ToolId[] = ["length", "distance", "pointLine", "lineLine", "minmax", "angle", "angle3", "arcAngle", "radius", "diameter", "baseline", "chain", "ordinate", "arcLength", "holeNote", "holeTable"];
    button("Dimensions", "ruler", () => ((open = open === "dims" ? null : "dims"), renderTools()), { on: open === "dims" || (!!tool && dimTools.includes(tool)), demo: "dims" });
    if (open === "dims") {
      pick("length", "Line Length", "line");
      pick("distance", "Point-to-Point", "measure");
      pick("pointLine", "Point-to-Line", "alignLine");
      pick("lineLine", "Line-to-Line", "offsetEdge");
      pick("minmax", "Min-Max Distance", "ruler");
      pick("angle", "Line-to-Line Angle", "planeAngle");
      pick("angle3", "3-Point Angle", "planeAngle");
      pick("arcAngle", "Arc Angle", "arc");
      pick("radius", "Radius", "arc");
      pick("diameter", "Diameter", "circle");
      pick("arcLength", "Arc Length", "arc");
      pick("baseline", "Baseline", "dimension");
      pick("chain", "Chain", "dimension");
      pick("ordinate", "Ordinate", "axes");
      pick("holeNote", "Hole and Thread Note", "hole");
      pick("holeTable", "Hole Table", "sheet");
      // Switched on again, the overall sizes taken off one by one come back (where they were moved to).
      const back = () => Object.fromEntries(Object.entries(o.overallDims).map(([k, { hidden: _h, ...v }]) => [k, v]));
      button("Overall sizes", o.overall ? "eye" : "eyeOff", () => set(o.overall ? { overall: false } : { overall: true, overallDims: back() }), { on: o.overall, sub: true, demo: "overall" });
      button("Arrange", "align", arrange, { sub: true, demo: "arrange" });
      // Auto Dimension: every view dimensioned at once (what it puts on: its options); taken off again in one go.
      button("Auto Dimension", "dimension", autoDimension, { sub: true, demo: "auto" });
      button("Auto Dimension options", "settings", () => autoOptions(document.activeElement as HTMLElement), { sub: true });
      button("Remove automatic", "close", () => set({ dims: o.dims.filter((d) => !isAutoDim(d.id)) }), { sub: true, disabled: !o.dims.some((d) => isAutoDim(d.id)) });
    }
    const markTools: ToolId[] = ["center", "cline", "clineLines", "cross"];
    button("Centrelines", "lineDashed", () => ((open = open === "marks" ? null : "marks"), renderTools()), { on: open === "marks" || (!!tool && markTools.includes(tool)), demo: "marks" });
    if (open === "marks") {
      pick("center", "Centre Mark", "axis");
      pick("cline", "2-Point Centreline", "lineDashed");
      pick("clineLines", "2-Line Centreline", "splitLine");
      pick("cross", "Intersection Mark", "close");
    }
    button("Note", "text", () => startTool(tool === "note" ? null : "note"), { on: tool === "note", demo: "note" });
    button("Annotate", "spline", () => ((open = open === "draw" ? null : "draw"), renderTools()), { on: open === "draw" || (!!tool && SHAPE_TOOLS.includes(tool)), demo: "draw" });
    if (open === "draw") {
      pick("leader", "Leader", "leader");
      pick("polyline", "Line", "line");
      pick("spline", "Spline", "spline");
      pick("cloud", "Revision Cloud", "cloud");
    }
    button("Symbols", "gdt", () => ((open = open === "symbols" ? null : "symbols"), renderTools()), { on: open === "symbols" || (!!tool && SYMBOL_TOOLS.includes(tool)), demo: "symbols" });
    if (open === "symbols") {
      pick("surface", "Surface Texture", "surfaceTexture");
      pick("datum", "Datum Identifier", "datum");
      pick("fcf", "Feature Control Frame", "gdt");
      pick("weld", "Weld Symbol", "weld");
    }
    button("Image", "image", () => void addImage(), { demo: "image" });
    button("Delete", "trash", removeSelected, { disabled: !selected, demo: "delete" });

    // ---- The project's drawings: tap one to open it; a new one, a copy of this one, this one deleted.
    const all = drawingsOf(store.doc);
    const listed = all.some((d) => d.id === current) ? all : [...all, { id: current }];
    sheets.append(el("div", "bim-dtools-head", `Sheets (${listed.length})`));
    // What's done with the sheets: small buttons in a row (their names as tips).
    const acts = el("div", "bim-dsheets-acts");
    const act = (label: string, icon: IconName, run: () => void, disabled = false) => {
      const b = el("button", "bim-dsheets-act");
      b.innerHTML = icons[icon];
      b.title = label;
      b.setAttribute("aria-label", label);
      b.disabled = disabled;
      b.addEventListener("click", run);
      acts.append(b);
    };
    act("New drawing", "insert", () => switchTo("new"));
    act("Copy this drawing", "copy", copyDrawing, !curDrawing());
    act("Delete this drawing", "trash", () => void deleteDrawing(), !curDrawing());
    act(`Print / PDF all ${all.length}`, "file", () => void printAll(), !all.length || !!busy);
    act(`DXF of all ${all.length} (one .zip)`, "share", () => void dxfAll(), !all.length || !!busy);
    sheets.append(acts);
    // Many drawings: a box to find one by its title (the list narrows as it's typed).
    if (listed.length > 8) {
      const find = typingBox("bim-input bim-dfind");
      find.placeholder = `Find among ${listed.length}…`;
      find.value = listFilter;
      find.addEventListener("keydown", (e) => e.stopPropagation());
      find.addEventListener("input", () => {
        listFilter = find.value;
        narrow();
      });
      sheets.append(find);
    }
    const list = el("div", "bim-dsheets-list");
    sheets.append(list);
    into = list;
    const rows: [HTMLElement, string][] = [];
    let mine: HTMLElement | null = null;
    for (const d of listed) {
      const title = d.id === current ? o.title : drawingOptions({ ...store.doc, drawing: d }).title;
      button(title, "drawing", () => d.id !== current && switchTo(d.id), { on: d.id === current });
      const row = list.lastElementChild as HTMLElement;
      if (d.id === current) mine = row;
      rows.push([row, title.toLowerCase()]);
    }
    const narrow = () => {
      const q = listFilter.trim().toLowerCase();
      for (const [row, t] of rows) row.hidden = !!q && !t.includes(q);
    };
    narrow();
    // Where the list was scrolled to stays; opened, the open drawing is in sight.
    if (keptScroll !== undefined) list.scrollTop = keptScroll;
    else requestAnimationFrame(() => mine?.scrollIntoView({ block: "nearest" }));
  };
  /** What the list of drawings is narrowed to. */
  let listFilter = "";

  // ---- The properties at the right
  propsBtn.addEventListener("click", () => {
    props.hidden = !props.hidden;
    propsBtn.classList.toggle("on", !props.hidden);
  });
  if (window.matchMedia("(max-width: 700px)").matches) (props.hidden = true), propsBtn.classList.remove("on");
  const renderProps = () => {
    const keep = props.scrollTop;
    props.innerHTML = "";
    const o = opts();
    const section = (title: string) => props.append(el("div", "bim-props-h", title));
    const row = (label: string, control: HTMLElement, demo?: string) => {
      const r = el("label", "bim-props-row");
      if (demo) r.dataset.demo = demo;
      r.append(el("span", "", label), control);
      props.append(r);
    };
    const choose = <T extends string | number>(value: T, options: [T, string][], change: (v: T) => void) => {
      const s = el("select", "bim-select");
      for (const [v, t] of options) {
        const op = el("option", "", t);
        op.value = String(v);
        op.selected = v === value;
        s.append(op);
      }
      s.addEventListener("change", () => change(options.find(([v]) => String(v) === s.value)![0]));
      return s;
    };
    const textField = (value: string, change: (v: string) => void) => {
      const i = typingBox("bim-input");
      i.value = value;
      i.placeholder = "-";
      i.addEventListener("change", () => change(i.value.trim()));
      return i;
    };

    section("Drawing");
    row("Title", textField(o.title, (v) => set({ title: v || undefined })));
    const bodies = el("div", "bim-props-bodies");
    bodies.append(el("span", "", allParts.length === 1 ? `${parts.length} of ${allParts.length} body` : `${parts.length} of ${allParts.length} bodies`));
    if (parts.length < allParts.length) {
      const all = el("button", "text-btn", "Draw all");
      all.addEventListener("click", () => (set({ bodies: undefined }), void load()));
      bodies.append(all);
    }
    row("Bodies", bodies);
    props.append(el("div", "bim-sub bim-props-note", "To draw only some bodies: pick them, then open Drawings."));

    section("Sheet");
    const orient = el("div", "bim-seg");
    for (const [v, t] of [
      [true, "Portrait"],
      [false, "Landscape"],
    ] as [boolean, string][]) {
      const b = el("button", o.portrait === v ? "on" : "", t);
      b.addEventListener("click", () => set({ portrait: v || undefined }));
      orient.append(b);
    }
    row("Orientation", orient);
    row(
      "Sheet size",
      choose(
        o.size,
        (Object.keys(SHEETS) as SheetSize[]).map((s) => [s, `${s.startsWith("ANSI") ? s : `ISO ${s}`} (${SHEETS[s][0]} × ${SHEETS[s][1]} mm)`]),
        (v) => set({ size: v }),
      ),
    );
    row(
      "View scale",
      choose(String(o.scale ?? "auto"), [["auto", `Auto (${scaleLabel(layout?.scale ?? 1)})`], ...SCALES.map((s) => [String(s), scaleLabel(s)] as [string, string])], (v) =>
        set({ scale: v === "auto" ? undefined : Number(v) }),
      ),
    );
    if (layout && !layout.fits)
      props.append(el("div", "bim-sub bim-props-note", o.scale ? "The views don't fit the sheet at this scale: they're cut at the frame. Pick a smaller scale or a bigger sheet." : "A view is moved off the drawing area: it's cut at the frame."));
    row(
      "Projection",
      choose(
        o.angle,
        [
          ["first", "First angle"],
          ["third", "Third angle"],
        ],
        (v) => set({ angle: v as "first" | "third" }),
      ),
    );
    row(
      "Title block",
      choose(
        o.titleBlock,
        [
          ["none", "Empty sheet"],
          ["border", "Border only"],
          ["simple", "Simple"],
          ["table", "With parts list"],
          ["block", "Block with revisions"],
          ["horizontal", "Horizontal"],
          ["vertical", "Vertical with revisions"],
        ],
        (v) => set({ titleBlock: v as Opts["titleBlock"] }),
      ),
    );
    row(
      "Date format",
      choose(
        o.dateFormat,
        [
          ["iso", "YYYY-MM-DD"],
          ["dmy", "DD/MM/YY"],
          ["mdy", "MM/DD/YY"],
        ],
        (v) => set({ dateFormat: v as Opts["dateFormat"] }),
      ),
    );
    const balloons = el("input", "");
    balloons.type = "checkbox";
    balloons.checked = o.balloons;
    balloons.addEventListener("change", () => set({ balloons: balloons.checked ? undefined : false }));
    row("Balloons (item numbers)", balloons);

    section("Title block");
    const info = (key: keyof ProjectInfo, label: string) =>
      row(label, textField(store.doc.info?.[key] ?? "", (v) => store.commit((d) => (d.info = { ...(d.info ?? {}), [key]: v || undefined }))));
    info("number", "Drawing number");
    info("revision", "Revision");
    info("author", "Created by");
    info("company", "Owner");
    // The revision table (Block and Vertical title blocks).
    if (o.titleBlock === "block" || o.titleBlock === "vertical") {
      const revs = el("div", "bim-props-revs");
      o.revisions.forEach((r, i) => {
        const line = el("div", "bim-props-rev");
        line.append(el("span", "", [r.rev, r.note, r.date, r.by].filter(Boolean).join(" · ")));
        const x = el("button", "text-btn", "Remove");
        x.addEventListener("click", () => set({ revisions: o.revisions.filter((_, j) => j !== i) }));
        line.append(x);
        revs.append(line);
      });
      const add = el("button", "text-btn", "Add revision");
      add.addEventListener("click", async () => {
        const next = String.fromCharCode(65 + Math.min(25, o.revisions.length));
        const v = await app.ui.dialog("Add a revision", [
          { key: "rev", label: "Revision", value: next },
          { key: "note", label: "Description", value: "", placeholder: "What changed" },
          { key: "date", label: "Date", value: dateText(new Date(), o.dateFormat) },
          { key: "by", label: "By", value: store.doc.info?.author ?? "" },
        ]);
        if (!v || !v.rev.trim()) return;
        const r = { rev: v.rev.trim(), note: v.note.trim() || undefined, date: v.date.trim() || undefined, by: v.by.trim() || undefined };
        set({ revisions: [...o.revisions, r] });
        // The title block's revision is the latest one.
        store.commit((d) => (d.info = { ...(d.info ?? {}), revision: r.rev }));
      });
      revs.append(add);
      row("Revisions", revs);
    }

    section("Dimensions");
    row(
      "Units",
      choose(
        o.units,
        [
          ["mm", "Millimetre"],
          ["cm", "Centimetre"],
          ["m", "Metre"],
          ["in", "Inch"],
        ],
        (v) => set({ units: v as Opts["units"] }),
      ),
    );
    row(
      "Length precision",
      choose(
        o.precision,
        [0, 1, 2, 3].map((n) => [n, n ? `0${o.comma ? "," : "."}${"123".slice(0, n)}` : "0"] as [number, string]),
        (v) => set({ precision: v }),
      ),
    );
    row(
      "Angle precision",
      choose(
        o.anglePrecision,
        [0, 1, 2].map((n) => [n, n ? `0${o.comma ? "," : "."}${"12".slice(0, n)}°` : "0°"] as [number, string]),
        (v) => set({ anglePrecision: v }),
      ),
    );
    row(
      "Decimal separator",
      choose(
        o.comma ? "comma" : "point",
        [
          ["point", "Point"],
          ["comma", "Comma"],
        ],
        (v) => set({ comma: v === "comma" || undefined }),
      ),
    );
    row(
      "Dual dimensions",
      choose(
        o.dual ?? "off",
        [
          ["off", "Off"],
          ["after", "After, in brackets"],
          ["below", "Under the line"],
        ],
        (v) => set({ dual: v === "off" ? undefined : (v as "after" | "below") }),
      ),
      "dualDims",
    );
    if (o.dual)
      row(
        "Second unit",
        choose(
          o.dualUnits,
          [
            ["in", "Inch"],
            ["mm", "Millimetre"],
            ["cm", "Centimetre"],
          ],
          (v) => set({ dualUnits: v as Opts["dualUnits"] }),
        ),
      );
    row(
      "Arrowheads",
      choose(
        o.arrowStyle,
        [
          ["filled", "Filled"],
          ["open", "Open"],
          ["dot", "Dot"],
          ["tick", "Architectural tick"],
          ["none", "None"],
        ],
        (v) => set({ arrowStyle: v === "filled" ? undefined : (v as Opts["arrowStyle"]) }),
      ),
    );
    {
      const now = o.dimText ?? 3.5;
      const list = LEADER_SIZES.includes(now) ? LEADER_SIZES : [...LEADER_SIZES, now].sort((a, b) => a - b);
      const OWN = -1;
      const tnow = o.textHeight ?? 3.5;
      const tlist = LEADER_SIZES.includes(tnow) ? LEADER_SIZES : [...LEADER_SIZES, tnow].sort((a, b) => a - b);
      row(
        "Text height (new notes)",
        choose(
          tnow,
          [...tlist.map((n) => [n, `${String(n).replace(".", o.comma ? "," : ".")} mm`] as [number, string]), [OWN, "Other height…"]],
          (v) => (v === OWN ? void askHeight(tnow, (h) => set({ textHeight: h === 3.5 ? undefined : h })).then(() => renderProps()) : set({ textHeight: v === 3.5 ? undefined : v })),
        ),
      );
      row(
        "Dimension text height",
        choose(
          now,
          [...list.map((n) => [n, `${String(n).replace(".", o.comma ? "," : ".")} mm`] as [number, string]), [OWN, "Other height…"]],
          (v) => (v === OWN ? void askHeight(now, (h) => set({ dimText: h === 3.5 ? undefined : h })).then(() => renderProps()) : set({ dimText: v === 3.5 ? undefined : v })),
        ),
      );
    }
    row(
      "Arrow size",
      choose(
        o.arrowSize,
        [1.5, 2, 2.5, 3, 3.5, 4, 5].map((n) => [n, `${String(n).replace(".", o.comma ? "," : ".")} mm`] as [number, string]),
        (v) => set({ arrowSize: v === 3 ? undefined : v }),
      ),
    );

    section("Line widths");
    const width = (k: "visible" | "hidden" | "dims" | "center" | "section", label: string, list: number[]) =>
      row(
        label,
        choose(
          o.lines[k],
          list.map((w) => [w, `${w.toFixed(2)} mm`] as [number, string]),
          (v) => set({ lines: { ...(curDrawing()?.lines ?? {}), [k]: v } }),
        ),
      );
    width("visible", "Visible outlines", [0.25, 0.35, 0.4, 0.5, 0.7]);
    width("hidden", "Hidden lines", [0.13, 0.15, 0.18, 0.25, 0.35]);
    width("dims", "Dimensions and thin lines", [0.13, 0.15, 0.18, 0.25, 0.35]);
    width("center", "Centrelines and cut lines", [0.13, 0.15, 0.18, 0.25, 0.35]);
    width("section", "Section hatching", [0.13, 0.15, 0.18, 0.25, 0.35]);
    props.scrollTop = keep;
  };

  // ---- Out: print / PDF at the paper's size, or an SVG file.
  // (The print window: the whole sheet, or a window of it picked beforehand, on any paper, at any scale, black or grey.)
  print.addEventListener("click", () => {
    const o = opts();
    const [W, H] = sheetSize(o);
    const paperName = o.size === "ANSI A" ? "ANSI A (Letter)" : o.size === "ANSI B" ? "ANSI B (Tabloid)" : o.size?.startsWith("ANSI") ? o.size : `ISO ${o.size ?? "A4"}`;
    const saved = curDrawing()?.plot ?? {};
    void openPlot(app, {
      title: o.title,
      yUp: false,
      units: "mm",
      recolor: true,
      extents: () => [[0, 0], [W, H]],
      limits: () => [[0, 0], [W, H]],
      display: () => {
        const r = stage.getBoundingClientRect();
        const a = sheetPoint({ clientX: r.left, clientY: r.top });
        const b = sheetPoint({ clientX: r.right, clientY: r.bottom });
        return a && b ? [a, b] : null;
      },
      body: () => sheetOut().replace(/^<svg([^>]*?) width="[^"]*" height="[^"]*"/, `<svg$1 width="${W}" height="${H}"`),
      settings: { paper: paperName, landscape: W > H, margins: 0, ...saved },
      save: (st) => set({ plot: st }),
      pickWindow: () => pickSheetWindow(),
    });
  });
  /** A window on the sheet (two corners, mm), for printing a part of it. */
  const pickSheetWindow = (): Promise<[P2, P2] | null> =>
    new Promise((resolve) => {
      const shield = el("div", "bim-pickwin");
      const box = el("div", "bim-pickwin-box");
      const say = el("div", "bim-dhint", "Pick the first corner of the area to print (Esc: cancel)");
      shield.append(box, say);
      stage.append(shield);
      let a: P2 | null = null;
      let aPx: P2 = [0, 0];
      const done = (v: [P2, P2] | null) => {
        shield.remove();
        removeEventListener("keydown", key, true);
        resolve(v);
      };
      const key = (e: KeyboardEvent) => e.key === "Escape" && (e.preventDefault(), e.stopPropagation(), done(null));
      addEventListener("keydown", key, true);
      shield.addEventListener("pointermove", (e) => {
        if (!a) return;
        const r = shield.getBoundingClientRect();
        const [x0, y0] = [aPx[0] - r.left, aPx[1] - r.top];
        const [x1, y1] = [e.clientX - r.left, e.clientY - r.top];
        Object.assign(box.style, { display: "block", left: `${Math.min(x0, x1)}px`, top: `${Math.min(y0, y1)}px`, width: `${Math.abs(x1 - x0)}px`, height: `${Math.abs(y1 - y0)}px` });
      });
      shield.addEventListener("pointerup", (e) => {
        const q = sheetPoint(e);
        if (!q) return;
        if (!a) {
          a = q;
          aPx = [e.clientX, e.clientY];
          say.textContent = tr("Pick the opposite corner");
          return;
        }
        done([a, q]);
      });
    });
  svgBtn.addEventListener("click", () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${sheetOut()}`], { type: "image/svg+xml" }));
    a.download = `${projectFileName(opts().title, "drawing")}.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });

  // ---- Every drawing's sheet, made one after the other (each its own bodies and views), for printing or DXF.
  let busy = "";
  const allSheets = async (what: string): Promise<{ title: string; svg: string; W: number; H: number }[] | null> => {
    if (busy) return null;
    busy = what;
    renderTools();
    const list = drawingsOf(store.doc);
    const out: { title: string; svg: string; W: number; H: number }[] = [];
    try {
      if (!allParts.length) allParts = partsList(app, await measureBodies(app));
      for (const [i, d] of list.entries()) {
        const doc = { ...store.doc, drawing: d };
        const o = drawingOptions(doc);
        name.textContent = `${what}: drawing ${i + 1} of ${list.length} · ${o.title}…`;
        const ps = drawnParts(allParts, o.bodies);
        if (!ps.length) continue;
        const specs = sheetViewSpecs(o);
        let vs: Map<string, ProjectedView>;
        if (d.id === current && specs.every((v) => views.has(v.id) && drawnAs.get(v.id) === JSON.stringify(v))) vs = views;
        else vs = new Map((specs.length ? await app.kernel.drawing(store.doc.features as never, specs, ps.map((p) => p.id)) : []).map((v) => [v.id, v]));
        const [W, H] = sheetSize(o);
        out.push({ title: o.title, svg: drawingSVG({ doc, views: vs, parts: ps, date }).svg, W, H });
      }
      return out;
    } catch (err) {
      app.ui.toast(`The drawings could not all be made: ${err instanceof Error ? err.message : String(err)}`);
      return null;
    } finally {
      busy = "";
      showName(opts().title);
      renderTools();
    }
  };
  /** Sheets printed together, each on its own page of its own size (saved as one PDF from the print window). */
  const printSheets = (sheets: { svg: string; W: number; H: number }[]) => {
    const page = document.createElement("style");
    const sizes = [...new Set(sheets.map((s) => `${s.W}x${s.H}`))];
    page.textContent =
      sizes.map((k, i) => `@page sheet${i} { size: ${k.split("x")[0]}mm ${k.split("x")[1]}mm; margin: 0; }`).join("\n") +
      `\n@page { margin: 0; } body.printing-drawing .bim-drawing-print > div { break-after: page; } body.printing-drawing .bim-drawing-print > div:last-child { break-after: auto; }` +
      sheets.map((s, i) => `\nbody.printing-drawing .bim-drawing-print > div:nth-child(${i + 1}) { page: sheet${sizes.indexOf(`${s.W}x${s.H}`)}; } body.printing-drawing .bim-drawing-print > div:nth-child(${i + 1}) svg { width: ${s.W}mm; height: ${s.H}mm; display: block; }`).join("");
    document.head.append(page);
    const holder = el("div", "bim-drawing-print");
    for (const [i, s] of sheets.entries()) {
      const one = el("div", "");
      one.innerHTML = ownIds(s.svg, `p${i}`);
      holder.append(one);
    }
    document.body.append(holder);
    printPage("printing-drawing", holder, page);
  };
  const printAll = async () => {
    const sheets = await allSheets("Print");
    if (sheets?.length) printSheets(sheets);
  };
  const fileName = (t: string) => fileNameOf(t, tr("Drawing"));
  const download = (blob: Blob, file: string) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = file;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  const dxfAll = async () => {
    const sheets = await allSheets("DXF");
    if (!sheets?.length) return;
    const used = new Map<string, number>();
    const enc = new TextEncoder();
    const files = sheets.map((s) => {
      const base = fileName(s.title);
      const k = (used.get(base.toLowerCase()) ?? 0) + 1;
      used.set(base.toLowerCase(), k);
      return { name: `${k > 1 ? `${base} (${k})` : base}.dxf`, data: enc.encode(sheetToDXF(s.svg)) };
    });
    // (Named in the app's language, as the single sheet's SVG is: "Bez nazwy - rysunki.zip", not "Untitled - drawings".)
    download(await zip(files), `${projectFileName(store.doc.name, "drawings")}.zip`);
    app.ui.toast(`${files.length} drawing${files.length === 1 ? "" : "s"} saved as DXF (in one .zip)`);
  };
  dxfBtn.addEventListener("click", () => download(new Blob([sheetToDXF(sheetOut())], { type: "application/dxf" }), `${fileName(opts().title)}.dxf`));

  // ---- The project's drawings (listed under the tools): another opened, a copy, this one deleted.
  const switchTo = (id: string) => {
    shut();
    void openDrawing(app, id);
  };
  const copyDrawing = () => {
    const me = curDrawing();
    if (!me) return;
    const id = annId("drawing");
    const title = `${opts().title} (copy)`;
    store.commit((d) => putDrawing(d, id, { ...structuredClone(me), title }));
    switchTo(id);
  };
  const deleteDrawing = async () => {
    if (!(await form("Delete drawing", [], `“${opts().title}” goes from the project (Undo brings it back).`))) return;
    const rest = drawingsOf(store.doc).filter((d) => d.id !== current);
    store.commit((d) => putDrawing(d, current, null));
    app.ui.toast("Drawing deleted");
    if (rest.length) switchTo(rest[0].id);
    else shut();
  };

  renderTools();
  if (fresh) {
    if (!(await preferences())) return shut();
    if (picked.length) set({ bodies: picked });
  }
  await load();
}
