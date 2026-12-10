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
