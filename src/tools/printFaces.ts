// Faces for printing: a face laid on the bed (the body turned so that it lies on it), and faces marked for the
// slicer's supports - wanted there, or kept off - written into the 3MF as the slicers' own painting.

import type { FaceRef, Vec3 } from "../doc/types";
import { rotate } from "../production/orient";
import { downTurn, type SupportMark } from "../production/printBeds";
import type { ToolPointer } from "../view/input";
import { faceIndexOf, faceRefOf, type AppContext, type Sel, type Tool } from "./tool";

/** The middle of a mesh's box. */
function middle(p: ArrayLike<number>): Vec3 {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i++) ((lo[i % 3] = Math.min(lo[i % 3], p[i])), (hi[i % 3] = Math.max(hi[i % 3], p[i])));
  return [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2) as Vec3;
}

/**
 * Face to Bed: the body of the face picked turned so that the face lies on the bed (facing straight down), standing on
 * Z 0 - a Move step, undone with Undo. Only a flat face can lie on the bed.
 */
export function faceToBed(app: AppContext, pick: Sel | undefined): void {
  if (pick?.kind !== "face") return void app.ui.toast("Tap the flat face to lie on the bed", "error");
  const b = app.view.body(pick.body);
  const f = b?.faces[pick.face];
  if (!b || !f) return void app.ui.toast("That face is not there", "error");
  if (f.type !== "PLANE") return void app.ui.toast("Only a flat face can lie on the bed", "error");
  const t = downTurn(f.normal);
  const mid = middle(b.positions);
  const rad = (t.angle * Math.PI) / 180;
  let low = Infinity;
  for (let i = 0; i < b.positions.length; i += 3) low = Math.min(low, mid[2] + rotate([b.positions[i] - mid[0], b.positions[i + 1] - mid[1], b.positions[i + 2] - mid[2]], t.axis, rad)[2]);
  if (t.angle < 1e-6 && Math.abs(low) < 1e-6) return void app.ui.toast("That face lies on the bed already");
  app.store.add({
    ...app.store.newIdentity("transform"),
    type: "transform",
    bodies: [pick.body],
    copy: false,
    op: { kind: "move", translate: [0, 0, -low], ...(t.angle > 1e-6 ? { rotate: { origin: mid, axis: t.axis, angle: t.angle } } : {}) },
  });
  app.ui.toast("The face lies on the bed");
}

const COLOUR: Record<SupportMark, string> = { enforce: "#2fae5b", block: "#d64545" };

/**
 * Support Marks: faces tapped to have supports under them for sure, or none at all (a face that only looks as if it
 * overhangs, a cosmetic face). Kept in the project; in a 3MF their triangles are painted for the slicer.
 */
export class SupportMarksTool implements Tool {
  readonly id = "supportMarks";
  private mark: SupportMark | "clear" = "enforce";

  constructor(private app: AppContext) {}

  enter(): void {
    this.app.ui.setTools([{ id: "exit", label: "Close Support Marks", icon: "exit", shortcut: "Esc", run: () => this.app.setTool(null) }]);
    // Faces picked before it opened: marked at once.
    const picked = this.app.selection.filter((s): s is Extract<Sel, { kind: "face" }> => s.kind === "face");
    if (picked.length) this.set(picked);
    this.show();
  }

  private marks(): { face: FaceRef; mark: SupportMark }[] {
    return this.app.store.doc.supportMarks ?? [];
  }

  private same(a: FaceRef, b: FaceRef): boolean {
    if (a.body !== b.body) return false;
    return faceIndexOf(this.app, a) === faceIndexOf(this.app, b);
  }

  /** The faces given marked as chosen (or their marks taken off); tapping a face marked so already takes it off. */
  private set(faces: { body: string; face: number }[], toggle = false): void {
    const refs = faces.flatMap((f) => {
      const r = faceRefOf(this.app, f);
      return r ? [r] : [];
    });
    if (!refs.length) return;
    const now = this.marks();
    const already = toggle && refs.length === 1 && now.some((m) => this.same(m.face, refs[0]) && m.mark === this.mark);
    const kept = now.filter((m) => !refs.some((r) => this.same(m.face, r)));
    const next = already || this.mark === "clear" ? kept : [...kept, ...refs.map((face) => ({ face, mark: this.mark as SupportMark }))];
    this.app.store.commit((d) => (d.supportMarks = next.length ? next : undefined));
  }

  tap(p: ToolPointer): void {
    const hit = this.app.view.pick(p.x, p.y, { edges: false, vertices: false, profiles: false, planes: false, axes: false });
    if (hit?.kind !== "face") return void this.app.ui.toast("Tap a face of a body");
    this.set([hit], true);
    this.show();
  }

  private show(): void {
    const shown = this.marks().flatMap((m) => {
      const face = faceIndexOf(this.app, m.face);
      return face === null ? [] : [{ body: m.face.body, face, color: COLOUR[m.mark] }];
    });
    this.app.showFaceLooks?.(shown);
    const on = this.marks().filter((m) => m.mark === "enforce").length;
    const off = this.marks().filter((m) => m.mark === "block").length;
    const text = `Supports here: ${on} face${on === 1 ? "" : "s"} (green) · No supports here: ${off} face${off === 1 ? "" : "s"} (red)\nTap faces to mark them; tap a marked face again to take its mark off. Written into the 3MF for the slicer.`;
    this.app.ui.setHint(text);
    this.app.ui.showPanel({
      title: "Support Marks",
      beta: true,
      items: [
        { type: "note", text },
        { type: "choice", label: "Tapping a face", lead: true, options: [{ id: "enforce", label: "Supports here" }, { id: "block", label: "No supports here" }, { id: "clear", label: "Take the mark off" }], value: this.mark, onChange: (v) => ((this.mark = v as SupportMark | "clear"), this.show()) },
        ...(this.marks().length ? [{ type: "button" as const, label: "Take every mark off", icon: "trash" as const, onClick: () => (this.app.store.commit((d) => (d.supportMarks = undefined)), this.show()) }] : []),
      ],
      onDone: () => this.app.setTool(null),
    });
  }

  key(e: KeyboardEvent): boolean {
    if (e.key !== "Escape") return false;
    this.app.setTool(null);
    return true;
  }

  exit(): void {
    this.app.showFaceLooks?.();
    this.app.ui.showPanel(null);
    this.app.ui.setHint(null);
  }
}
