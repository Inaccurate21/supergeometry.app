// IFC (IFC4, a building model) written from the bodies: for Revit and other building programs, which link or open it.
//
// Each body is an element of its own (IfcBuildingElementProxy: a "generic model") on one storey, under its name, in
// its colour, with its material and volume; millimetres, Z up. Its shape is a faceted solid: a flat face goes as one
// polygon with its holes (not as triangles, so it comes in as a clean face), a curved one as the facets of its fine
// mesh. An open surface goes as faces that close nothing. An element's id is worked out from the project and the
// body, so a file written again updates the same elements where it is linked.
//
// Plain functions of meshes: the page gathers them (app.ts), these only write.

export interface IfcBody {
  id: string;
  name: string;
  /** Flat x, y, z (mm), three to a corner. */
  positions: ArrayLike<number>;
  indices: ArrayLike<number>;
  /** "#rrggbb" */
  color?: string;
  opacity?: number;
  material?: string;
}

type V = [number, number, number];
/** A face: its outline and its holes, each a ring of points (indices), anticlockwise seen from outside. */
export type Face = number[][];
export interface Solid {
  outer: Face[];
  /** Closed hollows inside it. */
  voids: Face[][];
}

const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V) => Math.hypot(a[0], a[1], a[2]);

/** Points nearer than this (mm) are one. */
const WELD = 1e-3;

/** The mesh with the points that are at one place made one; triangles that come to nothing left out. */
function weld(m: { positions: ArrayLike<number>; indices: ArrayLike<number> }): { points: V[]; tris: [number, number, number][] } {
  const points: V[] = [];
  const cells = new Map<string, number[]>();
  const n = Math.floor(m.positions.length / 3);
  const to = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    const p: V = [m.positions[3 * i], m.positions[3 * i + 1], m.positions[3 * i + 2]];
    if (!p.every(Number.isFinite)) continue;
    const c = p.map((v) => Math.floor(v / WELD));
    // (A point near its cell's edge may have its twin in the next one: those on its side are looked in too.)
    const near = p.map((v, k) => (v / WELD - c[k] < 0.5 ? [c[k], c[k] - 1] : [c[k], c[k] + 1]));
    let hit = -1;
    find: for (const x of near[0])
      for (const y of near[1])
        for (const z of near[2])
          for (const j of cells.get(`${x},${y},${z}`) ?? [])
            if (len(sub(points[j], p)) <= WELD / 2) {
              hit = j;
              break find;
            }
    if (hit < 0) {
      hit = points.push(p) - 1;
      const key = c.join(",");
      const list = cells.get(key);
      if (list) list.push(hit);
      else cells.set(key, [hit]);
    }
    to[i] = hit;
  }
  const tris: [number, number, number][] = [];
  for (let t = 0; t + 2 < m.indices.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => (m.indices[t + k] < n ? to[m.indices[t + k]] : -1));
    if (a >= 0 && b >= 0 && c >= 0 && a !== b && b !== c && c !== a) tris.push([a, b, c]);
  }
  return { points, tris };
}

/** The triangles of one shell as faces: those in one plane that touch made one polygon, the rest as they are. */
function facesOf(points: V[], tris: [number, number, number][]): Face[] {
  const N = points.length;
  const key = (a: number, b: number) => a * N + b;
  const normal = tris.map(([a, b, c]) => cross(sub(points[b], points[a]), sub(points[c], points[a])));
  const area = normal.map(len);
  const beside = new Map<number, number>();
  const twice = new Set<number>();
  tris.forEach((t, i) => {
    for (let k = 0; k < 3; k++) {
      const e = key(t[k], t[(k + 1) % 3]);
      if (beside.has(e)) twice.add(e);
      beside.set(e, i);
    }
  });
  const group = new Int32Array(tris.length).fill(-1);
  const out: Face[] = [];
  // (The biggest first: the way a face looks is told best by its biggest triangle.)
  const order = tris.map((_, i) => i).sort((a, b) => area[b] - area[a]);
  let g = 0;
  for (const seed of order) {
    if (group[seed] >= 0) continue;
    const mine = [seed];
    group[seed] = g;
    const n = area[seed] > 1e-12 ? (normal[seed].map((v) => v / area[seed]) as V) : null;
    const at = points[tris[seed][0]];
    for (let q = 0; n && q < mine.length; q++) {
      const t = tris[mine[q]];
      for (let k = 0; k < 3; k++) {
        const back = key(t[(k + 1) % 3], t[k]);
        const j = beside.get(back);
        if (j === undefined || group[j] >= 0 || twice.has(back)) continue;
        if (area[j] > 1e-9 && dot(normal[j], n) < area[j] * (1 - 1e-8)) continue;
        if (tris[j].some((v) => Math.abs(dot(sub(points[v], at), n)) > WELD)) continue;
        group[j] = g;
        mine.push(j);
      }
    }
    g++;
    const rings = mine.length > 1 ? ringsOf(points, mine.map((i) => tris[i]), n!, key) : null;
    if (rings) out.push(rings);
    else for (const i of mine) out.push([[...tris[i]]]);
  }
  return out;
}

