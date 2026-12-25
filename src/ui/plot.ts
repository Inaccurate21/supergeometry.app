/**
 * The print window ("plot"): what to print (a window picked beforehand, everything, what is on the screen, the
 * limits), on which paper, which way round, at which scale (fit, or 1:50...), where on the paper (centred or put by
 * an offset), in colour, black or grey, with lineweights or not - a preview of the sheet beside it, then printed (or
 * saved as a PDF from the print window, or as an SVG file).
 */
import type { AppContext } from "../tools/tool";
import { el } from "./ui";
import { scaleWord, tr } from "../i18n";
import { printPage } from "../bim/sheet";

import { plotDefaults, plotSVG, PAPERS, SCALES, type Placement, type PlotSettings, type PlotSource } from "./plotLayout";
export * from "./plotLayout";

/** Sends sheets to the printer, each page at the paper's size. */
export function printSVGPages(pages: { svg: string; W: number; H: number }[]): void {
  const page = document.createElement("style");
  const [W, H] = [pages[0].W, pages[0].H];
  page.textContent = `@page { size: ${W}mm ${H}mm; margin: 0; } body.printing-drawing .bim-drawing-print > div { break-after: page; } body.printing-drawing .bim-drawing-print > div:last-child { break-after: auto; } body.printing-drawing .bim-drawing-print svg { width: ${W}mm; height: ${H}mm; display: block; }`;
  document.head.append(page);
  const holder = el("div", "bim-drawing-print");
  for (const p of pages) {
    const one = el("div", "");
    one.innerHTML = p.svg;
    holder.append(one);
  }
  document.body.append(holder);
  printPage("printing-drawing", holder, page);
}

