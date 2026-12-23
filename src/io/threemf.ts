// 3MF export (what slicers open): one mesh object per body, in millimetres,
// with the bodies' colours, plus the exact STEP model packed in the file as
// an attachment (slicers skip it; it travels with the print file).

export interface MeshBody {
  name: string;
  positions: Float32Array;
  indices: Uint32Array;
  /** "#rrggbb" */
  color?: string;
  /** The filament slot it prints with (the slicer's extruder, 1, 2, …); missing: the slicer's first. */
  slot?: number;
  /** Supports wanted (1) or kept off (2) on each triangle (by its place in `indices`); 0 or missing: as the slicer decides. */
  supports?: Uint8Array;
  /** Each triangle's filament slot where it is painted another colour than the body's (1, 2, …); 0: the body's own. */
  paint?: Uint8Array;
}

/**
 * A whole triangle painted with a filament slot, as slicers write it (their own painting of colours): the state in
 * the low nibble's top bits, past 2 a nibble of its own; the nibbles written last first.
 */
export function paintCode(slot: number): string {
  if (!(slot >= 1)) return "";
  return slot < 3 ? (slot << 2).toString(16).toUpperCase() : `${(slot - 3).toString(16).toUpperCase()}C`;
}

/** A whole triangle painted, as slicers write it: "4" supports here, "8" none here. */
const PAINT = ["", "4", "8"];

/** How the parts are to be printed. Anything not given is the slicer's own. */
export interface PrintSettings {
  walls?: number;
  /** Percent. */
  infill?: number;
  /** Layer height, mm. */
  layer?: number;
  support?: boolean;
}

export interface ThreeMFOptions {
  /** Where each body goes on the bed: turned (rows of the turn), then moved. The model in the project stays as it is. */
  place?: { turn: [number, number, number][]; move: [number, number, number] }[];
  print?: PrintSettings;
}

// (Control characters left out, as in the drawing's SVG: a name with one pasted in made a file that is not XML.)
const esc = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "").replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);
const num = (v: number) => (Math.round(v * 1e5) / 1e5).toString();

