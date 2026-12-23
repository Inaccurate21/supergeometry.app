// Importers from add-on packs (P14): a reader of another kind of file, as a WebAssembly module the pack brings. It
// is given the file's bytes and gives back a file the app reads itself (STL, OBJ or STEP) - nothing else: the module
// may not ask for anything from the app (no imports at all, so no page, no files, no network), runs in a worker of
// its own, and is stopped after a time limit.
//
// What the module has (exports):
//   memory                         its memory
//   alloc(n: i32) -> i32           room for n bytes in it (where the file is put)
//   convert(ptr: i32, len: i32) -> i32
//                                  the file read; the answer at the address it gives: its length (u32, little-endian)
//                                  and the bytes after it. 0: it could not read the file.
//
// A pack names it in pack.json:  "importers": [{ "name": "…", "ext": ["tri"], "gives": "stl", "wasm": "tri.wasm" }]

export type Gives = "stl" | "obj" | "step";

export interface AddonImporter {
  id: string;
  name: string;
  /** Kinds of file it reads (without the dot, lower case). */
  ext: string[];
  gives: Gives;
  wasm: Uint8Array;
}

/** Most an importer may give back (bytes). */
export const OUT_MAX = 400 * 1024 * 1024;

/** A module checked: WebAssembly at all, asking for nothing, with the three exports. The reason if not. */
export function checkImporter(wasm: Uint8Array): string | null {
  if (wasm.length < 8 || wasm[0] !== 0 || wasm[1] !== 0x61 || wasm[2] !== 0x73 || wasm[3] !== 0x6d) return "it is not a WebAssembly module";
  let mod: WebAssembly.Module;
  try {
    mod = new WebAssembly.Module(wasm as BufferSource);
  } catch (e) {
    return `it is not a valid module (${(e as Error).message})`;
  }
  const asks = WebAssembly.Module.imports(mod);
  if (asks.length) return `it asks for ${asks.map((a) => `${a.module}.${a.name}`).join(", ")} - an importer may not ask the app for anything`;
  const has = new Map(WebAssembly.Module.exports(mod).map((e) => [e.name, e.kind]));
  for (const [n, k] of [["memory", "memory"], ["alloc", "function"], ["convert", "function"]] as const)
    if (has.get(n) !== k) return `it has no ${n} (${k})`;
  return null;
}

/** The file read by the module (synchronously: in a worker, or a test). Throws with the reason when it can't. */
export function convertWith(wasm: Uint8Array, input: Uint8Array): Uint8Array {
  const why = checkImporter(wasm);
  if (why) throw new Error(why);
  const inst = new WebAssembly.Instance(new WebAssembly.Module(wasm as BufferSource), {});
  const ex = inst.exports as { memory: WebAssembly.Memory; alloc: (n: number) => number; convert: (p: number, n: number) => number };
  const at = ex.alloc(input.length) >>> 0;
  let mem = new Uint8Array(ex.memory.buffer);
  if (at + input.length > mem.length) throw new Error("the importer gave no room for the file");
  mem.set(input, at);
  const r = ex.convert(at, input.length) >>> 0;
  if (!r) throw new Error("the importer could not read the file");
  mem = new Uint8Array(ex.memory.buffer);
  if (r + 4 > mem.length) throw new Error("the importer's answer is outside its memory");
  const n = new DataView(ex.memory.buffer).getUint32(r, true);
  if (n === 0) throw new Error("the importer gave back nothing");
  if (n > OUT_MAX) throw new Error("the importer's answer is too large");
  if (r + 4 + n > mem.length) throw new Error("the importer's answer is outside its memory");
  return mem.slice(r + 4, r + 4 + n);
}

/** In the browser: in a worker, stopped after `ms`. */
export function runImporter(wasm: Uint8Array, input: Uint8Array, ms = 60_000): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL("./wasmImportWorker.ts", import.meta.url), { type: "module" });
    const timer = setTimeout(() => {
      w.terminate();
      reject(new Error(`the importer took longer than ${Math.round(ms / 1000)} s and was stopped`));
    }, ms);
    w.onmessage = (e) => {
      clearTimeout(timer);
      w.terminate();
      if (e.data.error) reject(new Error(e.data.error));
      else resolve(e.data.out as Uint8Array);
    };
    w.onerror = (e) => {
      clearTimeout(timer);
      w.terminate();
      reject(new Error(e.message || "the importer failed"));
    };
    w.postMessage({ wasm, input });
  });
}
