// File → Versions: the project's named versions, newest first - keep the project as it is now under a name, go back
// to one (Undo takes that back), open one as a copy in a tab of its own, see what has changed since, or delete it.

import type { ProjectDoc } from "../doc/types";
import { parseProject } from "../doc/store";
import { deleteVersion, listVersions, renameVersion, saveVersion, versionChanges, versionText, type VersionEntry } from "../doc/versions";
import { tr } from "../i18n";
import { icons } from "./icons";
import type { UI } from "./ui";

export interface VersionsHost {
  ui: UI;
  /** The open project's id (null: not kept on this device yet). */
  project(): string | null;
  doc(): ProjectDoc;
  picture(): string | undefined;
  /** The project put back as it was (one step of Undo). */
  restore(doc: ProjectDoc): void;
  /** A version opened as a project of its own. */
  openCopy(doc: ProjectDoc): void;
}

const when = (t: number) => new Date(t).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

export async function openVersions(host: VersionsHost): Promise<void> {
  const { ui } = host;
  const project = host.project();
  if (!project) {
    ui.toast("Save something in the project first: its versions are kept with it", "error");
    return;
  }
  const back = document.createElement("div");
  back.className = "dialog-back";
  const box = document.createElement("div");
  box.className = "dialog print-share versions";
  const head = document.createElement("div");
  head.className = "library-head";
  const title = document.createElement("div");
  title.className = "panel-title";
  title.textContent = "Versions";
  const x = document.createElement("button");
  x.className = "icon-btn library-close";
  x.title = "Close";
  x.innerHTML = icons.close;
  const close = () => back.remove();
  x.addEventListener("click", close);
  head.append(title, x);
  const keep = document.createElement("button");
  keep.className = "text-btn primary";
  keep.type = "button";
  keep.textContent = "Keep this version…";
  const list = document.createElement("div");
  list.className = "versions-list";
  box.append(head, keep, list);
  back.append(box);
  back.addEventListener("pointerdown", (e) => e.target === back && close());
  box.addEventListener("keydown", (e) => e.key === "Escape" && close());
  document.body.append(back);
  // (The keys in the window from the start: Esc closes it before anything in it is touched, as the other windows.)
  box.tabIndex = -1;
  box.focus({ preventScroll: true });

  const btn = (label: string, run: () => void) => {
    const b = document.createElement("button");
    b.className = "text-btn";
    b.type = "button";
    b.textContent = label;
    b.addEventListener("click", run);
    return b;
  };
  const docOf = async (v: VersionEntry): Promise<ProjectDoc | null> => {
    const t = await versionText(project, v.id);
    if (!t) {
      ui.toast("That version couldn't be read", "error");
      return null;
    }
    return parseProject(t);
  };

  const fill = async () => {
    const versions = await listVersions(project);
    list.replaceChildren();
    if (!versions.length) {
      const d = document.createElement("div");
      d.className = "print-check";
      d.textContent = "No versions yet. Keep one before a big change: you can always come back to it.";
      list.append(d);
      return;
    }
    for (const v of versions) {
      const row = document.createElement("div");
      row.className = "version-row";
      if (v.thumb) {
        const img = document.createElement("img");
        img.src = v.thumb;
        img.alt = "";
        row.append(img);
      }
      const text = document.createElement("div");
      text.className = "version-text";
      const name = document.createElement("b");
      name.textContent = v.name;
      const sub = document.createElement("span");
      sub.textContent = `${when(v.time)} · ${v.steps} step${v.steps === 1 ? "" : "s"}${v.note ? ` · ${v.note}` : ""}`;
      const changes = document.createElement("div");
      changes.className = "version-changes";
      const buttons = document.createElement("div");
      buttons.className = "version-buttons";
      buttons.append(
        btn("Go back to it", async () => {
          const doc = await docOf(v);
          if (!doc) return;
          const ok = await ui.ask(`Go back to “${v.name}”?`, "The project becomes as it was then. Undo brings back what it is now - or keep this one as a version first.", [
            { id: "keep", label: "Keep now, then go back" },
            { id: "go", label: "Go back", primary: true },
          ]);
          if (!ok) return;
          if (ok === "keep") await saveVersion(project, `Before going back to “${v.name}”`, host.doc(), undefined, host.picture());
          host.restore(doc);
          close();
          ui.toast(`Back to “${v.name}” (Undo takes it back)`);
        }),
        btn("Open as a copy", async () => {
          const doc = await docOf(v);
          if (!doc) return;
          close();
          host.openCopy({ ...doc, name: `${host.doc().name} (${v.name})` });
        }),
        btn("What changed since", async () => {
          const doc = await docOf(v);
          if (!doc) return;
          const c = versionChanges(doc, host.doc());
          const lines = [
            c.added.length ? `Added: ${c.added.join(", ")}` : "",
            c.removed.length ? `Taken out: ${c.removed.join(", ")}` : "",
            c.changed.length ? `Changed: ${c.changed.join(", ")}` : "",
            c.variables.length ? `Variables: ${c.variables.join("; ")}` : "",
          ].filter(Boolean);
          changes.textContent = lines.length ? lines.join("\n") : "Nothing has changed since";
        }),
        btn("Rename", async () => {
          const r = await ui.dialog("Rename the version", [
            { key: "name", label: "Name", value: v.name },
            { key: "note", label: "Note", value: v.note ?? "" },
          ]);
          if (!r) return;
          await renameVersion(project, v.id, r.name, r.note);
          void fill();
        }),
        btn("Delete", async () => {
          const ok = await ui.ask(`Delete “${v.name}”?`, "It cannot be brought back.", [{ id: "del", label: "Delete", primary: true }]);
          if (ok !== "del") return;
          await deleteVersion(project, v.id);
          void fill();
        }),
      );
      text.append(name, sub, buttons, changes);
      row.append(text);
      list.append(row);
    }
  };

  keep.addEventListener("click", async () => {
    const n = (await listVersions(project)).length + 1;
    const r = await ui.dialog("Keep this version", [
      // (A name in the window's language: it is kept as it is typed, and shown so in the list.)
      { key: "name", label: "Name", value: tr(`Version ${n}`) },
      { key: "note", label: "Note (what it is)", value: "" },
    ]);
    if (!r) return;
    const saved = await saveVersion(project, r.name, host.doc(), r.note, host.picture());
    if (!saved) ui.toast("This device has no room left to keep it", "error");
    else ui.toast(`Kept “${saved.name}”`);
    void fill();
  });
  await fill();
}
