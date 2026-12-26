import { backupPrefs } from "./prefsBackup";
// Per-device preferences (not part of the project file).

import { STARTER_PROFILES } from "./production/printProfiles";
import { isTouchDevice } from "./device";
import { setDegreeSource } from "./units";

const KEY = "supergeometry.settings.v1";
const OLD_KEY = "tessel.settings.v1";

export interface Settings {
  snap: {
    grid: boolean;
    guidePoints: boolean;
    guideLines: boolean;
    points3d: boolean;
    distantEdges: boolean;
  };
  /**
   * Object snaps, one by one, as AutoCAD's OSNAP (Settings → Snapping): what a sketch's pointer is caught on while
   * drawing and while moving curves and points.
   */
  osnap: Osnap;
  selFilter: SelFilter;
  /** OSNAP when placing on a body (a Hole's dot): smart (middles, edge middles, round centres, the face's middle lines, in line with holes), all (corners too), own (the sketch's OSNAP switches), or off. */
  modelOsnap: "smart" | "all" | "own" | "off";
  /** The selection filter's kinds in the order put (their keys), and the person's own profiles. */
  selFilterOrder: string[];
  selFilterProfiles: { name: string; filter: SelFilter }[];
  /** Keyboard shortcuts changed in Settings (action id → key, "" none): see keys.ts. */
  keys: Record<string, string>;
  /** Autosave: every change is written to this device at once; this also copies the project into the project list every n minutes (0: only when the app is left). */
  autosaveMinutes: number;
  /** While a sketch is open: the bodies as they are, see-through, or hidden (its View list on the line). */
  sketchBodies: "normal" | "ghost" | "hidden";
  /** While a sketch is open: the model's faces, edges and corners can be picked and caught on. */
  sketchModelPick: boolean;
  /** In a sketch, a tap inside a closed shape picks its area (blue, with Extrude by it). */
  sketchRegionPick: boolean;
  /** As Fusion's, with a mouse or a pen: a click picks that one thing alone; Shift (or Ctrl) adds it or lets it go. Off: every click adds. (A finger always adds: there is no Shift.) */
  clickReplaces: boolean;
  /** The S Pen's side button, the pen on the screen: a radial menu of tools round it (off: the right-click menu). */
  penRadial: boolean;
  /** The app's name and a turning cube for a moment as it starts. */
  startupSplash: boolean;
  /** OSNAP when picking on bodies (no tool on): the nearest corner, edge end or middle, round edge's or face's centre is shown, and a click takes what it is on. */
  pickOsnap: boolean;
  /** Select Other's list (held where several things lie): the model seen through while it is open. */
  clarifySeeThrough: boolean;
  /** Automatic sizes (src/ui/autoSizes.ts): on the bodies (overall X/Y/Z, round faces), in a sketch (each curve's size no dimension holds). */
  autoSizesModel: boolean;
  /** Send to slicer: the file it sends. */
  /** Send to slicer: the exact model (STEP) or the print file with colours and slots (3MF). STL is not offered. */
  slicerFormat: "step" | "3mf";
  /** Send to slicer (Android app): ask which app every time, not straight to the one chosen last. */
  slicerAsk: boolean;
  /** Send to slicer goes to the computer paired in this network (io/lanSend.ts), when one is. */
  slicerComputer: boolean;
  autoSizesSketch: boolean;
  /** Only the bodies picked (none picked: all). */
  autoSizesPicked: boolean;
  /** Holes and shafts by their diameter too. */
  autoSizesRound: boolean;
  /** A drawing's Auto Dimension (src/bim/drawingSheet.ts autoDims): what it puts on. */
  autoDimHoles: boolean;
  autoDimRadii: boolean;
  autoDimPositions: boolean;
  autoDimOverall: boolean;
  /** A printed part (Materials): its infill (0 to 1) and its walls' thickness (mm), for its printed mass. */
  printInfill: number;
  /** The radial menu: your own tools on it (paths, "create/extrude"; none: the groups), a pick's own tools first, and S opening it at the pointer (off: the favourite tools' box). */
  radialTools: string[];
  radialPicked: boolean;
  sOpensRadial: boolean;
  /** Favourites (★ in the S box) already put on the radial menu: one taken off it there stays off. */
  radialFavs: string[];
  /** Undo, Fit and Search are tools of your wheel like the rest (an older wheel of your own gets them once). */
  radialExtras: boolean;
  /** The radial menu's look: rings of buttons on its first screen (1-3), their size, their names under the icons. */
  radialRings: 1 | 2 | 3;
  radialSize: "s" | "m" | "l";
  radialLabels: boolean;
  /** Tools brought from More to the radial menu's first screen where it is not your own (a sketch's, a tool's): by id, first first. */
  radialFront: string[];
  /** The radial menu in a sketch: your own tools on it (paths, "trim", "arc/arc-center"; none: the sketch's tools as they come). */
  radialSketch: string[];
  /** The bottom bar: your own tools on it (paths, "create/extrude"), one or two rows, and wider (the whole width). */
  barTools: string[];
  barRows: 1 | 2;
  barWide: boolean;
  /** Your tools at the bar's far end (before More), as `barTools` are at its start. */
  barToolsRight: string[];
  /** Where the bar is: at the bottom or the top, moved sideways by `barShift` px; `barLocked`: it cannot be dragged. */
  barTop: boolean;
  barShift: number;
  barLocked: boolean;
  /** The side bars and the top bar, as you set them (Customize bars): the order of their buttons (ids), the ones taken off, and how far each side bar is moved up or down (px). */
  leftRailOrder: string[];
  leftRailHide: string[];
  leftRailShift: number;
  rightRailOrder: string[];
  rightRailHide: string[];
  rightRailShift: number;
  topBarOrder: string[];
  topBarHide: string[];
  /** The bars' grips shown (Unlocked): drag a side bar, or one of your own, anywhere, or to an edge to dock it. */
  barsUnlocked: boolean;
  /** How big each side bar's buttons are (1: as they come), their names under the icons, one column or two. */
  leftRailZoom: number;
  rightRailZoom: number;
  leftRailLabels: boolean;
  rightRailLabels: boolean;
  leftRailCols: number;
  rightRailCols: number;
  /** A side bar moved off its edge: where it stands ([left, top] px; [] at its edge). */
  leftRailAt: number[];
  rightRailAt: number[];
  /** Tools and settings you added to a bar (paths, as the bottom bar's own tools). */
  leftRailExtra: string[];
  rightRailExtra: string[];
  topBarExtra: string[];
  /** The top bar: how big (1: as it comes), the logo as the icon alone. */
  topBarZoom: number;
  topBarCompact: boolean;
  /** The printer's play: the gap left between parts that fit together (a bolt's hole, a lip, a snap, a pin), and between parts printed together that move (a hinge). */
  printPlay: number;
  printPlayMoving: number;
  /** STL files simplified: about this share of the triangles kept (1: all, as meshed). */
  stlKeep: number;
  /** …and no point moved further than this from the surface (mm). */
  stlMost: number;
  /** A sketch's grid: squares, or an isometric one (lines at 30°, 90° and 150°) to draw parts as seen in isometric. */
  sketchGrid: "square" | "iso";
  /** The right mouse button over nothing repeats the last command (over a thing: its menu, as always). */
  repeatOnRight: boolean;
  /** Bars of your own (or a copy of one of the bars, to keep some of its buttons). */
  ownBars: OwnBar[];
  /** The ribbon at the top instead of the bar at the bottom (src/ui/ribbon.ts), and how it is set. */
  ribbon: boolean;
  ribbonSize: number;
  ribbonLabels: boolean;
  /** Buttons a group shows (0: as many as its size has room for). */
  ribbonPer: number;
  ribbonFold: boolean;
  ribbonTabs: { name: string; panels: string[] }[];
  /** Which way the ribbon's tabs came when they were last set aside (see TABS_KIND). */
  ribbonTabsKind: number;
  ribbonSketch: string[];
  ribbonPins: Record<string, string[]>;
  ribbonCustom: { id: string; name: string; paths: string[] }[];
  /** Tools pinned from any list to the ribbon's Favourites group (a tool's path, or key:… for a pick's own). */
  ribbonFavs: string[];
  /** Favourites at the start of every tab (else only the first). */
  ribbonFavsEvery: boolean;
  /** The groups' names under them (off: only a small ▾ to open each group's list). */
  ribbonCaps: boolean;
  /** With a mouse: pointing at a tab opens it. */
  ribbonHoverTabs: boolean;
  /** Workspaces (src/ui/extras.ts): the bars, the ribbon and the wheel kept under a name; the one in use. */
  workspaces: { name: string; data: Partial<Settings> }[];
  workspace: string;
  /** What a printed part costs (Materials' print estimate): filament per kg, the printer's power and time. */
  printPrice: number;
  printCurrency: string;
  printFlow: number;
  printWatts: number;
  printKwh: number;
  printHourly: number;
  /** File → Open's projects: a drum that turns (a phone), tiles in rows over most of the screen (a computer), or by the screen. */
  libraryLayout: "auto" | "wheel" | "tiles";
  /** The drawing sheet's colours on the screen: as the app's theme, white paper, dark, blueprint, or one's own two. */
  sheetLook: "theme" | "paper" | "dark" | "blueprint" | "custom";
  /**
   * Touch (Settings > Controls > Touch): a finger held still on the view (the radial menu, or the menu with its
   * search box); a double tap whose second touch is dragged (moves the view, zooms it, or nothing); two and three
   * fingers tapped together.
   */
  touchHold: "radial" | "menu";
  touchDoubleDrag: "pan" | "zoom" | "off";
  touchTwoTap: "undo" | "radial" | "search" | "off";
  touchThreeTap: "redo" | "radial" | "search" | "off";
  /**
   * Pen only (as Shapr3D): the pen draws, a finger only moves the view and picks. "auto": so once a pen has touched
   * the screen (till the app is closed).
   */
  penOnly: "auto" | "on" | "off";
  /** What the airflow is worked out on: the graphics card where there is one (else the cores), it alone, the processor's cores, one core. */
  airEngine: "auto" | "gpu" | "cores" | "one";
  /** The air shown moving: smoke let go in it, light running along its lines; how the smoke is drawn, and its colour. */
  airSmoke: boolean;
  airFlowing: boolean;
  airStyle: "smoke" | "streaks" | "specks";
  airColour: "speed" | "one";
  /** With Pen only: a finger's drag turns the view, or moves it. */
  penOnlyDrag: "orbit" | "pan";
  /** With Pen only: a finger's tap picks (a curve in a sketch while a drawing tool stays on), or does nothing. */
  penOnlyTap: "select" | "none";
  /** The loupe: a magnified circle by the pen or finger, where it points (snap marks as well). */
  loupe: "drag" | "always" | "off";
  loupeZoom: number;
  sheetPaper: string;
  sheetInk: string;
  printWalls: number;
  /** The printer's bed (x, y) and the tallest it prints (mm): Print Orientation checks a part fits. */
  printBed: [number, number, number];
  /** Filament variants for a printer and nozzle (production/printProfiles.ts); the one picked last. */
  printProfiles: import("./production/printProfiles").PrintProfile[];
  printProfile: string;
  /** The name put on signed project files (File › Sign and save…). */
  signName?: string;
  /** Points of a scan shown at most (Insert › Point cloud; huge: all of them). */
  cloudPoints?: number;
  /** Add-on catalogues read (their addresses, the last first). */
  addonCatalogs?: string[];
  /** Scripts kept on this device (More → Scripts): each a name and its code. */
  scripts: { name: string; code: string }[];
  /** Laser / Cut Layout's last settings: sheet, gaps, kerf, machine. */
  cutSetup: { w: number; h: number; gap: number; kerf: number; power: number; feed: number; passes: number; mode: "laser" | "knife"; z: number };
  /** 2.5D milling (Production → Mill 2.5D): the tool and how it cuts. */
  millSetup: import("./production/milling").MillSetup;
  /** Turning on a lathe (production/turning.ts): stock, pass depth, finishing allowance, feed, speed, facing. */
  latheSetup: import("./production/turning").TurnSetup;
  /** Windows sized by pulling their edges and corners. */
  winResize: boolean;
  /** Each kind of window's size, as last pulled to (width, height in px). */
  winSizes: Record<string, [number, number]>;
  /** Where each kind of window was moved to (by its title bar), kept for the next time it opens. */
  winPos: Record<string, [number, number]>;
  /** Render's own choices (render/setup.ts: RenderPrefs), kept between pictures and projects. */
  renderPrefs: Record<string, unknown>;
  /** A rectangle or a polygon drawn is its sides, lines joined at the corners (as Fusion's): one side can be picked, sized or deleted alone. */
  shapesAsLines: boolean;
  showGuidePoints: boolean;
  showSnapHints: boolean;
  gridLocked: boolean;
  /** Sketch: points snap to a polar grid round the origin (rings `polarRing` apart, spokes every `polarSpokes`°). */
  sketchPolar: boolean;
  polarRing: number;
  polarSpokes: number;
  /** Grid step (mm) used when the grid is locked. */
  gridStep: number;
  showGrid: boolean;
  showAxes: boolean;
  /** A ruler of a round length in the corner of the view (as on a map). */
  showScaleBar: boolean;
  /** The origin planes (XY, XZ, YZ) shown all the time (the Browser's Origin), each on or off. */
  showOriginPlanes: boolean;
  originPlanes: Record<string, boolean>;
  animateCamera: boolean;
  ortho: boolean;
  shader: "shaded" | "wireframe" | "xray";
  /** Surface analysis on the bodies (Display modes): zebra stripes or a curvature map. */
  analysis: "none" | "zebra" | "curvature" | "overhang" | "draft" | "thickness" | "reflection" | "access";
  /** Tool access: the side the cutter comes from ("any": any of the six). */
  accessFrom: "+z" | "-z" | "+x" | "-x" | "+y" | "-y" | "any";
  /** Draft analysis: the least draft wanted (degrees) and the way the mould opens. */
  draftAngle: number;
  draftPull: "+z" | "-z" | "+y" | "-y" | "+x" | "-x";
  /** Wall thickness: thinner than this is red (mm). */
  thinWall: number;
  /** Overhang check: how far a face may lean out from upright (degrees) before it needs support to print. */
  overhangAngle: number;
  /** Print / Share, for the 3MF: the parts laid out side by side, each the way up that prints best. */
  printLay: boolean;
  /** Export sketch, Laser cut: how wide the beam cuts (mm). */
  laserKerf: number;
  /** ...and the print settings put in it (0, or -1 for infill: the slicer's own). Layer height in mm. */
  printWallLoops: number;
  printInfillPct: number;
  printLayer: number;
  printSupport: "slicer" | "on" | "off";
  zebraStripes: number;
  zebraDirection: "vertical" | "horizontal";
  /** Curvature map: a curve this tight (radius, mm) shows fully red (domed) or blue (hollow). */
  curvatureRadius: number;
  showEdges: boolean;
  showHiddenEdges: boolean;
  /** Shadows where faces meet (ambient occlusion) in the view: corners and grooves read better. Off: plain shading. */
  ambientOcclusion: boolean;
  /** Views at once (view/multiView.ts): 1 the main view alone; 2 or 4 with flat views from the top, front, right. */
  multiViews: "1" | "2" | "4";
  /** The extra views pan and zoom with the main view (else each shows the whole model). */
  multiLinked: boolean;
  showPinned: boolean;
  /** Measure: snap points (ends, middles, centres) shown by the pointer and picked as points. */
  measureSnap: boolean;
  /** Sketch mode: show the constraint column. */
  showConstraints: boolean;
  /** Sketch: add Horizontal/Vertical/Coincident automatically while drawing. */
  autoConstrain: boolean;
  /** Sketch: when a constraint joins two things, the first or the last picked stays put (the anchored one). */
  sketchAnchor: "first" | "last";
  /** Sketch: draw the constraint badges (H, V, ∥, dimensions…) on the geometry. */
  showConstraintGlyphs: boolean;
  /** In a sketch: the constraint marks (horizontal, parallel…) shown; showConstraintGlyphs is the dimensions. */
  showConstraintMarks: boolean;
  /** Bumped when defaults change for everyone (see the constructor). */
  version: number;
  /** Angle display: decimal degrees or degrees + minutes. */
  degrees: "decimal" | "fractional";
  /** Value boxes use the on-screen numpad instead of the system keyboard. */
  numpad: boolean;
  /** ...also when the box is clicked with a mouse (off: only for a finger or a pen; a mouse types on the keyboard). */
  numpadMouse: boolean;
  /** The project's steps in a row along the bottom of the view (ui/timeline.ts). */
  timeline: boolean;
  /**
   * Quick buttons: the round buttons beside what is picked, and a tool's own beside the face it works on (Extrude's
   * Add and Cut). Off: none are shown, and the line at the bottom is where the tools are.
   */
  quickButtons: boolean;
  /** The guide text (what to tap next) - switched in More. */
  showHints: boolean;
  /** Offline mode: the app's files are kept on this device (More → Offline mode). */
  offline: boolean;
  /**
   * The sentence bar: a line at the bottom that says what is picked and what
   * can be done with it. Always on - it is the only way to the tools (kept as a
   * setting for the code that asks).
   */
  sentence: boolean;
  /**
   * Direct touch: what is picked is dragged by itself, not only by its arrow
   * or dot - a face pulled, a shape pulled up, an edge rounded - and a finger
   * pressed and held on one picks it and pulls in the same touch. Always on
   * (kept as a setting for the code that asks).
   */
  direct: boolean;
  /**
   * Which mouse drags turn, move and zoom the view (Settings > Mouse): the app's own way, or the way of another
   * CAD program, for hands used to it (see MOUSE_PRESETS). In all of them the wheel zooms, Alt + left drag turns,
   * and a right drag turns too unless the preset uses it for something else.
   */
  mouse: string;
  /** The wheel rolled forward zooms out (it zooms in otherwise). */
  wheelReverse: boolean;
  /** How much one notch of the wheel zooms, 3-100 (50: as before; higher zooms more), in 3D and 2D. */
  zoomFactor: number;
}

