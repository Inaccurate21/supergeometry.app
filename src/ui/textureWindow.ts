// Surface texture, in a window over the model: a body (or some of its faces) picked; a pattern from the list (160, each
// with its small picture), fuzzy skin or bumps from a picture; how deep, how big a tile, turned how far, laid on from the
// sides, round an axis or round a ball; shown on the body as it is set; kept with the project and put into its STL and
// 3MF files.
import { TEXTURE_DEFAULT, faceMask, greyOf, textured, type TextureSpec } from "../io/texture";
import { PATTERNS, PATTERN_GROUPS, patternById, patternPreview, type Pattern, type PatternGroup } from "../io/patterns";
import { tr } from "../i18n";
import { faceIndexOf, faceRefOf, type AppContext } from "../tools/tool";
import type { FaceRef } from "../doc/types";
import { el } from "./ui";

let win: HTMLElement | null = null;
let shown: AppContext | null = null;
let timer = 0;
/** The patterns' pictures, made once. */
const pictures = new Map<string, string>();
/** The preview's most triangles (the file's are finer). */
const PREVIEW_MOST = 600_000;

function hide(): void {
  clearTimeout(timer);
  shown?.view.setResultMesh(null);
  shown = null;
}

function picture(p: Pattern): string {
  let url = pictures.get(p.id);
  if (!url) {
    const c = document.createElement("canvas");
    c.width = c.height = 56;
    const g = c.getContext("2d")!;
    const img = g.createImageData(56, 56);
    img.data.set(patternPreview(p, 56));
    g.putImageData(img, 0, 0);
    url = c.toDataURL();
    pictures.set(p.id, url);
  }
  return url;
}