/** The outline and holes of triangles in one plane; null where it is not one outline with holes in it. */
function ringsOf(points: V[], tris: [number, number, number][], n: V, key: (a: number, b: number) => number): number[][] | null {
  const has = new Set<number>();
  for (const t of tris) for (let k = 0; k < 3; k++) has.add(key(t[k], t[(k + 1) % 3]));
  const next = new Map<number, number>();
  for (const t of tris)
    for (let k = 0; k < 3; k++) {
      const [a, b] = [t[k], t[(k + 1) % 3]];
      if (has.has(key(b, a))) continue;
      // (Two outlines meeting at a point: which goes on where is not told - left as triangles.)
      if (next.has(a)) return null;
      next.set(a, b);
    }
  const rings: number[][] = [];
  while (next.size) {
    const first = next.keys().next().value as number;
    const ring: number[] = [];
    for (let a: number | undefined = first; ; ) {
      const b: number | undefined = next.get(a!);
      if (b === undefined) return null;
      ring.push(a!);
      next.delete(a!);
      a = b;
      if (a === first) break;
    }
    if (ring.length < 3) return null;
    rings.push(ring);
  }
  const turned = (r: number[]) => {
    let s: V = [0, 0, 0];
    for (let i = 1; i + 1 < r.length; i++) {
      const c = cross(sub(points[r[i]], points[r[0]]), sub(points[r[i + 1]], points[r[0]]));
      s = [s[0] + c[0], s[1] + c[1], s[2] + c[2]];
    }
    return dot(s, n);
  };
  const outer = rings.filter((r) => turned(r) > 0);
  if (outer.length !== 1) return null;
  return [outer[0], ...rings.filter((r) => r !== outer[0])];
}

/**
 * A body's mesh as solids (each with its hollows) - or, where it is not closed, as the faces of an open surface.
 * `points` are what the faces' numbers mean.
 */
export function solidsOf(m: { positions: ArrayLike<number>; indices: ArrayLike<number> }): { points: V[]; solids: Solid[]; open: Face[][]; volume: number } {
  const { points, tris } = weld(m);
  // The shells: triangles that touch along an edge.
  const N = points.length;
  const edge = (a: number, b: number) => (a < b ? a * N + b : b * N + a);
  const up = tris.map((_, i) => i);
  const root = (i: number): number => {
    while (up[i] !== i) i = up[i] = up[up[i]];
    return i;
  };
  const first = new Map<number, number>();
  const way = new Map<number, number>();
  tris.forEach((t, i) => {
    for (let k = 0; k < 3; k++) {
      const [a, b] = [t[k], t[(k + 1) % 3]];
      const e = edge(a, b);
      const j = first.get(e);
      if (j === undefined) first.set(e, i);
      else up[root(i)] = root(j);
      way.set(e, (way.get(e) ?? 0) + (a < b ? 1 : -1));
    }
  });
  const shells = new Map<number, [number, number, number][]>();
  tris.forEach((t, i) => {
    const r = root(i);
    const s = shells.get(r);
    if (s) s.push(t);
    else shells.set(r, [t]);
  });
  const open: Face[][] = [];
  const closed: { faces: Face[]; volume: number; box: number[] }[] = [];
  let volume = 0;
  for (const s of shells.values()) {
    const faces = facesOf(points, s);
    if (s.some((t) => [0, 1, 2].some((k) => way.get(edge(t[k], t[(k + 1) % 3])) !== 0))) {
      open.push(faces);
      continue;
    }
    let v = 0;
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    const o = points[s[0][0]];
    for (const t of s) {
      const [a, b, c] = t.map((i) => sub(points[i], o)) as [V, V, V];
      v += dot(a, cross(b, c)) / 6;
      for (const i of t) for (let k = 0; k < 3; k++) (box[k] = Math.min(box[k], points[i][k])), (box[k + 3] = Math.max(box[k + 3], points[i][k]));
    }
    volume += v;
    closed.push({ faces, volume: v, box });
  }
  // A shell that looks inwards is a hollow in the smallest solid round it.
  const outer = closed.filter((c) => c.volume > 0).sort((a, b) => a.volume - b.volume);
  const solids: Solid[] = outer.map((c) => ({ outer: c.faces, voids: [] }));
  for (const c of closed) {
    if (c.volume > 0) continue;
    const i = outer.findIndex((o) => o.volume >= -c.volume && [0, 1, 2].every((k) => o.box[k] <= c.box[k] + WELD && o.box[k + 3] >= c.box[k + 3] - WELD));
    if (i >= 0) solids[i].voids.push(c.faces);
    // (Inside out with nothing round it: turned.)
    else solids.push({ outer: c.faces.map((f) => f.map((r) => [...r].reverse())), voids: [] });
  }
  return { points, solids, open, volume: Math.abs(volume) };
}