export type MouseNav = "orbit" | "pan" | "zoom";

/**
 * A way of working the view with a mouse. `middle` and `right`: what a drag with that button does, by the keys
 * held (`plain`, `shift`, `ctrl`, `both` for Ctrl + Shift; one not given falls back to `plain`). `chord`: what
 * the middle button's drag becomes while another button is held with it (CATIA, NX, FreeCAD).
 */
export interface MousePreset {
  id: string;
  /** Its row in Settings: "Style n:" and what the buttons do (the short name is the part before the colon). */
  label: string;
  /** What it does, in words. */
  text: string;
  middle: { plain: MouseNav; shift?: MouseNav; ctrl?: MouseNav; both?: MouseNav };
  right?: { shift?: MouseNav; ctrl?: MouseNav };
  chord?: { left?: MouseNav; right?: MouseNav };
}

/**
 * The presets, named by what their buttons do (no other program's name in the app). Each as a common way of working
 * gives it (2026-11); ways that work the same share a row. The wheel's way round is its own switch
 * (programs differ, and each lets it be turned over).
 */
export const MOUSE_PRESETS: MousePreset[] = [
  {
    id: "default",
    label: "Style 1: right turns, middle moves",
    text: "Right drag turns the view. Middle drag moves it (also Shift or Ctrl + right drag).",
    middle: { plain: "pan" },
    right: { shift: "pan", ctrl: "pan" },
  },
  {
    id: "fusion",
    label: "Style 2: Shift + middle turns, middle moves",
    text: "Shift + middle drag turns the view. Middle drag moves it. Ctrl + Shift + middle drag zooms.",
    middle: { plain: "pan", shift: "orbit", both: "zoom" },
    right: { shift: "pan" },
  },
  {
    id: "solidworks",
    label: "Style 3: middle turns, Ctrl + middle moves",
    text: "Middle drag turns the view. Ctrl + middle drag moves it. Shift + middle drag zooms.",
    middle: { plain: "orbit", ctrl: "pan", shift: "zoom" },
    right: { shift: "pan" },
  },
  {
    id: "creo",
    label: "Style 4: middle turns, Shift + middle moves",
    text: "Middle drag turns the view. Shift + middle drag moves it. Ctrl + middle drag zooms.",
    middle: { plain: "orbit", shift: "pan", ctrl: "zoom" },
    right: { shift: "pan" },
  },
  {
    id: "nx",
    label: "Style 5: middle turns, middle + right moves",
    text: "Middle drag turns the view. Middle + right drag (or Shift + middle) moves it. Middle + left drag (or Ctrl + middle) zooms.",
    middle: { plain: "orbit", shift: "pan", ctrl: "zoom" },
    right: { shift: "pan" },
    chord: { right: "pan", left: "zoom" },
  },
  {
    id: "catia",
    label: "Style 6: middle moves, middle + left turns",
    text: "Middle drag moves the view. Hold the middle button and press the left or right one too: the drag turns it. Ctrl + middle drag zooms.",
    middle: { plain: "pan", ctrl: "zoom" },
    right: { shift: "pan" },
    chord: { left: "orbit", right: "orbit" },
  },
  {
    id: "rhino",
    label: "Style 7: right turns, Shift + right moves",
    text: "Right drag turns the view. Shift + right drag moves it. Ctrl + right drag zooms. Middle drag moves it too.",
    middle: { plain: "pan" },
    right: { shift: "pan", ctrl: "zoom" },
  },
];

