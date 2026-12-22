// Print Beds: the project's bodies put on the printer's beds - one or several, kept in the project - and laid out on
// each (turned as allowed), those that do not fit going onto the next bed; each colour's filament slot; a bed saved
// as a 3MF or sent to the slicer. The bed is drawn small at the top left as it is laid out.

import { settings } from "../settings";
import type { PanelItem } from "../ui/ui";
import { bodiesOf, type AppContext, type Tool } from "./tool";
import { footprintOf, NO_COLOUR, packBeds, placedOutline, slotsFor, turnsOf, type PrintBed, type Vec2 } from "../production/printBeds";
import { tr } from "../i18n";

const esc = (s: string) => s.replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]!);

export class PrintBedsTool implements Tool {
  readonly id = "printBeds";
  private current = 0;
  private preview: HTMLDivElement | null = null;
  private said = "";
  /** A first bed, not in the project until something is done with it. */
  private draft: PrintBed | null = null;

  constructor(private app: AppContext) {}

  enter(): void {
    this.app.ui.setTools([{ id: "exit", label: "Close Print Beds", icon: "exit", shortcut: "Esc", run: () => this.app.setTool(null) }]);
    this.preview = document.createElement("div");
    this.preview.className = "cut-preview print-bed-preview";
    document.body.append(this.preview);
    this.show();
  }

  private beds(): PrintBed[] {
    const kept = this.app.store.doc.printBeds ?? [];
    if (kept.length) return kept;
    this.draft ??= this.fresh(1);
    return [this.draft];
  }

  private fresh(n: number, like?: PrintBed): PrintBed {
    return { id: `bed-${Date.now().toString(36)}-${n}`, name: `Bed ${n}`, size: like ? [...like.size] : [...settings.value.printBed], bodies: [], spots: {}, turns: like?.turns ?? "90", gap: like?.gap ?? 5 };
  }

  /** The beds changed (kept in the project: Undo takes it back). */
  private commit(change: (beds: PrintBed[]) => PrintBed[]): void {
    const next = change(this.beds().map((b) => ({ ...b, size: [...b.size] as PrintBed["size"], bodies: [...b.bodies], spots: { ...b.spots } })));
    this.draft = null;
    this.app.store.commit((d) => (d.printBeds = next.length ? next : undefined));
    this.current = Math.min(this.current, Math.max(0, next.length - 1));
    this.show();
  }

  private name(id: string): string {
    // (A body's own name as the Browser shows it: one given by hand as it is, its step's name in the app's language.)
    return this.app.store.doc.names?.[id] ?? tr(this.app.view.bodyList.find((b) => b.id === id)?.name ?? id);
  }

  private exists(id: string): boolean {
    return this.app.view.bodyList.some((b) => b.id === id);
  }

  /** A body's outline from above and its height, from the mesh shown. */
  private footprint(id: string): { points: Vec2[]; height: number } | null {
    const b = this.app.view.body(id);
    if (!b) return null;
    const f = footprintOf(b.positions);
    return { points: f.points, height: f.high - f.low };
  }

  /** The picked bodies on this bed (taken off any other); with none picked, every body on show not yet on a bed. */
  private putOn(): void {
    const picked = bodiesOf(this.app.selection);
    const onBeds = new Set(this.beds().flatMap((b) => b.bodies));
    const ids = picked.length ? picked : this.app.view.bodyList.filter((b) => !this.app.view.isHidden(b.id) && !onBeds.has(b.id)).map((b) => b.id);
    if (!ids.length) return void ((this.said = "Every body on show is on a bed already"), this.show());
    this.commit((beds) => {
      for (const b of beds) {
        b.bodies = b.bodies.filter((id) => !ids.includes(id));
        for (const id of ids) delete b.spots[id];
      }
      const bed = beds[this.current];
      bed.bodies.push(...ids);
      return beds;
    });
    this.arrange();
  }

  private takeOff(): void {
    const picked = new Set(bodiesOf(this.app.selection));
    const bed = this.beds()[this.current];
    if (!picked.size || !bed.bodies.some((id) => picked.has(id))) return void ((this.said = "Pick the bodies to take off this bed"), this.show());
    this.commit((beds) => {
      const b = beds[this.current];
      b.bodies = b.bodies.filter((id) => !picked.has(id));
      for (const id of [...picked]) delete b.spots[id];
      return beds;
    });
  }