/** The 3MF's model, and how many triangles each body came to (the slicers' settings count them). */
function modelXml(bodies: MeshBody[], title: string, counts: number[] = [], place?: ThreeMFOptions["place"]): string {
  const colors = [...new Set(bodies.map((b) => b.color).filter((c): c is string => !!c))];
  const out: string[] = [];
  out.push('<?xml version="1.0" encoding="UTF-8"?>');
  const painted = bodies.some((b) => b.supports?.some((v) => v) || b.paint?.some((v) => v));
  out.push(`<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"${painted ? ' xmlns:slic3rpe="http://schemas.slic3r.org/3mf/2017/06"' : ""}>`);
  out.push(`<metadata name="Title">${esc(title)}</metadata>`);
  out.push('<metadata name="Application">superGeometry.app</metadata>');
  out.push("<resources>");
  if (colors.length) {
    out.push('<basematerials id="1">');
    for (const c of colors) out.push(`<base name="${esc(c)}" displaycolor="${esc(c.toUpperCase())}FF"/>`);
    out.push("</basematerials>");
  }
  bodies.forEach((b, k) => {
    const id = k + 2;
    const ci = b.color ? colors.indexOf(b.color) : -1;
    out.push(`<object id="${id}" type="model" name="${esc(b.name)}"${ci >= 0 ? ` pid="1" pindex="${ci}"` : ""}><mesh><vertices>`);
    // Shared corners once (the display mesh repeats them per face).
    const map = new Map<string, number>();
    const remap: number[] = [];
    const p = b.positions;
    for (let i = 0; i < p.length / 3; i++) {
      const key = `${num(p[3 * i])},${num(p[3 * i + 1])},${num(p[3 * i + 2])}`;
      let v = map.get(key);
      if (v === undefined) {
        v = map.size;
        map.set(key, v);
        out.push(`<vertex x="${num(p[3 * i])}" y="${num(p[3 * i + 1])}" z="${num(p[3 * i + 2])}"/>`);
      }
      remap.push(v);
    }
    out.push("</vertices><triangles>");
    const ix = b.indices;
    let n = 0;
    for (let t = 0; t < ix.length; t += 3) {
      const [a, c, d] = [remap[ix[t]], remap[ix[t + 1]], remap[ix[t + 2]]];
      if (a === c || c === d || a === d) continue; // collapsed by the shared corners
      const paint = PAINT[b.supports?.[t / 3] ?? 0] ?? "";
      const colour = paintCode(b.paint?.[t / 3] ?? 0);
      // (Written under both names slicers read it by.)
      out.push(`<triangle v1="${a}" v2="${c}" v3="${d}"${paint ? ` slic3rpe:custom_supports="${paint}" paint_supports="${paint}"` : ""}${colour ? ` slic3rpe:mmu_segmentation="${colour}" paint_color="${colour}"` : ""}/>`);
      n++;
    }
    counts[k] = n;
    out.push("</triangles></mesh></object>");
  });
  out.push("</resources><build>");
  // (Points are rows there, p x M: the turn is written column by column.)
  const at = (k: number) => {
    const p = place?.[k];
    return p ? ` transform="${[0, 1, 2].flatMap((c) => p.turn.map((r) => (Math.round(r[c] * 1e9) / 1e9).toString())).concat(p.move.map(num)).join(" ")}"` : "";
  };
  bodies.forEach((_, k) => out.push(`<item objectid="${k + 2}"${at(k)}/>`));
  out.push("</build></model>");
  return out.join("\n");
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
<Default Extension="step" ContentType="application/step"/>
<Default Extension="config" ContentType="text/xml"/>
</Types>`;

/**
 * Each body's filament slot, in the two settings files slicers read beside the model (the 3MF core has no word for
 * it): one names each object's extruder and the run of its triangles, the other each object's extruder.
 */
function slotConfigs(bodies: MeshBody[], counts: number[], p: PrintSettings = {}): { name: string; text: string }[] {
  // The print settings, a set for each object, kept with its extruder where slicers keep an object's own settings.
  const set: [string, string][] = [];
  if (p.layer && p.layer > 0) set.push(["layer_height", String(p.layer)]);
  if (p.walls && p.walls > 0) set.push(["wall_loops", String(Math.round(p.walls))]);
  if (p.infill !== undefined && p.infill >= 0) set.push(["sparse_infill_density", `${Math.min(100, Math.round(p.infill))}%`]);
  if (p.support !== undefined) set.push(["enable_support", p.support ? "1" : "0"]);
  const slots = bodies.some((b) => b.slot);
  if (!slots && !set.length) return [];
  const a = ['<?xml version="1.0" encoding="UTF-8"?>', "<config>"];
  const b = ['<?xml version="1.0" encoding="UTF-8"?>', "<config>"];
  bodies.forEach((m, k) => {
    const id = k + 2;
    const slot = Math.max(1, Math.round(m.slot ?? 1));
    a.push(` <object id="${id}" instances_count="1">`, `  <metadata type="object" key="name" value="${esc(m.name)}"/>`, `  <metadata type="object" key="extruder" value="${slot}"/>`, `  <volume firstid="0" lastid="${Math.max(0, (counts[k] ?? 1) - 1)}">`, `   <metadata type="volume" key="name" value="${esc(m.name)}"/>`, "  </volume>", " </object>");
    b.push(` <object id="${id}">`, `  <metadata key="name" value="${esc(m.name)}"/>`, ...(slots ? [`  <metadata key="extruder" value="${slot}"/>`] : []));
    for (const [key, value] of set) b.push(`  <metadata key="${key}" value="${value}"/>`);
    b.push(`  <part id="${id}" subtype="normal_part"><metadata key="name" value="${esc(m.name)}"/></part>`, " </object>");
  });
  a.push("</config>");
  b.push("</config>");
  return [...(slots ? [{ name: "Metadata/Slic3r_PE_model.config", text: a.join("\n") }] : []), { name: "Metadata/model_settings.config", text: b.join("\n") }];
}

const RELS = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
<Relationship Target="/Attachments/model.step" Id="rel1" Type="http://schemas.supergeometry.app/2025/step"/>
</Relationships>`;

export async function exportThreeMF(bodies: MeshBody[], title: string, step: Blob, o: ThreeMFOptions = {}): Promise<Blob> {
  const enc = new TextEncoder();
  const counts: number[] = [];
  const model = modelXml(bodies, title, counts, o.place);
  return zip([
    { name: "[Content_Types].xml", data: enc.encode(CONTENT_TYPES) },
    { name: "_rels/.rels", data: enc.encode(RELS) },
    { name: "3D/3dmodel.model", data: enc.encode(model) },
    ...slotConfigs(bodies, counts, o.print).map((f) => ({ name: f.name, data: enc.encode(f.text) })),
    { name: "Attachments/model.step", data: new Uint8Array(await step.arrayBuffer()) },
  ]);
}

// ------------------------------------------------------------- tiny zip

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(d: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Deflate when the browser can (much smaller meshes), else store. */
async function deflate(d: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === "undefined") return null;
  try {
    const s = new Blob([d as BlobPart]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(s).arrayBuffer());
  } catch {
    return null;
  }
}

/** A ZIP archive (what 3MF is). */
export async function zip(files: { name: string; data: Uint8Array }[]): Promise<Blob> {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const enc = new TextEncoder();
  for (const f of files) {
    const name = enc.encode(f.name);
    // A name with letters beyond plain ASCII (a body called Halter für Lampe) is marked as UTF-8: unmarked, unzip
    // programs read it in an old DOS code page and the file came out with a garbled name.
    const utf8 = name.some((b) => b >= 0x80) ? 0x0800 : 0;
    const crc = crc32(f.data);
    const packed = await deflate(f.data);
    const method = packed && packed.length < f.data.length ? 8 : 0;
    const body = method ? packed! : f.data;
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, utf8, true);
    local.setUint16(8, method, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, body.length, true);
    local.setUint32(22, f.data.length, true);
    local.setUint16(26, name.length, true);
    parts.push(new Uint8Array(local.buffer), name, body);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true);
    cen.setUint16(4, 20, true);
    cen.setUint16(6, 20, true);
    cen.setUint16(8, utf8, true);
    cen.setUint16(10, method, true);
    cen.setUint32(16, crc, true);
    cen.setUint32(20, body.length, true);
    cen.setUint32(24, f.data.length, true);
    cen.setUint16(28, name.length, true);
    cen.setUint32(42, offset, true);
    central.push(new Uint8Array(cen.buffer), name);
    offset += 30 + name.length + body.length;
  }
  const size = central.reduce((s, c) => s + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)] as BlobPart[], { type: "application/vnd.ms-package.3dmanufacturing-3dmodel+xml" });
}