/** The preset in use (one not known - an older setting - is the app's own). */
export function mousePreset(id: string): MousePreset {
  return MOUSE_PRESETS.find((m) => m.id === id) ?? MOUSE_PRESETS[0];
}

/** What a mouse press on the view does to the view, in a preset: null, nothing (the press is for the tools). */
export function mouseDrag(id: string, button: number, keys: { shift: boolean; ctrl: boolean; alt: boolean }): MouseNav | "right" | null {
  const preset = mousePreset(id);
  if (button === 0) return keys.alt ? "orbit" : null;
  // The right button: a drag turns the view, a click is the right-click (told apart as it moves) - with a key, what the preset says.
  if (button === 2) return (keys.ctrl ? preset.right?.ctrl : keys.shift ? preset.right?.shift : undefined) ?? "right";
  if (button !== 1) return null;
  const m = preset.middle;
  return (keys.ctrl && keys.shift ? (m.both ?? m.ctrl ?? m.shift) : keys.ctrl ? m.ctrl : keys.shift ? m.shift : undefined) ?? m.plain;
}

/** A middle drag while other buttons are held with it (`buttons` as a pointer event gives them): what it becomes, or null. */
export function mouseChord(id: string, buttons: number): MouseNav | null {
  const chord = mousePreset(id).chord;
  if (!chord || !(buttons & 4)) return null;
  return (buttons & 1 ? chord.left : undefined) ?? (buttons & 2 ? chord.right : undefined) ?? null;
}

