// Cut into Pieces as a tool: Panels (a panel too big for one sheet, cut into pieces that each fit) or Layers (a shape
// cut into sheets to cut out and stack, glued). Tap the body; for layers the plane they lie on (XY by default); then
// the sizes. Lay out for cutting: done, and the pieces laid on sheets for the laser or CNC.
import type { BodyCutFeature, RouterEdgeFeature } from "../doc/types";
import type { PanelItem } from "../ui/ui";
import { FeatureOp } from "./featureOp";
import { CutLayoutTool } from "./production";
import { planeSlot } from "./slots";
import { edgeRefOf, type AppContext } from "./tool";

export class BodyCutOp extends FeatureOp<BodyCutFeature> {
  readonly id = "bodyCut";

  constructor(app: AppContext, body: string, mode: BodyCutFeature["mode"], existing?: BodyCutFeature) {
    const draft: BodyCutFeature =
      mode === "panels"
        ? { ...app.store.newIdentity("bodyCut", "Panels"), type: "bodyCut", body, mode, sheetW: 2440, sheetH: 1220, equal: true }
        : { ...app.store.newIdentity("bodyCut", "Layers"), type: "bodyCut", body, mode, plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, thick: 3, flat: true, dowels: 0, dowelDiameter: 6 };
    super(app, draft, existing);
    const f = this.feature;
    this.slots = [
      {
        label: "Body",
        describe: () => (f.body ? (app.view.body(f.body)?.name ?? "Body") : "Tap the body"),
        filled: () => !!f.body,
        pick: { profiles: false, planes: false, axes: false },
        shows: () => (f.body ? [{ kind: "body", body: f.body }] : []),
        accept: (hit) => (hit.kind === "face" || hit.kind === "edge" ? ((f.body = hit.body), true) : false),
      },
      ...(f.mode === "slices" ? [planeSlot(app, "Layers lie on", () => f.plane ?? null, (p) => (f.plane = p), { named: existing ? undefined : "XY plane" })] : []),
    ];
    this.active = f.body ? -1 : 0;
  }

  protected hint(): string {
    return this.feature.mode === "panels"
      ? "Tap a panel too big for one sheet: it is cut into pieces that each fit, across its two biggest sides, the sheet turned whichever way needs fewer."
      : "Tap the body, and the plane its layers lie on: it is cut into layers as thick as the sheet, each straight-sided (its outline the body's at its middle), to cut out and glue in a stack.";
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    const layout: PanelItem = {
      type: "button",
      label: "Done, lay out for cutting",
      icon: "sheet",
      onClick: () => {
        if (!this.ready()) return;
        const id = f.id;
        const first = f.body;
        this.done();
        // The pieces as they come once built: the body's id, then this step's.
        this.app.setTool(new CutLayoutTool(this.app, { pieces: { step: id, body: first } }));
      },
    };
    if (f.mode === "panels")
      return [
        this.num("Sheet length", "sheetW", "length", { min: 1 }),
        this.num("Sheet width", "sheetH", "length", { min: 1 }),
        { type: "toggle", label: "All pieces alike (else full sheets, and the rest)", value: f.equal !== false, onChange: (v) => ((f.equal = v), this.render(), this.update()) },
        {
          type: "choice",
          label: "Joints across the cuts",
          value: f.joint ?? "cut",
          options: [
            { id: "cut", label: "Plain cut" },
            { id: "dovetail", label: "Dovetail tabs (puzzle)" },
            { id: "dowels", label: "Dowel holes" },
          ],
          onChange: (id) => {
            f.joint = id === "cut" ? undefined : (id as BodyCutFeature["joint"]);
            f.jointSize = id === "dowels" ? 8 : id === "dovetail" ? 40 : undefined;
            this.render();
            this.update();
          },
        },
        ...(f.joint ? [this.num(f.joint === "dowels" ? "Dowel diameter" : "Tab neck width", "jointSize", "length", { min: 1 })] : []),
        layout,
      ];
    return [
      this.num("Layer thickness (the sheet)", "thick", "length", { min: 0.1 }),
      { type: "toggle", label: "Straight-sided (to cut from sheet)", value: f.flat !== false, onChange: (v) => ((f.flat = v), this.render(), this.update()) },
      this.num("Dowel holes through all layers (0: none)", "dowels", "number", { min: 0 }),
      this.num("Dowel diameter", "dowelDiameter", "length", { min: 0.5 }),
      { type: "toggle", label: "Number each layer (engraved on top)", value: !!f.numbers, onChange: (v) => ((f.numbers = v || undefined), this.render(), this.update()) },
      layout,
    ];
  }

