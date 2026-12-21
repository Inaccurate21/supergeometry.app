// Run: npx tsx tests/units.test.ts - what a size field accepts.
import "./clock";
import { evaluate, fmtDeg, isValue, setDegreeSource, setUnits, setVariables, UNIT_MM, withUnitOf } from "../src/units";

let failed = 0;
const near = (a: number | null, b: number) => a !== null && Math.abs(a - b) < 1e-9;
function check(text: string, kind: "length" | "number" | "angle", want: number | null): void {
  const got = evaluate(text, kind);
  const ok = want === null ? got === null : near(got, want);
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", `${kind} "${text}" = ${got} (want ${want})`);
}

setVariables([{ name: "af", expr: "36 mm" }, { name: "tilt", expr: "30 deg" }]);
check("36/sqrt(3)", "length", 36 / Math.sqrt(3)); // a hex's corner radius from its size across the flats
check("af/sqrt(3)", "length", 36 / Math.sqrt(3));
check("2^3", "number", 8);
check("2^3^2", "number", 512); // right to left
check("-2^2", "number", -4); // the power first, then the sign
check("-2^2", "length", -4);
check("2^-1", "number", 0.5);
check("3 - -2^2", "number", 7);
check("3*2^2", "length", 12);
check("10*sin(30)", "length", 5); // degrees
check("cos(60)", "number", 0.5);
check("abs(-4)", "length", 4);
check("2*pi", "number", 2 * Math.PI);
check("1in + 1", "length", 26.4);
check("sqrt 3", "length", null); // needs its brackets
check("sqrt(3", "length", null);
check("nope(3)", "length", null);
check("5,5", "length", 5.5); // a decimal comma
check("0,125", "length", 0.125); // no thousands start with a 0: a decimal comma (it was refused)
check("-0,375", "length", -0.375);
check("1,5+0,125", "length", 1.625);
check("1,250", "length", null); // one and a quarter, or twelve hundred and fifty?
check("10,125", "length", null);
check("1,000", "length", null); // one, or a thousand? not guessed
check("+5", "length", 5);
check("5.", "length", 5); // a dot typed, nothing after it yet
check("2^1000", "length", null); // no size is that big
check("tilt", "angle", 30); // a variable that is an angle, in an angle box
check("30°", "angle", 30);
check("30 deg", "length", null);

// More functions: whole numbers, the angle of a slope, the smaller and the larger of several.
check("floor(7.9)", "number", 7);
check("ceil(7.1)", "number", 8);
check("round(7.5)", "number", 8);
check("floor(120 / 25)", "number", 4); // how many 25s fit in 120
check("floor(0.3 * 10)", "number", 3); // 2.9999999999999996 is 3
check("atan(1)", "angle", 45);
check("asin(0.5)", "angle", 30);
check("acos(0.5)", "angle", 60);
check("min(3, 8, 5)", "length", 3);
check("max(3; 8; 5)", "length", 8);
check("max(1,5)", "length", 5); // a comma parts the values here, it is no decimal comma
check("min(af, 20) / 2", "length", 10);
check("min(3)", "length", 3);
check("floor(3, 4)", "length", null); // one value only

