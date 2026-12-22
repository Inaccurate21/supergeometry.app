// Run: npx tsx tests/slicer.test.ts
// Send to slicer (src/io/slicer.ts): in the Android app the file goes to the app chosen last time, else the list;
// "ask every time" always shows the list; a file the app could not take is an error. Outside the app with no
// share sheet the file is downloaded, named as given. (The app's side - the list, the file handed over - is
// android/…/MainActivity.java shareFile; the bridge here stands in for it, recording what it is handed.)
import { check, done } from "./kit";
import { lastSlicer, sendFile, type ShareBridge } from "../src/io/slicer";

const bridge = (target: string, ok = true) => {
  const calls: { name: string; mime: string; bytes: string; pkg: string }[] = [];
  const b: ShareBridge = {
    shareFile: (name, mime, base64, pkg) => (calls.push({ name, mime, bytes: atob(base64), pkg }), ok),
    shareTarget: () => target,
    forgetShareTarget: () => void 0,
  };
  return { b, calls };
};
const blob = new Blob(["solid x\nendsolid x\n"]);
const noDownload = () => {
  throw new Error("downloaded");
};

{
  const { b, calls } = bridge("{}");
  const how = await sendFile(blob, "Box.3mf", "3mf", { ask: false, download: noDownload, bridge: b });
  check("none chosen yet: the list, the file handed over whole as model/3mf", how === "list" && calls.length === 1 && calls[0].pkg === "" && calls[0].mime === "model/3mf" && calls[0].bytes === "solid x\nendsolid x\n" && calls[0].name === "Box.3mf", JSON.stringify([how, calls]));
}
{
  const { b, calls } = bridge('{"pkg":"com.example.slicer","label":"Slicer"}');
  const how = await sendFile(blob, "Box.step", "step", { ask: false, download: noDownload, bridge: b });
  check("one chosen before: straight to it (a STEP, model/step)", how === "app" && calls[0].pkg === "com.example.slicer" && calls[0].mime === "model/step", JSON.stringify([how, calls]));
  check("…and its name for the message", lastSlicer(b)?.label === "Slicer");
  const asked = await sendFile(blob, "Box.step", "step", { ask: true, download: noDownload, bridge: b });
  check("ask every time: the list even so", asked === "list" && calls[1].pkg === "", JSON.stringify(calls[1]));
}
{
  const { b } = bridge("{}", false);
  let err = "";
  await sendFile(blob, "Box.3mf", "3mf", { ask: false, download: noDownload, bridge: b }).catch((e) => (err = String(e)));
  check("a file the app could not take: an error, said", /could not be handed/.test(err), err);
}
{
  const { b } = bridge("not json");
  check("a remembered app that can't be read: none", lastSlicer(b) === null);
}
{
  let got = "";
  const how = await sendFile(blob, "Project 2 bodies.3mf", "3mf", { ask: false, download: (_, n) => (got = n), bridge: null });
  check("no app, no share sheet: downloaded, named as given", how === "download" && got === "Project 2 bodies.3mf", JSON.stringify([how, got]));
}
{
  // A big file (more than one chunk of the conversion) handed over byte for byte.
  const big = new Uint8Array(100_000).map((_, i) => (i * 7) % 256);
  const { b, calls } = bridge("{}");
  await sendFile(new Blob([big]), "Big.3mf", "3mf", { ask: false, download: noDownload, bridge: b });
  const back = Uint8Array.from(calls[0].bytes, (c) => c.charCodeAt(0));
  check("a 100 kB file: every byte as it was", back.length === big.length && back.every((v, i) => v === big[i]));
}

{
  // The share sheet refused because making the file outlasted the tap ("not allowed", said as a permission):
  // asked for another tap, not downloaded behind the person's back; with no retry wanted, downloaded.
  const nav = globalThis.navigator as unknown as Record<string, unknown>;
  const was = { share: nav.share, canShare: nav.canShare };
  const refuse = () => Promise.reject(Object.assign(new Error("Permission denied"), { name: "NotAllowedError" }));
  Object.defineProperty(nav, "share", { value: refuse, configurable: true, writable: true });
  Object.defineProperty(nav, "canShare", { value: () => true, configurable: true, writable: true });
  let got = "";
  const how = await sendFile(blob, "Box.step", "step", { ask: false, download: (_, n) => (got = n), bridge: null });
  check("share refused for an old tap: another tap asked for, nothing downloaded", how === "needsTap" && got === "", JSON.stringify([how, got]));
  const how2 = await sendFile(blob, "Box.step", "step", { ask: false, download: (_, n) => (got = n), bridge: null, noRetry: true });
  check("refused again with no retry: downloaded", how2 === "download" && got === "Box.step", JSON.stringify([how2, got]));
  Object.defineProperty(nav, "share", { value: was.share, configurable: true, writable: true });
  Object.defineProperty(nav, "canShare", { value: was.canShare, configurable: true, writable: true });
}

done();