  /** This bed's bodies laid out; those that do not fit onto the beds after it (new ones made as needed). */
  private arrange(): void {
    const beds = this.beds();
    const bed = beds[this.current];
    const ids = bed.bodies.filter((id) => this.exists(id));
    const items = ids.flatMap((id) => {
      const f = this.footprint(id);
      return f ? [{ id, ...f }] : [];
    });
    const r = packBeds(items, bed.size, turnsOf(bed.turns), bed.gap);
    const over = r.beds.slice(1);
    this.commit((all) => {
      const b = all[this.current];
      b.bodies = ids.filter((id) => r.tooBig.includes(id) || id in (r.beds[0] ?? {}));
      b.spots = { ...(r.beds[0] ?? {}) };
      // The rest onto the beds after this one: added to what is on them, laid out again there.
      over.forEach((spots, k) => {
        let next = all[this.current + 1 + k];
        if (!next) {
          let n = all.length + 1;
          while (all.some((x) => x.name === `Bed ${n}`)) n++;
          next = this.fresh(n, b);
          all.splice(this.current + 1 + k, 0, next);
        }
        const moved = Object.keys(spots);
        next.bodies = [...moved, ...next.bodies.filter((id) => !moved.includes(id))];
        // (What was on it already is laid out again below, with these.)
        next.spots = {};
      });
      return all;
    });
    // Each bed after it that took bodies: laid out again, the overflow going on as before.
    const took = over.length;
    const tooBig = r.tooBig.map((id) => this.name(id));
    if (took) {
      const was = this.current;
      for (let k = 1; k <= took; k++) {
        this.current = was + k;
        this.arrangeQuiet();
      }
      this.current = was;
    }
    this.said = [took ? `${took === 1 ? "One more bed" : `${took} more beds`} for what did not fit` : "", tooBig.length ? `Too big for the bed: ${tooBig.join(", ")}` : ""].filter(Boolean).join(" · ");
    this.show();
  }

  /** A bed laid out again (its own bodies only; what does not fit stays on it unlaid). */
  private arrangeQuiet(): void {
    const bed = this.beds()[this.current];
    if (!bed) return;
    const items = bed.bodies.flatMap((id) => {
      const f = this.exists(id) ? this.footprint(id) : null;
      return f ? [{ id, ...f }] : [];
    });
    const r = packBeds(items, bed.size, turnsOf(bed.turns), bed.gap);
    this.commit((all) => ((all[this.current].spots = { ...(r.beds[0] ?? {}) }), all));
  }

