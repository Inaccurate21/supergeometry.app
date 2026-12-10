// (The arithmetic of pulling a window by an edge or a corner, apart from the page: the tests run it as it is.)

export type Edge = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * The window's new box when the edge (or corner) taken at the start is pulled by dx, dy: that side follows the pointer,
 * the opposite one stays, and the size keeps within the least and the most it may be.
 */
export function resizeTarget(r0: Box, edge: Edge, dx: number, dy: number, lim: { minW: number; minH: number; maxW: number; maxH: number }): Box {
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  let { left, top, width, height } = r0;
  if (edge.includes("e")) width = clamp(r0.width + dx, lim.minW, lim.maxW);
  if (edge.includes("w")) {
    width = clamp(r0.width - dx, lim.minW, lim.maxW);
    left = r0.left + r0.width - width;
  }
  if (edge.includes("s")) height = clamp(r0.height + dy, lim.minH, lim.maxH);
  if (edge.includes("n")) {
    height = clamp(r0.height - dy, lim.minH, lim.maxH);
    top = r0.top + r0.height - height;
  }
  return { left, top, width, height };
}
