// Courses (More › Courses): short lessons of a few minutes each, beside the one guided tutorial (bolt and nut). A
// card by the corner says what to do next and lights the tool to tap where it is on screen; it moves on by itself
// when the project shows the step was done (an extrude made, a shell added...), read off the project, not counted
// in taps - so any way of doing a step counts. Nothing is gated: the whole app stays in reach, and Next skips a step.

import type { Feature } from "../doc/types";

/** What a course reads of the app. */
export interface CourseHost {
  features(): readonly Feature[];
  /** The tool that is open ("select" when none is). */
  toolId(): string;
  bodies(): string[];
}

/** What a step can check: the project now, and the tools opened since the course began. */
export interface CourseState {
  features: readonly Feature[];
  bodies: string[];
  tool: string;
  /** Tool ids opened since the step began. */
  opened: Set<string>;
  /** How many of each step type there were when the course began (so a project already full doesn't tick all). */
  before: Map<string, number>;
}

export interface CourseStep {
  text: string;
  /** Tool ids whose buttons are lit (the first one found on screen). */
  tools?: string[];
  /** Done: the card moves on. Missing: only Next moves on. */
  done?(s: CourseState): boolean;
}

export interface Course {
  id: string;
  title: string;
  minutes: number;
  learns: string;
  steps: CourseStep[];
}

/** How many steps of a type there are now beyond the count when the course began. */
const added = (s: CourseState, type: Feature["type"], also?: (f: Feature) => boolean) =>
  s.features.filter((f) => f.type === type && !f.suppressed && (!also || also(f))).length - (also ? 0 : (s.before.get(type) ?? 0));
const has = (type: Feature["type"]) => (s: CourseState) => added(s, type) > 0;
/** How many pieces a curve is (a rectangle 4 sides, a polyline its segments, anything else 1). */
const pieces = (e: { kind: string; points?: unknown[]; closed?: boolean }) =>
  e.kind === "rect" || e.kind === "rectangle" ? 4 : e.kind === "polyline" && e.points ? e.points.length - (e.closed ? 0 : 1) : 1;
/** The latest sketch has at least `n` pieces of curve (construction lines left out). */
const drawn = (n: number) => (s: CourseState) => {
  const sk = [...s.features].reverse().find((f) => f.type === "sketch");
  if (!sk || sk.type !== "sketch") return false;
  const real = sk.entities.filter((e) => !(e as { construction?: boolean }).construction) as unknown as { kind: string; points?: unknown[]; closed?: boolean }[];
  return real.reduce((a, e) => a + pieces(e), 0) >= n;
};
const pattern = (kind: "linear" | "circular") => (s: CourseState) =>
  s.features.some((f) => f.type === "transform" && (f as { op?: { kind?: string } }).op?.kind === kind) ;

