// A face's own look, from its menu: a colour of its own, or an image laid on it (a decal) - shown and rendered, the
// body itself not changed (see doc FaceLook, view/faceLooks.ts).

import type { Decal, FaceRef } from "../doc/types";
import { lookOf, withLooks } from "../doc/looks";
import { BODY_COLORS } from "../doc/types";
import { pickFile } from "../io/insert";
import { pickColor } from "../ui/colorPicker";
import type { ToolItem } from "../ui/ui";
import type { AppContext } from "./tool";

/** An image as a data: URL no more than `most` pixels across (a photo of a label is megabytes; the project keeps it). */
async function shrunk(file: File, most = 1024): Promise<{ src: string; w: number; h: number } | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((ok, fail) => ((img.onload = () => ok()), (img.onerror = () => fail(new Error("not an image"))), (img.src = url)));
    const k = Math.min(1, most / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
    return { src: c.toDataURL("image/png"), w: c.width, h: c.height };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The decal's sizes asked for (from what it has, or a first guess): null when cancelled. */
async function decalSizes(app: AppContext, d: Decal): Promise<Decal | null> {
  const got = await app.ui.dialog(
    "Decal",
    [
      { key: "w", label: "Width (mm)", value: String(+d.width.toFixed(3)) },
      { key: "h", label: "Height (mm, empty: as the image)", value: "" },
      { key: "a", label: "Angle (°)", value: String(d.angle ?? 0) },
      { key: "x", label: "Shift across (mm)", value: String(d.offset?.[0] ?? 0) },
      { key: "y", label: "Shift up (mm)", value: String(d.offset?.[1] ?? 0) },
    ],
    "Laid on the face from its front, its middle at the face's middle (shifted as typed).",
  );
  if (!got) return null;
  const num = (v: string, or: number) => (Number.isFinite(parseFloat(v.replace(",", "."))) ? parseFloat(v.replace(",", ".")) : or);
  const w = num(got.w, d.width);
  if (!(w > 0)) return null;
  const h = got.h.trim() ? num(got.h, (d.height * w) / d.width) : (d.height * w) / d.width;
  if (!(h > 0)) return null;
  const a = num(got.a, 0);
  const x = num(got.x, 0);
  const y = num(got.y, 0);
  return { src: d.src, width: w, height: h, ...(a ? { angle: a } : {}), ...(x || y ? { offset: [x, y] as [number, number] } : {}) };
}

/** The face menu's Appearance: colours, any colour, a decal laid on (or changed), the face's own look taken off. */
export function faceLookItem(app: AppContext, refs: FaceRef[]): ToolItem {
  const first = refs[0] ? lookOf(app.store.doc.faceLooks, refs[0]) : undefined;
  const setColor = (hex: string | null) => app.store.commit((d) => (d.faceLooks = withLooks(d.faceLooks, refs, (was, face) => ({ face, ...(hex ? { color: hex } : {}), ...(was?.decal ? { decal: was.decal } : {}) }))));
  return {
    id: "faceLook",
    label: "Face Appearance",
    icon: "color",
    sub: first?.decal ? "Decal" : first?.color ? (BODY_COLORS.find((c) => c.hex === first.color)?.name ?? "Custom") : "As the body",
    children: [
      ...BODY_COLORS.map((c, i): ToolItem => ({ id: `faceColor-${i}`, label: c.name, icon: "color", swatch: c.hex, active: first?.color === c.hex, run: () => setColor(first?.color === c.hex ? null : c.hex) })),
      {
        id: "faceColor-custom",
        label: "Custom…",
        icon: "color",
        run: async () => {
          const hex = await pickColor("Face colour", first?.color ?? "#d0d4da", () => {});
          if (hex) setColor(hex);
        },
      },
      {
        id: "faceDecal",
        label: first?.decal ? "Change Decal…" : "Decal…",
        icon: "image",
        disabled: refs.length !== 1,
        why: "Needs one face",
        run: async () => {
          let d = first?.decal;
          if (!d) {
            const file = await pickFile("image/*");
            if (!file) return;
            const img = await shrunk(file);
            if (!img) return app.ui.toast("That file is not an image");
            // (To start: as wide as half the face is across, as high as the image says.)
            const across = Math.max(1, Math.sqrt(refs[0].area) / 2);
            d = { src: img.src, width: across, height: (across * img.h) / img.w };
          }
          const sized = await decalSizes(app, d);
          if (!sized) return;
          app.store.commit((doc) => (doc.faceLooks = withLooks(doc.faceLooks, refs, (was, face) => ({ face, ...(was?.color ? { color: was.color } : {}), decal: sized }))));
        },
      },
      {
        id: "faceLookOff",
        label: "As the Body",
        icon: "trash",
        disabled: !refs.some((r) => lookOf(app.store.doc.faceLooks, r)),
        why: "The face has no look of its own",
        run: () => app.store.commit((d) => (d.faceLooks = withLooks(d.faceLooks, refs, () => null))),
      },
    ],
  };
}
