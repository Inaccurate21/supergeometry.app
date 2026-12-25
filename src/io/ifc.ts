// IFC (a building model): its elements' geometry as triangles. The reading is done by the web-ifc library (its own
// WebAssembly, over a megabyte), which is fetched only when an IFC file is picked - this module is itself loaded on
// demand (io/insert.ts), and the library when it is first called.
//
// Each element is a mesh of its own (one mesh of them all came in as no solid where two only touched), in millimetres
// with Z up, under its level and its name, in its colour. Of a big building the elements of one kind on a level are
// one mesh together. Openings (doors' and windows' holes) are cut by the library. Spaces (the rooms' volumes,
// IfcSpace) and opening elements are left out: they are not things, and would fill every room.

/** Thrown past the limit so the reading stops at once (a big building has millions of triangles). */
class TooMany extends Error {}

/** More elements than this: those of one kind on one level come in together. */
const MANY = 3000;

export interface IfcElement {
  /** "level / name" (or the name alone). */
  name: string;
  colour?: string;
  /** Nine numbers a triangle, mm. */
  triangles: Float32Array;
}

/** The kind of an element in few words, from its type's name ("IFCWALLSTANDARDCASE": "Wall"). */
export function kindOf(type: string): string {
  const t = type.replace(/^IFC/i, "").replace(/(STANDARDCASE|ELEMENTEDCASE)$/i, "").toLowerCase();
  const known: Record<string, string> = { buildingelementproxy: "Element", curtainwall: "Curtain wall", stairflight: "Stair flight", rampflight: "Ramp flight", furnishingelement: "Furniture", flowterminal: "Terminal", flowsegment: "Pipe", flowfitting: "Fitting", elementassembly: "Assembly" };
  return known[t] ?? (t ? t[0].toUpperCase() + t.slice(1) : "Element");
}

