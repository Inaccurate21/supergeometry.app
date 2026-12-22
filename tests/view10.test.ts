// Run: npx tsx tests/view10.test.ts
// Etap 10: each step's build time from the engine, the time shown for people, settings profiles kept by name.
import { after, block, check, done } from "./kit";

// (Settings profiles live in the page's storage: a stand-in here.)
const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  get length() {
    return store.size;
  },
  key: (i: number) => [...store.keys()][i] ?? null,
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
};
const { deleteSettingsProfile, loadSettingsProfile, saveSettingsProfile, settingsProfiles } = await import("../src/prefsBackup");

// ---- step times
{
  const a = block("a", 20, 20, 20);
  const b = block("b", 10, 10, 10, [30, 0, 0]);
  const r1 = (await after([...a, ...b])).r;
  check("step times: one for each step built", !!r1.stepMs && r1.stepMs["a"] >= 0 && r1.stepMs["b"] >= 0 && r1.stepMs["a-s"] >= 0, r1.stepMs);
  const r2 = (await after([...a, ...b])).r;
  check("…kept when the steps are reused (not built again)", r2.stepMs?.["a"] === r1.stepMs?.["a"], [r1.stepMs?.["a"], r2.stepMs?.["a"]]);
  const r3 = (await after(a)).r;
  check("…only the project's steps", !!r3.stepMs && !("b" in r3.stepMs) && "a" in r3.stepMs, r3.stepMs);
}

// ---- settings profiles
{
  store.set("supergeometry.settings.v1", JSON.stringify({ theme: "dark" }));
  store.set("sg.lang", "pl");
  saveSettingsProfile("Pióro");
  store.set("supergeometry.settings.v1", JSON.stringify({ theme: "light" }));
  saveSettingsProfile("Mysz");
  check("profiles: two kept by name", JSON.stringify(Object.keys(settingsProfiles())) === JSON.stringify(["Pióro", "Mysz"]));
  check("…a profile does not hold the profiles", !JSON.parse(settingsProfiles()["Mysz"])["sg.settingsProfiles"]);
  const n = loadSettingsProfile("Pióro");
  check("…loaded: its settings back", n === 2 && JSON.parse(store.get("supergeometry.settings.v1")!).theme === "dark", [n, store.get("supergeometry.settings.v1")]);
  check("…the profiles stay after loading one", Object.keys(settingsProfiles()).length === 2);
  check("…one not there: nothing loaded", loadSettingsProfile("Nie ma") === 0);
  deleteSettingsProfile("Mysz");
  check("…deleted", JSON.stringify(Object.keys(settingsProfiles())) === JSON.stringify(["Pióro"]));
}

done();