/** The print window. */
export async function openPlot(app: AppContext, src: PlotSource): Promise<void> {
  document.querySelector(".plot-back")?.remove();
  let s = plotDefaults(src.settings);
  if (s.area === "window" && !s.window) s.area = "extents";

  const back = el("div", "plot-back");
  const win = el("div", "plot-win");
  const head = el("div", "plot-head");
  head.append(el("span", "plot-title", "Print"));
  const x = el("button", "plot-x", "×");
  x.title = "Close";
  head.append(x);
  const body = el("div", "plot-body");
  const form = el("div", "plot-form");
  const prevBox = el("div", "plot-preview");
  const prevNote = el("div", "plot-note");
  const prevWrap = el("div", "plot-prev-wrap");
  prevWrap.append(prevBox, prevNote);
  body.append(form, prevWrap);
  const foot = el("div", "plot-foot");
  const applyBtn = el("button", "text-btn", "Keep settings");
  applyBtn.title = "Keep these settings with the drawing (without printing)";
  const svgBtn = el("button", "text-btn", "Save SVG");
  const fullBtn = el("button", "text-btn", "Preview");
  const cancel = el("button", "text-btn", "Cancel");
  const ok = el("button", "text-btn primary", "Print / PDF");
  foot.append(applyBtn, svgBtn, fullBtn, el("span", "plot-gap"), cancel, ok);
  win.append(head, body, foot);
  back.append(win);
  document.body.append(back);

  const close = () => {
    back.remove();
    window.removeEventListener("keydown", onKey, true);
  };
  const onKey = (e: KeyboardEvent) => {
    if (!document.body.contains(back) || back.hidden) return;
    if (e.key === "Escape") (e.preventDefault(), e.stopPropagation(), close());
  };
  window.addEventListener("keydown", onKey, true);
  x.addEventListener("click", close);
  cancel.addEventListener("click", close);
  back.addEventListener("pointerdown", (e) => e.target === back && close());

  const section = (t: string) => form.append(el("div", "plot-sec", t));
  const row = (label: string, ctl: HTMLElement, extra?: HTMLElement) => {
    const r = el("label", "plot-row");
    r.append(el("span", "plot-k", label), ctl);
    if (extra) r.append(extra);
    form.append(r);
    return r;
  };
  const select = <T extends string | number>(now: T, opts: [T, string][], put: (v: T) => void, noTr = false) => {
    const sel = el("select", `plot-sel${noTr ? " no-tr" : ""}`);
    for (const [v, label] of opts) {
      const o = el("option", noTr ? "no-tr" : "", label);
      o.value = String(v);
      if (v === now) o.selected = true;
      sel.append(o);
    }
    sel.addEventListener("change", () => {
      const v = opts.find(([k]) => String(k) === sel.value);
      if (v) put(v[0]);
    });
    return sel;
  };
  const check = (now: boolean, put: (v: boolean) => void) => {
    const c = el("input", "");
    c.type = "checkbox";
    c.checked = now;
    c.addEventListener("change", () => put(c.checked));
    return c;
  };
  const num = (now: number, put: (v: number) => void, min = -1e6) => {
    const i = el("input", "plot-num no-tr");
    i.inputMode = "decimal";
    i.value = String(Math.round(now * 1e4) / 1e4);
    i.addEventListener("keydown", (e) => e.stopPropagation());
    i.addEventListener("change", () => {
      const v = Number(i.value.replace(",", "."));
      if (Number.isFinite(v) && v >= min) put(v);
      else i.value = String(now);
    });
    return i;
  };
  const set = (patch: Partial<PlotSettings>) => {
    s = { ...s, ...patch };
    render();
  };

  const render = () => {
    form.replaceChildren();
    section("Paper");
    row("Size", select(s.paper, PAPERS.map((p) => [p[0], `${p[0]} - ${p[1]} × ${p[2]} mm`]), (v) => set({ paper: v }), true));
    row("Orientation", select(s.landscape ? "l" : "p", [["p", "Portrait"], ["l", "Landscape"]], (v) => set({ landscape: v === "l" })));
    row("Upside down", check(s.upsideDown, (v) => set({ upsideDown: v })));
    row("Margins (mm)", num(s.margins, (v) => set({ margins: v }), 0));
    row("Copies", num(s.copies, (v) => set({ copies: Math.max(1, Math.min(50, Math.round(v))) }), 1));

    section("What to print");
    const pick = el("button", "text-btn plot-pick", s.window ? "Pick again <" : "Pick window <");
    pick.title = "Pick two corners on the drawing (the window hides meanwhile)";
    pick.hidden = !src.pickWindow;
    pick.addEventListener("click", async (e) => {
      e.preventDefault();
      if (!src.pickWindow) return;
      back.hidden = true;
      const w = await src.pickWindow();
      back.hidden = false;
      if (w) set({ window: w, area: "window" });
    });
    const areas: [PlotSettings["area"], string][] = [["extents", "Extents (everything)"], ["display", "Display (what is on the screen)"], ["limits", "Limits"]];
    if (s.window) areas.unshift(["window", "Window (picked)"]);
    row("Area", select(s.area, areas, (v) => set({ area: v })));
    const pr = el("div", "plot-row plot-pick-row");
    pr.append(pick);
    form.append(pr);
    if (s.area === "window" && s.window) {
      const [a, b] = s.window;
      form.append(el("div", "plot-hint no-tr", `${f(a[0])}, ${f(a[1])} → ${f(b[0])}, ${f(b[1])}`));
    }

    section(scaleWord());
    row("Fit to paper", check(s.fit, (v) => set({ fit: v })));
    if (!s.fit) {
      const known = SCALES.find((x) => Math.abs(x[1] - s.scale) < 1e-9);
      const own = el("span", "plot-own");
      const scaleSel = select<string>(known ? known[0] : "own", [...SCALES.map(([l]) => [l, l] as [string, string]), ["own", tr("Own…")]], (v) => {
        const k = SCALES.find((x) => x[0] === v);
        if (k) set({ scale: k[1] });
        else render();
      }, true);
      if (!known || scaleSel.value === "own") {
        const a = num(1, () => {}, 1e-9);
        const b = num(Math.round((1 / s.scale) * 1e4) / 1e4, () => {}, 1e-9);
        const apply = () => {
          const pa = Number(a.value.replace(",", "."));
          const pb = Number(b.value.replace(",", "."));
          if (pa > 0 && pb > 0) set({ scale: pa / pb });
        };
        a.addEventListener("change", apply);
        b.addEventListener("change", apply);
        own.append(a, el("span", "no-tr", " : "), b);
      }
      row(scaleWord(), scaleSel, own);
    }
    row("Scale lineweights", check(s.scaleLw, (v) => set({ scaleLw: v })));

    section("Position");
    row("Centre on the paper", check(s.center, (v) => set({ center: v })));
    if (!s.center) {
      row("Offset X (mm)", num(s.offset[0], (v) => set({ offset: [v, s.offset[1]] })));
      row("Offset Y (mm)", num(s.offset[1], (v) => set({ offset: [s.offset[0], v] })));
    }

    section("Plot style");
    row("Colours", select(s.style, [["mono", "Monochrome (black)"], ["gray", "Grayscale"], ["color", "As drawn (colour)"]], (v) => set({ style: v })));
    row("Print lineweights", check(s.lineweights, (v) => set({ lineweights: v })));
    row("Leave out non-printing layers", check(s.hideNoPlot, (v) => set({ hideNoPlot: v })));
    row("Stamp (name, date, scale)", check(s.stamp, (v) => set({ stamp: v })));

    renderPreview();
  };
  const f = (v: number) => String(Math.round(v * 100) / 100);
  let last: { svg: string; place: Placement } | null = null;
  const renderPreview = () => {
    try {
      last = plotSVG(src, s);
    } catch (err) {
      console.error(err);
      last = null;
    }
    if (!last) {
      prevBox.innerHTML = "";
      prevNote.textContent = tr("Nothing to print in that area");
      ok.disabled = true;
      svgBtn.disabled = true;
      return;
    }
    ok.disabled = false;
    svgBtn.disabled = false;
    const { W, H, box, label, clipped } = last.place;
    const m = s.margins;
    // The sheet, with the printable part dashed and the area's outline.
    const guide = `<rect x="${m}" y="${m}" width="${W - 2 * m}" height="${H - 2 * m}" fill="none" stroke="#2f8cff" stroke-width="${Math.max(W, H) / 400}" stroke-dasharray="${Math.max(W, H) / 100}"/>`;
    const svg = last.svg.replace(/<\/svg>$/, `${s.upsideDown ? "" : `<rect x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}" fill="none" stroke="#e8590c" stroke-width="${Math.max(W, H) / 600}" opacity="0.5"/>`}${guide}</svg>`);
    prevBox.innerHTML = svg;
    const sv = prevBox.querySelector("svg");
    if (sv) {
      sv.removeAttribute("width");
      sv.removeAttribute("height");
      sv.style.aspectRatio = `${W} / ${H}`;
    }
    prevNote.textContent = `${tr("Plot scale")} ${label}${s.fit ? ` (${tr("fitted")})` : ""} · ${f(W)} × ${f(H)} mm${clipped ? ` · ${tr("Part of the area runs off the paper")}` : ""}`;
    prevNote.classList.toggle("warn", clipped);
  };
  render();

  applyBtn.addEventListener("click", () => {
    src.save(s);
    app.ui.toast("Print settings kept with the drawing");
  });
  svgBtn.addEventListener("click", () => {
    if (!last) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${last.svg}`], { type: "image/svg+xml" }));
    a.download = `${src.title.replace(/[\\/:*?"<>|]+/g, "-") || "drawing"} - print.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
  fullBtn.addEventListener("click", () => {
    if (!last) return;
    const full = el("div", "plot-full");
    full.innerHTML = last.svg;
    const sv = full.querySelector("svg");
    if (sv) {
      sv.removeAttribute("width");
      sv.removeAttribute("height");
    }
    const shut = el("button", "text-btn plot-full-x", "Close preview");
    full.append(shut);
    const done = () => full.remove();
    shut.addEventListener("click", done);
    full.addEventListener("click", (e) => e.target === full && done());
    back.append(full);
  });
  ok.addEventListener("click", () => {
    if (!last) return;
    src.save(s);
    const { W, H } = last.place;
    const pages = Array.from({ length: Math.max(1, s.copies) }, () => ({ svg: last!.svg, W, H }));
    close();
    printSVGPages(pages);
  });
}
