// VRML 2.0 (.wrl) meshes, as KiCad's part models are: each Shape's IndexedFaceSet (its Coordinate points and the
// faces through them, -1 between faces) as triangles, its Material's diffuse colour kept, and the Transform nodes
// round them put on (translation, rotation, scale; nested). DEF/USE of a node already read is followed. What is not a
// face set (lines, points, text, primitives) is left out. Plain functions (tests/rest23.test.ts runs them).

export interface VrmlShape {
  /** Three corners a triangle, three numbers a corner, as the file has them (its units). */
  triangles: number[];
  color?: [number, number, number];
}

type Tok = string;

function tokens(src: string): Tok[] {
  const out: Tok[] = [];
  const re = /#[^\n]*|"(?:[^"\\]|\\.)*"|[{}[\],]|[^\s{}[\],#"]+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const t = m[0];
    if (t[0] === "#" || t === ",") continue;
    out.push(t);
  }
  return out;
}

interface Node {
  type: string;
  fields: Record<string, unknown>;
}

/** The scene's nodes (a tree: a field's value is a node, a list of nodes, numbers, or a word). */
function parse(src: string): Node[] {
  const t = tokens(src);
  let i = 0;
  const defs = new Map<string, Node>();
  const value = (): unknown => {
    const k = t[i];
    if (k === "[") {
      i++;
      const list: unknown[] = [];
      while (i < t.length && t[i] !== "]") {
        if (/^[-+.\d]/.test(t[i])) list.push(Number(t[i++]));
        else list.push(node());
      }
      i++;
      return list;
    }
    if (k === "DEF" || k === "USE" || /^[A-Z]/.test(k)) {
      // A node - unless it is a word such as TRUE.
      if (k === "TRUE" || k === "FALSE") return (i++, k === "TRUE");
      return node();
    }
    // Numbers (as many as follow), or a word.
    const nums: number[] = [];
    while (i < t.length && /^[-+.\d]/.test(t[i])) nums.push(Number(t[i++]));
    if (nums.length) return nums.length === 1 ? nums[0] : nums;
    return t[i++];
  };
  const node = (): Node => {
    let name: string | null = null;
    if (t[i] === "USE") {
      i += 2;
      return defs.get(t[i - 1]) ?? { type: "", fields: {} };
    }
    if (t[i] === "DEF") (name = t[i + 1]), (i += 2);
    const type = t[i++];
    const n: Node = { type, fields: {} };
    if (t[i] !== "{") return n;
    i++;
    while (i < t.length && t[i] !== "}") {
      const f = t[i++];
      // (ROUTE, PROTO and the like: their words skipped.)
      if (f === "ROUTE") {
        i += 3;
        continue;
      }
      n.fields[f] = value();
    }
    i++;
    if (name) defs.set(name, n);
    return n;
  };
  const out: Node[] = [];
  while (i < t.length) {
    if (/^[A-Z]|^DEF$|^USE$/.test(t[i])) out.push(node());
    else i++;
  }
  return out;
}

type M = number[]; // 3×4, rows: [r00 r01 r02 tx, ...]
const IDENT: M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const mulM = (a: M, b: M): M => {
  const o: M = new Array(12).fill(0);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0);
  }
  return o;
};
const nums = (v: unknown): number[] => (Array.isArray(v) ? (v.filter((x) => typeof x === "number") as number[]) : typeof v === "number" ? [v] : []);

function transformOf(n: Node): M {
  const t = nums(n.fields.translation);
  const r = nums(n.fields.rotation);
  const s = nums(n.fields.scale);
  let m: M = [...IDENT];
  if (s.length >= 3) m = mulM(m, [s[0], 0, 0, 0, 0, s[1], 0, 0, 0, 0, s[2], 0]);
  if (r.length >= 4 && r[3]) {
    const l = Math.hypot(r[0], r[1], r[2]) || 1;
    const [x, y, z] = [r[0] / l, r[1] / l, r[2] / l];
    const c = Math.cos(r[3]), sn = Math.sin(r[3]), k = 1 - c;
    m = mulM([x * x * k + c, x * y * k - z * sn, x * z * k + y * sn, 0, y * x * k + z * sn, y * y * k + c, y * z * k - x * sn, 0, z * x * k - y * sn, z * y * k + x * sn, z * z * k + c, 0], m);
  }
  if (t.length >= 3) m = mulM([1, 0, 0, t[0], 0, 1, 0, t[1], 0, 0, 1, t[2]], m);
  return m;
}

/** The face sets of a VRML 2.0 file as triangles (in the file's units), one list per shape. */
export function readVrml(src: string): VrmlShape[] {
  if (!/^#VRML V2\.0/.test(src.trimStart())) throw new Error("not a VRML 2.0 file");
  const out: VrmlShape[] = [];
  const walk = (n: unknown, m: M) => {
    if (Array.isArray(n)) return n.forEach((k) => walk(k, m));
    if (!n || typeof n !== "object" || !("type" in n)) return;
    const node = n as Node;
    if (node.type === "Transform" || node.type === "Group" || node.type === "Anchor" || node.type === "Collision" || node.type === "Billboard") {
      const mm = node.type === "Transform" ? mulM(m, transformOf(node)) : m;
      walk(node.fields.children, mm);
      return;
    }
    if (node.type !== "Shape") return;
    const g = node.fields.geometry as Node | undefined;
    if (!g || g.type !== "IndexedFaceSet") return;
    const pts = nums((g.fields.coord as Node | undefined)?.fields.point);
    const idx = nums(g.fields.coordIndex);
    const tri: number[] = [];
    const corner = (k: number) => {
      const x = pts[k * 3], y = pts[k * 3 + 1], z = pts[k * 3 + 2];
      tri.push(m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]);
    };
    let face: number[] = [];
    const close = () => {
      // A face of n corners: a fan from its first.
      for (let j = 1; j + 1 < face.length; j++) if (Math.max(face[0], face[j], face[j + 1]) * 3 + 2 < pts.length) (corner(face[0]), corner(face[j]), corner(face[j + 1]));
      face = [];
    };
    for (const k of idx) k < 0 ? close() : face.push(k);
    close();
    if (!tri.length) return;
    const mat = ((node.fields.appearance as Node | undefined)?.fields.material as Node | undefined)?.fields;
    const c = nums(mat?.diffuseColor);
    out.push({ triangles: tri, ...(c.length >= 3 ? { color: [c[0], c[1], c[2]] as [number, number, number] } : {}) });
  };
  walk(parse(src), IDENT);
  return out;
}