// A long chain of variables, each built on the one before: it stopped at eight deep.
setVariables(Array.from({ length: 40 }, (_, i) => ({ name: `v${i}`, expr: i ? `v${i - 1} + 1` : "1" })));
check("v39", "length", 40);
check("v39 * 2 - v0", "length", 79);
// Each used twice by the next, twenty deep: a million readings if each is read again every time.
setVariables(Array.from({ length: 30 }, (_, i) => ({ name: `d${i}`, expr: i ? `d${i - 1} / 2 + d${i - 1} / 2` : "8" })));
const t0 = performance.now();
check("d29", "length", 8);
const took = performance.now() - t0;
if (took > 200) failed++;
console.log(took > 200 ? "FAIL" : "ok  ", `thirty deep, each used twice: ${took.toFixed(1)} ms`);
// A circle of them is refused, not followed for ever.
setVariables([{ name: "a", expr: "b + 1" }, { name: "b", expr: "c * 2" }, { name: "c", expr: "a" }, { name: "ok", expr: "5" }]);
check("a", "length", null);
check("ok + 1", "length", 6);
setVariables([{ name: "s", expr: "s" }]);
check("s", "length", null);
// What it knows of one set of variables is not kept for the next.
setVariables([{ name: "w", expr: "10" }]);
check("w * 2", "length", 20);
setVariables([{ name: "w", expr: "15" }]);
check("w * 2", "length", 30);
// Units: a variable with its unit means the same whatever unit is in use; one without is in that unit.
setUnits("in");
setVariables([{ name: "wall", expr: "2 mm" }, { name: "n", expr: "4" }, { name: "len", expr: "3" }]);
check("wall", "length", 2);
check("wall * 2", "length", 4);
check("2 * wall", "length", 4);
check("len", "length", 76.2);
check("len / 2", "length", 38.1);
check("len * n", "length", 304.8);
check("n", "number", 4);
check("n + 1", "number", 5);
check("sqrt(16)", "length", 4 * 25.4);
check("max(1, 2)", "length", 2 * 25.4);
setUnits("mm");
check("len", "length", 3); // read again for the unit now in use
// A fraction with a unit after it is that much of the unit: 3/8in is three eighths of an inch (it was 3 mm over
// 3/8 of an inch, 0.0148 mm).
check("1/2in", "length", 12.7);
check("3/8in", "length", 9.525);
check("sqrt(4)*3/8in", "length", 19.05);
check("3/-8in", "length", -9.525);
check("pi/8in", "length", (Math.PI / 8) * 25.4);
check('3/8"', "length", 9.525);
check("1/2 in", "length", 12.7);
check("10mm/2", "length", 5);
setUnits("in");
check("1/2mm", "length", 0.5);
check("1/2in", "length", 12.7);
check("1/2", "length", 12.7);
setUnits("mm");
// With a sign before it too: the number pad's minus key puts one before the whole value, and -3/8in was 3 mm over 8
// inches (-0.0148 mm, and -14764 mm in a metre project).
setVariables([{ name: "x", expr: "-3/8in" }]);
for (const u of ["mm", "cm", "m", "in", "ft"] as const) {
  setUnits(u);
  const k = UNIT_MM[u];
  check("-3/8in", "length", -9.525);
  check("- 3/8in", "length", -9.525);
  check("+3/8in", "length", 9.525);
  check("--3/8in", "length", 9.525);
  check('-3/8"', "length", -9.525);
  check("-3/8in+1", "length", -9.525 + k);
  check("-3/8in*2", "length", -19.05);
  check("-3/8 in + 1/2 in", "length", 3.175);
  check("5--3/8in", "length", 5 * k + 9.525);
  check("-x", "length", 9.525);
  check("0-3/8in", "length", -9.525);
  check("-(3/8in)", "length", -9.525);
  check("1-3/8in", "length", k - 9.525);
  check("-1/2ft", "length", -152.4);
  check("-3/4cm", "length", -7.5);
  check("-1/2mm", "length", -0.5);
  check("-3/8", "length", -0.375 * k); // no unit after it: the project's
  check("-30/2", "angle", -15);
  check("-30/2", "number", -15);
  check("-1/2in", "number", -1 / 2 / 25.4); // a plain number: a length in it is in mm, as before
  // Plain numbers times or over each other before the fraction: the unit is the whole run's (2*3/8in was 6 mm over
  // 8 inches in a millimetre project, 0.03 mm).
  check("2*3/8in", "length", 19.05);
  check("2 * 3/8 in", "length", 19.05);
  check("-2*3/8in", "length", -19.05);
  check("3/4/2in", "length", 9.525);
  check("4/2*3/8in", "length", 19.05);
  check("2*3in/8", "length", 19.05);
  check("2*3/8", "length", 0.75 * k);
  check("x*2/8in", "length", (-19.05 * k) / 203.2); // a length on the left, not a fraction: as before
  // A minus after the times, or plain numbers in brackets, are plain too (both were 0.03 mm).
  check("2*-3/8in", "length", -19.05);
  check("(2*3)/8in", "length", 19.05);
  check("(1+2)*2/8in", "length", 19.05);
  check("2^2/8in", "length", 12.7); // a power of plain numbers is plain too (it was 0.02 mm)
  check("(2)^2/8in", "length", 12.7);
  check("2*2^2/8in", "length", 25.4);
  check("(1in)/8in", "length", (25.4 * k) / 203.2); // a length in the bracket: as before
}
setUnits("mm");

