// The kernel's own errors (a step OpenCascade could not do), as they reach the app.
//
// Each comes as a WebAssembly.Exception, not an Error. Its kind and words can be read from the kernel
// (["StdFail_NotDone", "BRep_API: command not done"]), and it holds a little of the kernel's memory (about 76
// bytes) until it is let go - exactly once: a second time frees memory that is in use again. So its words are
// read once and kept here, and it is let go once, where it is caught for good; the WeakSets below make a second
// call do nothing. (Never from isFault or errorText: one error passes those several times.)
//
// Each that leaves the kernel also leaves a little of its call stack taken for good, let go or not: 32 bytes for
// a round or a bevel the kernel gave up on, 864 for a tidy-up of faces that failed (0 to 864 in the cases
// measured). The stack is about 8 MB, and past it the engine breaks down on anything (a quarter of a million
// zero-length directions did it, on a heap that had not grown). So what they have taken is added up, per engine,
// and past KernelClient.KERNEL_STACK_SPARE_KB the page puts a fresh engine in its place when nothing is running
// (client.ts), as it does when memory has grown.

import { getOC } from "replicad";

/** The kernel's own kind of error and its words (for the app to choose its words by: never shown as they are). */
export interface KernelWords {
  kind: string;
  words: string;
}

/** Is this an error the kernel itself threw (not the app's, and not the engine breaking down)? */
export function isKernelError(err: unknown): err is WebAssembly.Exception {
  return typeof WebAssembly !== "undefined" && typeof WebAssembly.Exception === "function" && err instanceof WebAssembly.Exception;
}

const read = new WeakMap<object, KernelWords>();
const letGone = new WeakSet<object>();
const counted = new WeakSet<object>();
/** About how much of its stack each engine (each OpenCascade as loaded) has lost to its errors, in bytes. */
const takenBy = new WeakMap<object, number>();
/** What one error takes of the stack, where nothing else is known (a round or a bevel the kernel gave up on). */
const USUAL_TAKE = 32;

/** The kernel's kind and words for one of its errors (null: not one). Read once, then kept: it may be let go after. */
export function kernelWords(err: unknown): KernelWords | null {
  if (!isKernelError(err)) return null;
  let got = read.get(err);
  if (!got) {
    got = { kind: "", words: "" };
    if (!letGone.has(err))
      try {
        const [kind, words] = getOC().getExceptionMessage(err);
        got = { kind: String(kind ?? ""), words: String(words ?? "") };
      } catch {
        // (Thrown by an engine since replaced, or not one of the kernel's C++ errors: nothing to read.)
      }
    read.set(err, got);
  }
  return got;
}

/** Counted, once, among the errors this engine has caught (`takes`: about what it took of the stack, in bytes). */
export function seen(err: unknown, takes = USUAL_TAKE): void {
  if (!isKernelError(err) || counted.has(err)) return;
  counted.add(err);
  let oc: object;
  try {
    oc = getOC();
  } catch {
    return;
  }
  takenBy.set(oc, (takenBy.get(oc) ?? 0) + takes);
}

/** Done with an error for good (caught, not thrown on): what it holds in the kernel let go - once. */
export function letGo(err: unknown, takes = USUAL_TAKE): void {
  if (!isKernelError(err) || letGone.has(err)) return;
  // (Its words first: they go with it.)
  kernelWords(err);
  seen(err, takes);
  letGone.add(err);
  try {
    getOC().decrementExceptionRefcount(err);
  } catch {
    // (An engine since replaced: its memory went with it.)
  }
}

/** About how much of its stack the engine loaded now has lost to the errors it caught (KB). */
export function kernelStackTakenKB(): number {
  try {
    return (takenBy.get(getOC()) ?? 0) / 1024;
  } catch {
    return 0;
  }
}

/**
 * What a step says when the kernel itself gave up on it, where its kind of error tells more than "could not
 * compute this": the kernel ran its method and it did not finish (said with what to try for that kind of step),
 * or it was handed something of no size. Null: nothing better to say than the general words (errorText).
 * (Never words the engine's breakdown checks look for: see isFault.)
 */
export function kernelRefusal(type: string, err: unknown): string | null {
  const said = kernelWords(err);
  if (!said) return null;
  if (said.kind === "StdFail_NotDone") {
    switch (type) {
      case "fillet":
        return "The geometry engine could not finish this round here - try a smaller radius, or fewer edges at once";
      case "chamfer":
        return "The geometry engine could not finish this bevel here - try a smaller distance, or fewer edges at once";
      case "shell":
        return "The geometry engine could not make the walls here - try a thinner wall";
      case "thicken":
        return "The geometry engine could not thicken this by that much - try a smaller thickness";
      case "boolean":
        return "The geometry engine could not work out where these bodies meet - try moving one a little";
      case "sweep":
        return "The geometry engine could not sweep the shape along this path - try a smaller shape, or gentler bends in the path";
    }
    return null;
  }
  // (A box asked of a shape with nothing in it: the step left nothing, no length was zero.)
  if (/Bnd_Box is void/.test(said.words)) return "That edit would leave nothing solid";
  if (said.kind === "Standard_ConstructionError" || said.kind === "gp_VectorWithNullMagnitude") return "The geometry engine was given something of no size here (a length of zero, or two points in one place?) - check its values";
  return null;
}
