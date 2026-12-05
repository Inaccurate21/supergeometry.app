// Run: npx tsx tests/wheelrow.test.ts
// The welcome window's row of projects under a wheel turned up and down (ui/wheelRow.ts): a notch of a mouse wheel
// is one card on, a pad's swipe moves the row by its own pixels.
import { newWheelTurn, wheelCards } from "../src/ui/wheelRow";

let failed = 0;
const check = (name: string, ok: boolean, info: unknown = "") => {
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", name, info);
};
/** One turn of the wheel, its events one after another: the cards it moved the row by, and the pixels beside them. */
const run = (steps: number[]) => {
  const turn = newWheelTurn();
  let cards = 0;
  let px = 0;
  for (const s of steps) {
    const n = wheelCards(turn, s);
    if (n) cards += n;
    else px += s;
  }
  return { cards, px };
};
const PITCH = 176;
const sum = (a: number[]) => a.reduce((s, x) => s + x, 0);

// A mouse wheel: each notch one card, either way, whatever the browser's size for a notch.
for (const notch of [100, 120, 125, 133.33, 53]) {
  const one = run([notch]);
  check(`a notch of ${notch} px: one card`, one.cards === 1 && one.px === 0, one);
  const back = run([-notch]);
  check(`... turned the other way: one card back`, back.cards === -1 && back.px === 0, back);
  const five = run([notch, notch, notch, notch, notch]);
  check(`... five notches one after another: five cards`, five.cards === 5 && five.px === 0, five);
}
{
  const r = run([100, 100, -100]);
  check("two notches on and one back: one card on", r.cards === 1 && r.px === 0, r);
  const both = run([100, 200, 300]);
  check("notches the system gave two and three in one: that many cards", both.cards === 6 && both.px === 0, both);
  // (Firefox counts in lines: three to a notch, 40 px a line.)
  const lines = run([3 * 40, 3 * 40]);
  check("a wheel that counts in lines, three to a notch: a card each", lines.cards === 2, lines);
}

// A pad: a quick swipe, its steps growing and dying away, many of them 50 px and more. By its pixels - each of
// those steps moved the row a whole card.
{
  const flick = [3, 9, 22, 41, 58, 83, 117, 142, 168, 171, 160, 149, 133, 121, 110, 98, 92, 84, 77, 70, 64, 58, 53, 48, 44, 39, 33, 27, 20, 14, 9, 5, 2];
  const big = flick.filter((s) => s >= 50).length;
  const r = run(flick);
  check("a quick swipe on a pad: by its pixels, no card steps", r.cards === 0 && r.px === sum(flick), { ...r, pixels: sum(flick), wasCards: big, wasPx: big * PITCH });
  const up = run(flick.map((s) => -s));
  check("... and the other way", up.cards === 0 && up.px === -sum(flick), up);
  // A swipe that begins big (the finger already moving): one card at most beside its pixels.
  const hard = [64, 97, 131, 155, 148, 120, 101, 85, 66, 51, 37, 22, 10, 4];
  const h = run(hard);
  check("a swipe whose first step is a big one: a card for that one, the rest by its pixels", h.cards === 1 && h.px === sum(hard) - 64, h);
  const travel = h.cards * PITCH + h.px;
  check("... the row goes about as far as the swipe says (it went half as far again and more)", travel < sum(hard) + PITCH && hard.filter((s) => s >= 50).length * PITCH > 1.5 * sum(hard), { travel, pixels: sum(hard), was: hard.filter((s) => s >= 50).length * PITCH });
  const slow = run([4, 7, 12, 18, 25, 31, 28, 22, 15, 9, 4]);
  check("a slow swipe: by its pixels", slow.cards === 0 && slow.px === 175, slow);
  // Small steps first, then a big one as big as a notch: still the pad's.
  const mixed = run([12, 30, 100, 100, 100]);
  check("big steps after small ones in one turn: by their pixels", mixed.cards === 0 && mixed.px === 342, mixed);
}
// The wheel at rest, then turned again: a new turn, its notches counted afresh.
{
  const a = run([20, 35, 60, 44]);
  const b = run([100]);
  check("a notch after a pad's swipe has ended: one card", a.cards === 0 && b.cards === 1, { a, b });
}
if (failed) {
  console.log(`${failed} failed`);
  process.exit(1);
}
console.log("all passed");
