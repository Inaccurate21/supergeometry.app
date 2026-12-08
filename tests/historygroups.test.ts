// Run: npx tsx tests/historygroups.test.ts - steps taken out of History groups
// stay in their place in the timeline: a group split around them.
import { playMarks, ungroupedSteps } from "../src/doc/historyGroups";
import type { HistoryGroup } from "../src/doc/types";

let failed = 0;
const check = (name: string, ok: boolean, info = "") => {
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", name, info);
};
const order = ["a", "b", "c", "d", "e", "f"];
const groups: HistoryGroup[] = [
  { id: "g1", name: "Base", steps: ["b", "c", "d", "e"] },
  { id: "g2", name: "Top", steps: ["f"] },
];
const show = (gs: HistoryGroup[]) => gs.map((g) => `${g.name}:${g.steps.join("")}`).join(" ");

const mid = ungroupedSteps(order, groups, new Set(["c"]));
check("from the middle: the group splits around it (b | c | d e)", show(mid) === "Base:b Base (2):de Top:f" && mid[0].id === "g1", show(mid));
const edge = ungroupedSteps(order, groups, new Set(["b"]));
check("from the start: the rest stays one group", show(edge) === "Base:cde Top:f", show(edge));
const all = ungroupedSteps(order, groups, new Set(["b", "c", "d", "e"]));
check("all of it: the group is gone", show(all) === "Top:f", show(all));
const two = ungroupedSteps(order, groups, new Set(["c", "e", "a"]));
check("two out, and one in no group: b | c | d | e", show(two) === "Base:b Base (2):d Top:f", show(two));
const none = ungroupedSteps(order, groups, new Set(["a"]));
check("none of them grouped: nothing changes", show(none) === show(groups));
const ids = new Set(mid.map((g) => g.id));
check("the split part gets an id of its own", ids.size === mid.length);

// A step added at a breakpoint inside a group (between two of its steps) is one of the group; it was left out.
{
  const { groupsWithGaps } = await import("../src/doc/historyGroups");
  const gs: HistoryGroup[] = [{ id: "g", name: "G", steps: ["b", "c", "d"] }, { id: "h", name: "H", steps: ["e"] }];
  const two = groupsWithGaps(["a", "b", "c", "n", "m", "d", "x", "e"], gs);
  check("new steps between two of a group's steps join it; one between two groups, or before all, does not", show(two) === "G:bcnmd H:e", show(two));
  const end = groupsWithGaps(["a", "b", "c", "d", "n", "e"], gs);
  check("a step after a group's last step stays out of it", end === gs, show(end));
}

// ---- Play: the row of the step being shown, and the rows still to come
{
  // History: a, a folded group of b c d, then e.
  const rows = [{ step: "a" }, { steps: ["b", "c", "d"] }, { step: "e" }];
  const at = (id: string | null) => playMarks(rows, id).join(",");
  check("a step inside a folded group: the group's row is the one shown, the step after it still to come", at("c") === ",now,later", at("c"));
  check("a step before the group: the group and the step after it still to come", at("a") === "now,later,later", at("a"));
  check("the last step: nothing after it", at("e") === ",,now", at("e"));
  check("not playing: no row marked", at(null) === ",,", at(null));
}

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
