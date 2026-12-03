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
done();