// A project with an angle variable ("30 deg"): it and the others are values (one changed on the model was refused).
setVariables([{ name: "a", expr: "30 deg" }, { name: "w", expr: "12" }]);
{
  const ok = isValue("30 deg") && isValue("w * 2") && !isValue("w deg");
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", "30 deg and w * 2 are values, w deg is not");
}
setVariables([]);

// A plain number typed for a value with a unit keeps that unit, with a decimal comma too ("3,5" for "2 in" in a
// millimetre project was 3.5 mm).
for (const [typed, was, want] of [
  ["300", "220 mm", "300 mm"],
  ["3,5", "2 in", "3,5 in"],
  ["5.", "2 in", "5. in"],
  ["-0,5", "2,5 in", "-0,5 in"],
  ["w*2", "2 in", "w*2"],
  ["3,5", "12", "3,5"],
]) {
  const got = withUnitOf(typed, was);
  const ok = got === want;
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", `"${typed}" for "${was}" = "${got}" (want "${want}")`);
}

// Typed while dragging: a comma is read as in a value box (it was made a point: min(10,20) was 10.2, and 1,000
// finished as 1).
(globalThis as { document?: unknown }).document ??= { querySelectorAll: () => [], addEventListener() {} };
const { DragTyping } = await import("../src/tools/dragTyping");
for (const [typed, want, finished] of [
  ["5,5", 5.5, true],
  ["5,", 5, true],
  ["min(10,20)", 10, true],
  ["0,125", 0.125, true],
  ["1,000", null, false],
] as const) {
  const t = new DragTyping({ ui: { setLabel() {} } } as never);
  let got: number | null = null;
  let done = false;
  const target = { kind: "length" as const, apply: (v: number) => (got = v), commit: () => (done = true), cancel: () => (got = null) };
  for (const k of typed) t.key({ key: k } as KeyboardEvent, target);
  const value = t.text === typed && (want === null ? evaluate(typed) === null : near(got, want));
  t.key({ key: "Enter" } as KeyboardEvent, target);
  const ok = value && done === finished;
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", `dragging, "${typed}" typed = ${got}, Enter finishes: ${done} (want ${want}, ${finished})`);
}

// Feet and inches written the usual ways: the two added (1'-6" was a foot less six inches, the others refused).
for (const u of ["in", "mm"] as const) {
  setUnits(u);
  check(`1'-6"`, "length", 18 * 25.4);
  check(`5'6"`, "length", 66 * 25.4);
  check(`5' 6"`, "length", 66 * 25.4);
  check(`5 ft 6 in`, "length", 66 * 25.4);
  check(`5ft 6.5in`, "length", 66.5 * 25.4);
  check(`1 1/2"`, "length", 1.5 * 25.4);
  check(`2 3/8 in`, "length", 2.375 * 25.4);
  check(`5' 6 1/2"`, "length", 66.5 * 25.4);
  check(`5'-6 1/2"`, "length", 66.5 * 25.4);
  check(`1' 1/2"`, "length", 12.5 * 25.4);
  check(`-1 1/2"`, "length", -1.5 * 25.4);
  check(`2 * 1'-6"`, "length", 36 * 25.4);
  check(`1'-6" + 1"`, "length", 19 * 25.4);
  // (As they were: a minus with a space before it, a lone fraction, feet alone, a sum written out.)
  check(`5' - 6"`, "length", 54 * 25.4);
  check(`3/8"`, "length", 0.375 * 25.4);
  check(`2'`, "length", 24 * 25.4);
  check(`1' + 6"`, "length", 18 * 25.4);
  check(`1/2" + 1/4"`, "length", 0.75 * 25.4);
  check(`min(1 in, 2 in)`, "length", 25.4);
}
// Sizes shown in inches are rounded as written: 3/16 in came out of the mm as 0.18749999 and showed as 0.187 in.
{
  const { fmtLen } = await import("../src/units");
  setUnits("in");
  const shown = [3 / 16, 1 / 16, 5 / 16, 1 / 8].map((x) => fmtLen(x * 25.4)).join();
  const ok = shown === "0.188 in,0.063 in,0.313 in,0.125 in";
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", `3/16, 1/16, 5/16, 1/8 in shown as ${shown}`);
}
setUnits("mm");
check("10 - 1/2", "length", 9.5);
check("10-1/2", "length", 9.5);
check("1 1/2", "length", null);

