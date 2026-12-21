// How many threads the geometry engine runs on, decided for the device: read by the engine's worker (which engine
// file to load) and by the page (which engine file Offline mode keeps).

/** Four is all the engine's own parallel work makes use of: more threads cost memory and gained no time. */
export const MOST_THREADS = 4;

/**
 * Up to four where the page may share memory between threads (the site says so with its headers, and not every
 * browser takes them) and the device has the cores and, where it says, the memory. One: the engine that runs on a
 * single thread, as it always did. `asked`: a count to use instead of the device's own (see threadsAsked), which
 * still needs a browser that allows threads.
 */
export function threadsToUse(asked?: number): number {
  const scope = globalThis as { crossOriginIsolated?: boolean };
  if (!scope.crossOriginIsolated || typeof SharedArrayBuffer === "undefined") return 1;
  if (asked !== undefined) return Math.max(1, Math.min(16, Math.round(asked)));
  const cores = navigator.hardwareConcurrency || 1;
  const memoryGB = (navigator as { deviceMemory?: number }).deviceMemory;
  if (cores < 4 || (memoryGB !== undefined && memoryGB < 4)) return 1;
  return Math.min(MOST_THREADS, cores);
}

/** ?threads=1 (to 16) in the page's address: that many, to compare on a device. Nothing asked: undefined. */
export function threadsAsked(): number | undefined {
  const m = /[?&]threads=(\d+)/.exec(globalThis.location?.search ?? "");
  return m ? Number(m[1]) : undefined;
}
