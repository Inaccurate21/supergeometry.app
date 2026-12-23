// More › Add-ons: the packs of commands and parts put on this device (io/addons.ts). A command runs (its steps added
// together, one Undo); a part is inserted. Install a pack… takes a .zip (with pack.json), a .js script or a .super
// project; each pack can be taken off again.

import { installedPacks, installPack, packFromCatalog, parseCatalog, parsePack, removePack, type AddonCommand, type AddonPack, type AddonPart, type Catalog } from "../io/addons";
import { settings } from "../settings";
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
  // A catalogue: a list of packs at an address the person types (read only then; a pack fetched only when picked).
  const cat = el("button", "text-btn addons-catalog-btn", tr("Packs from a catalogue…"));
  cat.title = tr("A list of packs at a web address (JSON): read when you ask, each pack downloaded only when you pick it");
  const catBox = el("div", "addons-catalog");
  const getBytes = async (url: string): Promise<Uint8Array> => {
    const r = await fetch(url, { credentials: "omit", cache: "no-store" });
    if (!r.ok) throw new Error(`${tr("the address answered")} ${r.status}`);
    return new Uint8Array(await r.arrayBuffer());
  };
  const showCatalog = (c: Catalog, from: string) => {
    catBox.replaceChildren(el("div", "inspect-name", `${tr("Catalogue")}: ${c.name}`), el("div", "var-empty", from));
    for (const e of c.packs) {
      const row = el("div", "addons-row addons-catalog-row");
      const what = el("span", "", `${e.name}${e.version ? ` ${e.version}` : ""}${e.author ? ` · ${e.author}` : ""}`);
      if (e.about) what.title = e.about;
      const get = el("button", "text-btn addons-catalog-get", tr("Install"));
      get.addEventListener("click", async () => {
        const host = new URL(e.url).host;
        const ok = await h.ui.ask(tr("Install from the catalogue"), tr("{0} is downloaded from {1} and installed on this device.").replace("{0}", e.name).replace("{1}", host), [
          { id: "", label: "Cancel" },
          { id: "yes", label: "Download and install", primary: true },
        ]);
        if (ok !== "yes") return;
        try {
          const p = await packFromCatalog(e, getBytes);
          await installPack(p);
          h.ui.toast(tr("Installed {0}: {1} commands, {2} parts").replace("{0}", p.name).replace("{1}", String(p.commands.length)).replace("{2}", String(p.parts.length)));
          h.ui.toast(p.signed ? tr("Signed by {0} · key {1}").replace("{0}", p.signed.by).replace("{1}", p.signed.fingerprint) : tr("The pack is not signed: install packs only from people you trust"));
          await fill();
        } catch (err) {
          h.ui.toast(`${tr("Can't install the pack")}: ${tr((err as Error).message)}`, "error");
        }
      });
      row.append(what, get);
      catBox.append(row);
    }
  };
  cat.addEventListener("click", async () => {
    const known = settings.value.addonCatalogs ?? [];
    const got = await h.ui.dialog(tr("Packs from a catalogue"), [{ key: "url", label: "Address of the catalogue (JSON)", value: known[0] ?? "", placeholder: "https://…/catalogue.json" }], tr("The list is read from this address now; nothing of yours is sent. On the web version only addresses on raw.githubusercontent.com can be read."));
    const url = got?.url.trim();
    if (!url) return;
    try {
      const at = new URL(url);
      if (at.protocol !== "https:" && at.protocol !== "http:") throw new Error("not a web address");
      const c = parseCatalog(new TextDecoder().decode(await getBytes(at.href)), at.href);
      settings.set("addonCatalogs", [at.href, ...known.filter((k) => k !== at.href)].slice(0, 8));
      showCatalog(c, at.host);
    } catch (err) {
      h.ui.toast(`${tr("Can't read the catalogue")}: ${tr((err as Error).message)}`, "error");
    }
  });
  buttons.append(cat);
  w.append(head, buttons, catBox, list, el("div", "var-empty", tr("A command runs in a sandbox of its own: it can only make steps (one Undo takes them back), not reach the page, your files or the network.")));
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
