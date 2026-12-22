// Run: npx tsx tests/fontload.test.ts - a font that did not load (the connection gone for a moment) is asked for again
// the next time a text uses it. (It failed until the page was reloaded.)
import { register } from "node:module";
import { readFileSync } from "node:fs";
import { check, done } from "./kit";
register(
  "data:text/javascript," +
    encodeURIComponent(`export async function load(url, ctx, next) {
  if (/\\.(woff2?|ttf|otf)($|[?])/.test(url)) return { format: "module", source: "export default " + JSON.stringify(url), shortCircuit: true };
  return next(url, ctx);
}`),
);
// (As the app's bundler has it: the font reader's functions by name.)
const reader = import.meta.resolve("opentype.js");
register(
  "data:text/javascript," +
    encodeURIComponent(`export async function resolve(s, c, n) {
  if (s === "opentype.js" && !(c.parentURL ?? "").startsWith("data:")) return { url: "data:text/javascript," + encodeURIComponent('import o from ${JSON.stringify(reader)}; export const parse = o.parse; export default o'), shortCircuit: true };
  return n(s, c);
}`),
);
const g = globalThis as any;
g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const font = readFileSync(new URL("../node_modules/@fontsource/roboto/files/roboto-latin-400-normal.woff", import.meta.url));
const bytes = font.buffer.slice(font.byteOffset, font.byteOffset + font.byteLength);
let mode = "offline";
let asked = 0;
g.fetch = async () => {
  asked++;
  if (mode === "offline") throw new TypeError("Failed to fetch");
  return { ok: mode === "on", status: mode === "on" ? 200 : 503, arrayBuffer: async () => (mode === "on" ? bytes : new ArrayBuffer(4)) };
};
const { textEntities } = await import("../src/sketch/text");
const made = () => textEntities("A", [0, 0], 10).then((e) => e.length, (e) => String(e.message ?? e));
const a = await made();
mode = "busy";
const b = await made();
mode = "on";
const c = await made();
const d = await made();
check("no connection: it fails", typeof a === "string", a);
check("the server answers with an error: said so, the page it sent is not read as a font", typeof b === "string" && /could not be loaded/.test(b), b);
check("the connection back: the text is made, without reloading the page, and the font is fetched once", typeof c === "number" && c > 0 && d === c && asked === 3, [c, d, asked]);
done();
