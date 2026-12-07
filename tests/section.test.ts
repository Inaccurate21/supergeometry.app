// Run: npx tsx tests/section.test.ts - Section View's cut: where it is, which way it faces, what its buttons keep.
import { sectionPlane, SectionTool, turnSection, type SectionState } from "../src/tools/section";

let failed = 0;
function check(what: string, ok: boolean, got?: unknown): void {
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", what, got === undefined ? "" : JSON.stringify(got));
}
const near = (a: number[], b: number[]) => a.every((x, i) => Math.abs(x - b[i]) < 1e-9);

// The cut's plane: the offset along the plane's normal, the flip turning only the side that is cut away.
const base: SectionState = { plane: { origin: [0, 0, 5], normal: [0, 0, 1], xDir: [1, 0, 0] }, offset: 3, flipped: false };
check("offset moves the cut along the normal", near(sectionPlane(base).origin, [0, 0, 8]));
const fl = sectionPlane({ ...base, flipped: true });
check("a flipped cut stays where it is", near(fl.origin, [0, 0, 8]) && near(fl.normal, [0, 0, -1]), fl);
// Turned about the cut's own place: that place stays.
const t = turnSection(base, "x", Math.PI / 2);
check("a turned cut stays through the same point", near(sectionPlane(t).origin, [0, 0, 8]), sectionPlane(t).origin);
check("turned a quarter about x", near(t.plane.normal, [0, -1, 0]), t.plane.normal);

// The tool, with a stand-in for the screen: the panel's buttons act on the cut as it is now.
type Item = { label: string; onInput?: (v: number) => void; onClick?: () => void };
let panel: { items: Item[] } | null = null;
const host = {
  section: base as SectionState | null,
  setSection(s: SectionState | null) {
    host.section = s;
  },
  setTool() {},
  bottomTools: () => [],
  store: { newIdentity: () => ({ id: "p1", name: "Plane" }), add() {} },
  ui: {
    setTools() {},
    setBottom() {},
    setHint() {},
    setLabel() {},
    toast() {},
    updatePanelValues() {},
    showPanel(p: { items: Item[] } | null) {
      panel = p;
    },
  },
  view: { setOriginPlanesVisible() {}, cam: { lookAlong() {} }, fitAll() {} },
};
const tool = new SectionTool(host as never);
const fake = { set() {}, dispose() {}, setHot() {}, hit: () => false, grabPoint: () => null };
Object.assign(tool, { handle: fake, turns: { x: fake, y: fake } });
tool.enter();
const item = (label: string) => panel!.items.find((i) => i.label === label)!;
// An offset typed (or the arrow dragged), then Flip: the cut stays at the new place (it went back to the old one).
item("Offset").onInput!(12);
item("Flip").onClick!();
check("Flip after a new offset keeps the offset", host.section!.offset === 12 && host.section!.flipped, host.section);
item("Offset").onInput!(-4);
item("Flip").onClick!();
check("Flip again keeps the next offset too", host.section!.offset === -4 && !host.section!.flipped, host.section);

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
