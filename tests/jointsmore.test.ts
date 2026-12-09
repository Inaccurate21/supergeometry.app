// The joints that move more ways: cylindrical, pin-slot, planar, ball - each value doing its own move, the reverse
// side (the grounded body as b) undone exactly.
import type { Vec3 } from "../src/doc/types";
import { across, apply, motion, solve, undo, mul, type Joint } from "../src/assembly/joints";
import { check, done } from "./kit";

const near = (p: Vec3, q: Vec3, tol = 1e-9) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < tol;
const J = (id: string, type: Joint["type"], more: Partial<Joint> = {}): Joint => ({ id, name: id, type, a: "base", b: "part", origin: [0, 0, 0], axis: [0, 0, 1], ...more });
const at = (j: Joint, v: Record<string, number>, p: Vec3, body = "part") => apply(solve([j], ["base", "part"], v).get(body)!, p);

{
  const [x, y] = across([0, 0, 1]);
  check("across: two unit directions square to the line and each other", Math.abs(x[2]) < 1e-12 && Math.abs(y[2]) < 1e-12 && Math.abs(x[0] * y[0] + x[1] * y[1]) < 1e-12 && near([Math.hypot(...x), Math.hypot(...y), 0], [1, 1, 0]), { x, y });
  const [p, q] = across([1, 2, 3]);
  const a = [1, 2, 3].map((v) => v / Math.hypot(1, 2, 3));
  check("…for a slanted line too", Math.abs(p[0] * a[0] + p[1] * a[1] + p[2] * a[2]) < 1e-12 && Math.abs(q[0] * a[0] + q[1] * a[1] + q[2] * a[2]) < 1e-12);
}

{
  const j = J("c", "cylinder");
  check("cylindrical: turns round its line", near(at(j, { c: 90 }, [10, 0, 0]), [0, 10, 0]));
  check("…and slides along it", near(at(j, { c: 90, "c:2": 7 }, [10, 0, 0]), [0, 10, 7]));
}

{
  const j = J("p", "pinSlot", { slot: [1, 0, 0] });
  check("pin-slot: slides along its slot", near(at(j, { "p:2": 5 }, [0, 0, 0]), [5, 0, 0]));
  check("…turns round the pin as it goes", near(at(j, { p: 180, "p:2": 5 }, [1, 0, 0]), [4, 0, 0]));
  const k = J("p", "pinSlot");
  const [x] = across([0, 0, 1]);
  check("…slot unset: along the line's own X", near(at(k, { "p:2": 3 }, [0, 0, 0]), [3 * x[0], 3 * x[1], 3 * x[2]]));
}

{
  const j = J("q", "planar");
  const [x, y] = across([0, 0, 1]);
  const p = at(j, { "q:2": 4, "q:3": -2 }, [0, 0, 5]);
  check("planar: slides both ways across its line, never along it", near(p, [4 * x[0] - 2 * y[0], 4 * x[1] - 2 * y[1], 5]), p);
  check("…and turns round it", near(at(j, { q: 90 }, [10, 0, 5]), [0, 10, 5]));
}

{
  const j = J("b", "ball", { origin: [1, 1, 1] });
  const p = at(j, { b: 30, "b:2": 40, "b:3": -25 }, [6, 1, 1]);
  check("ball: any turn keeps the distance to its centre", Math.abs(Math.hypot(p[0] - 1, p[1] - 1, p[2] - 1) - 5) < 1e-9, p);
  check("…and its centre still", near(at(j, { b: 30, "b:2": 40, "b:3": -25 }, [1, 1, 1]), [1, 1, 1]));
  const [x] = across([0, 0, 1]);
  const tilt = at(j, { "b:3": 90 }, [1, 1, 6]);
  check("…a tilt lifts a point off its line", !near(tilt, [1, 1, 6], 1e-3), tilt);
  void x;
}

{
  // The grounded body as b: the other moves the exact opposite way.
  for (const type of ["cylinder", "pinSlot", "planar", "ball"] as const) {
    const j: Joint = { ...J("r", type, { origin: [2, 0, 0], slot: [0, 1, 0] }), a: "part", b: "base" };
    const v = { r: 33, "r:2": 6, "r:3": -4 };
    const m = solve([j], ["base", "part"], v, "base").get("part")!;
    const there = motion(j, 33, 6, -4);
    check(`${type}: grounded the other way round, undone exactly`, mul(m, there).every((x, i) => Math.abs(x - [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1][i]) < 1e-9));
  }
  const m = motion(J("u", "ball"), 10, 20, 30);
  check("undo(m) after m: nothing moved", mul(undo(m), m).every((x, i) => Math.abs(x - [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1][i]) < 1e-9));
}

done();