const LETTERS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$";
/** An IFC id (22 letters, 128 bits) from a text: the same text, the same id. */
export function ifcId(text: string): string {
  const h = [0x9e3779b9, 0x243f6a88, 0xb7e15162, 0x8aed2a6a];
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    for (let k = 0; k < 4; k++) h[k] = Math.imul(h[k] ^ (c + k * 0x101), 0x01000193 + k * 0x5bd1e994) ^ (h[(k + 1) & 3] >>> 15);
  }
  for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) (h[k] = Math.imul(h[k] ^ (h[k] >>> 16) ^ h[(k + 3) & 3], 0x85ebca6b)), (h[k] ^= h[k] >>> 13);
  let bits = h.map((v) => BigInt(v >>> 0)).reduce((a, b) => (a << 32n) | b, 0n);
  let out = "";
  for (let i = 0; i < 22; i++) {
    out = LETTERS[Number(bits & 63n)] + out;
    bits >>= 6n;
  }
  return out;
}

/** A text as the file has it: in quotes, letters outside plain English by their numbers. */
export function ifcText(s: string): string {
  let out = "";
  let wide = "";
  const flush = () => {
    if (wide) out += `\\X2\\${wide}\\X0\\`;
    wide = "";
  };
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0x20 && c < 0x7f) {
      flush();
      out += s[i] === "'" ? "''" : s[i] === "\\" ? "\\\\" : s[i];
    } else wide += c.toString(16).toUpperCase().padStart(4, "0");
  }
  flush();
  return `'${out}'`;
}

/** A number as the file has it: always with its point. */
const real = (v: number, exact = false) => {
  const s = String((exact ? Number(v.toPrecision(9)) : Math.round(v * 1e6) / 1e6) || 0);
  if (/e/i.test(s)) return s.replace(/^(-?\d+)e/i, "$1.e").toUpperCase();
  return s.includes(".") ? s : `${s}.`;
};

