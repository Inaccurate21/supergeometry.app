// Run: npx tsx tests/stylevars.test.ts - every colour and size the page's styles take by name is given somewhere.
// (The caption shown during Play had no background: its colour had no value.)
import { readFileSync, readdirSync } from "node:fs";
import { check, done } from "./kit";
const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
const code = (readdirSync(new URL("../src", import.meta.url), { recursive: true }) as string[]).filter((f) => f.endsWith(".ts")).map((f) => readFileSync(new URL(`../src/${f.replace(/\\/g, "/")}`, import.meta.url), "utf8")).join("\n");
const given = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
const used = new Set([...css.matchAll(/var\((--[\w-]+)\s*\)/g)].map((m) => m[1]));
const missing = [...used].filter((v) => !given.has(v) && !code.includes(v));
check("no style takes a name that has no value", used.size > 10 && missing.length === 0, missing);
done();