export function showTexture(app: AppContext, body: string): void {
  win?.remove();
  hide();
  const b = app.result?.bodies.find((x) => x.id === body);
  if (!b) return void app.ui.toast("Tap a body first");
  const had = app.store.doc.textures?.[body];
  const t: TextureSpec = structuredClone(had ?? { ...TEXTURE_DEFAULT, kind: "pattern", pattern: "knurl-45", depth: 0.6, size: 4, detail: 24 });
  // Faces picked on this body: the texture can go on them only.
  const picked: FaceRef[] = app.selection.flatMap((s) => (s.kind === "face" && s.body === body ? [faceRefOf(app, s)].filter((f): f is FaceRef => !!f) : []));
  let onFaces: FaceRef[] = t.faces?.length ? t.faces : picked;
  if (!had && picked.length) t.faces = picked;

  const w = (win = el("div", "sel-filter inspect-win stack-win tex-win"));
  const head = el("div", "sel-filter-head");
  head.append(el("span", "", tr("Surface Structure")));
  const x = el("button", "sel-filter-btn", "×");
  x.title = tr("Close");
  const close = () => (w.remove(), (win = null), hide());
  x.addEventListener("click", close);
  head.append(x);
  w.append(head);

  const seg = el("div", "seg");
  const kinds: [TextureSpec["kind"], string][] = [
    ["pattern", "Patterns"],
    ["fuzzy", "Fuzzy skin"],
    ["image", "From an image"],
  ];
  for (const [k, name] of kinds) {
    const btn = el("button", `seg-btn${t.kind === k ? " on" : ""}`, tr(name));
    btn.addEventListener("click", () => {
      t.kind = k;
      if (k === "image" && t.size < 2) t.size = 10;
      if (k === "pattern" && (t.size < 1 || t.size > 50)) t.size = 4;
      if (k === "pattern") t.pattern ??= "knurl-45";
      if (k === "fuzzy" && t.size > 3) t.size = 0.8;
      for (const c of Array.from(seg.children)) c.classList.toggle("on", c === btn);
      draw();
    });
    seg.append(btn);
  }
  const body2 = el("div", "tex-body");
  w.append(seg, body2);
  const num = (label: string, get: () => number, set: (v: number) => void, lo: number, hi: number) => {
    const r = el("label", "inspect-row");
    const f = el("input", "stack-in") as HTMLInputElement;
    f.inputMode = "decimal";
    f.value = String(get());
    f.style.width = "70px";
    f.addEventListener("change", () => {
      const v = Number(f.value.replace(",", "."));
      if (v >= lo && v <= hi) set(v), preview();
      f.value = String(get());
    });
    r.append(el("span", "inspect-label", tr(label)), f);
    return r;
  };
  const tick = (label: string, get: () => boolean, set: (v: boolean) => void) => {
    const r = el("label", "inspect-row");
    const c = el("input", "") as HTMLInputElement;
    c.type = "checkbox";
    c.checked = get();
    c.addEventListener("change", () => (set(c.checked), preview()));
    r.append(el("span", "inspect-label", tr(label)), c);
    return r;
  };
  /** A row of buttons, one lit. */
  const choice = <T extends string>(label: string, opts: [T, string][], get: () => T, set: (v: T) => void, again = false) => {
    const r = el("div", "inspect-row tex-choice");
    r.append(el("span", "inspect-label", tr(label)));
    const s = el("div", "seg");
    for (const [id, name] of opts) {
      const btn = el("button", `seg-btn${get() === id ? " on" : ""}`, tr(name));
      btn.addEventListener("click", () => {
        set(id);
        for (const c of Array.from(s.children)) c.classList.toggle("on", c === btn);
        if (again) draw();
        else preview();
      });
      s.append(btn);
    }
    r.append(s);
    return r;
  };

  // The patterns: by kind, or found by a word of their name.
  let group: PatternGroup | "all" = (patternById(t.pattern)?.group as PatternGroup | undefined) ?? "all";
  let find = "";
  const patternList = (): HTMLElement => {
    const box = el("div", "tex-patterns");
    const search = el("input", "stack-in tex-find") as HTMLInputElement;
    search.placeholder = tr("Find a pattern…");
    search.value = find;
    const groups = el("div", "tex-groups");
    const grid = el("div", "tex-grid");
    const fill = () => {
      grid.replaceChildren();
      const q = find.trim().toLowerCase();
      const list = PATTERNS.filter((p) => (q ? tr(p.name).toLowerCase().includes(q) || p.name.toLowerCase().includes(q) : group === "all" || p.group === group));
      for (const p of list) {
        const cell = el("button", `tex-cell${p.id === t.pattern ? " on" : ""}`);
        cell.dataset.pattern = p.id;
        cell.title = tr(p.name);
        const img = el("img", "tex-pic") as HTMLImageElement;
        img.alt = "";
        img.width = img.height = 56;
        cell.append(img, el("span", "tex-name", tr(p.name)));
        cell.addEventListener("click", () => {
          t.pattern = p.id;
          for (const c of Array.from(grid.children)) c.classList.toggle("on", c === cell);
          preview();
        });
        grid.append(cell);
      }
      // (Their pictures a few at a time: the window opens at once.)
      const cellsNow = Array.from(grid.querySelectorAll<HTMLElement>(".tex-cell"));
      let k = 0;
      const more = () => {
        if (!grid.isConnected && k > 0) return;
        for (const end = Math.min(cellsNow.length, k + 16); k < end; k++) {
          const p = patternById(cellsNow[k].dataset.pattern);
          const img = cellsNow[k].querySelector("img");
          if (p && img) img.src = picture(p);
        }
        if (k < cellsNow.length) requestAnimationFrame(more);
      };
      more();
    };
    const chip = (id: PatternGroup | "all", name: string) => {
      const c = el("button", `tex-group${group === id && !find ? " on" : ""}`, tr(name));
      c.addEventListener("click", () => {
        group = id;
        find = "";
        search.value = "";
        for (const g of Array.from(groups.children)) g.classList.toggle("on", g === c);
        fill();
      });
      return c;
    };
    groups.append(chip("all", `All (${PATTERNS.length})`), ...PATTERN_GROUPS.map((g) => chip(g, g)));
    search.addEventListener("input", () => {
      find = search.value;
      for (const g of Array.from(groups.children)) g.classList.toggle("on", !find && g.textContent === tr(group === "all" ? `All (${PATTERNS.length})` : group));
      fill();
    });
    box.append(search, groups, grid);
    fill();
    return box;
  };

  // (Put together from words already in the app's language: not translated again as a whole.)
  const note = el("div", "var-empty no-tr", "");
  function draw(): void {
    body2.replaceChildren();
    if (t.kind === "pattern") body2.append(patternList());
    // Where it goes: the whole body, or the faces picked.
    if (picked.length || t.faces?.length) {
      const n = (t.faces?.length ? t.faces : picked).length;
      body2.append(
        choice(
          "Where",
          [
            ["all", "the whole body"],
            ["faces", `${tr("the faces picked")} (${n})`],
          ],
          () => (t.faces?.length ? "faces" : "all"),
          (v) => {
            onFaces = onFaces.length ? onFaces : picked;
            t.faces = v === "faces" ? onFaces : undefined;
          },
        ),
      );
    }
    body2.append(num("Depth (mm)", () => t.depth, (v) => (t.depth = v), 0.02, 10));
    if (t.kind === "fuzzy") body2.append(num("Point spacing (mm)", () => t.size, (v) => (t.size = v), 0.1, 5));
    else {
      body2.append(num("Tile size (mm)", () => t.size, (v) => (t.size = v), t.kind === "pattern" ? 0.5 : 1, 500));
      if (t.kind === "image") {
        const pick = el("button", "text-btn", t.image ? tr("Another image…") : tr("Choose an image…"));
        pick.addEventListener("click", () => {
          const inp = document.createElement("input");
          inp.type = "file";
          inp.accept = "image/*";
          inp.onchange = async () => {
            const file = inp.files?.[0];
            if (!file) return;
            const bmp = await createImageBitmap(file);
            const c = document.createElement("canvas");
            const k = Math.min(1, 512 / Math.max(bmp.width, bmp.height));
            c.width = Math.max(1, Math.round(bmp.width * k));
            c.height = Math.max(1, Math.round(bmp.height * k));
            const g = c.getContext("2d")!;
            g.drawImage(bmp, 0, 0, c.width, c.height);
            t.image = greyOf(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
            draw();
          };
          inp.click();
        });
        body2.append(pick);
      } else {
        body2.append(num("Turned (°)", () => t.angle ?? 0, (v) => (t.angle = v || undefined), -360, 360));
        body2.append(
          choice(
            "Laid on",
            [
              ["box", "From the sides"],
              ["cylinder", "Round an axis"],
              ["sphere", "Round a ball"],
            ],
            () => t.mapping ?? "box",
            (v) => (t.mapping = v === "box" ? undefined : v),
            true,
          ),
        );
        if (t.mapping === "cylinder" || t.mapping === "sphere")
          body2.append(choice("Axis", [["x", "X"], ["y", "Y"], ["z", "Z"]], () => t.axis ?? "z", (v) => (t.axis = v === "z" ? undefined : v)));
        body2.append(
          choice(
            "Detail",
            [
              ["12", "Coarse"],
              ["24", "Normal"],
              ["40", "Fine"],
            ],
            () => String(t.detail ?? 24) as "12" | "24" | "40",
            (v) => (t.detail = Number(v)),
          ),
        );
      }
      body2.append(tick(t.kind === "image" ? "Inverted (black raised)" : "Inverted (sunk into the surface)", () => !!t.invert, (v) => (t.invert = v || undefined)));
    }
    body2.append(tick("Bottom left flat (on the bed)", () => t.skipBottom, (v) => (t.skipBottom = v)));
    preview();
  }
  function preview(): void {
    clearTimeout(timer);
    if (t.kind === "image" && !t.image) {
      hide();
      note.textContent = tr("Choose an image: white is raised, black stays.");
      return;
    }
    note.textContent = tr("Working out the preview…");
    // (A moment after the last change: typing a number, or tapping through patterns, does not queue up previews.)
    timer = window.setTimeout(() => {
      const t0 = performance.now();
      let mask: Uint8Array | undefined;
      if (t.faces?.length) {
        const groups = b!.faceGroups;
        mask = faceMask(
          b!.indices.length / 3,
          t.faces.map((f) => {
            const i = faceIndexOf(app, f);
            const g = i === null ? undefined : groups.find((x) => x.face === i);
            return g ? ([g.start, g.count] as [number, number]) : undefined;
          }),
        );
      }
      const m = textured({ positions: b!.positions, indices: b!.indices }, t, mask, PREVIEW_MOST);
      const grey = new Float32Array(m.positions.length).fill(0.72);
      app.view.setResultMesh({ positions: m.positions, indices: m.indices, colors: grey });
      shown = app;
      const ms = Math.round(performance.now() - t0);
      const tris = m.indices.length / 3;
      const coarse = tris >= PREVIEW_MOST * 0.98 ? ` ${tr("(the preview is coarser than the file)")}` : "";
      w.dataset.previewTriangles = String(tris);
      note.textContent = `${tr("On the body")}: ${tris.toLocaleString()} ${tr("triangles")} (${ms} ms)${coarse}. ${tr("It goes into the STL and 3MF files; the solid itself is not changed.")}`;
    }, 120);
  }
  const acts = el("div", "bars-cfg-acts");
  const ok = el("button", "text-btn primary", tr("Apply"));
  ok.addEventListener("click", () => {
    app.store.commit((d) => void (d.textures = { ...(d.textures ?? {}), [body]: t }));
    app.ui.toast("Texture kept: it goes into the STL and 3MF files");
    close();
  });
  const off = el("button", "text-btn danger", tr("Remove texture"));
  if (!had) off.style.display = "none";
  off.addEventListener("click", () => {
    app.store.commit((d) => {
      const all = { ...(d.textures ?? {}) };
      delete all[body];
      d.textures = all;
    });
    close();
  });
  acts.append(off, ok);
  w.append(note, acts);
  document.body.append(w);
  draw();
}
