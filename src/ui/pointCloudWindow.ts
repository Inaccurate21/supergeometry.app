// More › Insert › Point cloud: a scan's points (.xyz / .txt / .csv / .pts / .ply / .e57) shown over the model, each coloured
// by how far it is from the bodies on show (green within the tolerance, yellow within three times it, red further),
// with the mean, the RMS, the most and the share within. Lay on the bodies turns and moves the scan to lie best on
// them. The points are not kept in the project (a scan is large): closing the window takes them away.

import { BufferAttribute, BufferGeometry, Points, PointsMaterial } from "three";
import { readE57Images, type E57Image } from "../io/e57";
import { alignToSurfaces, applyRigid, deviationCsv, deviations, parsePointCloud, thinPoints, TriangleGrid, type Deviation } from "../io/pointCloud";
import type { AppContext } from "../tools/tool";
import { fmtLen } from "../units";
import { settings } from "../settings";
import { tr } from "../i18n";
import { el } from "./ui";

export interface CloudHost {
  app: AppContext;
  /** The meshes of the bodies on show (fine, as exported). */
  meshes(): Promise<{ positions: ArrayLike<number>; indices: ArrayLike<number> }[]>;
  pick(accept: string): Promise<File | null>;
  save(blob: Blob, name: string): void;
}

let win: HTMLElement | null = null;
let cloud: Points | null = null;

function drop(app: AppContext): void {
  if (cloud) {
    app.view.overlay.remove(cloud);
    cloud.geometry.dispose();
    (cloud.material as PointsMaterial).dispose();
    cloud = null;
    app.view.requestRender?.();
  }
  win?.remove();
  win = null;
}

/** Green, yellow or red for a distance against the tolerance. */
export function cloudColour(d: number, tol: number): [number, number, number] {
  if (d <= tol) return [0.2, 0.85, 0.35];
  if (d <= 3 * tol) return [0.95, 0.8, 0.2];
  return [0.95, 0.25, 0.25];
}