  private svg(bed: PrintBed): string {
    const [W, D] = bed.size;
    const colours = this.app.bodyColours?.() ?? {};
    const shapes = bed.bodies.flatMap((id) => {
      const s = bed.spots[id];
      const f = s && this.exists(id) ? this.footprint(id) : null;
      if (!s || !f) return [];
      const pts = placedOutline(f.points, s);
      const mid = pts.reduce((m, p) => [m[0] + p[0] / pts.length, m[1] + p[1] / pts.length], [0, 0]);
      // (Y up on the bed, down in the picture.)
      const poly = pts.map((p) => `${p[0].toFixed(2)},${(D - p[1]).toFixed(2)}`).join(" ");
      return [`<polygon data-body="${esc(id)}" points="${poly}" fill="${colours[id] ?? "#9aa3ad"}" fill-opacity="0.85" stroke="#333" stroke-width="${W / 300}"/><text x="${mid[0].toFixed(1)}" y="${(D - mid[1]).toFixed(1)}" font-size="${W / 22}" text-anchor="middle" dominant-baseline="middle" fill="#111">${esc(this.name(id))}</text>`];
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-W * 0.02} ${-D * 0.02} ${W * 1.04} ${D * 1.04}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet"><rect data-bed="${esc(bed.id)}" x="0" y="0" width="${W}" height="${D}" fill="#f4f6f8" stroke="#555" stroke-width="${W / 200}"/>${shapes.join("")}</svg>`;
  }

  private show(): void {
    const beds = this.beds();
    if (this.current >= beds.length) this.current = beds.length - 1;
    const bed = beds[this.current];
    const live = bed.bodies.filter((id) => this.exists(id));
    const laid = live.filter((id) => bed.spots[id]);
    const set = (change: (b: PrintBed) => void, again = true) => {
      this.commit((all) => (change(all[this.current]), all));
      if (again && this.beds()[this.current].bodies.length) this.arrangeQuiet();
      this.show();
    };
    if (this.preview) this.preview.innerHTML = this.svg(bed);
    // Colours of the bodies on any bed (else of all on show): each its slot.
    const colours = this.app.bodyColours?.() ?? {};
    const onBeds = [...new Set(beds.flatMap((b) => b.bodies))].filter((id) => this.exists(id));
    const who = onBeds.length ? onBeds : this.app.view.bodyList.filter((b) => !this.app.view.isHidden(b.id)).map((b) => b.id);
    const slots = slotsFor(who.map((id) => colours[id]), this.app.store.doc.filamentSlots);
    const lines = [
      `${tr(bed.name)}: ${laid.length} of ${live.length} ${live.length === 1 ? "body" : "bodies"} laid out · ${beds.length} ${beds.length === 1 ? "bed" : "beds"} in the project`,
      live.length > laid.length ? `Not laid out (too big, or not arranged yet): ${live.filter((id) => !bed.spots[id]).map((id) => this.name(id)).join(", ")}` : "",
      this.said,
    ]
      .filter(Boolean)
      .join("\n");
    this.app.ui.setHint(lines);
    const items: PanelItem[] = [
      { type: "note", text: lines },
      { type: "choice", label: "Bed", list: true, options: beds.map((b, i) => ({ id: String(i), label: `${tr(b.name)} (${b.bodies.filter((id) => this.exists(id)).length})` })), value: String(this.current), onChange: (v) => ((this.current = Number(v)), (this.said = ""), this.show()) },
      { type: "button", label: "New bed", icon: "plus", onClick: () => this.commit((all) => {
        let n = all.length + 1;
        while (all.some((x) => x.name === `Bed ${n}`)) n++;
        all.push(this.fresh(n, all[this.current]));
        this.current = all.length - 1;
        return all;
      }) },
      { type: "button", label: picked(this.app) ? "Put the picked bodies on this bed" : "Put all bodies not on a bed on this bed", icon: "plus", onClick: () => this.putOn() },
      { type: "button", label: "Take the picked bodies off this bed", icon: "trash", onClick: () => this.takeOff() },
      { type: "button", label: "Arrange", icon: "grid", primary: true, onClick: () => this.arrange() },
      { type: "number", label: "Bed X", value: bed.size[0], kind: "length", min: 1, onInput: (v) => set((b) => (b.size[0] = Math.max(1, v))) },
      { type: "number", label: "Bed Y", value: bed.size[1], kind: "length", min: 1, onInput: (v) => set((b) => (b.size[1] = Math.max(1, v))) },
      { type: "number", label: "Print height", value: bed.size[2], kind: "length", min: 1, onInput: (v) => set((b) => (b.size[2] = Math.max(1, v))) },
      { type: "choice", label: "Turn bodies", options: [{ id: "0", label: "No" }, { id: "90", label: "0° / 90°" }, { id: "45", label: "0° / 45° / 90°" }], value: bed.turns, onChange: (v) => set((b) => (b.turns = v as PrintBed["turns"])) },
      { type: "number", label: "Gap between bodies", value: bed.gap, kind: "length", min: 0, onInput: (v) => set((b) => (b.gap = Math.max(0, v))) },
    ];
    for (const [key, slot] of slots) {
      const names = who.filter((id) => (colours[id] ?? NO_COLOUR) === key).map((id) => this.name(id));
      items.push({
        type: "number",
        label: `Filament slot: ${key === NO_COLOUR ? tr("no colour") : key} (${names.slice(0, 3).join(", ")}${names.length > 3 ? "…" : ""})`,
        value: slot,
        kind: "number",
        min: 1,
        onInput: (v) => {
          const n = Math.min(64, Math.max(1, Math.round(v)));
          this.app.store.commit((d) => (d.filamentSlots = { ...(d.filamentSlots ?? {}), [key]: n }));
          this.show();
        },
      });
    }
    items.push(
      { type: "button", label: "Save this bed (3MF)", icon: "sheet", onClick: () => this.out("download") },
      { type: "button", label: "Send this bed to the slicer", icon: "share", onClick: () => this.out("slicer") },
    );
    if (beds.length > 1 || bed.bodies.length)
      items.push({ type: "button", label: "Delete this bed", icon: "trash", onClick: () => this.commit((all) => all.filter((_, i) => i !== this.current)) });
    this.app.ui.showPanel({ title: "Print Beds", beta: true, items, onDone: () => this.app.setTool(null) });
  }

  private out(how: "download" | "slicer"): void {
    const bed = this.beds()[this.current];
    // (A bed not yet in the project - nothing done with it - has nothing laid on it.)
    if (!this.app.store.doc.printBeds?.some((b) => b.id === bed.id) || !Object.keys(bed.spots).length) return void ((this.said = `${tr(bed.name)}: nothing laid on it yet - Arrange first`), this.show());
    this.app.printBed?.(bed.id, how);
  }

  key(e: KeyboardEvent): boolean {
    if (e.key !== "Escape") return false;
    this.app.setTool(null);
    return true;
  }

  exit(): void {
    this.preview?.remove();
    this.preview = null;
    this.app.ui.showPanel(null);
    this.app.ui.setHint(null);
  }
}

const picked = (app: AppContext) => bodiesOf(app.selection).length > 0;
