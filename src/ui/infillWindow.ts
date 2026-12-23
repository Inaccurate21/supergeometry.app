// Infill, in a window over the model: a body picked, the lattice (gyroid, honeycomb, grid), its cell and wall, the
// skin left all round; shown on the body cut open at a height to look inside; kept with the project and put into
// its STL and 3MF.
import { INFILL_DEFAULT, cutAbove, infilled, type InfillSpec } from "../io/infill";
import { tr } from "../i18n";
import type { AppContext } from "../tools/tool";
import { el } from "./ui";
import { meshAsBody } from "../tools/bodies16";

let win: HTMLElement | null = null;
let shown: AppContext | null = null;
/** The body hidden while its cut-open preview is on (its skin would cover the inside), shown again after. */
let covered: string | null = null;

function hide(): void {
  shown?.view.setResultMesh(null);
  if (shown && covered) shown.view.setHidden(shown.result?.bodies.map((b) => b.id).filter((id) => id !== covered && shown!.view.isHidden(id)) ?? []);
  shown = null;
  covered = null;
}

export function showInfill(app: AppContext, body: string): void {
  win?.remove();
  hide();
  const b = app.result?.bodies.find((x) => x.id === body);
  if (!b) return void app.ui.toast("Tap a body first");
  const had = app.store.doc.infills?.[body];
  const s: InfillSpec = structuredClone(had ?? INFILL_DEFAULT);
  let cut = 0.5;
  const w = (win = el("div", "sel-filter inspect-win stack-win tex-win"));
  const head = el("div", "sel-filter-head");
  head.append(el("span", "", tr("Infill (gyroid, honeycomb)")));
  const x = el("button", "sel-filter-btn", "×");
  x.title = tr("Close");
  const close = () => (w.remove(), (win = null), hide());
  x.addEventListener("click", close);
  head.append(x);
  w.append(head);

  const seg = el("div", "seg");
  const kinds: [InfillSpec["kind"], string][] = [
    ["gyroid", "Gyroid"],
    ["honeycomb", "Honeycomb"],
    ["grid", "Grid"],
    // Cell grids of rods: along a cube's edges, and with its diagonals too.
    ["cubic", "Cubic rods"],
    ["bcc", "Rods with diagonals"],
  ];
  for (const [k, name] of kinds) {
    const btn = el("button", `seg-btn${s.kind === k ? " on" : ""}`, tr(name));
    btn.dataset.demo = "infill";
    btn.addEventListener("click", () => {
      s.kind = k;
      for (const c of Array.from(seg.children)) c.classList.toggle("on", c === btn);
      preview();
    });
    seg.append(btn);
  }
  const num = (label: string, get: () => number, set: (v: number) => void, lo: number, hi: number) => {
    const r = el("label", "inspect-row");
    const f = el("input", "stack-in") as HTMLInputElement;
    f.inputMode = "decimal";
    f.value = String(get());
    f.style.width = "70px";
    f.addEventListener("change", () => {
      const v = Number(f.value.replace(",", "."));
      if (v >= lo && v <= hi) set(v), preview();
      else f.value = String(get());
    });
    r.append(el("span", "inspect-label", tr(label)), f);
    return r;
  };
  const cutRow = el("label", "inspect-row");
  const slide = el("input", "") as HTMLInputElement;
  slide.type = "range";
  slide.min = "0";
  slide.max = "100";
  slide.value = String(cut * 100);
  slide.addEventListener("input", () => ((cut = Number(slide.value) / 100), show()));
  cutRow.append(el("span", "inspect-label", tr("Cut open at (preview)")), slide);
  // (Put together from words already in the app's language: not translated again as a whole.)
  const note = el("div", "var-empty no-tr", "");
  w.append(
    seg,
    num("Cell (mm)", () => s.cell, (v) => (s.cell = v), 2, 100),
    num("Wall (mm)", () => s.wall, (v) => (s.wall = v), 0.2, 20),
    num("Skin all round (mm)", () => s.shell, (v) => (s.shell = v), 0.2, 50),
    cutRow,
    note,
  );
  let made: { positions: number[]; indices: number[]; skin: number } | null = null;
  let z0 = 0;
  let z1 = 0;
  function preview(): void {
    try {
      const r = infilled({ positions: b!.positions, indices: b!.indices }, s, 1_200_000);
      made = r;
      z0 = Infinity;
      z1 = -Infinity;
      for (let i = 2; i < r.positions.length; i += 3) (z0 = Math.min(z0, r.positions[i])), (z1 = Math.max(z1, r.positions[i]));
      note.textContent = `${tr("Material left")}: ${(r.solid * 100).toFixed(0)} % ${tr("of the body")}. ${tr("It goes into the STL and 3MF files; the solid itself is not changed.")}`;
      show();
    } catch (err) {
      note.textContent = (err as Error).message;
    }
  }
  function show(): void {
    if (!made) return;
    // (The skin grey, the hollow's surface - the lattice - in green.)
    const c = cutAbove(made, z0 + (z1 - z0) * Math.max(0.01, cut), made.skin);
    const col = new Float32Array(c.positions.length);
    c.inner.forEach((inn, i) => col.set(inn ? [0.3, 0.78, 0.5] : [0.72, 0.72, 0.72], i * 3));
    app.view.setResultMesh({ positions: c.positions, indices: c.indices, colors: col });
    shown = app;
    if (!covered && !app.view.isHidden(body)) {
      covered = body;
      app.view.setHidden([...(app.result?.bodies.map((x) => x.id).filter((id) => app.view.isHidden(id)) ?? []), body]);
    }
  }
  const acts = el("div", "bars-cfg-acts");
  const ok = el("button", "text-btn primary", tr("Apply"));
  ok.addEventListener("click", () => {
    app.store.commit((d) => void (d.infills = { ...(d.infills ?? {}), [body]: s }));
    app.ui.toast("Infill kept: it goes into the STL and 3MF files");
    close();
  });
  const off = el("button", "text-btn danger", tr("Remove infill"));
  if (!had) off.style.display = "none";
  off.addEventListener("click", () => {
    app.store.commit((d) => {
      const all = { ...(d.infills ?? {}) };
      delete all[body];
      d.infills = all;
    });
    close();
  });
  // The lattice made the body itself (a mesh in its place): a cell grid as part of the model, not only of the print file.
  const asBody = el("button", "text-btn", tr("Make it a body"));
  asBody.addEventListener("click", () => {
    if (!made) return;
    meshAsBody(app, body, made, "lattice");
    app.ui.toast("The body is the lattice now (a mesh; the solid is deleted - Undo brings it back)");
    close();
  });
  acts.append(off, asBody, ok);
  w.append(acts);
  document.body.append(w);
  preview();
}
