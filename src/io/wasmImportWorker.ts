// An add-on importer run (see wasmImport.ts): out of the page, stopped from outside if it runs too long.
import { convertWith } from "./wasmImport";

self.onmessage = (e: MessageEvent) => {
  try {
    const out = convertWith(e.data.wasm, e.data.input);
    (self as unknown as Worker).postMessage({ out }, [out.buffer]);
  } catch (err) {
    (self as unknown as Worker).postMessage({ error: (err as Error).message });
  }
};
