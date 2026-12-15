/// <reference lib="webworker" />
// A worker of its own for making a mesh a solid: it loads the geometry kernel, does the one job, and is ended.
// (Its own, and not the engine's worker: the job takes long and cannot be broken off between two steps as a
// rebuild can - here Cancel ends the worker at once, and the engine the model is built on is never in its way.)

import opencascade from "replicad-opencascadejs";
import wasmUrl from "replicad-opencascadejs/wasm?url";
import { meshToSolid, type MeshSolidReport } from "./convert";

export type MeshSolidRequest = { type: "meshToSolid"; tris: Float64Array; tol?: number };
export type MeshSolidAnswer =
  | { type: "progress"; stage: string; message: string; done: number }
  | { type: "done"; brep: string; report: MeshSolidReport }
  | { type: "error"; message: string };

const post = (m: MeshSolidAnswer) => (self as DedicatedWorkerGlobalScope).postMessage(m);

self.onmessage = async (e: MessageEvent<MeshSolidRequest>) => {
  if (e.data.type !== "meshToSolid") return;
  try {
    post({ type: "progress", stage: "load", message: "Loading the geometry kernel", done: 0 });
    const oc = await (opencascade as unknown as (o: unknown) => Promise<unknown>)({ locateFile: () => wasmUrl });
    const { brep, report } = meshToSolid(oc, e.data.tris, { tol: e.data.tol, progress: (stage, message, done) => post({ type: "progress", stage, message, done }) });
    post({ type: "done", brep, report });
  } catch (err) {
    post({ type: "error", message: err instanceof Error ? err.message : String(err) });
  }
};
