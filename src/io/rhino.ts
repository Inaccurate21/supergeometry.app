// .3dm files (the open openNURBS format), read with rhino3dm (MIT): the meshes of what is in it - meshes, solids and
// surfaces by the render meshes the file keeps with them, extrusions, SubD by their cage - grouped by layer, in the
// layer's (or the object's own) colour, blocks put in each place they are inserted (blocks in blocks too), in
// millimetres whatever the file's units. A solid saved without its render meshes cannot be shown (rhino3dm has no
// mesher): counted and said. Plain functions over a loaded rhino3dm; tests/files14.test.ts runs them.

type Rhino = Awaited<ReturnType<typeof import("rhino3dm").default>>;
type Tri = number[][];

export interface RhinoLayer {
  name: string;
  /** Its colour (none for black, the usual layer colour that only means "lines in black"). */
  color?: string;
  triangles: Tri[];
  objects: number;
}
export interface RhinoRead {
  layers: RhinoLayer[];
  blocks: number;
  /** Solids and surfaces with no render mesh in the file. */
  noMesh: number;
  /** Curves, points, text and such: nothing to make a body of. */
  skipped: number;
  unitsToMm: number;
}

const UNIT_MM: Record<string, number> = { None: 1, Millimeters: 1, Centimeters: 10, Meters: 1000, Kilometers: 1e6, Microns: 1e-3, Inches: 25.4, Feet: 304.8, Yards: 914.4, Miles: 1609344, Mils: 0.0254, Microinches: 2.54e-5, Decimeters: 100, Nanometers: 1e-6 };
const hex = (c: { r: number; g: number; b: number }) => `#${[c.r, c.g, c.b].map((v) => Math.max(0, Math.min(255, v | 0)).toString(16).padStart(2, "0")).join("")}`;

/** Loads rhino3dm (its WASM where `wasm` says, in a page; beside the module in node). */
export async function loadRhino(wasm?: string): Promise<Rhino> {
  const make = (await import("rhino3dm")).default as unknown as (o?: object) => Promise<Rhino>;
  return make(wasm ? { locateFile: () => wasm } : undefined);
}

export function readRhino(rhino: Rhino, bytes: Uint8Array): RhinoRead {
  const doc = rhino.File3dm.fromByteArray(bytes);
  if (!doc) throw new Error("this is not a .3dm file rhino3dm can read");
  const unitName = Object.entries(rhino.UnitSystem).find(([, v]) => v === doc.settings.modelUnitSystem)?.[0] ?? "Millimeters";
  const mm = UNIT_MM[unitName] ?? 1;
  const layersTable = doc.layers;
  const layers = new Map<number, RhinoLayer>();
  const layerFor = (i: number, own?: string) => {
    const key = own ? i * 1e6 + parseInt(own.slice(1), 16) : i;
    let l = layers.get(key);
    if (!l) {
      const t = i >= 0 && i < layersTable.count ? layersTable.get(i) : null;
      const c = own ?? (t ? hex(t.color) : undefined);
      l = { name: t?.name || `Layer ${i + 1}`, color: c === "#000000" ? undefined : c, triangles: [], objects: 0 };
      layers.set(key, l);
    }
    return l;
  };
  let noMesh = 0;
  let skipped = 0;
  let blocks = 0;
  const T = rhino.ObjectType;
  const meshTris = (m: InstanceType<Rhino["Mesh"]> | null, xf: number[] | null, out: Tri[]) => {
    if (!m) return false;
    const v = m.vertices;
    const f = m.faces;
    const p = (i: number) => {
      const r = v.get(i) as unknown as { X: number; Y: number; Z: number } | number[];
      const q = Array.isArray(r) ? r : [r.X, r.Y, r.Z];
      const w = xf ? [xf[0] * q[0] + xf[1] * q[1] + xf[2] * q[2] + xf[3], xf[4] * q[0] + xf[5] * q[1] + xf[6] * q[2] + xf[7], xf[8] * q[0] + xf[9] * q[1] + xf[10] * q[2] + xf[11]] : q;
      return [w[0] * mm, w[1] * mm, w[2] * mm];
    };
    for (let i = 0; i < f.count; i++) {
      const r = f.get(i) as unknown as { A: number; B: number; C: number; D: number } | number[];
      const [a, b, c, d] = Array.isArray(r) ? r : [r.A, r.B, r.C, r.D];
      out.push([p(a), p(b), p(c)]);
      if (d !== c) out.push([p(a), p(c), p(d)]);
    }
    return f.count > 0;
  };
  /** One piece of geometry as triangles (true if it had any). */
  const geometry = (g: any, xf: number[] | null, out: Tri[], depth: number): boolean => {
    const type = g.objectType;
    if (type === T.Mesh) return meshTris(g, xf, out);
    if (type === T.Brep) {
      const faces = g.faces;
      let any = false;
      for (let i = 0; i < faces.count; i++) any = meshTris(faces.get(i).getMesh(rhino.MeshType.Any), xf, out) || any;
      if (!any) noMesh++;
      return any;
    }
    if (type === T.Extrusion || type === T.Surface) {
      const m = g.getMesh?.(rhino.MeshType.Any);
      if (!meshTris(m ?? null, xf, out)) return (noMesh++, false);
      return true;
    }
    if (type === T.SubD) return meshTris(rhino.Mesh.createFromSubDControlNet(g), xf, out);
    if (type === T.InstanceReference) {
      if (depth > 8) return false;
      const idef = doc.instanceDefinitions.findId(g.parentIdefId);
      if (!idef) return false;
      blocks++;
      const own = (rhino.Transform.toFloatArray(g.xform, true) as number[]).slice(0, 12);
      const total = xf ? multiply(xf, own) : own;
      let any = false;
      for (const id of idef.getObjectIds()) {
        const o = doc.objects.findId(id);
        if (o) any = geometry(o.geometry, total, out, depth + 1) || any;
      }
      return any;
    }
    skipped++;
    return false;
  };
  const it = doc.objects.iterator();
  for (let next = it.next(); !next.done; next = it.next()) {
    const o = next.value!;
    const a = o.attributes;
    if (a.isInstanceDefinitionObject) continue;
    const g = o.geometry;
    // (Its own colour when it has one, else its layer's.)
    const own = a.colorSource === rhino.ObjectColorSource.ColorFromObject ? hex(a.objectColor) : undefined;
    const l = layerFor(a.layerIndex, own);
    if (geometry(g, null, l.triangles, 0)) l.objects++;
  }
  return { layers: [...layers.values()].filter((l) => l.triangles.length), blocks, noMesh, skipped, unitsToMm: mm };
}

/** Two 3×4 transforms (rows) one after the other: `a` applied after `b`. */
function multiply(a: number[], b: number[]): number[] {
  const r: number[] = [];
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 4; j++) r.push(a[i * 4] * b[j] + a[i * 4 + 1] * b[4 + j] + a[i * 4 + 2] * b[8 + j] + (j === 3 ? a[i * 4 + 3] : 0));
  return r;
}
