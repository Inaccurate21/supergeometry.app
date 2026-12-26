// What takes from a fan's blades the lift each would have alone (duct.ts works a fan out from its blades, airflow.ts
// pushes the air with them): the ones beside it, and the air that slips round its end.

/**
 * How much of a lone thin blade's lift one has in a row of them (Weinig's exact answer for flat plates): `solidity` the
 * blade's width over the way to the next, `beta` its angle from the plane it turns in (rad). 1: far apart; blades close
 * together turn the air to go along them, however many more there are. Laid nearly flat and close they shut the way and
 * the formula runs off to no end: no more than half as much again is taken.
 */
export function rowLift(solidity: number, beta: number): number {
  if (!(solidity > 1e-6)) return 1;
  // (Its formula has the angle from the axis, and a number R > 1 that stands for how close they are: found by halving.)
  const s = Math.PI / 2 - Math.min(Math.PI / 2, Math.abs(beta)), c2 = 2 * Math.cos(2 * s);
  const root = (R: number) => Math.sqrt(Math.max(0, R ** 4 + c2 * R * R + 1));
  const close = (R: number) => (2 / Math.PI) * (Math.cos(s) * Math.log((root(R) + 2 * R * Math.cos(s)) / (R * R - 1)) + Math.sin(s) * Math.atan2(2 * R * Math.sin(s), root(R)));
  let lo = 0, hi = 60;
  // (ln(R − 1) from −30 to 30: the closer to 1, the closer together.)
  for (let k = 0; k < 60; k++) {
    const m = (lo + hi) / 2;
    if (close(1 + Math.exp(m - 30)) > solidity) lo = m;
    else hi = m;
  }
  const R = 1 + Math.exp((lo + hi) / 2 - 30);
  return Math.min(1.5, ((4 / (Math.PI * solidity)) * R) / Math.max(1e-9, root(R)));
}

/**
 * How much of its lift a blade keeps near its end (Prandtl): `past` = blades × (tip's radius − here's) / (2 × here's),
 * `sin` the sine of the air's angle to the plane the blades turn in. `open`: 1 with nothing round the blades' ends, 0
 * with a wall close round them (no air slips past).
 */
export function endLift(past: number, sin: number, open: number): number {
  if (!(open > 0)) return 1;
  const f = (2 / Math.PI) * Math.acos(Math.min(1, Math.exp(-past / Math.max(1e-3, Math.abs(sin)))));
  return 1 - open * (1 - f);
}
