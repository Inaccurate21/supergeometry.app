// Run: npx tsx tests/commands.test.ts
(globalThis as any).__APP_VERSION__ = "test";
// The command search's list of commands used last, as kept on the device: a damaged value is read as none.
const any: any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => "" : k === "then" ? undefined : any), apply: () => any, construct: () => any, set: () => true });
for (const k of ["document", "window", "navigator", "matchMedia", "requestAnimationFrame", "HTMLElement", "getComputedStyle", "self", "location"]) if (!(k in globalThis)) (globalThis as any)[k] = any;
const kept = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) };

const { check, done } = await import("./kit");
const { recent } = await import("../src/ui/commands");

// (Read as it was, a value that is not a list threw each time the search opened, for good.)
for (const [what, text, want] of [
  ["nothing kept", null, []],
  ["a list of names", '["Sketch","Extrude"]', ["Sketch", "Extrude"]],
  ["not JSON", "{oops", []],
  ["an object", '{"a":1}', []],
  ["a word", '"Sketch"', []],
  ["null", "null", []],
  ["a list with other things in it", '[1,"Sketch",null,{"x":2}]', ["Sketch"]],
] as [string, string | null, string[]][]) {
  if (text === null) kept.delete("sg.recentCommands");
  else kept.set("sg.recentCommands", text);
  const got = recent();
  check(`commands used last, ${what}: a list of names`, Array.isArray(got) && got.join("|") === want.join("|"), got);
}
done();