/** The selection filter (src/tools/selFilter.ts): each kind of thing a tap may pick. */
export interface SelFilter {
  bodies: boolean;
  faces: boolean;
  facePlane: boolean;
  faceCyl: boolean;
  faceCone: boolean;
  faceSphere: boolean;
  faceOther: boolean;
  edges: boolean;
  vertices: boolean;
  centres: boolean;
  sketchCurves: boolean;
  sketchPoints: boolean;
  profiles: boolean;
  planes: boolean;
}

const SELFILTER_DEFAULT: SelFilter = { bodies: true, faces: true, facePlane: true, faceCyl: true, faceCone: true, faceSphere: true, faceOther: true, edges: true, vertices: true, centres: true, sketchCurves: true, sketchPoints: true, profiles: true, planes: true };

export interface Osnap {
  endpoint: boolean;
  midpoint: boolean;
  center: boolean;
  quadrant: boolean;
  intersection: boolean;
  nearest: boolean;
  extension: boolean;
  perpendicular: boolean;
  parallel: boolean;
  tangent: boolean;
  /** Straight across from points already there (AutoCAD's object snap tracking). */
  tracking: boolean;
}

/** The object snaps as the sketch's OSNAP list on the line at the bottom shows them: key, name, mark. */
export const OSNAP_LIST: [keyof Osnap, string, string][] = [
  ["endpoint", "Endpoint", "□"],
  ["midpoint", "Midpoint", "△"],
  ["center", "Center", "○"],
  ["quadrant", "Quadrant", "◇"],
  ["intersection", "Intersection", "✕"],
  ["nearest", "Nearest (on a curve)", "⧖"],
  ["extension", "Extension", "⋯"],
  ["perpendicular", "Perpendicular", "⟂"],
  ["parallel", "Parallel", "∥"],
  ["tangent", "Tangent", "◯"],
  ["tracking", "Tracking (straight across)", "┼"],
];