export const COURSES: Course[] = [
  {
    id: "box",
    title: "A box with rounded edges",
    minutes: 3,
    learns: "sketch, extrude, fillet, shell",
    steps: [
      { text: "Start a sketch: Sketch, then tap the floor (the XY plane).", tools: ["sketch"], done: has("sketch") },
      { text: "Draw a rectangle about 60 × 40 mm: Rectangle, two taps (or type the sizes).", tools: ["rect", "rectangle"], done: drawn(4) },
      { text: "Finish the sketch (✓), then Extrude the rectangle 25 mm and confirm.", tools: ["extrude"], done: has("extrude") },
      { text: "Round the edges: Fillet, tap the top edges, 3 mm, confirm.", tools: ["fillet"], done: has("fillet") },
      { text: "Hollow it out: Shell, tap the top face (it is left open), wall 2 mm, confirm.", tools: ["shell"], done: has("shell") },
      { text: "Done - a box ready to print. History shows every step: tap one to change it, and the rest follows." },
    ],
  },
  {
    id: "bracket",
    title: "A bracket with holes",
    minutes: 4,
    learns: "hole, linear pattern, chamfer",
    steps: [
      { text: "Start a sketch on the floor and draw a rectangle 80 × 30 mm.", tools: ["sketch", "rect", "rectangle"], done: drawn(4) },
      { text: "Finish the sketch and Extrude it 6 mm.", tools: ["extrude"], done: has("extrude") },
      { text: "Hole: tap the top face near one end; pick a size (M5) and confirm.", tools: ["hole"], done: has("hole") },
      { text: "Repeat it: tap the hole's round wall, Pattern – Linear along the long side, 3 holes 25 mm apart.", tools: ["patl"], done: pattern("linear") },
      { text: "Break the sharp edges: Chamfer the top edges by 1 mm.", tools: ["chamfer"], done: has("chamfer") },
      { text: "Done. Change the hole's size in History - the copies change with it." },
    ],
  },
  {
    id: "vase",
    title: "A vase by revolving",
    minutes: 3,
    learns: "a profile, revolve, shell",
    steps: [
      { text: "Start a sketch on a standing plane (XZ, the front).", tools: ["sketch"], done: has("sketch") },
      { text: "Draw the side of the vase as a closed shape beside the Z axis: a line up the axis, the outline with Line or Spline, and back.", tools: ["line", "spline"], done: drawn(3) },
      { text: "Finish the sketch, then Revolve the shape round the Z axis, 360°.", tools: ["revolve"], done: has("revolve") },
      { text: "Shell: tap the top face, wall 2 mm - a vase that holds water.", tools: ["shell"], done: has("shell") },
      { text: "Done. Edit the sketch in History to change its shape: the vase follows." },
    ],
  },
  {
    id: "disc",
    title: "Holes round a disc",
    minutes: 3,
    learns: "circle, circular pattern",
    steps: [
      { text: "Sketch a circle Ø80 mm on the floor.", tools: ["sketch", "circle"], done: drawn(1) },
      { text: "Finish the sketch and Extrude it 8 mm.", tools: ["extrude"], done: has("extrude") },
      { text: "Hole: tap the top face near the rim, M6, confirm.", tools: ["hole"], done: has("hole") },
      { text: "Tap the hole's round wall, then Pattern – Circular: 6 holes round the disc's axis.", tools: ["patc"], done: pattern("circular") },
      { text: "Round the outer edge: Fillet 2 mm.", tools: ["fillet"], done: has("fillet") },
      { text: "Done. The count of holes can be changed in History at any time." },
    ],
  },
  {
    id: "print",
    title: "From the model to the printer",
    minutes: 2,
    learns: "print check, face to bed, send to slicer",
    steps: [
      { text: "Have a body on screen (make one, or open a project).", done: (s) => s.bodies.length > 0 },
      { text: "Print Check: tap the part - overhangs, thin walls and the bed, marked on it.", tools: ["printCheck"], done: (s) => s.opened.has("printCheck") },
      { text: "Face to Bed: tap the flat face that should lie on the bed.", tools: ["faceToBed"], done: (s) => s.opened.has("faceToBed") || s.features.length > (s.before.get("*") ?? 0) },
      { text: "File › Send to slicer: STEP (exact) or 3MF (with colours). Tap Next when it is sent." },
      { text: "Done. Printer beds and filament colours are in Production." },
    ],
  },
];

/** A course running: its card, the lit button, the check every moment. */
export class CourseRun {
  private card = document.createElement("div");
  private i = 0;
  private timer = 0;
  private lit: Element | null = null;
  private opened = new Set<string>();
  private before = new Map<string, number>();

  constructor(private host: CourseHost, readonly course: Course, private onEnd: () => void) {
    for (const f of host.features()) this.before.set(f.type, (this.before.get(f.type) ?? 0) + 1);
    this.before.set("*", host.features().length);
    this.card.className = "course-card";
    document.body.append(this.card);
    this.render();
    this.timer = window.setInterval(() => this.check(), 400);
  }