export async function ifcElements(bytes: Uint8Array, most: number): Promise<{ elements: IfcElement[]; levels: number; triangles: number }> {
  const head = new TextDecoder().decode(bytes.subarray(0, 200));
  if (!/ISO-10303-21/.test(head)) throw new Error("it isn't an IFC file (an .ifczip has to be unpacked first)");
  const WebIFC = await import("web-ifc");
  const wasm = (await import("web-ifc/web-ifc.wasm?url")).default;
  const api = new WebIFC.IfcAPI();
  // (The library asks for its WebAssembly by name, beside a folder: it is given the one the app was built with.)
  await api.Init((path: string) => (path.endsWith(".wasm") ? wasm : path));
  let model = -1;
  const found: { id: number; type: number; colour?: string; at: number[] }[] = [];
  const level = new Map<number, string>();
  const names = new Map<number, string>();
  const kinds = new Map<number, string>();
  let count = 0;
  try {
    model = api.OpenModel(bytes, { COORDINATE_TO_ORIGIN: false });
    if (model < 0) throw new Error("it couldn't be read as an IFC model");
    const skip = new Set<number>([WebIFC.IFCSPACE, WebIFC.IFCOPENINGELEMENT]);
    api.StreamAllMeshes(model, (mesh) => {
      let type = 0;
      try {
        type = api.GetLineType(model, mesh.expressID);
      } catch {
        // (An element whose type can't be told: kept.)
      }
      if (skip.has(type)) return;
      const placed = mesh.geometries;
      const mine: number[] = [];
      const by = new Map<string, number>();
      for (let i = 0; i < placed.size(); i++) {
        const g = placed.get(i);
        const geom = api.GetGeometry(model, g.geometryExpressID);
        // Six numbers a corner: where it is, and which way the face looks there.
        const verts = api.GetVertexArray(geom.GetVertexData(), geom.GetVertexDataSize());
        const index = api.GetIndexArray(geom.GetIndexData(), geom.GetIndexDataSize());
        const m = g.flatTransformation;
        // The library hands out metres with Y up: millimetres, Z up.
        const at = (k: number): number[] => {
          const [x, y, z] = [verts[k * 6], verts[k * 6 + 1], verts[k * 6 + 2]];
          const X = m[0] * x + m[4] * y + m[8] * z + m[12];
          const Y = m[1] * x + m[5] * y + m[9] * z + m[13];
          const Z = m[2] * x + m[6] * y + m[10] * z + m[14];
          return [X * 1000, -Z * 1000, Y * 1000];
        };
        for (let t = 0; t + 2 < index.length; t += 3) for (let k = 0; k < 3; k++) mine.push(...at(index[t + k]));
        const n = index.length / 3;
        // (Its colour: the one most of it has.)
        const hex = `#${[g.color.x, g.color.y, g.color.z].map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, "0")).join("")}`;
        by.set(hex, (by.get(hex) ?? 0) + n);
        geom.delete();
        count += n;
        if (count > most) throw new TooMany();
      }
      if (mine.length) found.push({ id: mesh.expressID, type, colour: [...by].sort((a, b) => b[1] - a[1])[0]?.[0], at: mine });
    });
    const line = (id: number) => {
      try {
        return api.GetLine(model, id) as { Name?: { value?: string } | null; RelatedElements?: { value: number }[]; RelatingStructure?: { value: number }; RelatedObjects?: { value: number }[]; RelatingObject?: { value: number } };
      } catch {
        return {};
      }
    };
    const all = (type: number) => {
      const v = api.GetLineIDsWithType(model, type);
      return Array.from({ length: v.size() }, (_, i) => v.get(i));
    };
    for (const r of all(WebIFC.IFCRELCONTAINEDINSPATIALSTRUCTURE)) {
      const rel = line(r);
      const on = rel.RelatingStructure && line(rel.RelatingStructure.value).Name?.value;
      if (on) for (const e of rel.RelatedElements ?? []) level.set(e.value, on);
    }
    // (A part of an assembly - a curtain wall's panel, a stair's flight: on its whole's level.)
    const whole = new Map<number, number>();
    for (const r of all(WebIFC.IFCRELAGGREGATES)) {
      const rel = line(r);
      if (rel.RelatingObject) for (const e of rel.RelatedObjects ?? []) whole.set(e.value, rel.RelatingObject.value);
    }
    for (const f of found) {
      for (let id: number | undefined = f.id, k = 0; id !== undefined && k < 8 && !level.has(f.id); id = whole.get(id), k++) if (level.has(id)) level.set(f.id, level.get(id)!);
      kinds.set(f.id, kindOf(api.GetNameFromTypeCode(f.type) ?? ""));
      if (found.length <= MANY) names.set(f.id, line(f.id).Name?.value?.trim() || kinds.get(f.id)!);
    }
  } catch (err) {
    // (Past the limit: what there is says so by its count - the caller refuses it with the number it knows.)
    if (!(err instanceof TooMany)) throw err instanceof Error && /isn't|couldn't/.test(err.message) ? err : new Error("it couldn't be read as an IFC model");
  } finally {
    if (model >= 0) api.CloseModel(model);
  }
  if (!count) throw new Error("it has no shapes in it that can be shown");
  const on = (id: number, name: string) => (level.get(id) ? `${level.get(id)} / ${name}` : name);
  const together = new Map<string, { name: string; colour?: string; parts: number[][] }>();
  for (const f of found) {
    const big = found.length > MANY;
    const name = on(f.id, (big ? kinds : names).get(f.id) ?? "Element");
    const key = big ? `${name}/${f.colour}` : String(f.id);
    const t = together.get(key);
    if (t) t.parts.push(f.at);
    else together.set(key, { name, colour: f.colour, parts: [f.at] });
  }
  const elements = [...together.values()].map((t) => {
    const triangles = new Float32Array(t.parts.reduce((n, p) => n + p.length, 0));
    let o = 0;
    for (const p of t.parts) (triangles.set(p, o), (o += p.length));
    return { name: t.name, colour: t.colour, triangles };
  });
  return { elements, levels: new Set(level.values()).size, triangles: count };
}
