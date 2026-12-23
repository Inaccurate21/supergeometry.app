// FBX out (binary, version 7.4): each body a mesh model with its own material in its colour, in millimetres, Z up,
// with its normals (smooth across a face, sharp at its edges) and under the component it belongs to (an empty model
// per component, nested as they are in the Browser) -
// for animation and game tools and renderers. Written from the published layout of the binary form (node records
// with typed properties); arrays are stored plain (no compression).

export interface FbxMesh {
  name: string;
  positions: ArrayLike<number>;
  indices: ArrayLike<number>;
  color?: string;
  /** The component (a `FbxGroup` id) the body sits in; missing: at the top of the scene. */
  group?: string;
}

/** A component: an empty model the bodies (and components) in it hang under. */
export interface FbxGroup {
  id: string;
  name: string;
  /** The component it sits in; missing: at the top. */
  parent?: string;
}

/**
 * A normal per corner of each triangle: the corner's own vertex normal (the triangles round it, weighted by angle)
 * where that is within `crease` of the triangle's own, else the triangle's - smooth across a curved face, sharp at
 * an edge between faces even where the mesh shares the vertex.
 */
export function cornerNormals(positions: ArrayLike<number>, indices: ArrayLike<number>, crease = 40): number[] {
  const nv = positions.length / 3;
  const vn = new Float64Array(nv * 3);
  const fn: number[] = [];
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const [a, b, c] = [indices[t], indices[t + 1], indices[t + 2]];
    const u = [positions[3 * b] - positions[3 * a], positions[3 * b + 1] - positions[3 * a + 1], positions[3 * b + 2] - positions[3 * a + 2]];
    const w = [positions[3 * c] - positions[3 * a], positions[3 * c + 1] - positions[3 * a + 1], positions[3 * c + 2] - positions[3 * a + 2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    const f = [n[0] / l, n[1] / l, n[2] / l];
    fn.push(...f);
    // Each corner's share by its angle there (not the triangle's area: a face cut into uneven triangles would lean
    // the normal toward its bigger ones).
    const corner = (o: number, p: number, q: number) => {
      const e1 = [0, 1, 2].map((k) => positions[3 * p + k] - positions[3 * o + k]);
      const e2 = [0, 1, 2].map((k) => positions[3 * q + k] - positions[3 * o + k]);
      const c = (e1[0] * e2[0] + e1[1] * e2[1] + e1[2] * e2[2]) / ((Math.hypot(e1[0], e1[1], e1[2]) * Math.hypot(e2[0], e2[1], e2[2])) || 1);
      return Math.acos(Math.max(-1, Math.min(1, c)));
    };
    const ang = [corner(a, b, c), corner(b, c, a), corner(c, a, b)];
    [a, b, c].forEach((v, j) => {
      for (let k = 0; k < 3; k++) vn[3 * v + k] += f[k] * ang[j];
    });
  }
  const cos = Math.cos((crease * Math.PI) / 180);
  const out: number[] = [];
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const f = [fn[t], fn[t + 1], fn[t + 2]];
    for (let k = 0; k < 3; k++) {
      const v = indices[t + k];
      const n = [vn[3 * v], vn[3 * v + 1], vn[3 * v + 2]];
      const l = Math.hypot(n[0], n[1], n[2]) || 1;
      const s = [n[0] / l, n[1] / l, n[2] / l];
      out.push(...(s[0] * f[0] + s[1] * f[1] + s[2] * f[2] >= cos ? s : f));
    }
  }
  return out;
}

type Prop = { t: "I"; v: number } | { t: "L"; v: bigint } | { t: "D"; v: number } | { t: "S"; v: string } | { t: "C"; v: boolean } | { t: "d"; v: ArrayLike<number> } | { t: "i"; v: ArrayLike<number> };
export interface FbxNode {
  name: string;
  props: Prop[];
  kids: FbxNode[];
}

