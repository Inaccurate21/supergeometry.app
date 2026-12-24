// The bodies of an .f3d file (and of each design in an .f3z), read by a small WebAssembly module made from an
// MIT-licensed reader (wasm/f3d - see THIRD-PARTY-NOTICES.md): the file's zip, its body blobs and their B-rep, in
// millimetres, as plain arrays. This file reads those arrays back; kernel/f3dBuild.ts makes them solids.
//
// The module's buffer: "F3DB", the reader's notes (unsupported geometry, blobs it could not read), then each body.

/** One kind of curve or surface: its kind and where its numbers are in `ints` / `reals`. */
export interface FlatGeometry {
  kind: number;
  intOffset: number;
  intCount: number;
  realOffset: number;
  realCount: number;
}

/** One body as the reader leaves it (the layout of its flat encoding). */
export interface FlatBody {
  name: string;
  ints: Int32Array;
  reals: Float64Array;
  curves: FlatGeometry[];
  surfaces: FlatGeometry[];
  /** x, y, z, tolerance per vertex. */
  vertices: Float64Array;
  edges: { curve: number; v0: number; v1: number; t0: number; t1: number; tolerance: number }[];
  faces: { surface: number; reversed: boolean; doubleSided: boolean; firstLoop: number; loopCount: number; firstPointLoop: number; pointLoopCount: number }[];
  loops: { firstCoedge: number; coedgeCount: number }[];
  coedges: { edge: number; forward: boolean }[];
  shells: { lump: number; firstFace: number; faceCount: number; closed: boolean }[];
  shellFaces: Uint32Array;
  pointLoops: Uint32Array;
  lumpCount: number;
  /** Empty, or the rows of a 3×3 matrix then the translation. */
  transform: Float64Array;
}

export interface F3dContents {
  notes: string[];
  bodies: FlatBody[];
  /** The display meshes saved with the file - the bodies on show: each one's box (min x y z, max x y z) and volume, mm. */
  shown: { box: number[]; volume: number }[];
  /** Whether the design (components, occurrences, light bulbs) was read: `placed` then says what is on show. */
  designRead: boolean;
  /**
   * Where the bodies stand: one row per occurrence a body is seen in - the body (index into `bodies`), its path
   * (component names, then its own name) and a row-major 4 x 4 in mm. A body with no row is not on show.
   */
  placed: { body: number; path: string; matrix: number[] }[];
  /** The bodies the file hides (their light bulbs off, or an occurrence's they are in), where they would stand. */
  hiddenPlaced: { body: number; path: string; matrix: number[]; over?: string | null }[];
  /** The sketches of the placed components (see io/f3dSketch.ts), each once, and the root design's parameters. */
  sketches: unknown[];
  parameters: unknown;
  /** A single design's other timeline steps (see io/f3dSteps.ts); none for a package. */
  steps: unknown[];
  /** The rest of the JSON tail as it is (the other CAD readers: colours, meshes, counts, unit). */
  extra: Record<string, unknown>;
  /** After the JSON (the other CAD readers): each mesh's triangles, 9 numbers each, in mm. */
  meshes: Float32Array[];
}

/** Reads the module's output buffer. */
export function decodeF3d(buf: Uint8Array): F3dContents {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let at = 0;
  if (new TextDecoder().decode(buf.subarray(0, 4)) !== "F3DB") throw new Error("the reader gave nothing back");
  at = 4;
  const u32 = () => ((at += 4), dv.getUint32(at - 4, true));
  const i32 = () => ((at += 4), dv.getInt32(at - 4, true));
  const f64 = () => ((at += 8), dv.getFloat64(at - 8, true));
  const str = () => {
    const n = u32();
    const s = new TextDecoder().decode(buf.subarray(at, at + n));
    at += n;
    return s;
  };
  const list = <T>(read: () => T): T[] => Array.from({ length: u32() }, read);
  const ints = () => Int32Array.from(list(i32));
  const reals = () => Float64Array.from(list(f64));
  const u32s = () => Uint32Array.from(list(u32));
  const geometry = (): FlatGeometry => ({ kind: i32(), intOffset: u32(), intCount: u32(), realOffset: u32(), realCount: u32() });
  const notes = list(str);
  const bodies = list(
    (): FlatBody => ({
      name: str(),
      ints: ints(),
      reals: reals(),
      curves: list(geometry),
      surfaces: list(geometry),
      vertices: reals(),
      edges: list(() => ({ curve: u32(), v0: u32(), v1: u32(), t0: f64(), t1: f64(), tolerance: f64() })),
      faces: list(() => ({ surface: u32(), reversed: u32() !== 0, doubleSided: u32() !== 0, firstLoop: u32(), loopCount: u32(), firstPointLoop: u32(), pointLoopCount: u32() })),
      loops: list(() => ({ firstCoedge: u32(), coedgeCount: u32() })),
      coedges: list(() => ({ edge: u32(), forward: u32() !== 0 })),
      shells: list(() => ({ lump: u32(), firstFace: u32(), faceCount: u32(), closed: u32() !== 0 })),
      shellFaces: u32s(),
      pointLoops: u32s(),
      lumpCount: u32(),
      transform: reals(),
    }),
  );
  const shown = list(() => ({ box: Array.from({ length: 6 }, f64), volume: f64() }));
  const designRead = u32() !== 0;
  const placed = list(() => ({ body: u32(), path: str(), matrix: Array.from({ length: 16 }, f64) }));
  let more: { sketches?: unknown[]; parameters?: unknown; steps?: unknown[]; meshes?: unknown[] } = {};
  try {
    more = JSON.parse(str()) ?? {};
  } catch {
    // (None: a module older than the sketches.)
  }
  const meshes: Float32Array[] = [];
  for (let k = 0; k < (Array.isArray(more.meshes) ? more.meshes.length : 0) && at + 4 <= buf.length; k++) {
    const n = u32();
    meshes.push(new Float32Array(buf.slice(at, at + n * 4).buffer));
    at += n * 4;
  }
  const hiddenPlaced = Array.isArray((more as { hidden?: unknown }).hidden) ? ((more as { hidden: { body: number; path: string; matrix: number[]; over?: string | null }[] }).hidden) : [];
  return { notes, bodies, shown, designRead, placed, hiddenPlaced, sketches: Array.isArray(more.sketches) ? more.sketches : [], parameters: more.parameters ?? null, steps: Array.isArray(more.steps) ? more.steps : [], extra: more as Record<string, unknown>, meshes };
}

