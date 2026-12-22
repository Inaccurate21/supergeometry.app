// Wing sections from the published four-digit series (NACA Report 460, 1933): "2412" - camber 2% of the chord, its
// highest point at 40% of it, 12% thick. A section for a wing, a propeller, a fan's blade, a fin.

export type V2 = [number, number];

/** Reads a four-digit code ("0012", "2412"): camber, where it is highest and thickness, as fractions of the chord. */
export function nacaCode(code: string): { m: number; p: number; t: number } | null {
  const s = code.trim();
  if (!/^\d{4}$/.test(s)) return null;
  const m = Number(s[0]) / 100;
  const p = Number(s[1]) / 10;
  const t = Number(s.slice(2)) / 100;
  if (!(t > 0)) return null;
  // (Camber without a place for its top - or a place without camber - is no section.)
  if ((m > 0) !== (p > 0)) return null;
  return { m, p, t };
}

/**
 * The section's outline: from the trailing edge along the top to the leading edge and back along the bottom to the
 * trailing edge again (its first and last points the same: the edge closed, sharp). The leading edge at (0, 0), the
 * chord along +x to `chord`, then turned by `turnDeg` round the leading edge and moved to `at`. Points close together
 * at the leading edge, where it bends most (cosine spacing): `n` a side.
 */
export function nacaPoints(code: string, chord: number, n = 40, turnDeg = 0, at: V2 = [0, 0]): V2[] | null {
  const c = nacaCode(code);
  if (!c || !(chord > 0)) return null;
  const { m, p, t } = c;
  const side = (x: number) => {
    // Thickness: the published polynomial, its last term -0.1036 so the trailing edge closes to a point.
    const yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
    let yc = 0;
    let dyc = 0;
    if (m > 0) {
      if (x < p) {
        yc = (m / (p * p)) * (2 * p * x - x * x);
        dyc = ((2 * m) / (p * p)) * (p - x);
      } else {
        yc = (m / (1 - p) ** 2) * (1 - 2 * p + 2 * p * x - x * x);
        dyc = ((2 * m) / (1 - p) ** 2) * (p - x);
      }
    }
    const th = Math.atan(dyc);
    return { up: [x - yt * Math.sin(th), yc + yt * Math.cos(th)] as V2, low: [x + yt * Math.sin(th), yc - yt * Math.cos(th)] as V2 };
  };
  const xs = Array.from({ length: n + 1 }, (_, i) => (1 - Math.cos((Math.PI * i) / n)) / 2);
  const top = xs.map((x) => side(x).up).reverse(); // trailing edge → leading edge
  const bottom = xs.slice(1).map((x) => side(x).low); // on from the leading edge → trailing edge
  const pts = [...top, ...bottom];
  // The trailing edge one point exactly.
  pts[pts.length - 1] = [pts[0][0], pts[0][1]];
  const a = (turnDeg * Math.PI) / 180;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  return pts.map(([x, y]) => [at[0] + chord * (x * ca - y * sa), at[1] + chord * (x * sa + y * ca)] as V2);
}
