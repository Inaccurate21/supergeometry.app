// More › Add-ons: the packs of commands and parts put on this device (io/addons.ts). A command runs (its steps added
// together, one Undo); a part is inserted. Install a pack… takes a .zip (with pack.json), a .js script or a .super
// project; each pack can be taken off again.

import { installedPacks, installPack, parsePack, removePack, type AddonCommand, type AddonPack, type AddonPart } from "../io/addons";
import { tr } from "../i18n";
import { el, type UI } from "./ui";

export interface AddonsHost {
  ui: UI;
  pick(accept: string): Promise<File | null>;
  run(pack: AddonPack, c: AddonCommand): Promise<void>;
  insert(pack: AddonPack, p: AddonPart): void;
  /** A pack (.zip) picked and written again with this device's signature (a pack.sig in it). */
  sign(): Promise<void>;
}

let win: HTMLElement | null = null;

const close = () => (win?.remove(), (win = null));

export async function openAddons(h: AddonsHost): Promise<void> {
  close();
  const w = el("div", "sel-filter inspect-win addons-win");
  win = w;
  const head = el("div", "sel-filter-head");
  head.append(el("span", "", tr("Add-ons")));
  const x = el("button", "sel-filter-btn", "×");
  x.title = tr("Close");
  x.addEventListener("click", close);
  head.append(x);
  const list = el("div", "addons-list");
  const add = el("button", "text-btn addons-install", tr("Install a pack…"));
  add.title = tr("A .zip with pack.json (commands and parts), a .js script or a .super project - from a file on this device");
  add.addEventListener("click", async () => {
    const f = await h.pick(".zip,.js,.super");
    if (!f) return;
    try {
      const p = await parsePack(f.name, new Uint8Array(await f.arrayBuffer()));
      await installPack(p);
      h.ui.toast(tr("Installed {0}: {1} commands, {2} parts").replace("{0}", p.name).replace("{1}", String(p.commands.length)).replace("{2}", String(p.parts.length)));
      h.ui.toast(p.signed ? tr("Signed by {0} · key {1}").replace("{0}", p.signed.by).replace("{1}", p.signed.fingerprint) : tr("The pack is not signed: install packs only from people you trust"));
      if (p.importers?.length) h.ui.toast(tr("It reads: {0} (Insert › File)").replace("{0}", p.importers.flatMap((i) => i.ext.map((x) => `.${x}`)).join(", ")));
      await fill();
    } catch (e) {
      h.ui.toast(`${tr("Can't install the pack")}: ${tr((e as Error).message)}`, "error");
    }
  });
  const sign = el("button", "text-btn addons-sign", tr("Sign a pack…"));
  sign.title = tr("A pack (.zip) of yours written again with this device's signature - whoever installs it sees who signed it, and a pack changed afterwards is refused");
  sign.addEventListener("click", () => void h.sign());
  const buttons = el("div", "addons-buttons");
  buttons.append(add, sign);
  w.append(head, buttons, list, el("div", "var-empty", tr("A command runs in a sandbox of its own: it can only make steps (one Undo takes them back), not reach the page, your files or the network.")));
  document.body.append(w);

  async function fill(): Promise<void> {
    const packs = await installedPacks();
    list.replaceChildren();
    if (!packs.length) list.append(el("div", "var-empty", tr("No packs installed yet.")));
    for (const p of packs) {
      const box = el("div", "addons-pack");
      const top = el("div", "addons-pack-head");
      top.append(el("span", "inspect-name", `${p.name}${p.version ? ` ${p.version}` : ""}`));
      const rm = el("button", "sel-filter-btn addons-remove", "🗑");
      rm.title = tr("Remove the pack");
      rm.addEventListener("click", async () => {
        await removePack(p.id);
        h.ui.toast(tr("Removed {0}").replace("{0}", p.name));
        await fill();
      });
      top.append(rm);
      box.append(top);
      if (p.author || p.about) box.append(el("div", "var-empty", [p.author, p.about].filter(Boolean).join(" · ")));
      box.append(
        el(
          "div",
          `var-empty addons-signed${p.signed ? " on" : ""}`,
          p.signed ? `✔ ${tr("Signed by {0} · key {1}").replace("{0}", p.signed.by).replace("{1}", p.signed.fingerprint)}` : tr("Not signed"),
        ),
      );
      for (const c of p.commands) {
        const b = el("button", "addons-row addons-cmd");
        b.append(el("span", "", `▶ ${c.name}`));
        if (c.sub) b.title = c.sub;
        b.addEventListener("click", () => void h.run(p, c));
        box.append(b);
      }
      for (const part of p.parts) {
        const b = el("button", "addons-row addons-part");
        b.append(el("span", "", `＋ ${part.name}`));
        b.title = tr("Insert into this project");
        b.addEventListener("click", () => h.insert(p, part));
        box.append(b);
      }
      // Importers: other kinds of file, read when inserted (Insert › File).
      for (const imp of p.importers ?? []) {
        const r = el("div", "addons-row addons-imp");
        r.append(el("span", "", `⇢ ${imp.name}: ${imp.ext.map((x) => `.${x}`).join(", ")} → ${imp.gives.toUpperCase()}`));
        r.title = tr("Insert › File reads these files with it (in a sandbox: it can't reach the page, your files or the network)");
        box.append(r);
      }
      list.append(box);
    }
  }
  await fill();
}