const I = (v: number): Prop => ({ t: "I", v });
const L = (v: number | bigint): Prop => ({ t: "L", v: BigInt(v) });
const D = (v: number): Prop => ({ t: "D", v });
const S = (v: string): Prop => ({ t: "S", v });
const node = (name: string, props: Prop[] = [], kids: FbxNode[] = []): FbxNode => ({ name, props, kids });
/** A Properties70 entry. */
const P = (name: string, type: string, sub: string, flags: string, ...vals: Prop[]): FbxNode => node("P", [S(name), S(type), S(sub), S(flags), ...vals]);

const enc = new TextEncoder();
const strBytes = (s: string) => enc.encode(s);

function propSize(p: Prop): number {
  switch (p.t) {
    case "I":
      return 5;
    case "L":
    case "D":
      return 9;
    case "C":
      return 2;
    case "S":
      return 5 + strBytes(p.v).length;
    case "d":
      return 13 + p.v.length * 8;
    case "i":
      return 13 + p.v.length * 4;
  }
}
function nodeSize(n: FbxNode): number {
  const props = n.props.reduce((s, p) => s + propSize(p), 0);
  const kids = n.kids.reduce((s, k) => s + nodeSize(k), 0);
  // (A node with children ends with a blank record of 13 bytes.)
  return 13 + strBytes(n.name).length + props + kids + (n.kids.length ? 13 : 0);
}

class Out {
  buf: Uint8Array;
  dv: DataView;
  at = 0;
  constructor(size: number) {
    this.buf = new Uint8Array(size);
    this.dv = new DataView(this.buf.buffer);
  }
  u8(v: number) {
    this.dv.setUint8(this.at++, v);
  }
  u32(v: number) {
    this.dv.setUint32(this.at, v, true);
    this.at += 4;
  }
  bytes(b: Uint8Array) {
    this.buf.set(b, this.at);
    this.at += b.length;
  }
  prop(p: Prop) {
    this.u8(p.t.charCodeAt(0));
    switch (p.t) {
      case "I":
        this.dv.setInt32(this.at, p.v, true);
        this.at += 4;
        break;
      case "L":
        this.dv.setBigInt64(this.at, p.v, true);
        this.at += 8;
        break;
      case "D":
        this.dv.setFloat64(this.at, p.v, true);
        this.at += 8;
        break;
      case "C":
        this.u8(p.v ? 1 : 0);
        break;
      case "S": {
        const b = strBytes(p.v);
        this.u32(b.length);
        this.bytes(b);
        break;
      }
      case "d":
      case "i": {
        const w = p.t === "d" ? 8 : 4;
        this.u32(p.v.length);
        this.u32(0);
        this.u32(p.v.length * w);
        for (let k = 0; k < p.v.length; k++) {
          if (p.t === "d") this.dv.setFloat64(this.at, p.v[k], true);
          else this.dv.setInt32(this.at, p.v[k], true);
          this.at += w;
        }
      }
    }
  }
  node(n: FbxNode) {
    const start = this.at;
    const end = start + nodeSize(n);
    const name = strBytes(n.name);
    this.u32(end);
    this.u32(n.props.length);
    this.u32(n.props.reduce((s, p) => s + propSize(p), 0));
    this.u8(name.length);
    this.bytes(name);
    for (const p of n.props) this.prop(p);
    for (const k of n.kids) this.node(k);
    if (n.kids.length) this.at += 13;
  }
}

const HEAD = "Kaydara FBX Binary  \0";
const FOOT_ID = [0xfa, 0xbc, 0xab, 0x09, 0xd0, 0xc8, 0xd4, 0x66, 0xb1, 0x76, 0xfb, 0x83, 0x1c, 0xf7, 0x26, 0x7e];
const FOOT_MAGIC = [0xf8, 0x5a, 0x8c, 0x6a, 0xde, 0xf5, 0xd9, 0x7e, 0xec, 0xe9, 0x0c, 0xe3, 0x75, 0x8f, 0x29, 0x0b];

