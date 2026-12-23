// Print Check's layers (layers.ts) off the page's thread: a second or a few on a big part.
import { layerCheck, type LayerCheck } from "./layers";

export interface LayersJob {
  positions: Float32Array;
  indices: Uint32Array;
  wall: number;
  layer: number;
}

self.onmessage = (e: MessageEvent<LayersJob>) => {
  try {
    const { positions, indices, wall, layer } = e.data;
    const done: LayerCheck = layerCheck({ positions, indices }, { wall, layer, progress: (f) => self.postMessage({ progress: f }) });
    (self as unknown as Worker).postMessage({ done }, [done.marks.buffer]);
  } catch (err) {
    self.postMessage({ error: err instanceof Error ? err.message : String(err) });
  }
};