/** The IFC file of `bodies`. `project`: its name; `when`: the time it is written. */
export function ifcFile(project: string, bodies: IfcBody[], when = new Date()): string {
  const lines: string[] = [];
  const add = (text: string) => `#${lines.push(text)}`;
  const id = (what: string) => ifcText(ifcId(`${project}/${what}`));
  const list = (v: string[]) => `(${v.join(",")})`;
  const origin = add("IFCCARTESIANPOINT((0.,0.,0.))");
  const z = add("IFCDIRECTION((0.,0.,1.))");
  const x = add("IFCDIRECTION((1.,0.,0.))");
  const frame = add(`IFCAXIS2PLACEMENT3D(${origin},${z},${x})`);
  const mm = add("IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.)");
  const m2 = add("IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)");
  const m3 = add("IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)");
  const rad = add("IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.)");
  const units = add(`IFCUNITASSIGNMENT((${mm},${m2},${m3},${rad}))`);
  const context = add(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-3,${frame},$)`);
  const space = add(`IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,${context},$,.MODEL_VIEW.,$)`);
  const root = add(`IFCPROJECT(${id("project")},$,${ifcText(project)},$,$,$,$,(${context}),${units})`);
  const place = (on: string) => add(`IFCLOCALPLACEMENT(${on},${frame})`);
  const siteAt = place("$");
  const site = add(`IFCSITE(${id("site")},$,'Site',$,$,${siteAt},$,$,.ELEMENT.,$,$,$,$,$)`);
  const buildingAt = place(siteAt);
  const building = add(`IFCBUILDING(${id("building")},$,${ifcText(project)},$,$,${buildingAt},$,$,.ELEMENT.,$,$,$)`);
  const storeyAt = place(buildingAt);
  const storey = add(`IFCBUILDINGSTOREY(${id("storey")},$,'0',$,$,${storeyAt},$,$,.ELEMENT.,0.)`);
  add(`IFCRELAGGREGATES(${id("in project")},$,$,$,${root},(${site}))`);
  add(`IFCRELAGGREGATES(${id("in site")},$,$,$,${site},(${building}))`);
  add(`IFCRELAGGREGATES(${id("in building")},$,$,$,${building},(${storey}))`);

  const styles = new Map<string, string>();
  const style = (hex: string, opacity: number) => {
    const key = `${hex}/${opacity}`;
    let s = styles.get(key);
    if (!s) {
      const rgb = add(`IFCCOLOURRGB($,${[1, 3, 5].map((i) => real(parseInt(hex.slice(i, i + 2), 16) / 255)).join()})`);
      const look = add(`IFCSURFACESTYLERENDERING(${rgb},${real(1 - opacity)},$,$,$,$,$,$,.NOTDEFINED.)`);
      styles.set(key, (s = add(`IFCSURFACESTYLE(${ifcText(hex)},.BOTH.,(${look}))`)));
    }
    return s;
  };
  const made: string[] = [];
  const ofMaterial = new Map<string, string[]>();
  for (const b of bodies) {
    const { points, solids, open, volume } = solidsOf(b);
    if (!solids.length && !open.length) continue;
    const at = new Map<number, string>();
    const point = (i: number) => {
      let p = at.get(i);
      if (!p) at.set(i, (p = add(`IFCCARTESIANPOINT(${list(points[i].map((v) => real(v)))})`)));
      return p;
    };
    const faces = (fs: Face[]) => fs.map((f) => add(`IFCFACE(${list(f.map((r, k) => add(`IFCFACE${k ? "" : "OUTER"}BOUND(${add(`IFCPOLYLOOP(${list(r.map(point))})`)},.T.)`)))})`));
    const shell = (fs: Face[]) => add(`IFCCLOSEDSHELL(${list(faces(fs))})`);
    const items = solids.map((s) => {
      const outer = shell(s.outer);
      return s.voids.length ? add(`IFCFACETEDBREPWITHVOIDS(${outer},${list(s.voids.map(shell))})`) : add(`IFCFACETEDBREP(${outer})`);
    });
    const sheets = open.map((fs) => add(`IFCFACEBASEDSURFACEMODEL((${add(`IFCCONNECTEDFACESET(${list(faces(fs))})`)}))`));
    const hex = /^#[0-9a-f]{6}$/i.test(b.color ?? "") ? b.color!.toLowerCase() : "#9aa3b2";
    const look = style(hex, Math.max(0, Math.min(1, b.opacity ?? 1)));
    for (const i of [...items, ...sheets]) add(`IFCSTYLEDITEM(${i},(${look}),$)`);
    const reps: string[] = [];
    if (items.length) reps.push(add(`IFCSHAPEREPRESENTATION(${space},'Body','Brep',${list(items)})`));
    if (sheets.length) reps.push(add(`IFCSHAPEREPRESENTATION(${space},'Body','SurfaceModel',${list(sheets)})`));
    const shape = add(`IFCPRODUCTDEFINITIONSHAPE($,$,${list(reps)})`);
    const el = add(`IFCBUILDINGELEMENTPROXY(${id(`body ${b.id}`)},$,${ifcText(b.name)},$,$,${place(storeyAt)},${shape},$,$)`);
    made.push(el);
    if (!open.length) {
      const q = add(`IFCQUANTITYVOLUME('NetVolume',$,$,${real(volume * 1e-9, true)},$)`);
      const set = add(`IFCELEMENTQUANTITY(${id(`quantities ${b.id}`)},$,'Qto_BuildingElementProxyQuantities',$,$,(${q}))`);
      add(`IFCRELDEFINESBYPROPERTIES(${id(`has quantities ${b.id}`)},$,$,$,(${el}),${set})`);
    }
    if (b.material) ofMaterial.set(b.material, [...(ofMaterial.get(b.material) ?? []), el]);
  }
  if (made.length) add(`IFCRELCONTAINEDINSPATIALSTRUCTURE(${id("on storey")},$,$,$,${list(made)},${storey})`);
  for (const [name, els] of ofMaterial) add(`IFCRELASSOCIATESMATERIAL(${id(`material ${name}`)},$,$,$,${list(els)},${add(`IFCMATERIAL(${ifcText(name)},$,$)`)})`);
  const time = when.toISOString().slice(0, 19);
  return [
    "ISO-10303-21;",
    "HEADER;",
    "FILE_DESCRIPTION(('ViewDefinition [DesignTransferView_V1.0]'),'2;1');",
    `FILE_NAME(${ifcText(`${project}.ifc`)},'${time}',(''),(''),'superGeometry','superGeometry','');`,
    "FILE_SCHEMA(('IFC4'));",
    "ENDSEC;",
    "DATA;",
    ...lines.map((l, i) => `#${i + 1}=${l};`),
    "ENDSEC;",
    "END-ISO-10303-21;",
    "",
  ].join("\n");
}
