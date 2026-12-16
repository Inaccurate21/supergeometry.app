// Mesh to Solid: a mesh put in from a file (STL, and what OBJ, 3MF and glTF become) made a solid of true faces -
// its flat parts planes, its holes and rounds cylinders, its cones, balls and rings what they are - by the engine
// in src/mesh2cad. The work is done in a worker of its own, which says how far along it is and can be called off;
// the solid then takes the mesh's place in its step of History (Undo brings the mesh back).

import type { Feature, ImportFeature } from "../doc/types";
import { stlTriangles } from "../kernel/meshRound";
import { convertMesh, type MeshSolidJob } from "../mesh2cad/client";
import type { MeshSolidReport } from "../mesh2cad/convert";
import { tr } from "../i18n";
import type { AppContext, Tool } from "./tool";

/** The mesh a body came from: its import step, when that still holds a mesh (a part of it is "<step>:1"...). */
export function meshStepOf(features: readonly Feature[], body: string | undefined): ImportFeature | null {
  if (!body) return null;
  const id = body.split(":")[0];
  const f = features.find((x) => x.id === id);
  return f && f.type === "import" && f.format === "stl" ? f : null;
}

const KINDS: [string, string, string][] = [
  ["plane", "flat face", "flat faces"],
  ["cylinder", "cylinder", "cylinders"],
  ["cone", "cone", "cones"],
  ["sphere", "sphere", "spheres"],
  ["torus", "torus", "tori"],
  ["freeform", "smooth face", "smooth faces"],
  ["other", "other face", "other faces"],
];

/** A length said as shortly as it reads well: 0.0073, 0.000002, 12.5. */
export const shortLength = (v: number): string => (v === 0 ? "0" : Math.abs(v) >= 100 ? v.toFixed(1) : Number(v.toPrecision(2)).toString().replace(/e-(\d+)$/, (_m, n) => `e-${n}`));

/**
 * What was made, in the words of the tool's card: the faces by kind, closed or not, how far off the mesh, the
 * volumes. `t`: each line (and each kind counted) put into the app's language.
 */
export function reportLines(r: MeshSolidReport, t: (s: string) => string = (s) => s): string[] {
  // (Triangles left flat are faces of the solid too: said apart, not counted among the flat faces found.)
  const flat = (r.faces.plane ?? 0) - r.facetTriangles;
  const found = KINDS.map(([k, one, many]) => [k === "plane" ? Math.max(0, flat) : (r.faces[k] ?? 0), one, many] as const).filter(([n]) => n > 0);
  const lines = [`${t("Faces")}: ${found.map(([n, one, many]) => t(`${n} ${n === 1 ? one : many}`)).join(", ") || t("none")}`];
  if (r.facetRegions) lines.push(t(`${r.facetRegions} ${r.facetRegions === 1 ? "area" : "areas"} left as flat triangles (${r.facetTriangles}): no true surface fitted`));
  lines.push(t(r.closed ? (r.bodies > 1 ? `Closed solid: yes (${r.bodies} bodies)` : "Closed solid: yes") : "Closed solid: no - it is a surface with gaps"));
  lines.push(t(`Largest deviation from the mesh: ${shortLength(r.maxDeviation)} mm (tolerance ${shortLength(r.tol)} mm)`));
  const off = r.meshVolume > 0 ? (Math.abs(r.volume - r.meshVolume) / r.meshVolume) * 100 : 0;
  const v = (x: number) => x.toFixed(x < 100 ? 2 : 0);
  if (r.threads?.length) {
    const names = r.threads.map((x) => `${x.spec && !/^M[\d.]+$/.test(x.spec) ? x.spec : `${x.spec ?? `Ø${shortLength(x.diameter)}`} × ${shortLength(x.pitch)}`}${x.left ? " LH" : ""}`).join(", ");
    lines.push(`${t(`${r.threads.length} ${r.threads.length === 1 ? "thread" : "threads"} found, cut again by Thread steps`)}: ${names}`);
  }
  if (r.threadsLeft?.length) lines.push(`${t(`${r.threadsLeft.length} ${r.threadsLeft.length === 1 ? "thread" : "threads"} left as it was in the mesh`)}: ${r.threadsLeft.map((w) => t(w)).join("; ")}`);
  if (r.threads?.length) lines.push(t("(The volume below is with the shanks plain, before the threads are cut.)"));
  lines.push(t(off < 0.01 ? `Volume: ${v(r.volume)} mm³ (the mesh's: ${v(r.meshVolume)} mm³, the same)` : `Volume: ${v(r.volume)} mm³ (the mesh's: ${v(r.meshVolume)} mm³, ${off.toFixed(2)} % apart)`));
  return lines;
}

export class MeshSolidTool implements Tool {
  readonly id = "meshSolid";
  /** 0: found from the mesh itself. */
  private tol = 0;
  private job: MeshSolidJob | null = null;
  private at = { done: 0, message: "" };
  private report: MeshSolidReport | null = null;
  private gone = false;

  constructor(
    private app: AppContext,
    private stepId: string,
  ) {}