export const OSNAP_DEFAULT: Osnap = { endpoint: true, midpoint: true, center: true, quadrant: false, intersection: true, nearest: true, extension: true, perpendicular: true, parallel: true, tangent: false, tracking: true };

const DEFAULTS: Settings = {
  snap: { grid: true, guidePoints: true, guideLines: true, points3d: true, distantEdges: false },
  osnap: OSNAP_DEFAULT,
  selFilter: SELFILTER_DEFAULT,
  modelOsnap: "smart",
  selFilterOrder: [],
  selFilterProfiles: [],
  keys: {},
  autosaveMinutes: 2,
  sketchBodies: "normal",
  sketchModelPick: true,
  sketchRegionPick: true,
  clickReplaces: true,
  penRadial: true,
  startupSplash: true,
  pickOsnap: true,
  clarifySeeThrough: true,
  autoSizesModel: false,
  slicerFormat: "step",
  slicerAsk: false,
  slicerComputer: true,
  autoSizesSketch: false,
  autoSizesPicked: false,
  autoSizesRound: true,
  autoDimHoles: true,
  autoDimRadii: true,
  autoDimPositions: true,
  autoDimOverall: true,
  printInfill: 0.15,
  radialTools: [],
  radialPicked: true,
  sOpensRadial: true,
  radialFavs: [],
  radialExtras: false,
  radialRings: 1,
  radialSize: "m",
  radialLabels: true,
  radialFront: [],
  radialSketch: [],
  barTools: [],
  barRows: 1,
  barWide: false,
  barToolsRight: [],
  barTop: false,
  barShift: 0,
  barLocked: true,
  leftRailOrder: [],
  leftRailHide: [],
  leftRailShift: 0,
  rightRailOrder: [],
  rightRailHide: [],
  rightRailShift: 0,
  topBarOrder: [],
  topBarHide: [],
  barsUnlocked: false,
  leftRailZoom: 1,
  rightRailZoom: 1,
  leftRailLabels: true,
  rightRailLabels: true,
  leftRailCols: 1,
  rightRailCols: 1,
  leftRailAt: [],
  rightRailAt: [],
  leftRailExtra: [],
  rightRailExtra: [],
  topBarExtra: [],
  topBarZoom: 1,
  topBarCompact: false,
  repeatOnRight: false,
  printPlay: 0.2,
  printPlayMoving: 0.4,
  stlKeep: 1,
  stlMost: 0.05,
  sketchGrid: "square",
  ownBars: [],
  ribbon: false,
  ribbonSize: 2,
  ribbonLabels: true,
  ribbonPer: 0,
  ribbonFold: false,
  ribbonTabs: [],
  ribbonTabsKind: 0,
  ribbonSketch: [],
  ribbonPins: {},
  ribbonCustom: [],
  ribbonFavs: [],
  ribbonFavsEvery: true,
  ribbonCaps: true,
  ribbonHoverTabs: false,
  workspaces: [],
  workspace: "",
  printPrice: 90,
  printCurrency: "zł",
  printFlow: 8,
  printWatts: 120,
  printKwh: 1.1,
  printHourly: 0,
  libraryLayout: "auto",
  sheetLook: "theme",
  touchHold: "radial",
  touchDoubleDrag: "pan",
  touchTwoTap: "undo",
  touchThreeTap: "redo",
  penOnly: "auto",
  airEngine: "auto",
  airSmoke: false,
  airFlowing: false,
  airStyle: "smoke",
  airColour: "speed",
  penOnlyDrag: "orbit",
  penOnlyTap: "select",
  loupe: "drag",
  loupeZoom: 3,
  sheetPaper: "#1e2126",
  sheetInk: "#e4e7ec",
  printWalls: 1.2,
  printBed: [220, 220, 250],
  printProfiles: STARTER_PROFILES,
  printProfile: "",
  scripts: [],
  cutSetup: { w: 600, h: 400, gap: 3, kerf: 0.15, power: 1000, feed: 1200, passes: 1, mode: "laser", z: 1 },
  millSetup: { tool: 6, stepDown: 1, stepOver: 0.45, feed: 800, plunge: 200, rpm: 12000, safe: 5, outline: true },
  latheSetup: { stock: 1, depth: 1, finish: 0.2, feed: 120, rpm: 900, face: true },
  winResize: true,
  winSizes: {},
  winPos: {},
  renderPrefs: {},
  shapesAsLines: true,
  showGuidePoints: true,
  showSnapHints: true,
  gridLocked: false,
  sketchPolar: false,
  polarRing: 10,
  polarSpokes: 15,
  gridStep: 1,
  showGrid: true,
  showAxes: true,
  showScaleBar: false,
  showOriginPlanes: false,
  originPlanes: { XY: true, XZ: true, YZ: true },
  animateCamera: true,
  ortho: true,
  shader: "shaded",
  analysis: "none",
  accessFrom: "+z",
  overhangAngle: 45,
  draftAngle: 1,
  draftPull: "+z",
  thinWall: 1.2,
  printLay: false,
  laserKerf: 0.15,
  printWallLoops: 0,
  printInfillPct: -1,
  printLayer: 0,
  printSupport: "slicer",
  zebraStripes: 16,
  zebraDirection: "vertical",
  curvatureRadius: 10,
  showEdges: true,
  showHiddenEdges: false,
  ambientOcclusion: false,
  multiViews: "1",
  multiLinked: true,
  showPinned: true,
  measureSnap: true,
  degrees: "decimal",
  // The Constraints column (Auto constrain, Show constraints): closed - the
  // constraints themselves are in the card of what's selected.
  showConstraints: false,
  autoConstrain: true,
  sketchAnchor: "first",
  showConstraintGlyphs: true,
  showConstraintMarks: true,
  // On by default on touch screens (phones, tablets, headsets).
  numpad: isTouchDevice,
  numpadMouse: true,
  timeline: false,
  quickButtons: true,
  showHints: true,
  // (The Android app keeps itself on the device from the start: it is an app, it should open with no connection.)
  offline: typeof window !== "undefined" && "SGAndroid" in window,
  sentence: true,
  direct: true,
  mouse: "default",
  wheelReverse: false,
  zoomFactor: 50,
  version: 7,
};

