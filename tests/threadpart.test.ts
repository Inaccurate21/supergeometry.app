// Run: npx tsx tests/threadpart.test.ts
// A thread on part of a round face: a rod 20 across, 30 long, threaded 12 of it - from the low end, from the high end
// with an offset. It takes as much as 12/30 of the whole thread, within a few per cent for where its ends stop (a V swept round the axis takes its area per length),
// the grooves only where asked (the rest of the rod's side still the plain round, at its full radius), sound. A
// cosmetic one drawn only along its stretch; a length past the face is refused with a word.
import { after, bodies, check, cylinder, done, health, volume } from "./kit";
import { makeBox, type Shape3D } from "replicad";
import type { Feature } from "../src/doc/types";
import { cosmeticMarks } from "../src/kernel/engine";

const B = (id: string) => bodies().get(id) as Shape3D;
const rod = cylinder("rod", 10, 30, 0, 0, 0);
const first = await after(rod);
const side = first.r.bodies.find((b) => b.id === "rod")!.faces.find((f) => f.type === "CYLINDRE")!;
const thread = (extra: object = {}): Feature => ({ id: "thr", name: "Thread", type: "thread", face: { body: "rod", center: side.center, normal: side.normal, area: side.area }, pitch: 2, ...extra }) as Feature;
const plain = Math.PI * 100 * 30;
const vol = (s: Shape3D) => volume(s);
/** Whether the rod's side at height z is grooved: a slice 0.4 thick there holds less than the plain rod's. */
const grooved = (s: Shape3D, z: number) => {
  const slab = makeBox([-15, -15, z - 0.2], [15, 15, z + 0.2]);
  const v = volume(s.clone().intersect(slab) as Shape3D);
  return v < Math.PI * 100 * 0.4 * 0.995;
};

let r = await after([...rod, thread()]);
const full = plain - vol(B("rod"));
check("the whole rod threaded: cut, sound", !r.errors.length && full > 0 && health(B("rod")).healthy, `${full.toFixed(1)} mm³ ${r.errors.join("; ")}`);

r = await after([...rod, thread({ length: 12 })]);
const low = plain - vol(B("rod"));
check(`12 of 30 from the low end: takes ${low.toFixed(0)} mm³, 12/30 of the whole's ${full.toFixed(0)} (within 8%)`, !r.errors.length && Math.abs(low / full - 0.4) < 0.4 * 0.08 && health(B("rod")).healthy, r.errors.join("; "));
check("from the low end: grooved at z 6, plain at z 20", grooved(B("rod"), 6) && !grooved(B("rod"), 20));

r = await after([...rod, thread({ length: 12, offset: 3, from: "high" })]);
const high = plain - vol(B("rod"));
// (Inside the face its two ends stop short in the round, where from the rod's end the groove runs out past it: up to
// a few per cent less.)
check(`12 of 30 from the high end, 3 in: takes ${high.toFixed(0)} mm³, 12/30 of the whole's (within 10%)`, !r.errors.length && Math.abs(high / full - 0.4) < 0.4 * 0.1 && health(B("rod")).healthy, r.errors.join("; "));
check("from the high end 3 in: plain at z 5 and at z 28.5, grooved at z 21", !grooved(B("rod"), 5) && !grooved(B("rod"), 28.5) && grooved(B("rod"), 21));

r = await after([...rod, thread({ length: 12, cosmetic: true })]);
const marks = cosmeticMarks([...rod, thread({ length: 12, cosmetic: true })], bodies());
const zs = marks.length ? Array.from(marks[0].segs).filter((_, i) => i % 3 === 2) : [];
check(`cosmetic, 12 from the low end: drawn from z ${Math.min(...zs).toFixed(2)} to ${Math.max(...zs).toFixed(2)}`, zs.length > 0 && Math.min(...zs) > -0.01 && Math.abs(Math.max(...zs) - 12) < 0.01);

r = await after([...rod, thread({ length: 12, offset: 31 })]);
check(`a length and offset past the face: refused - "${r.errors.join("; ")}"`, r.errors.length > 0 && /nothing of the face/.test(r.errors.join()));

done();
