// The stress analysis off the page's thread (fea.ts): it takes seconds on a fine mesh.
import { solveFea, type FeaInput } from "./fea";

self.onmessage = (e: MessageEvent<Omit<FeaInput, "progress">>) => {
  try {
    const r = solveFea({ ...e.data, progress: (f) => self.postMessage({ progress: f }) });
    self.postMessage({ result: r });
  } catch (err) {
    self.postMessage({ error: err instanceof Error ? err.message : String(err) });
  }
};