  protected ready(): boolean {
    const f = this.feature;
    return !!f.body && (f.mode === "panels" ? (f.sheetW ?? 0) > 0 && (f.sheetH ?? 0) > 0 : (f.thick ?? 0) > 0 && !!f.plane);
  }
}

/** Router Edge as a tool: tap outside edges (straight, or a whole round rim); the bit's profile and size; Flip: the bit
 *  rides on the other face. */
export class RouterEdgeOp extends FeatureOp<RouterEdgeFeature> {
  readonly id = "routerEdge";
  private picked: { body: string; edge: number }[] = [];

  constructor(app: AppContext, edges: { body: string; edge: number }[], existing?: RouterEdgeFeature) {
    const refs = edges.map((e) => edgeRefOf(app, e)).filter((r): r is NonNullable<typeof r> => !!r);
    super(app, { ...app.store.newIdentity("routerEdge"), type: "routerEdge", edges: refs, kind: "roundover", size: 6 }, existing);
    this.picked = existing ? [] : edges;
    const f = this.feature;
    this.slots = [
      {
        label: "Edges",
        multi: true,
        describe: () => (f.edges.length > 1 ? `${f.edges.length} edges` : f.edges.length ? "Edge" : "Tap outside edges"),
        filled: () => f.edges.length > 0,
        pick: { profiles: false, planes: false, edges: true, vertices: false, curves: false },
        rejectHint: "Tap an outside edge of a body",
        shows: () => this.picked.map((p) => ({ kind: "edge" as const, body: p.body, edge: p.edge })),
        accept: (hit) => {
          if (hit.kind !== "edge") return false;
          if (f.edges.length && f.edges[0].body !== hit.body) return false;
          const at = this.picked.findIndex((p) => p.body === hit.body && p.edge === hit.edge);
          if (at >= 0) {
            this.picked.splice(at, 1);
            f.edges.splice(at, 1);
            return true;
          }
          const ref = edgeRefOf(app, hit);
          if (!ref) return false;
          this.picked.push({ body: hit.body, edge: hit.edge });
          f.edges.push(ref);
          return true;
        },
      },
    ];
    this.active = f.edges.length ? -1 : 0;
  }

  protected hint(): string {
    return "Tap outside edges where two faces meet square (straight ones, or a round rim): the bit's profile is taken off along them, riding on the bigger face. Flip: on the other face.";
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    const prof: PanelItem = {
      type: "choice",
      label: "Bit",
      value: f.kind,
      options: [
        { id: "roundover", label: "Round over" },
        { id: "cove", label: "Cove (hollow)" },
        { id: "chamfer", label: "Chamfer (V)" },
        { id: "ogee", label: "Ogee (S)" },
        { id: "rabbet", label: "Rabbet (step)" },
      ],
      onChange: (id) => {
        f.kind = id as RouterEdgeFeature["kind"];
        if (f.kind === "rabbet") f.size2 = f.size2 ?? f.size / 2;
        else delete f.size2;
        this.render();
        this.update();
      },
    };
    return [
      prof,
      this.num(f.kind === "rabbet" ? "Width" : f.kind === "chamfer" ? "Size" : "Radius", "size", "length", { min: 0.1 }),
      ...(f.kind === "rabbet" ? [this.num("Depth", "size2", "length", { min: 0.1 })] : []),
      { type: "toggle", label: "Flip (ride on the other face)", value: !!f.flip, onChange: (v) => ((f.flip = v || undefined), this.render(), this.update()) },
      { type: "toggle", label: "Round the whole outline (from the first edge)", value: !!f.around, onChange: (v) => ((f.around = v || undefined), this.render(), this.update()) },
    ];
  }
}