export async function openPointCloud(h: CloudHost, chosen?: File): Promise<void> {
  const { app } = h;
  const file = chosen ?? (await h.pick(".xyz,.txt,.csv,.pts,.ply,.e57"));
  if (!file) return;
  let all: Float64Array;
  let pictures: E57Image[] = [];
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    // (All of them read; how many are shown is chosen below - a large scan starts thinned out.)
    all = parsePointCloud(file.name, bytes, Infinity);
    // A scan's own pictures (an .e57 holds the scanner's photos too): shown below, each to save.
    if (file.name.toLowerCase().endsWith(".e57")) pictures = (() => { try { return readE57Images(bytes); } catch { return []; } })();
  } catch (e) {
    return app.ui.toast(`${tr("Can't read the point cloud")}: ${tr((e as Error).message)}`, "error");
  }
  drop(app);
  const meshes = await h.meshes();
  const grid = meshes.length ? new TriangleGrid(meshes) : null;
  let tol = 0.5;
  let dev: Deviation | null = null;
  const total = all.length / 3;
  let shown = Math.min(total, settings.value.cloudPoints ?? 200000);
  // The turns and moves made (Lay on the bodies), made again on a different number of points shown.
  const moves: Parameters<typeof applyRigid>[0][] = [];
  const pts = thinPoints(all, shown);

  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pts), 3));
  g.setAttribute("color", new BufferAttribute(new Float32Array(pts.length).fill(0.8), 3));
  cloud = new Points(g, new PointsMaterial({ size: 3, sizeAttenuation: false, vertexColors: true, depthTest: true }));
  cloud.renderOrder = 5;
  app.view.overlay.add(cloud);

  win = el("div", "sel-filter inspect-win cloud-win");
  const head = el("div", "sel-filter-head");
  head.append(el("span", "", `${tr("Point cloud")}: ${file.name}`));
  const x = el("button", "sel-filter-btn", "×");
  x.title = tr("Close");
  x.addEventListener("click", () => drop(app));
  head.append(x);
  win.append(head);
  const stats = el("div", "cloud-stats");
  win.append(stats);
  const line = (k: string, v: string) => {
    const r = el("div", "inspect-row");
    r.append(el("span", "inspect-label", k), el("span", "inspect-value", v));
    return r;
  };

  const paint = () => {
    const pos = g.getAttribute("position") as BufferAttribute;
    const col = g.getAttribute("color") as BufferAttribute;
    stats.replaceChildren(line(tr("Points"), (pos.count).toLocaleString()));
    if (!grid) {
      stats.append(el("div", "var-empty", tr("No bodies on show to measure against.")));
    } else {
      dev = deviations(pos.array as Float32Array, grid, tol);
      for (let i = 0; i < pos.count; i++) col.setXYZ(i, ...cloudColour(dev.d[i], tol));
      col.needsUpdate = true;
      stats.append(
        line(tr("Mean distance"), fmtLen(dev.mean)),
        line(tr("RMS"), fmtLen(dev.rms)),
        line(tr("Furthest"), fmtLen(dev.max)),
        line(tr("Within the tolerance"), `${(dev.within * 100).toFixed(1)}%`),
      );
    }
    app.view.requestRender?.();
  };

  // How many points are shown: a scan of millions starts with 200 000 of them (all of them can be slow on a phone).
  const counts = [200000, 1000000, 5000000].filter((c) => c < total);
  if (counts.length) {
    const row = el("div", "inspect-row cloud-count");
    row.append(el("span", "inspect-label", tr("Points shown")));
    const opts = el("div", "cloud-count-opts");
    const choices = [...counts, total];
    const mark = () => opts.querySelectorAll("button").forEach((b, i) => b.classList.toggle("on", choices[i] === shown));
    for (const c of choices) {
      const b = el("button", "text-btn cloud-count-opt", c === total ? `${tr("All of them")} (${total.toLocaleString()})` : c.toLocaleString());
      b.addEventListener("click", () => {
        if (c === shown) return;
        shown = c;
        settings.set("cloudPoints", c === total ? 1e12 : c);
        const next = new Float32Array(thinPoints(all, c));
        for (const m of moves) {
          const src = Float32Array.from(next);
          for (let i = 0; i < next.length; i += 3) next.set(applyRigid(m, src, i), i);
        }
        g.setAttribute("position", new BufferAttribute(next, 3));
        g.setAttribute("color", new BufferAttribute(new Float32Array(next.length).fill(0.8), 3));
        g.computeBoundingSphere();
        mark();
        paint();
      });
      opts.append(b);
    }
    row.append(opts);
    win.append(row);
    mark();
  }

  const tolRow = el("label", "inspect-row cloud-tol");
  tolRow.append(el("span", "inspect-label", tr("Tolerance (mm)")));
  const tolIn = el("input", "prim-num") as HTMLInputElement;
  tolIn.type = "number";
  tolIn.step = "0.05";
  tolIn.min = "0.001";
  tolIn.value = String(tol);
  tolIn.addEventListener("change", () => {
    const v = Number(tolIn.value);
    if (v > 0) ((tol = v), paint());
  });
  tolRow.append(tolIn);
  win.append(tolRow);

  const btns = el("div", "cloud-btns");
  const btn = (label: string, run: () => void, title = "") => {
    const b = el("button", "text-btn", tr(label));
    if (title) b.title = tr(title);
    b.addEventListener("click", run);
    btns.append(b);
    return b;
  };
  const lay = btn("Lay on the bodies", () => {
    if (!grid) return app.ui.toast("No bodies on show to measure against.", "error");
    const pos = g.getAttribute("position") as BufferAttribute;
    const arr = pos.array as Float32Array;
    let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const m of meshes)
      for (let i = 0; i < m.positions.length; i += 3) for (let k = 0; k < 3; k++) ((lo[k] = Math.min(lo[k], m.positions[i + k])), (hi[k] = Math.max(hi[k], m.positions[i + k])));
    const m = alignToSurfaces(arr, grid, [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]);
    moves.push(m);
    for (let i = 0; i < pos.count; i++) pos.setXYZ(i, ...applyRigid(m, arr, i * 3));
    pos.needsUpdate = true;
    g.computeBoundingSphere();
    paint();
    app.ui.toast("The scan laid on the bodies");
  }, "Turn and move the scan to lie best on the bodies (nearest points, round after round)");
  lay.classList.add("cloud-lay");
  btn("Distances (CSV)", () => {
    if (!dev) return;
    const pos = g.getAttribute("position") as BufferAttribute;
    h.save(new Blob([deviationCsv(pos.array as Float32Array, dev.d)], { type: "text/csv" }), `${file.name.replace(/\.[^.]+$/, "")} - distances.csv`);
  });
  if (pictures.length) {
    const gal = el("div", "cloud-images");
    gal.append(el("div", "inspect-label", `${tr("Scanner images")}: ${pictures.length}`));
    for (const pic of pictures) {
      const url = URL.createObjectURL(new Blob([pic.data as BlobPart], { type: pic.type }));
      const b = el("button", "cloud-image") as HTMLButtonElement;
      const img = el("img", "") as HTMLImageElement;
      img.src = url;
      img.alt = pic.name;
      img.style.maxWidth = "96px";
      img.style.maxHeight = "72px";
      b.title = `${tr("Save the image")}: ${pic.name}${pic.width ? ` (${pic.width} × ${pic.height})` : ""}`;
      b.append(img, el("span", "", pic.name));
      b.addEventListener("click", () => h.save(new Blob([pic.data as BlobPart], { type: pic.type }), `${pic.name}.${pic.type === "image/png" ? "png" : "jpg"}`));
      gal.append(b);
    }
    win.append(gal);
  }
  win.append(btns, el("div", "var-empty", tr("The points are not kept in the project: closing this window takes them away.")));
  document.body.append(win);
  paint();
}