/** The settings that are one of a few words, and those words. */
const CHOICES: Partial<Record<keyof Settings, readonly string[]>> = {
  airEngine: ["auto", "gpu", "cores", "one"],
  airStyle: ["smoke", "streaks", "specks"],
  airColour: ["speed", "one"],
  // (STL was offered once: one saved as STL is STEP now, as asked.)
  slicerFormat: ["step", "3mf"],
  shader: ["shaded", "wireframe", "xray"],
  analysis: ["none", "zebra", "curvature", "overhang", "draft", "thickness", "reflection", "access"],
  accessFrom: ["+z", "-z", "+x", "-x", "+y", "-y", "any"],
  zebraDirection: ["vertical", "horizontal"],
  sketchAnchor: ["first", "last"],
  printSupport: ["slicer", "on", "off"],
  degrees: ["decimal", "fractional"],
};
/** The numbers that are sizes or counts: more than 0. */
const POSITIVE = new Set<keyof Settings>(["gridStep", "zebraStripes", "curvatureRadius", "overhangAngle"]);

/** A bar of your own: its buttons (tool paths), where it stands and how it looks. */
export interface OwnBar {
  id: string;
  name: string;
  items: string[];
  /** At an edge (left, right: a column; top, bottom: a row) or anywhere (float). */
  dock: "left" | "right" | "top" | "bottom" | "float";
  /** Its place: left and top in px (at an edge, only the one along it counts). */
  x: number;
  y: number;
  /** A column (else a row) where it floats. */
  vertical: boolean;
  zoom: number;
  labels: boolean;
  cols: number;
  hidden?: boolean;
}