  private get step(): ImportFeature | null {
    return meshStepOf(this.app.store.features, this.stepId);
  }

  enter(): void {
    this.app.ui.setTools([{ id: "exit", label: "Close Mesh to Solid", icon: "exit", shortcut: "Esc", run: () => this.app.setTool(null) }]);
    this.show();
  }

  private show(): void {
    if (this.gone) return;
    const running = !!this.job;
    const name = this.step?.fileName ?? "";
    // Said as news, which is always on show (a tool's guide text is not: the video guide says that now) - how far
    // along it is, and what was made. (Put into the app's language line by line: the lines there are, and what
    // they count, differ from mesh to mesh.)
    this.app.ui.passingHint(
      running
        ? `${tr(`Making a solid of the mesh… ${Math.round(this.at.done * 100)} %`)}\n${tr(this.at.message)}`
        : this.report
          ? `${reportLines(this.report, tr).join("\n")}\n${tr("Undo brings the mesh back.")}`
          : `${tr("Mesh to Solid")}: ${name}\n${tr("Its flat parts become flat faces, its holes and rounds true round faces. A mesh of many thousands of triangles takes a while.")}`,
    );
    this.app.ui.showPanel({
      title: "Mesh to Solid",
      items: this.report
        ? []
        : running
          ? [{ type: "button", label: "Cancel", icon: "close", onClick: () => this.cancel() }]
          : [
              { type: "number", label: "Tolerance (0: automatic)", value: this.tol, kind: "length", min: 0, onInput: (v) => (this.tol = Math.max(0, v)) },
              { type: "button", label: "Make Solid", icon: "body", primary: true, onClick: () => this.run() },
            ],
      onDone: () => (this.report || running ? this.app.setTool(null) : this.run()),
      onCancel: () => this.app.setTool(null),
    });
  }

  private run(): void {
    const step = this.step;
    if (this.job || !step) return;
    const tris = stlTriangles(Uint8Array.from(atob(step.data), (c) => c.charCodeAt(0)));
    if (!tris || tris.length < 36) return void this.app.ui.toast("This mesh could not be read", "error");
    this.at = { done: 0, message: "Starting" };
    const job = convertMesh(tris, this.tol > 0 ? this.tol : undefined, (_stage, message, done) => {
      this.at = { done, message };
      this.show();
    });
    this.job = job;
    this.show();
    job.result.then(
      ({ brep, report }) => {
        this.job = null;
        if (this.gone) return;
        this.report = report;
        // The solid takes the mesh's place in its step (as the kernel's own text: what an import of that kind holds).
        // The threads taken out of the mesh (their shanks left plain round) are cut again by Thread steps after
        // it - in the same undo step: one undo brings the mesh back as it was.
        const store = this.app.store;
        const threads: Feature[] = (report.threads ?? []).map((t) => ({
          ...store.newIdentity("thread"),
          type: "thread",
          face: { body: step.id, center: t.face.center, normal: t.face.normal, area: t.face.area },
          pitch: t.pitch,
          ...(t.left ? { left: true } : {}),
          round: { r: t.diameter / 2, hole: false },
          ...(t.spec ? { spec: t.spec } : {}),
        }) as Feature);
        // (newIdentity counts what is in the document: each next one numbered on from the one before.)
        threads.forEach((f, i) => (f.name = i ? threads[0].name.replace(/\d+$/, (n) => String(Number(n) + i).padStart(2, "0")) : f.name));
        store.commit((d) => {
          const i = d.features.findIndex((f) => f.id === step.id);
          if (i < 0) return;
          d.features[i] = { ...d.features[i], format: "brep", data: btoa(brep), apart: true, round: undefined } as Feature;
          d.features.splice(i + 1, 0, ...threads);
        });
        this.app.ui.toast(report.closed ? "The mesh is a solid of true faces now" : "Made, but it did not close into a solid: see what is said of it", report.closed ? undefined : "error");
        this.show();
      },
      (err: Error) => {
        this.job = null;
        if (this.gone) return;
        if (err.message !== "cancelled") this.app.ui.toast(`Could not make a solid of the mesh: ${err.message}`, "error");
        this.show();
      },
    );
  }

  private cancel(): void {
    this.job?.cancel();
  }

  key(e: KeyboardEvent): boolean {
    if (e.key !== "Escape") return false;
    // (Esc while it works calls the work off; again, it closes.)
    if (this.job) this.cancel();
    else this.app.setTool(null);
    return true;
  }

  exit(): void {
    this.gone = true;
    this.job?.cancel();
    this.job = null;
    this.app.ui.showPanel(null);
    this.app.ui.passingHint(null);
  }
}

/** Mesh to Solid started on a body: said in words when the body is not a mesh. */
export function startMeshSolid(app: AppContext, body: string | undefined): void {
  const step = meshStepOf(app.store.features, body);
  if (!step) return void app.ui.toast("Mesh to Solid needs a body put in from a mesh file (STL, OBJ, 3MF, glTF)", "error");
  app.setTool(new MeshSolidTool(app, step.id));
}
