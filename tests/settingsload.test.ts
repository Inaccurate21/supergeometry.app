// Run: npx tsx tests/settingsload.test.ts
// Settings saved as something other than an object (null, a number - a damaged store): the app starts with the
// usual settings. ("null" threw as the settings were read, and the app did not start at all.)
import { check, done } from "./kit";

for (const text of ["null", "3", '"x"', "[]", "{broken"]) {
  const stored: Record<string, string> = { "supergeometry.settings.v1": text };
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => stored[k] ?? null, setItem: (k: string, v: string) => (stored[k] = v), removeItem() {} };
  let got: unknown = null;
  try {
    const { settings } = await import(`../src/settings.ts?${encodeURIComponent(text)}`);
    got = settings.value.snap && typeof settings.value.gridStep === "number" ? "ok" : settings.value;
  } catch (e) {
    got = (e as Error).message;
  }
  check(`settings saved as ${text}: the usual ones`, got === "ok", got);
}
// One setting damaged alone (null, a word for a number, a mode the app doesn't have): that one is its usual value, the
// others as saved. (A locked grid size of null or 0 put every point drawn on the grid at no place at all.)
const usual: Record<string, unknown> = { gridStep: 1, zebraStripes: 16, curvatureRadius: 10, overhangAngle: 45, shader: "shaded", analysis: "none", zebraDirection: "vertical", sketchAnchor: "first", degrees: "decimal", numpad: false, showGrid: true }; // (Here the numpad starts as the device is: off where there is no touch screen.)
let k = 0;
for (const [key, bad] of [["gridStep", null], ["gridStep", 0], ["gridStep", -5], ["gridStep", "abc"], ["gridStep", {}], ["zebraStripes", null], ["curvatureRadius", "big"], ["overhangAngle", []], ["shader", "glass"], ["shader", 3], ["analysis", "foo"], ["zebraDirection", null], ["sketchAnchor", true], ["degrees", "dms"], ["numpad", "yes"], ["showGrid", null]] as [string, unknown][]) {
  const stored: Record<string, string> = { "supergeometry.settings.v1": JSON.stringify({ version: 7, gridLocked: true, showAxes: false, [key]: bad }) };
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => stored[k] ?? null, setItem: (k: string, v: string) => (stored[k] = v), removeItem() {} };
  const { settings } = await import(`../src/settings.ts?one${k++}`);
  const v = settings.value as unknown as Record<string, unknown>;
  check(`${key} saved as ${JSON.stringify(bad)}: its usual value, the others kept`, v[key] === usual[key] && v.gridLocked === true && v.showAxes === false, [v[key], v.gridLocked, v.showAxes]);
}
{
  const stored: Record<string, string> = { "supergeometry.settings.v1": JSON.stringify({ version: 7, snap: { grid: false, guideLines: "no", points3d: null } }) };
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => stored[k] ?? null, setItem: (k: string, v: string) => (stored[k] = v), removeItem() {} };
  const { settings } = await import(`../src/settings.ts?snap`);
  const s = settings.value.snap;
  check("snapping switches saved as words or null: those on, as usual; one saved off stays off", s.grid === false && s.guideLines === true && s.points3d === true, s);
}
done();
