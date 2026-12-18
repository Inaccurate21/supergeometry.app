/// <reference lib="webworker" />
// Web Worker entry: loads OpenCascade and serves engine.ts over postMessage.

// (Only the files' addresses: the engine that is used is the one that is fetched.)
import oneUrl from "replicad-opencascadejs/wasm?url";
import manyUrl from "replicad-opencascadejs/multi/wasm?url";
import { setOC } from "replicad";
import { askStop, bodyHealth, bodyProperties, bodySizes, commonVolume, projectViews, errorText, exportBodies, KernelFault, rebuildBegins, rebuildEnds, regenerate, resetKernel, setOnStep, Stopped, withFreshKernel } from "./engine";
import { keepVersionsWithin } from "./pastVersions";
import type { BodyMesh, Envelope, Request, Response } from "./protocol";
import { kernelStackTakenKB } from "./kernelErrors";

/**
 * The meshes the page has (it keeps the last answer's): those go back as their
 * key only - a step changes one body, and every body's triangles were copied
 * across on each move of a drag.
 */
let sent = new Set<number>();
let oc: { wasmMemory?: WebAssembly.Memory } = {};
/** Past this much memory the engine is replaced before the next rebuild (a phone's tab is killed not far above it). */
const FRESH_ENGINE_MB = 1200;
/** Rebuilds done with the OpenCascade that is loaded now (none yet: the next one says what the project itself takes). */
let builds = 0;

/** OpenCascade loaded afresh (at the start, and after it broke down: its memory can't be trusted then). */
/**
 * How many threads the engine may use: up to four where the page may share memory between threads (the site says so
 * with its headers, and not every browser takes them) and the device has the cores and, where it says, the memory.
 * One: the engine that runs on a single thread, as before. (Four is all the engine's own parallel work makes use
 * of: more threads cost memory and gained no time.)
 */
const MOST_THREADS = 4;
function threadsToUse(): number {
  const scope = self as unknown as { crossOriginIsolated?: boolean };
  if (!scope.crossOriginIsolated || typeof SharedArrayBuffer === "undefined") return 1;
  const cores = navigator.hardwareConcurrency || 1;
  const memoryGB = (navigator as { deviceMemory?: number }).deviceMemory;
  if (cores < 4 || (memoryGB !== undefined && memoryGB < 4)) return 1;
  return Math.min(MOST_THREADS, cores);
}
let threads = threadsToUse();
/** The threads the loaded engine started (it starts as many as it is told the device has cores): stopped when another engine is loaded. */
let helpers: Worker[] = [];
const PlainWorker = self.Worker;

async function loadOne(): Promise<void> {
  const { default: opencascade } = await import("replicad-opencascadejs");
  oc = await opencascade({ locateFile: () => oneUrl });
}

async function loadMany(): Promise<void> {
  for (const w of helpers) w.terminate();
  helpers = [];
  const mine: Worker[] = [];
  const told = Object.getOwnPropertyDescriptor(navigator, "hardwareConcurrency");
  try {
    Object.defineProperty(navigator, "hardwareConcurrency", { value: threads, configurable: true });
    (self as { Worker: unknown }).Worker = class extends PlainWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        mine.push(this);
      }
    };
    const { default: opencascade } = await import("replicad-opencascadejs/multi");
    const many = (await opencascade({ locateFile: () => manyUrl })) as { BOPAlgo_Options: { SetParallelMode(on: boolean): void } };
    many.BOPAlgo_Options.SetParallelMode(true);
    oc = many as never;
    helpers = mine;
  } catch (e) {
    for (const w of mine) w.terminate();
    throw e;
  } finally {
    (self as { Worker: unknown }).Worker = PlainWorker;
    // (The engine goes on asking how many cores there are, to share its work out: it is told the same number.)
    if (!helpers.length && told) Object.defineProperty(navigator, "hardwareConcurrency", told);
    else if (!helpers.length) delete (navigator as { hardwareConcurrency?: number }).hardwareConcurrency;
  }
}

async function load(): Promise<void> {
  if (threads > 1) {
    try {
      await loadMany();
    } catch (e) {
      console.warn("The engine on several threads did not start; using one thread.", e);
      threads = 1;
    }
  }
  if (threads <= 1) await loadOne();
  setOC(oc as never);
  console.info(`Geometry engine: ${threads > 1 ? threads + " threads" : "one thread"}`);
  // Everything is new to the page again.
  sent = new Set();
  builds = 0;
}

