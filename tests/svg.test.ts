// Run: npx tsx tests/svg.test.ts - SVG → sketch curves.
import assert from "node:assert/strict";
import { parseSVG } from "../src/io/svg";
import { arrangement } from "../src/sketch/regions";

const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const checks: [string, () => string][] = [
  ["mm units from width + viewBox; rect / circle become those shapes", () => {
    const { entities, size } = parseSVG(`<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="50mm" viewBox="0 0 200 100">
      <rect x="10" y="10" width="80" height="40"/><circle cx="150" cy="50" r="20"/></svg>`);
    const kinds = entities.map((e) => e.kind).sort().join(",");
    assert.equal(kinds, "circle,rect");
    const r = entities.find((e) => e.kind === "rect") as any;
    const c = entities.find((e) => e.kind === "circle") as any;
    // 200 user units = 100 mm → 0.5 mm each.
    assert.ok(near(r.w, 40) && near(r.h, 20) && near(c.radius, 10), JSON.stringify([r, c]));
    assert.equal(arrangement(entities).regions.length, 2);
    return `size ${size.map((v) => v.toFixed(1)).join(" × ")} mm`;
  }],
  ["path with lines, a cubic, an arc and close → one closed region", () => {
    const { entities } = parseSVG(`<svg viewBox="0 0 100 100" width="100mm">
      <path d="M10 10 H60 C80 10 90 30 90 50 A40 40 0 0 1 50 90 L10 90 Z"/></svg>`);
    const kinds = entities.map((e) => e.kind);
    assert.ok(kinds.includes("spline") && kinds.includes("arc") && kinds.includes("line"), kinds.join());
    const regions = arrangement(entities).regions;
    assert.equal(regions.length, 1);
    return `${entities.length} curves, area ${regions[0].area.toFixed(0)} mm²`;
  }],
  ["relative commands, implicit repeats, groups with transforms; y flips up", () => {
    const { entities } = parseSVG(`<svg width="100px" height="100px">
      <g transform="translate(10,0)"><path d="m0,0 l10,0 0,10 -10,0 z"/></g></svg>`);
    assert.equal(entities.length, 4);
    // A 10 px square → 2.646 mm; the drawing is centred on the origin.
    const xs = entities.flatMap((e: any) => [e.a[0], e.b[0]]);
    assert.ok(near(Math.max(...xs) - Math.min(...xs), (10 * 25.4) / 96), String(xs));
    assert.equal(arrangement(entities).regions.length, 1);
    return "ok";
  }],
  ["text is skipped with a clear message when nothing else is there", () => {
    assert.throws(() => parseSVG(`<svg><text x="0" y="10">Hi</text></svg>`), /converted to paths/);
    return "ok";
  }],
  ["arc flags written together (minified: a10 10 0 0110 10) read as with spaces", () => {
    const spaced = parseSVG(`<svg viewBox="0 0 100 100" width="100mm"><path d="M0 0 a10 10 0 0 1 10 10 l0 20 z"/></svg>`);
    const packed = parseSVG(`<svg viewBox="0 0 100 100" width="100mm"><path d="M0 0a10 10 0 0110 10l0 20z"/></svg>`);
    const comma = parseSVG(`<svg viewBox="0 0 100 100" width="100mm"><path d="M0,0a10,10,0,0,1,10,10l0,20z"/></svg>`);
    const show = (r: ReturnType<typeof parseSVG>) => `${r.entities.map((e) => e.kind).join(",")} ${r.size.map((v) => v.toFixed(3)).join("x")}`;
    assert.equal(show(packed), show(spaced));
    assert.equal(show(comma), show(spaced));
    return show(packed);
  }],
  ["a shape drawn again with <use> (a clone, a symbol) comes in each time it is drawn", () => {
    const { entities, size } = parseSVG(`<svg viewBox="0 0 100 100" width="100mm"><defs><rect id="r" width="10" height="10"/>
      <symbol id="s" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50"/></symbol></defs>
      <use href="#r" x="20"/><use xlink:href="#r" x="50"/><use href="#s" x="20" y="40" width="20" height="20"/><use href="#missing"/></svg>`);
    assert.equal(entities.map((e) => e.kind).sort().join(","), "circle,rect,rect");
    const c = entities.find((e) => e.kind === "circle") as any;
    assert.ok(near(c.radius, 10) && near(size[0], 40) && near(size[1], 60), JSON.stringify([c, size]));
    // One that draws the group it is in: drawn no further.
    const loop = parseSVG(`<svg viewBox="0 0 100 100" width="100mm"><g id="g"><rect width="10" height="10"/><use href="#g" x="20"/></g></svg>`);
    assert.ok(loop.entities.length <= 2);
    return `${entities.length} curves, ${size.map((v) => v.toFixed(1)).join(" x ")} mm`;
  }],
  ["character references in values (&#10; line breaks) and a > inside a value", () => {
    const area = (body: string) => arrangement(parseSVG(`<svg width="100mm" height="100mm" viewBox="0 0 100 100">${body}</svg>`).entities).regions.map((r) => r.area);
    const a = area(`<path d="M0 0&#10;L10 0&#xA;L10 10&#10;L0 10Z"/>`);
    const b = area(`<polygon points="0,0&#10;10,0&#10;10,10&#10;0,10"/>`);
    const c = area(`<rect data-note="a &gt; b > c" width="4" height="4"/>`);
    assert.ok(a.length === 1 && near(a[0], 100, 1e-6), JSON.stringify(a));
    assert.ok(b.length === 1 && near(b[0], 100, 1e-6), JSON.stringify(b));
    assert.ok(c.length === 1 && near(c[0], 16, 1e-6), JSON.stringify(c));
    return "squares of 100, 100 and 16 mm²";
  }],
  ["an svg inside the drawing fits its viewBox into its width and height", () => {
    const one = (inner: string) => {
      const { entities } = parseSVG(`<svg width="100mm" height="100mm" viewBox="0 0 100 100">${inner}<rect x="50" y="0" width="1" height="1"/></svg>`);
      const big = arrangement(entities).regions.map((r) => r.area).sort((p, q) => q - p);
      return { area: big[0], entities };
    };
    // 10 units across drawn 20 wide: twice the size.
    const a = one(`<svg x="10" y="10" width="20" height="20" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>`);
    assert.ok(near(a.area, 400, 1e-6), String(a.area));
    // Not the same proportions: the same scale both ways (the smaller), centred; or stretched with "none".
    const b = one(`<svg width="40" height="20" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>`);
    assert.ok(near(b.area, 400, 1e-6), String(b.area));
    const c = one(`<svg width="40" height="20" viewBox="0 0 10 10" preserveAspectRatio="none"><rect width="10" height="10"/></svg>`);
    assert.ok(near(c.area, 800, 1e-6), String(c.area));
    // Centred: the 20 x 20 square sits from 10 to 30 across, the 1 x 1 at 50 to 51 - 41 wide together.
    const r = b.entities.filter((e: any) => e.kind === "rect") as any[];
    const xs = r.flatMap((e) => [e.center[0] - e.w / 2, e.center[0] + e.w / 2]);
    assert.ok(near(Math.max(...xs) - Math.min(...xs), 41, 1e-6), JSON.stringify(xs));
    // No width and height: as before, only moved by x and y.
    const d = one(`<svg x="5" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>`);
    assert.ok(near(d.area, 100, 1e-6), String(d.area));
    return "400, 400, 800, 100 mm²";
  }],
];
let failed = 0;
for (const [name, fn] of checks) {
  try {
    console.log("ok  ", name, "-", fn());
  } catch (e) {
    failed++;
    console.log("FAIL", name, "-", e instanceof Error ? e.message : e);
  }
}
process.exit(failed ? 1 : 0);
