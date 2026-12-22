// Run: npx tsx tests/svg.test.ts - SVG → sketch curves.
import assert from "node:assert/strict";
import { parseSVG } from "../src/io/svg";
import { arrangement } from "../src/sketch/regions";

const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const checks: [string, () => string][] = [
  ["a very big drawing: every point of it comes in", () => {
    // (Refused with an error of the browser's own: more points than one call takes.)
    const n = 130000;
    const pts = Array.from({ length: n }, (_, i) => `${(i % 1000) / 10} ${Math.floor(i / 1000) / 2}`);
    const poly = parseSVG(`<svg viewBox="0 0 100 100" width="100mm"><polyline points="${pts.join(" ")}" fill="none"/></svg>`);
    const path = parseSVG(`<svg viewBox="0 0 100 100" width="100mm"><path d="M${pts.join(" L")}" fill="none"/></svg>`);
    for (const { size } of [poly, path]) assert.ok(near(size[0], 99.9) && near(size[1], 64.5), size.join());
    return `${n} points`;
  }],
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
  ["an arc of an ellipse comes in as that part of the ellipse, its ends on the path's, the drawing as big as it is", () => {
    // Half of an ellipse 200 x 100 closed by its long axis. It was a spline through five points a quarter: its area
    // 0.35% short, its curve over 1 mm off.
    for (const [turn, off] of [["", [0, -50]], ["rotate(90)", [-50, 0]]] as [string, [number, number]][]) {
      const { entities, size } = parseSVG(`<svg width="400mm" viewBox="-200 -200 400 400"><path transform="${turn}" d="M100 0 A100 50 0 0 1 -100 0 Z"/></svg>`);
      const el = entities.find((e) => e.kind === "ellipse") as any;
      const ln = entities.find((e) => e.kind === "line") as any;
      assert.ok(el && ln && near(el.rx, 100) && near(el.ry, 50) && near(Math.abs(el.sweep), Math.PI), JSON.stringify(entities));
      const at = (t: number) => {
        const [x, y] = [el.rx * Math.cos(t), el.ry * Math.sin(t)];
        return [el.center[0] + x * Math.cos(el.rotation) - y * Math.sin(el.rotation), el.center[1] + x * Math.sin(el.rotation) + y * Math.cos(el.rotation)];
      };
      const ends = [at(el.a0), at(el.a0 + el.sweep)];
      const meet = (p: number[], q: number[]) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-9;
      assert.ok((meet(ends[0], ln.a) && meet(ends[1], ln.b)) || (meet(ends[0], ln.b) && meet(ends[1], ln.a)), JSON.stringify({ ends, ln }));
      const mid = at(el.a0 + el.sweep / 2);
      const lm = [(ln.a[0] + ln.b[0]) / 2, (ln.a[1] + ln.b[1]) / 2];
      assert.ok(near(mid[0] - lm[0], off[0], 1e-6) && near(mid[1] - lm[1], off[1], 1e-6), JSON.stringify({ mid, lm, turn }));
      const want = turn ? [50, 200] : [200, 50];
      assert.ok(near(size[0], want[0], 1e-6) && near(size[1], want[1], 1e-6), JSON.stringify(size));
    }
    return "exact both ways round";
  }],
  ["lengths with a unit inside shapes (width=\"10mm\") are that long, as a browser draws them", () => {
    // A drawing in pixels (no viewBox): a 10 x 5 mm rect, a circle of radius 0.5 in, a line 72 pt long.
    const { entities } = parseSVG(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400">
      <rect x="0" y="0" width="10mm" height="5mm"/><circle cx="2cm" cy="2cm" r="0.5in"/><line x1="0" y1="300" x2="72pt" y2="300"/></svg>`);
    const r = entities.find((e) => e.kind === "rect") as any;
    const c = entities.find((e) => e.kind === "circle") as any;
    const l = entities.find((e) => e.kind === "line") as any;
    assert.ok(near(r.w, 10) && near(r.h, 5) && near(c.radius, 12.7) && near(Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]), 25.4), JSON.stringify([r?.w, r?.h, c?.radius, l]));
    // In a drawing whose user unit is a millimetre, "10mm" is still 10 mm in CSS pixels: 37.8 user units.
    const mm = parseSVG(`<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="100mm" viewBox="0 0 100 100"><rect width="1in" height="10"/></svg>`).entities[0] as any;
    assert.ok(near(mm.w, 96) && near(mm.h, 10), JSON.stringify(mm));
    return "10 x 5 mm, r 12.7, 25.4 long";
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
