// Compare: two bodies, and a body against an earlier version of itself.
import { query } from "../src/kernel/engine";
import { earlierSteps } from "../src/tools/compareTool";
import { after, block, check, cylinder, done, near, sketch, XY, circle, extrude } from "./kit";

type R = { volumeA: number; volumeB: number; onlyA: number; onlyB: number; meshA: { positions: number[] } | null; meshB: { positions: number[] } | null };

// Two overlapping blocks: 10×10×10 at 0, and at x = 5.
const fs = [...block("a", 10, 10, 10, [0, 0, 0]), ...block("b", 10, 10, 10, [5, 0, 0])];
const built = await after(fs);
check("built", !built.err, built.err);
const r = (await query(fs, "compare", { a: "a", b: "b" })) as R;
check("A 1000", near(r.volumeA, 1000, 0.5), `${r.volumeA}`);
check("only in A: half", near(r.onlyA, 500, 0.5), `${r.onlyA}`);
check("only in B: half", near(r.onlyB, 500, 0.5), `${r.onlyB}`);
check("meshes to draw", !!r.meshA?.positions.length && !!r.meshB?.positions.length);

// A cylinder with a hole cut later: against itself before the hole.
const hs = sketch("h-s", XY(20), [circle("h-c", 0, 0, 3)]);
const fs2 = [...cylinder("c", 10, 20), hs, extrude("h", hs, -20, "cut")];
const b2 = await after(fs2, "c");
check("cut built", !b2.err, b2.err);
const v = (await query(fs2, "compare", { a: "c", at: 1 })) as R;
check("the hole is what the old version had more", near(v.onlyB, Math.PI * 9 * 20, 1), `${v.onlyB}`);
check("nothing new", v.onlyA < 0.01 && v.meshA === null, `${v.onlyA}`);
const again = await after(fs2, "c");
check("the model builds as before afterwards", !again.err && near(Math.abs(again.body ? (await import("replicad")).measureVolume(again.body) : 0), Math.PI * (100 - 9) * 20, 1));
const st = earlierSteps(fs2);
check("earlier steps: the cylinder's extrude, not sketches nor the last", st.length === 1 && st[0].at === 1, JSON.stringify(st));
done();