  get step(): number {
    return this.i;
  }

  private state(): CourseState {
    return { features: this.host.features(), bodies: this.host.bodies(), tool: this.host.toolId(), opened: this.opened, before: this.before };
  }

  private check(): void {
    const t = this.host.toolId();
    if (t && t !== "select") this.opened.add(t);
    const s = this.course.steps[this.i];
    if (s?.done?.(this.state())) this.go(1);
    else this.light();
  }

  /** The first of the step's tools on screen, lit. */
  private light(): void {
    const ids = this.course.steps[this.i]?.tools ?? [];
    let found: Element | null = null;
    for (const id of ids) {
      found = [...document.querySelectorAll(`[data-key="${id}"], [data-tool="${id}"]`)].find((e) => (e as HTMLElement).getClientRects().length > 0) ?? null;
      if (found) break;
    }
    if (found === this.lit) return;
    this.lit?.classList.remove("course-lit");
    found?.classList.add("course-lit");
    this.lit = found;
  }

  go(by: number): void {
    this.i = Math.max(0, this.i + by);
    if (this.i >= this.course.steps.length) return this.stop();
    this.opened.clear();
    this.render();
  }

  private render(): void {
    const s = this.course.steps[this.i];
    const last = this.i === this.course.steps.length - 1;
    this.card.innerHTML = "";
    const head = document.createElement("div");
    head.className = "course-head";
    head.append(Object.assign(document.createElement("b"), { textContent: this.course.title }), Object.assign(document.createElement("span"), { className: "course-count", textContent: `${this.i + 1} / ${this.course.steps.length}` }));
    const text = Object.assign(document.createElement("div"), { className: "course-text", textContent: s.text });
    const row = document.createElement("div");
    row.className = "course-row";
    const btn = (label: string, fn: () => void, cls = "text-btn") => {
      const b = Object.assign(document.createElement("button"), { className: cls, textContent: label, type: "button" });
      b.addEventListener("click", fn);
      return b;
    };
    if (this.i > 0) row.append(btn("Back", () => this.go(-1)));
    row.append(btn(last ? "Finish" : "Next", () => this.go(1), "text-btn primary"));
    if (!last) row.append(btn("Stop", () => this.stop()));
    this.card.append(head, text, row);
    this.light();
  }

  stop(): void {
    window.clearInterval(this.timer);
    this.lit?.classList.remove("course-lit");
    this.card.remove();
    this.onEnd();
  }
}

/** The list of courses: tap one to begin it. */
export function showCourses(host: CourseHost, current: { run: CourseRun | null }): void {
  document.querySelector(".courses-back")?.remove();
  const back = document.createElement("div");
  back.className = "dialog-back courses-back";
  const box = document.createElement("div");
  box.className = "dialog courses-dialog";
  box.append(Object.assign(document.createElement("h3"), { textContent: "Lessons" }));
  box.append(Object.assign(document.createElement("p"), { className: "dialog-note", textContent: "A few minutes each. A card says what to do and lights the tool; it goes on by itself when the step is done." }));
  for (const c of COURSES) {
    const b = document.createElement("button");
    b.className = "course-pick";
    b.type = "button";
    b.dataset.course = c.id;
    b.append(Object.assign(document.createElement("b"), { textContent: c.title }), Object.assign(document.createElement("span"), { textContent: `${c.minutes} min · ${c.learns}` }));
    b.addEventListener("click", () => {
      back.remove();
      current.run?.stop();
      current.run = new CourseRun(host, c, () => (current.run = null));
    });
    box.append(b);
  }
  const close = Object.assign(document.createElement("button"), { className: "text-btn", textContent: "Close", type: "button" });
  close.addEventListener("click", () => back.remove());
  box.append(close);
  back.append(box);
  back.addEventListener("click", (e) => e.target === back && back.remove());
  document.body.append(back);
}