type Listener = (s: Settings) => void;

class SettingsStore {
  value: Settings;
  private listeners = new Set<Listener>();

  constructor() {
    let saved: Partial<Settings> = {};
    try {
      saved = JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY) ?? "{}");
    } catch {
      // Unavailable storage just means defaults.
    }
    // (Saved as something other than settings - null in a damaged store: the usual ones. Null stopped the app.)
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) saved = {};
    // One setting saved as something it can't be (null, a word for a number, a mode the app doesn't have): that one
    // is its usual value. (A grid size of null or 0 put every point drawn on the locked grid at no place at all.)
    const raw = saved as Record<string, unknown>;
    for (const k of Object.keys(DEFAULTS) as (keyof Settings)[]) {
      const v = raw[k];
      const d = DEFAULTS[k];
      if (v === undefined) continue;
      const ok =
        typeof v === typeof d &&
        (typeof v !== "number" || (Number.isFinite(v) && (!POSITIVE.has(k) || v > 0))) &&
        (typeof v !== "string" || !CHOICES[k] || CHOICES[k]!.includes(v)) &&
        (typeof v !== "object" || (Array.isArray(d) ? Array.isArray(v) : !!v && !Array.isArray(v)));
      if (!ok) delete raw[k];
    }
    if (raw.snap) raw.snap = Object.fromEntries(Object.entries(raw.snap as Record<string, unknown>).filter(([k, v]) => k in DEFAULTS.snap && typeof v === "boolean"));
    this.value = { ...DEFAULTS, ...saved, snap: { ...DEFAULTS.snap, ...(saved.snap ?? {}) }, osnap: { ...OSNAP_DEFAULT, ...(saved.osnap ?? {}) }, selFilter: { ...SELFILTER_DEFAULT, ...(saved.selFilter ?? {}) } };
    // The overhang check is a look at the model before printing, not a way of working: off each time the app is
    // opened, whatever it was left as. (Left on, the next visit began with every model in red and grey.)
    if (this.value.analysis === "overhang") this.value.analysis = "none";
    // v2: orthographic view and the sketch constraint column are on by default -
    // also for anyone whose saved preferences still hold the old defaults.
    if ((saved.version ?? 1) < 2) this.value = { ...this.value, ortho: true, showConstraints: true, version: 2 };
    // v3: the on-screen numpad starts on for phones, tablets and headsets (off on computers).
    if ((saved.version ?? 1) < 3) this.value = { ...this.value, numpad: isTouchDevice, version: 3 };
    // v4: the Constraints column starts closed (it got in the way; the Constraints button opens it).
    if ((saved.version ?? 1) < 4) this.value = { ...this.value, showConstraints: false, version: 4 };
    // v6: the on-screen numpad starts on for everyone, on computers too (it was off there) - also for anyone
    // whose saved preferences hold it off: a computer's could not say whether that was chosen. Its switch in
    // Settings puts it off again.
    if ((saved.version ?? 1) < 6) this.value = { ...this.value, numpad: true, version: 6 };
    // v7: the video guide (More > Video guide) took the guide text's place and its switch: on for everyone once,
    // also where the guide text had been put off, so the pictures are seen. Its switch puts it off again.
    if ((saved.version ?? 1) < 7) this.value = { ...this.value, showHints: true, version: 7 };
    // The sentence bar is the only way to the tools (its switch in More is gone): on for everyone.
    this.value.sentence = true;
    // Direct touch is how the app is worked too (it had a switch in More for a while: one saved as off is on again).
    this.value.direct = true;
  }

  set<K extends keyof Settings>(key: K, v: Settings[K]): void {
    this.value = { ...this.value, [key]: v };
    try {
      localStorage.setItem(KEY, JSON.stringify(this.value));
    } catch {
      // Ignore: preferences are a convenience.
    }
    backupPrefs();
    this.listeners.forEach((fn) => fn(this.value));
  }

  /** Several values at once (one save, one notice to the listeners). */
  update(v: Partial<Settings>): void {
    this.value = { ...this.value, ...v };
    try {
      localStorage.setItem(KEY, JSON.stringify(this.value));
    } catch {
      // Ignore: preferences are a convenience.
    }
    backupPrefs();
    this.listeners.forEach((fn) => fn(this.value));
  }

  onChange(fn: Listener): void {
    this.listeners.add(fn);
  }

  offChange(fn: Listener): void {
    this.listeners.delete(fn);
  }
}

export const settings = new SettingsStore();
setDegreeSource(() => settings.value.degrees);