/** The file's nodes for these meshes (the scene as FBX holds it). */
export function fbxNodes(meshes: FbxMesh[], groups: FbxGroup[] = []): FbxNode[] {
  const objects: FbxNode[] = [];
  const links: FbxNode[] = [];
  let id = 1000;
  // The components first (an empty "Null" model each), each hung under its parent - or the scene.
  const gid = new Map(groups.map((g) => [g.id, id++]));
  for (const g of groups) {
    objects.push(
      node("Model", [L(gid.get(g.id)!), S(`${g.name}\x00\x01Model`), S("Null")], [
        node("Version", [I(232)]),
        node("Properties70", [], []),
        node("Shading", [{ t: "C", v: true }]),
        node("Culling", [S("CullingOff")]),
      ]),
    );
    links.push(node("C", [S("OO"), L(gid.get(g.id)!), L(gid.get(g.parent ?? "") ?? 0)]));
  }
  for (const m of meshes) {
    const g = id++;
    const mdl = id++;
    const mat = id++;
    const poly: number[] = [];
    for (let k = 0; k < m.indices.length; k += 3) poly.push(m.indices[k], m.indices[k + 1], -m.indices[k + 2] - 1);
    const c = m.color && /^#[0-9a-f]{6}$/i.test(m.color) ? [1, 3, 5].map((k) => parseInt(m.color!.slice(k, k + 2), 16) / 255) : [0.7, 0.7, 0.7];
    objects.push(
      node("Geometry", [L(g), S(`${m.name}\x00\x01Geometry`), S("Mesh")], [
        node("GeometryVersion", [I(124)]),
        node("Vertices", [{ t: "d", v: Array.from(m.positions) }]),
        node("PolygonVertexIndex", [{ t: "i", v: poly }]),
        node("LayerElementNormal", [I(0)], [node("Version", [I(101)]), node("Name", [S("")]), node("MappingInformationType", [S("ByPolygonVertex")]), node("ReferenceInformationType", [S("Direct")]), node("Normals", [{ t: "d", v: cornerNormals(m.positions, m.indices) }])]),
        // (The whole mesh wears its model's one material.)
        node("LayerElementMaterial", [I(0)], [node("Version", [I(101)]), node("Name", [S("")]), node("MappingInformationType", [S("AllSame")]), node("ReferenceInformationType", [S("IndexToDirect")]), node("Materials", [{ t: "i", v: [0] }])]),
        node("Layer", [I(0)], [node("Version", [I(100)]), node("LayerElement", [], [node("Type", [S("LayerElementNormal")]), node("TypedIndex", [I(0)])]), node("LayerElement", [], [node("Type", [S("LayerElementMaterial")]), node("TypedIndex", [I(0)])])]),
      ]),
      node("Model", [L(mdl), S(`${m.name}\x00\x01Model`), S("Mesh")], [
        node("Version", [I(232)]),
        node("Properties70", [], [P("DefaultAttributeIndex", "int", "Integer", "", I(0))]),
        node("Shading", [{ t: "C", v: true }]),
        node("Culling", [S("CullingOff")]),
      ]),
      node("Material", [L(mat), S(`${m.name}\x00\x01Material`), S("")], [
        node("Version", [I(102)]),
        node("ShadingModel", [S("phong")]),
        node("MultiLayer", [I(0)]),
        node("Properties70", [], [P("DiffuseColor", "Color", "", "A", D(c[0]), D(c[1]), D(c[2])), P("Diffuse", "Vector3D", "Vector", "", D(c[0]), D(c[1]), D(c[2]))]),
      ]),
    );
    links.push(node("C", [S("OO"), L(mdl), L(gid.get(m.group ?? "") ?? 0)]), node("C", [S("OO"), L(g), L(mdl)]), node("C", [S("OO"), L(mat), L(mdl)]));
  }
  const n = meshes.length;
  return [
    node("FBXHeaderExtension", [], [node("FBXHeaderVersion", [I(1003)]), node("FBXVersion", [I(7400)]), node("Creator", [S("superGeometry")])]),
    node("GlobalSettings", [], [
      node("Version", [I(1000)]),
      node("Properties70", [], [
        P("UpAxis", "int", "Integer", "", I(2)),
        P("UpAxisSign", "int", "Integer", "", I(1)),
        P("FrontAxis", "int", "Integer", "", I(1)),
        P("FrontAxisSign", "int", "Integer", "", I(-1)),
        P("CoordAxis", "int", "Integer", "", I(0)),
        P("CoordAxisSign", "int", "Integer", "", I(1)),
        P("UnitScaleFactor", "double", "Number", "", D(0.1)),
        P("OriginalUnitScaleFactor", "double", "Number", "", D(0.1)),
      ]),
    ]),
    node("Documents", [], [node("Count", [I(1)]), node("Document", [L(1), S(""), S("Scene")], [node("RootNode", [L(0)])])]),
    node("Definitions", [], [
      node("Version", [I(100)]),
      node("Count", [I(1 + 3 * n + groups.length)]),
      node("ObjectType", [S("GlobalSettings")], [node("Count", [I(1)])]),
      node("ObjectType", [S("Geometry")], [node("Count", [I(n)])]),
      node("ObjectType", [S("Model")], [node("Count", [I(n + groups.length)])]),
      node("ObjectType", [S("Material")], [node("Count", [I(n)])]),
    ]),
    node("Objects", [], objects),
    node("Connections", [], links),
  ];
}