let compiled: Promise<WebAssembly.Module> | null = null;

/**
 * The file's bodies. `wasm`: the module's bytes (tests, outside the page); in the page it is fetched beside this
 * file. A new instance each time: a file the reader can't take stops it, and its memory is then not to be trusted.
 */
export async function readF3dBodies(bytes: Uint8Array, wasm?: Uint8Array): Promise<F3dContents> {
  const mod = wasm
    ? await WebAssembly.compile(wasm as BufferSource)
    : await (compiled ??= fetch(new URL("./f3d/sg_f3d.wasm", import.meta.url)).then(async (r) => WebAssembly.compile(await r.arrayBuffer())));
  const inst = await WebAssembly.instantiate(mod, {});
  const e = inst.exports as { memory: WebAssembly.Memory; sg_alloc(n: number): number; sg_read(p: number, n: number): number; sg_out_ptr(): number };
  const p = e.sg_alloc(bytes.length);
  new Uint8Array(e.memory.buffer, p, bytes.length).set(bytes);
  let n: number;
  try {
    n = e.sg_read(p, bytes.length);
  } catch {
    throw Object.assign(new Error("its contents couldn't be read - it may be damaged, or of a newer kind than this reader knows"), { refused: true });
  }
  const out = new Uint8Array(e.memory.buffer, e.sg_out_ptr(), n).slice();
  return decodeF3d(out);
}

let compiledCad: Promise<WebAssembly.Module> | null = null;

/**
 * The bodies of another CAD file - XT (.x_b), .sldprt/.sldasm, .ipt/.iam, .3dm, or a .zip of an assembly with its
 * parts - read by the second module (wasm/f3d/sg-cad: MIT-licensed readers). `name`: the file's name (its extension
 * says what it is). The same buffer as the .f3d module's, every body placed.
 */
export async function readCadBodies(bytes: Uint8Array, name: string, wasm?: Uint8Array): Promise<F3dContents> {
  const mod = wasm
    ? await WebAssembly.compile(wasm as BufferSource)
    : await (compiledCad ??= fetch(new URL("./f3d/sg_cad.wasm", import.meta.url)).then(async (r) => WebAssembly.compile(await r.arrayBuffer())));
  const inst = await WebAssembly.instantiate(mod, {});
  const e = inst.exports as { memory: WebAssembly.Memory; sg_alloc(n: number): number; sg_read_cad(p: number, n: number, q: number, m: number): number; sg_out_ptr(): number };
  const label = new TextEncoder().encode(name);
  const p = e.sg_alloc(bytes.length);
  new Uint8Array(e.memory.buffer, p, bytes.length).set(bytes);
  const q = e.sg_alloc(Math.max(1, label.length));
  new Uint8Array(e.memory.buffer, q, label.length).set(label);
  let n: number;
  try {
    n = e.sg_read_cad(p, bytes.length, q, label.length);
  } catch {
    throw Object.assign(new Error("its contents couldn't be read - it may be damaged, or of a newer kind than this reader knows"), { refused: true });
  }
  return decodeF3d(new Uint8Array(e.memory.buffer, e.sg_out_ptr(), n).slice());
}

/**
 * An XT file of the solids `desc` describes (src/io/xtWrite.ts), written by the same module: binary (.x_b), or text
 * (.x_t) when `text`. Refused with the writer's reason.
 */
export async function writeXt(desc: unknown, text: boolean, wasm?: Uint8Array): Promise<Uint8Array> {
  const mod = wasm
    ? await WebAssembly.compile(wasm as BufferSource)
    : await (compiledCad ??= fetch(new URL("./f3d/sg_cad.wasm", import.meta.url)).then(async (r) => WebAssembly.compile(await r.arrayBuffer())));
  const inst = await WebAssembly.instantiate(mod, {});
  const e = inst.exports as { memory: WebAssembly.Memory; sg_alloc(n: number): number; sg_write_xt(p: number, n: number, text: number): number; sg_out_ptr(): number };
  const json = new TextEncoder().encode(JSON.stringify(desc));
  const p = e.sg_alloc(json.length);
  new Uint8Array(e.memory.buffer, p, json.length).set(json);
  const n = e.sg_write_xt(p, json.length, text ? 1 : 0);
  const out = new Uint8Array(e.memory.buffer, e.sg_out_ptr(), n).slice();
  if (out[0] !== 1) throw new Error(`the XT file couldn't be written: ${new TextDecoder().decode(out.subarray(1))}`);
  return out.subarray(1);
}
