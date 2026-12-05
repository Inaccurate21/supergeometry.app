// A row of cards moved sideways by a wheel turned up and down (the welcome window's Your projects): what one wheel
// event moves it by. A notch of a mouse wheel is one card on; a pad's swipe, or a wheel that scrolls finely, moves
// it by the pixels it says.
//
// The two are told apart by what they send, counted over one turn of the wheel (its events one after another, till
// it rests). A mouse wheel sends the same big step for every notch - or a whole number of them at once. A pad
// sends steps of every size, small ones among them. (Every event of 50 px or more was taken for a notch and moved
// the row a whole card, whatever its size: a quick swipe on a pad sends dozens of those, and threw the row far past
// where the swipe's own pixels would have, to its end.)

/** One turn of the wheel so far: the size of its notch (0: none yet), and whether it scrolls finely. */
export interface WheelTurn {
  notch: number;
  fine: boolean;
}

export const newWheelTurn = (): WheelTurn => ({ notch: 0, fine: false });

/**
 * The cards a wheel event of `px` pixels moves the row by (signed); 0: by its pixels, not by cards. The turn is
 * kept up with it - a new one is begun when the wheel has rested.
 */
export function wheelCards(turn: WheelTurn, px: number): number {
  const size = Math.abs(px);
  // A small step: a pad, or a wheel that scrolls finely - and so is the rest of the turn.
  if (turn.fine || size < 50) {
    turn.fine = true;
    return 0;
  }
  // The turn's first big step: a notch, and the size the next ones are held against.
  if (!turn.notch) {
    turn.notch = size;
    return Math.sign(px);
  }
  // As big again, or a whole number of them (notches the system gave in one): that many cards.
  const n = Math.round(size / turn.notch);
  if (n >= 1 && Math.abs(size - n * turn.notch) <= 0.02 * turn.notch) return Math.sign(px) * n;
  // Another size: no wheel's notches. By its pixels from here on.
  turn.fine = true;
  return 0;
}
