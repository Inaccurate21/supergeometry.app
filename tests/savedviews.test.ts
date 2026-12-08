// Run: npx tsx tests/savedviews.test.ts - the names saved views are given: never one a saved view has already.
import { newViewName } from "../src/doc/types";

let failed = 0;
const check = (name: string, ok: boolean, info = "") => {
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", name, info);
};
const V = (...names: string[]) => names.map((name) => ({ name }));

check("the first view: View 1", newViewName([]) === "View 1", newViewName([]));
check("two saved: View 3", newViewName(V("View 1", "View 2")) === "View 3", newViewName(V("View 1", "View 2")));
// Views 1 and 2 saved, View 1 deleted: the next was "View 2" again, and deleting it deleted both.
check("View 1 deleted, View 2 left: the next is not View 2", newViewName(V("View 2")) === "View 3", newViewName(V("View 2")));
check("names of one's own in between: the first free number", newViewName(V("Front detail", "View 3", "View 4")) === "View 5", newViewName(V("Front detail", "View 3", "View 4")));

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
