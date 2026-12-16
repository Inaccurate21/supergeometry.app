// Surface texture, in a window over the model: a body picked, fuzzy skin or bumps from a picture, how deep and how
// fine, the bed face left flat; shown on the body as it is set; kept with the project and put into its STL and 3MF.
import { TEXTURE_DEFAULT, greyOf, textured, type TextureSpec } from "../io/texture";
import { tr } from "../i18n";
import type { AppContext } from "../tools/tool";
import { el } from "./ui";

let win: HTMLElement | null = null;
let shown: AppContext | null = null;

function hide(): void {
  shown?.view.setResultMesh(null);
  shown = null;
}

export function showTexture(app: AppContext, body: string): void {
  win?.remove();
  hide();
  const b = app.result?.bodies.find((x) => x.id === body);
  if (!b) return void app.ui.toast("Tap a body first");
  const had = app.store.doc.textures?.[body];
  const t: TextureSpec = structuredClone(had ?? TEXTURE_DEFAULT);
  const w = (win = el("div", "sel-filter inspect-win stack-win tex-win"));
  const head = el("div", "sel-filter-head");
  head.append(el("span", "", tr("Surface Texture")));
  const x = el("button", "sel-filter-btn", "×");
  x.title = tr("Close");
  const close = () => (w.remove(), (win = null), hide());
  x.addEventListener("click", close);
  head.append(x);
  w.append(head);

  const seg = el("div", "seg");
  const kinds: [TextureSpec["kind"], string][] = [
    ["fuzzy", "Fuzzy skin"],
    ["image", "From an image"],
  ];
  for (const [k, name] of kinds) {
    const btn = el("button", `seg-btn${t.kind === k ? " on" : ""}`, tr(name));
    btn.addEventListener("click", () => {
      t.kind = k;
      if (k === "image" && t.size < 2) t.size = 10;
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
      else f.value = String(get());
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
  // (Put together from words already in the app's language: not translated again as a whole.)
  const note = el("div", "var-empty no-tr", "");
  function draw(): void {
    body2.replaceChildren();
    body2.append(num("Depth (mm)", () => t.depth, (v) => (t.depth = v), 0.02, 5));
    if (t.kind === "fuzzy") body2.append(num("Point spacing (mm)", () => t.size, (v) => (t.size = v), 0.1, 5));
    else {
      body2.append(num("Tile size (mm)", () => t.size, (v) => (t.size = v), 1, 500));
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
      body2.append(pick, tick("Inverted (black raised)", () => !!t.invert, (v) => (t.invert = v || undefined)));
    }
    body2.append(tick("Bottom left flat (on the bed)", () => t.skipBottom, (v) => (t.skipBottom = v)));
    preview();
  }
  function preview(): void {
    if (t.kind === "image" && !t.image) {
      hide();
      note.textContent = tr("Choose an image: white is raised, black stays.");
      return;
    }
    const m = textured({ positions: b!.positions, indices: b!.indices }, t);
    const grey = new Float32Array(m.positions.length).fill(0.72);
    app.view.setResultMesh({ positions: m.positions, indices: m.indices, colors: grey });
    shown = app;
    note.textContent = `${tr("On the body")}: ${(m.indices.length / 3).toLocaleString()} ${tr("triangles")}. ${tr("It goes into the STL and 3MF files; the solid itself is not changed.")}`;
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