/**
 * One message at a time: a rebuild waits at points (it awaits), and another
 * message taken then (an export, the bodies' properties) ran the same steps
 * at once, on the same cache.
 */
let queue: Promise<void> = Promise.resolve();
self.onmessage = (e: MessageEvent<Envelope<Request>>) => {
  // (Stop is taken at once: the rebuild it is for sees it between two steps.)
  if (e.data.msg.type === "stop") return askStop(e.data.msg.of);
  queue = queue.then(() => handle(e));
};
setOnStep((featureId) => (self as DedicatedWorkerGlobalScope).postMessage({ id: 0, msg: { type: "step", featureId } } satisfies Envelope<Response>));

async function handle(e: MessageEvent<Envelope<Request>>): Promise<void> {
  const { id, msg } = e.data;
  const reply = (r: Response) => (self as DedicatedWorkerGlobalScope).postMessage({ id, msg: r } satisfies Envelope<Response>);
  try {
    switch (msg.type) {
      case "init":
        await load();
        reply({ type: "ready" });
        break;
      case "regenerate": {
        // The engine's memory never shrinks (what is freed is used again, but
        // its most stays taken, and a big project still grows a little each
        // rebuild). The page swaps in a spare
        // engine when it can; if it didn't get to, a fresh one here, before
        // this one runs out mid-step.
        if ((oc.wasmMemory?.buffer.byteLength ?? 0) / 2 ** 20 > FRESH_ENGINE_MB) {
          await load();
          resetKernel();
        }
        // (Kept versions of the project fit below where it would be put aside - by the page, or here.)
        if (msg.keep) keepVersionsWithin(Math.min(msg.keep.swapMB, FRESH_ENGINE_MB), msg.keep.capMB);
        rebuildBegins(id);
        let built: Awaited<ReturnType<typeof regenerate>>;
        try {
          built = await withFreshKernel(load, () => regenerate(msg.features, msg.saved, msg.refuse, msg.stuck));
        } finally {
          rebuildEnds(id);
        }
        // "From nothing" says what the project itself takes only of an engine just loaded: one long in use that
        // happened to keep no step (its first step edited, another project opened in it) is as big as all that came
        // before, and the page took that for the project's own size - no spare engine was got ready after it.
        const { fromNothing, ...result } = built;
        const first = builds++ === 0;
        const bodies = result.bodies.map((b) => (sent.has(b.key) ? ({ id: b.id, name: b.name, key: b.key, same: true } as unknown as BodyMesh) : b));
        sent = new Set(result.bodies.map((b) => b.key));
        reply({ type: "regenerated", result: { ...result, bodies, ...(fromNothing && first ? { fromNothing: true } : {}), memoryMB: (oc.wasmMemory?.buffer.byteLength ?? 0) / 2 ** 20, kernelStackKB: kernelStackTakenKB() } });
        break;
      }
      case "export":
        reply({ type: "exported", blob: await withFreshKernel(load, () => exportBodies(msg.features, msg.format, msg.bodies, msg.colors, msg.names)) });
        break;
      case "drawing":
        reply({ type: "drawing", views: await withFreshKernel(load, () => projectViews(msg.features, msg.views, msg.bodies)) });
        break;
      case "properties":
        reply({ type: "properties", bodies: await withFreshKernel(load, () => bodyProperties(msg.features)) });
        break;
      case "sizes":
        reply({ type: "sizes", sizes: await withFreshKernel(load, () => bodySizes(msg.features, msg.body)) });
        break;
      case "common":
        reply({ type: "common", volume: await withFreshKernel(load, () => commonVolume(msg.features, msg.a, msg.b)) });
        break;
      case "health":
        reply({ type: "health", bodies: await withFreshKernel(load, () => bodyHealth(msg.features)) });
        break;
    }
  } catch (err) {
    if (err instanceof Stopped) return reply({ type: "error", message: err.message });
    console.error(err);
    // (Which step broke the engine down: the page builds again without it, on a new engine.)
    reply({ type: "error", message: errorText(err), ...(err instanceof KernelFault ? { fault: err.featureId } : {}) });
  }
}
