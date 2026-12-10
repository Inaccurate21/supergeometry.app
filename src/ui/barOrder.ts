// (The arithmetic of arranging a side bar by hand, apart from the page: the tests run it as it is.)

/** The order with the shown ones put in their new sequence, the ones taken off kept where they were among them. */
export function mergeOrder(all: string[], shownNew: string[]): string[] {
  const shown = new Set(shownNew);
  const out: string[] = [];
  let k = 0;
  for (const id of all) out.push(shown.has(id) ? shownNew[k++] : id);
  // (One shown that the full list did not have: at the end.)
  for (; k < shownNew.length; k++) out.push(shownNew[k]);
  return out;
}

/** The index a dragged button lands at: past every other button whose middle the pointer has gone beyond. */
export function slotAt(mids: number[], from: number, y: number): number {
  let to = from;
  for (let i = 0; i < mids.length; i++) {
    if (i < from && y < mids[i]) to = Math.min(to, i);
    if (i > from && y > mids[i]) to = Math.max(to, i);
  }
  return to;
}

/** The index a dragged button lands at in a bar of any shape (a column, a row, two columns): the slot whose middle is nearest the pointer. */
export function slotNear(centres: { x: number; y: number }[], from: number, x: number, y: number): number {
  let best = from;
  let d = Infinity;
  centres.forEach((c, i) => {
    const di = Math.hypot(c.x - x, c.y - y);
    if (di < d) (d = di), (best = i);
  });
  return best;
}

/** The order after the button at `from` is put at `to`. */
export function moved<T>(list: T[], from: number, to: number): T[] {
  const out = [...list];
  const [m] = out.splice(from, 1);
  out.splice(to, 0, m);
  return out;
}

export type Dock = "left" | "right" | "top" | "bottom" | "float";

/** Where a bar let go of lands: at the edge it was brought near (within `near` px), or where it is. */
export function dockFor(r: { left: number; top: number; right: number; bottom: number }, vw: number, vh: number, allowed: Dock[], near = 48): Dock {
  const gaps: [Dock, number][] = [
    ["left", r.left],
    ["right", vw - r.right],
    ["top", r.top],
    ["bottom", vh - r.bottom],
  ];
  const close = gaps.filter(([d, g]) => g < near && allowed.includes(d)).sort((a, b) => a[1] - b[1]);
  return close.length ? close[0][0] : "float";
}

/** A place kept on the screen: the bar's whole box inside it, a margin from each side. */
export function keepOn(x: number, y: number, w: number, h: number, vw: number, vh: number, m = 4): [number, number] {
  return [Math.round(Math.max(m, Math.min(vw - w - m, x))), Math.round(Math.max(m, Math.min(vh - h - m, y)))];
}

/** Where a bar of yours stands: at its edge (along it as far as it was put), or where it was put. */
export function ownPlace(b: { dock: Dock; x: number; y: number }, w: number, h: number, vw: number, vh: number): [number, number] {
  let x = b.x;
  let y = b.y;
  if (b.dock === "left") x = 8;
  if (b.dock === "right") x = vw - w - 8;
  if (b.dock === "top") y = 56;
  if (b.dock === "bottom") y = vh - h - 76;
  return keepOn(x, y, w, h, vw, vh);
}