// The grid a sketch snaps to: its squares in the project's unit (an inch project's were 1, 5 or 10 mm).
{
  const { Vector3 } = await import("three");
  const { AdaptiveGrid } = await import("../src/view/grid");
  const grid = new AdaptiveGrid();
  const at = (u: "mm" | "in", perPixel: number) => {
    setUnits(u);
    grid.update(perPixel, new Vector3(), 100);
    return { step: grid.step, mid: (grid as unknown as { material: { uniforms: { uMid: { value: number } } } }).material.uniforms.uMid.value };
  };
  for (const [perPixel, step, mid] of [[0.02, 0.254, 2.54], [0.1, 1.27, 2.54], [0.3, 12.7, 25.4], [2, 25.4, 254]] as const) {
    const g = at("in", perPixel);
    const ok = Math.abs(g.step - step) < 1e-9 && Math.abs(g.mid - mid) < 1e-9;
    if (!ok) failed++;
    console.log(ok ? "ok  " : "FAIL", `inch project, ${perPixel} mm a pixel: squares ${g.step} mm, stronger lines ${g.mid} mm (want ${step}, ${mid})`);
  }
  const g = at("mm", 0.3);
  const ok = g.step === 5 && g.mid === 10;
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", `mm project: squares ${g.step} mm, stronger lines ${g.mid} mm (want 5, 10)`);
  // Locked: at 0.1 in (the squares an inch project showed when it was locked) the stronger lines every inch, on the
  // squares' lines (they were every 10 mm, between them); at 5 mm, a size of mm, every 10 mm as before; in a mm project
  // at 1 and 2.5 mm, every 10 mm as before.
  grid.locked = true;
  const locked = ([["in", 2.54, 25.4], ["in", 5, 10], ["mm", 1, 10], ["mm", 2.5, 10]] as const).map(([u, s, want]) => {
    grid.lockedStep = s;
    return [at(u, 0.3).mid, want];
  });
  grid.locked = false;
  const lok = locked.every(([a, b]) => Math.abs(a - b) < 1e-9);
  if (!lok) failed++;
  console.log(lok ? "ok  " : "FAIL", `locked grid: stronger lines ${locked.map(([a, b]) => `${a} (want ${b})`).join(", ")}`);
  setUnits("mm");
}
// The steps a dragged size goes in (an extrude, a round, a move): in the project's unit too.
{
  const { niceStep } = await import("../src/geom");
  for (const [u, raw, want] of [["in", 1, 1.27], ["in", 10, 12.7], ["in", 40, 25.4], ["mm", 1, 1], ["mm", 4, 5]] as const) {
    setUnits(u);
    const got = niceStep(raw);
    const ok = Math.abs(got - want) < 1e-9;
    if (!ok) failed++;
    console.log(ok ? "ok  " : "FAIL", `${u} project, a drag step near ${raw} mm: ${got} mm (want ${want})`);
  }
  setUnits("mm");
}

// Angles as Settings › Degrees shows them: decimal, or degrees and minutes (and seconds where the minutes are not whole).
{
  const want: [number, string, string][] = [[27.25, "27.25°", "27° 15′"], [1.5, "1.5°", "1° 30′"], [90, "90°", "90°"], [12.345, "12.35°", "12° 20′ 42″"], [-45.5, "-45.5°", "−45° 30′"]];
  for (const [v, dec, frac] of want) {
    setDegreeSource(() => "decimal");
    const a = fmtDeg(v);
    setDegreeSource(() => "fractional");
    const b = fmtDeg(v);
    const ok = a === dec && b === frac;
    if (!ok) failed++;
    console.log(ok ? "ok  " : "FAIL", `${v}° shown "${a}" / "${b}" (want "${dec}" / "${frac}")`);
  }
  setDegreeSource(() => "decimal");
}

process.exit(failed ? 1 : 0);
