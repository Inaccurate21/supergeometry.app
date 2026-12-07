// Which snap point a tap lands on, among those within reach (distances in
// screen pixels). Pure: tests/desklamp.test.ts.

export interface SnapCandidate {
  /** Screen distance from the pointer, in pixels. */
  d: number;
  /** A point of a curve (drawing there adds a Coincident). */
  ref?: unknown;
  /** The middle of a line (kept there). */
  mid?: string;
  /** A point of the model or the origin (held there). */
  model?: boolean;
}

/**
 * The nearest candidate within `tol`. Two on one spot (within half a pixel,
 * e.g. a line's end and the middle of a rectangle's side): the one a drawing
 * there can be kept on wins - a circle centred there took the side's middle
 * (nothing to keep) and stayed behind when the line moved.
 */
export function nearestSnap<T extends SnapCandidate>(cands: T[], tol: number): T | null {
  // (A curve's own point first: it can be joined to. The origin is held to as well, but where a line ends on the
  // origin, an arc drawn from there was held to the origin and not joined to the line - it came off it.)
  const keeps = (x: SnapCandidate) => (x.ref ? 2 : x.mid || x.model ? 1 : 0);
  // (Within half a pixel of the nearest one, not of each other: three in a row a little under half a pixel apart
  // gave the far one or the near one by the order they came in. Of the same kind, the nearer wins.)
  let near = Infinity;
  for (const c of cands) if (c.d < near) near = c.d;
  if (!(near < tol)) return null;
  let best: T | null = null;
  for (const c of cands) {
    if (c.d >= tol || c.d >= near + 0.5) continue;
    if (!best || keeps(c) > keeps(best) || (keeps(c) === keeps(best) && c.d < best.d)) best = c;
  }
  return best;
}
