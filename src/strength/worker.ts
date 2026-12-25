// The strength estimate off the page's own thread: one sum, told how far it is, then it is done with. Thin walls (a
// shelled box, sheet) are worked out as walls (thin.ts), anything else as blocks (solve.ts).
import { solveStrength, type StrengthInput } from "./solve";
import { solveThin, type ThinInput } from "./thin";

self.onmessage = (e: MessageEvent<StrengthInput & { thin?: ThinInput }>) => {
  try {
    const { thin, ...o } = e.data;
    const tick = (part: number) => self.postMessage({ part });
    const r = (thin && solveThin(o, thin, tick)) || solveStrength(o, tick);
    self.postMessage({ ok: true, result: r }, { transfer: [r.moved.buffer, r.stress.buffer, r.layers.buffer] });
  } catch (err) {
    self.postMessage({ ok: false, message: err instanceof Error ? err.message : "This could not be worked out" });
  }
};
