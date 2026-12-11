// 2D design drawn as a sketch: the length/angle (or X/Y) boxes by the pointer, the ribbon's tools, tools that stay on.
import { COMMANDS } from "../src/draft2d/commands";
import { dynFormat, dynNumber, dynPoint, dynShown } from "../src/draft2d/dyn";
import { RIBBON, STICKY } from "../src/draft2d/layout";

let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean, info: unknown = "") => {
  ok ? passed++ : failed++;
  console.log(ok ? "ok  " : "FAIL", name, typeof info === "string" ? info : JSON.stringify(info));
};
const near = (a: number, b: number, t = 1e-9) => Math.abs(a - b) <= t;
const nearP = (p: number[], q: number[], t = 1e-9) => near(p[0], q[0], t) && near(p[1], q[1], t);

// ---- Numbers typed
{
  check("plain", dynNumber("25") === 25);
  check("a decimal comma", dynNumber("12,5") === 12.5);
  check("a decimal point", dynNumber(" 0.25 ") === 0.25);
  check("arithmetic", dynNumber("100/4") === 25 && dynNumber("2*(10+5)") === 30);
  check("negative", dynNumber("-7") === -7);
  check("empty: none", dynNumber("") === null && dynNumber("  ") === null);
  check("letters: none", dynNumber("abc") === null && dynNumber("1e3") === null);
  check("no code gets through", dynNumber("alert(1)") === null && dynNumber("this") === null);
  check("broken: none", dynNumber("2*") === null && dynNumber("(") === null);
  check("division by zero: none", dynNumber("1/0") === null);
  check("signs alone: none", dynNumber("+-") === null);
}

// ---- The point the boxes make
{
  const base: [number, number] = [10, 10];
  check("nothing typed: the pointer", nearP(dynPoint("polar", [13, 14], {}, base), [13, 14]));
  check("a length typed: that far, toward the pointer", nearP(dynPoint("polar", [13, 14], { a: 10 }, base), [16, 18]));
  check("an angle typed: along it, as far as the pointer goes", nearP(dynPoint("polar", [15, 99], { b: 0 }, base), [15, 10]));
  check("…behind the base too", nearP(dynPoint("polar", [5, 3], { b: 0 }, base), [5, 10]));
  check("both typed: exactly there", nearP(dynPoint("polar", [0, 0], { a: 20, b: 90 }, base), [10, 30], 1e-9));
  check("30° at 100", nearP(dynPoint("polar", [0, 0], { a: 100, b: 30 }, [0, 0]), [86.60254037844386, 50], 1e-9));
  check("no base: X and Y", nearP(dynPoint("polar", [3, 4], { a: 7 }, null), [7, 4]));
  check("X/Y held each", nearP(dynPoint("xy", [3, 4], { b: -2 }, base), [3, -2]));
}

// ---- What the boxes show
{
  const [l, a] = dynShown("polar", [10, 10], [0, 0]);
  check("length and angle from the base", near(l, Math.SQRT2 * 10) && near(a, 45), [l, a]);
  check("angles 0-360, below the axis too", near(dynShown("polar", [0, -5], [0, 0])[1], 270));
  check("with no base: X and Y", nearP(dynShown("polar", [3, 4], null), [3, 4]));
  check("4 decimals, no trailing zeros", dynFormat(12.345678) === "12.3457" && dynFormat(5) === "5" && dynFormat(2.5) === "2.5");
  check("no minus zero", dynFormat(-0.00001) === "0");
}

// ---- A rectangle's other corner: its width and height (along the rectangle when it's turned)
{
  const eq = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-9;
  check("wh: nothing typed is the cursor", eq(dynPoint("wh", [7, -3], {}, [1, 1]), [7, -3]));
  check("wh: width 50 height 25 towards the cursor", eq(dynPoint("wh", [10, 10], { a: 50, b: 25 }, [0, 0]), [50, 25]));
  check("wh: signs follow the cursor", eq(dynPoint("wh", [-3, -4], { a: 50, b: 25 }, [0, 0]), [-50, -25]));
  check("wh: width alone keeps the height", eq(dynPoint("wh", [10, 4], { a: 50 }, [0, 0]), [50, 4]));
  const q = dynPoint("wh", [0, 10], { a: 10, b: 20 }, [0, 0], Math.PI / 2);
  check("wh: turned 90°, width goes up", eq(q, [-20, 10]), q);
  check("wh shown: sizes, never negative", eq(dynShown("wh", [-30, 12], [0, 0]), [30, 12]));
}

// ---- The ribbon and the tools that stay on
{
  const names = new Set(COMMANDS.map((c) => c.name));
  const missing: string[] = [];
  const seen = new Set<string>();
  let twice = "";
  for (const [, groups] of RIBBON) {
    const inTab = new Set<string>();
    for (const [, cmds] of groups)
      for (const c of cmds) {
        if (!names.has(c)) missing.push(c);
        if (inTab.has(c)) twice = c;
        inTab.add(c);
        seen.add(c);
      }
  }
  check("every ribbon tool is a command", !missing.length, missing);
  check("none twice in one tab", !twice, twice);
  check("tabs: Home first, then Draw and Modify", RIBBON[0][0] === "Home" && RIBBON[1][0] === "Draw" && RIBBON[2][0] === "Modify");
  check("every group has tools (panels '@…' may not)", RIBBON.every(([, g]) => g.length && g.every(([n, c]) => c.length || n.startsWith("@"))));
  const home = RIBBON[0][1].map(([n]) => n);
  check("Home has the layers, the look and the favourites", ["@layers", "@props", "@favs"].every((n) => home.includes(n)), home);
  check("the drawing tools are all on the ribbon", ["LINE", "PLINE", "CIRCLE", "ARC", "RECTANG", "TRIM", "OFFSET", "DIMLINEAR", "MTEXT"].every((c) => seen.has(c)));
  const badSticky = [...STICKY].filter((c) => !names.has(c));
  check("tools that stay on are commands", !badSticky.length, badSticky);
  check("drawing tools stay on, editing ones don't", STICKY.has("LINE") && STICKY.has("CIRCLE") && !STICKY.has("MOVE") && !STICKY.has("ERASE"));
}

console.log(failed ? `${failed} failed, ${passed} passed` : `all ${passed} passed`);
process.exit(failed ? 1 : 0);
