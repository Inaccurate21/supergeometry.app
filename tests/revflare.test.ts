// Run: npx tsx tests/revflare.test.ts - Revolve's "Widens by": a coil on a cone, a flat spiral, and what is refused.
import { check, circle, done, profile, sketch, XZ, after, volume } from "./kit";

const PI = Math.PI;
// A disc r 1 in the XZ plane, 15 mm out from the Z axis.
const c = circle("c", 15, 0, 1);
const s = sketch("s", XZ(), [c]);
const turn = (more: Record<string, unknown>) => ({ id: "r", name: "Revolve", type: "revolve", source: profile("s", [c]), axis: { origin: [0, 0, 0], dir: [0, 0, 1] }, angle: 3 * 360, mode: "new", ...more }) as any;
const vol = async (more: Record<string, unknown>) => {
  const { body, errors } = await after([s, turn(more)]);
  return { v: volume(body), errors };
};
const want = (flare: number) => PI * 2 * PI * 3 * (15 + flare / 2);
for (const [name, more] of [["a coil on a cone", { travel: 18, flare: 6 }], ["…narrowing", { travel: 18, flare: -9 }], ["a flat spiral", { flare: 15 }]] as const) {
  const r = await vol(more);
  check(`${name}: the section's area times the way round`, !r.errors.length && Math.abs(r.v / want(more.flare) - 1) < 6e-3, [r.v, want(more.flare), r.errors]);
}
const past = await vol({ travel: 18, flare: -14.5 });
check("winding in past the axis is refused, and said", past.errors.some((e) => /past the axis/.test(e)), past);
const plain = await vol({ travel: 18 });
check("without it the coil as before", Math.abs(plain.v / want(0) - 1) < 1e-4, [plain.v, want(0)]);
const still = await vol({ angle: 720 });
check("two turns with neither: still refused", still.errors.length > 0, still.errors);
done();
