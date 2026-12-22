// The strength estimate off the page's own thread: one sum, then it is done with.
import { solveStrength, type StrengthInput } from "./solve";

self.onmessage = (e: MessageEvent<StrengthInput>) => {
  try {
    const r = solveStrength(e.data);
    self.postMessage({ ok: true, result: r }, { transfer: [r.moved.buffer, r.stress.buffer, r.layers.buffer] });
  } catch (err) {
    self.postMessage({ ok: false, message: err instanceof Error ? err.message : "This could not be worked out" });
  }
};