/** The meshes as a binary FBX 7.4 file. */
export function fbx(meshes: FbxMesh[], groups: FbxGroup[] = []): Uint8Array {
  const nodes = fbxNodes(meshes, groups);
  const body = nodes.reduce((s, n) => s + nodeSize(n), 0);
  const headLen = 27;
  const afterNodes = headLen + body + 13;
  const pad = (16 - ((afterNodes + 16) % 16)) % 16 || 16;
  const total = afterNodes + 16 + pad + 4 + 120 + 16;
  const o = new Out(total);
  o.bytes(strBytes(HEAD));
  o.u8(0x1a);
  o.u8(0);
  o.u32(7400);
  for (const n of nodes) o.node(n);
  o.at += 13;
  o.bytes(Uint8Array.from(FOOT_ID));
  o.at += pad;
  o.u32(7400);
  o.at += 120;
  o.bytes(Uint8Array.from(FOOT_MAGIC));
  return o.buf;
}

/** A binary FBX read back into its nodes (to check what was written). */
export function readFbx(b: Uint8Array): FbxNode[] {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const dec = new TextDecoder();
  if (dec.decode(b.subarray(0, 20)) !== HEAD.slice(0, 20)) throw new Error("not a binary FBX");
  let at = 27;
  const readNode = (): FbxNode | null => {
    const end = dv.getUint32(at, true);
    const count = dv.getUint32(at + 4, true);
    const nameLen = dv.getUint8(at + 12);
    if (end === 0) return ((at += 13), null);
    const name = dec.decode(b.subarray(at + 13, at + 13 + nameLen));
    at += 13 + nameLen;
    const props: Prop[] = [];
    for (let k = 0; k < count; k++) {
      const t = String.fromCharCode(b[at++]);
      if (t === "I") props.push(I(dv.getInt32(at, true))), (at += 4);
      else if (t === "L") props.push({ t: "L", v: dv.getBigInt64(at, true) }), (at += 8);
      else if (t === "D") props.push(D(dv.getFloat64(at, true))), (at += 8);
      else if (t === "C") props.push({ t: "C", v: !!b[at++] });
      else if (t === "S") {
        const n = dv.getUint32(at, true);
        props.push(S(dec.decode(b.subarray(at + 4, at + 4 + n))));
        at += 4 + n;
      } else if (t === "d" || t === "i") {
        const n = dv.getUint32(at, true);
        at += 12;
        const v: number[] = [];
        for (let q = 0; q < n; q++) v.push(t === "d" ? dv.getFloat64(at + q * 8, true) : dv.getInt32(at + q * 4, true));
        at += n * (t === "d" ? 8 : 4);
        props.push(t === "d" ? { t: "d", v } : { t: "i", v });
      } else throw new Error(`unknown property ${t}`);
    }
    const kids: FbxNode[] = [];
    while (at < end) {
      const k = readNode();
      if (!k) break;
      kids.push(k);
    }
    at = end;
    return { name, props, kids };
  };
  const out: FbxNode[] = [];
  for (;;) {
    const n = readNode();
    if (!n) break;
    out.push(n);
  }
  return out;
}
