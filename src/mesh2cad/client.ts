// The page's side of making a mesh a solid: the job is given to a worker of its own (./worker), which says how
// far along it is; Cancel ends the worker there and then.

import type { MeshSolidReport } from "./convert";
import type { MeshSolidAnswer, MeshSolidRequest } from "./worker";

export interface MeshSolidJob {
  /** The solid as the kernel's text, and the report; rejects with an Error (its message "cancelled" when called off). */
  result: Promise<{ brep: string; report: MeshSolidReport }>;
  cancel: () => void;
}

/** `tris`: nine numbers a triangle (handed over to the worker: not to be used after). */
export function convertMesh(tris: Float64Array, tol: number | undefined, progress: (stage: string, message: string, done: number) => void): MeshSolidJob {
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  let over = false;
  let fail!: (e: Error) => void;
  const result = new Promise<{ brep: string; report: MeshSolidReport }>((resolve, reject) => {
    fail = reject;
    worker.onmessage = (e: MessageEvent<MeshSolidAnswer>) => {
      const m = e.data;
      if (m.type === "progress") return progress(m.stage, m.message, m.done);
      over = true;
      worker.terminate();
      if (m.type === "done") resolve({ brep: m.brep, report: m.report });
      else reject(new Error(m.message));
    };
    worker.onerror = (e) => {
      over = true;
      worker.terminate();
      reject(new Error(e.message || "The solid could not be made"));
    };
  });
  worker.postMessage({ type: "meshToSolid", tris, tol } satisfies MeshSolidRequest, [tris.buffer]);
  return {
    result,
    cancel: () => {
      if (over) return;
      over = true;
      worker.terminate();
      fail(new Error("cancelled"));
    },
  };
}
