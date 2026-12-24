// The right column: what is used while modelling - Fit, Display - and one
// Settings button for what is set now and then (units & grid, snapping, the
// number pad, appearance), each row there showing how it is set now. Views
// are on the view cube; Screenshot is in Print / Share; History has its own
// button at the top. (Their lists are still kept by id: other parts of the
// app open them.)

import { matches, profileFrom, profileValues, withProfile } from "../production/printProfiles";
import { lastSlicer, shareBridge } from "../io/slicer";
import { savedReceiver } from "../io/lanSend";
import { showReceiver } from "./receiverWindow";
import { customCount, showKeys } from "./keysWindow";
import { appKey } from "./keymap";
import { projectFileName } from "../doc/exportName";
import { newViewName, type SavedView, type Units, type Vec3 } from "../doc/types";
import type { DocStore } from "../doc/store";
import { MOUSE_PRESETS, mousePreset, settings, type Settings } from "../settings";
import { fmtDeg, fmtLen as lenText, UNIT_LABEL, units } from "../units";
import type { Viewport } from "../view/viewport";
import { canFly, flyOf, hasKeyboard } from "../view/fly";
import type { UI } from "./ui";
import { el } from "./ui";
import { isHeadset } from "../device";
import { icons } from "./icons";
import { textField } from "./textField";
import { penTestOn, setPenTest } from "./penTest";
import { PEN_DRAGS, PEN_TAPS, penButtonSettings, setPenButton, type PenPlace } from "../penButton";
import { keyCommandList } from "./keysWindow";
import { tr } from "../i18n";
import { buildReport, clearLog, logLines, sendReport } from "../diagnostics";
import { setUiScale, topBarFits, uiScale, uiScaleWorks, UI_SCALE_MAX, UI_SCALE_MIN } from "../uiScale";
import { lang, LANGS, saveLang, type Lang } from "../i18n";
import { ACCENTS, accent, saveTheme, setAccent, theme, THEMES, type Theme } from "../theme";
import { deleteSettingsProfile, loadSettingsProfile, prefsSnapshot, restorePrefs, saveSettingsProfile, settingsProfiles } from "../prefsBackup";

/** More → App settings (set up with the right column). */
export let openAppSettings: () => void = () => undefined;
import { lockedStep } from "./choices";

export function setupRightColumn(ui: UI, view: Viewport, store: DocStore, onUnits: (u: Units) => void, isolatedNames: () => string[] = () => [], vars?: { on: () => boolean; set: (on: boolean) => void }): void {
  ui.addRight("fit", "fit", "Zoom to fit (F)", () => view.fitAll(), () => "Fit");
  // (Kept by id, with no button in the column: opened from Settings.)
  const stash = { host: el("div", ""), className: "right-btn" };
  const lists: Record<string, (host: HTMLElement) => void> = {};
  // (A list shown in the app settings window is drawn again there; in the gear's popover, there.)
  let refresh = () => ui.refreshPopover();
  const kept = (id: string, open: (host: HTMLElement) => void) => (lists[id] = open);
  ui.addRight("snap", "magnet", "Snapping", kept("snap", (host) => {
    const s = settings.value;
    host.append(heading("Snap to"));
    const snapRow = (key: keyof Settings["snap"], label: string) =>
      toggleRow(label, s.snap[key], (v) => settings.set("snap", { ...settings.value.snap, [key]: v }));
    host.append(snapRow("grid", "Grid"), snapRow("guideLines", "Sketch guide lines"), snapRow("guidePoints", "Sketch guide points"), snapRow("points3d", "3D guide points"), snapRow("distantEdges", "Distant edges"));
    host.append(el("div", "pop-note", "Object snaps one by one (OSNAP, as in AutoCAD): in a sketch, OSNAP on the line at the bottom."));
    // OSNAP on bodies: when picking (no tool on), in Move/Rotate and in the steps that put a point on the model.
    host.append(heading("OSNAP on bodies"));
    for (const [id, label] of [["smart", "Smart"], ["all", "All"], ["own", "As in the sketch"], ["off", "Off"]] as const) host.append(choiceRow(label, (s.modelOsnap ?? "smart") === id, () => (settings.set("modelOsnap", id), refresh())));
    host.append(toggleRow("Snap points when picking", s.pickOsnap, (v) => settings.set("pickOsnap", v)));
    host.append(toggleRow("See through while choosing (hold where several lie)", s.clarifySeeThrough, (v) => settings.set("clarifySeeThrough", v)));
    host.append(el("div", "pop-note", "With the pointer over a body, the nearest corner, edge end or middle, round edge's centre or flat face's middle is marked; a click picks what it is on (the corner, the edge, the face). Shift while moving leaves it out."));
    host.append(heading("Show"));
    host.append(toggleRow("Guide points", s.showGuidePoints, (v) => settings.set("showGuidePoints", v)), toggleRow("Snapping hints", s.showSnapHints, (v) => settings.set("showSnapHints", v)));
    host.append(el("div", "pop-note", "Hold Shift while drawing to place a point without snapping."));
    host.append(heading("Pen"), toggleRow("Pen test: show what the screen reports", penTestOn(), (v) => setPenTest(v)));
    host.append(el("div", "pop-note", "Shows, in a box at the top left, which events a pen (or finger, or mouse) sends as it moves over the screen. Turn it on, hover the pen over the drawing, and send a screenshot if snap marks still don't show."));
  }), undefined, stash);

  ui.addRight(
    "units",
    "ruler",
    "Units & grid",
    kept("units", (host) => {
      host.append(heading("Units"));
      const list: [Units, string][] = [
        ["mm", "Millimeter"],
        ["cm", "Centimeter"],
        ["m", "Meter"],
        ["in", "Inch"],
        ["ft", "Foot"],
      ];
      for (const [u, label] of list) host.append(choiceRow(label, units() === u, () => (onUnits(u), refresh())));
      host.append(heading("Grid"));
      const s = settings.value;
      // Switched on, it keeps the squares as they are right now, at this zoom.
      const lockRow = toggleRow(s.gridLocked ? `Lock grid size (${fmtStep(s.gridStep)})` : `Lock grid size (now ${fmtStep(view.grid.step)})`, s.gridLocked, (v) => {
        if (v) settings.set("gridStep", +view.grid.step.toPrecision(6));
        settings.set("gridLocked", v);
        refresh();
      });
      host.append(lockRow);
      const stepRow = el("label", "pop-row");
      stepRow.append(el("span", "", "Locked size (mm)"));
      const input = textField("pop-input");
      input.inputMode = "decimal";
      // (Not locked: the squares' size right now - what locking would keep.)
      input.value = String(s.gridLocked ? s.gridStep : +view.grid.step.toPrecision(6));
      input.addEventListener("change", () => {
        const v = lockedStep(input.value);
        // (Not a size: "1e999" was kept as no size at all, and every point drawn on the grid went to no place.)
        if (v !== null) settings.set("gridStep", v);
        else ui.toast(`"${input.value.trim()}" is not a size: type a number of mm above 0`);
        input.value = String(v !== null ? +v.toPrecision(6) : (settings.value.gridLocked ? settings.value.gridStep : +view.grid.step.toPrecision(6)));
      });
      stepRow.append(input);
      host.append(stepRow);
      const gridNote = el("div", "pop-note", s.gridLocked ? "The squares stay this size at any zoom, and a sketch snaps to them. Switch the lock off for a grid that follows the zoom." : `The grid follows the zoom (now ${fmtStep(view.grid.step)} a square), and a sketch snaps to the squares shown. Lock it to keep them as they are now.`);
      host.append(gridNote);
      // A sketch's grid: squares, or isometric (to draw a part as it is seen from a corner).
      host.append(
        choiceRow("Sketch grid: squares", s.sketchGrid !== "iso", () => (settings.set("sketchGrid", "square"), refresh())),
        choiceRow("Sketch grid: isometric (30°, 90°, 150°)", s.sketchGrid === "iso", () => (settings.set("sketchGrid", "iso"), refresh()), "sk-isoGrid"),
      );
      // Not locked, the size follows the zoom while this is open: the row, the box and the note say the squares'
      // size as it is now. They said the size it was when the window opened.
      if (!s.gridLocked) {
        let shown = view.grid.step;
        const follow = () => {
          // (Closed, or drawn again: this one is done.)
          if (!lockRow.isConnected || lockRow.closest("[hidden]")) return void view.frameHooks.delete(follow);
          const now = view.grid.step;
          if (now === shown) return;
          shown = now;
          (lockRow.firstElementChild as HTMLElement).textContent = `Lock grid size (now ${fmtStep(now)})`;
          if (document.activeElement !== input) input.value = String(+now.toPrecision(6));
          gridNote.textContent = `The grid follows the zoom (now ${fmtStep(now)} a square), and a sketch snaps to the squares shown. Lock it to keep them as they are now.`;
        };
        view.frameHooks.add(follow);
      }
      host.append(heading("Degree format"));
      host.append(choiceRow("Decimal (27.15°)", s.degrees === "decimal", () => (settings.set("degrees", "decimal"), refresh())), choiceRow("Fractional (27° 15′)", s.degrees === "fractional", () => (settings.set("degrees", "fractional"), refresh())));
    }),
    () => UNIT_LABEL[units()],
    stash,
  );

  // 3D printing: the printer's profile and play, STL, the slicer and the computer with it in this network - a list of
  // its own (asked for: "the receiver's and the slicer's settings in a tab of their own"): the gear's Drawing
  // settings and a tab of App settings.
  kept("print", (host) => {
    const s = settings.value;
      // The printer's play, one for every tool that leaves a gap: Bolt & Nut, Lip, Snap, Split for printing, Hinge.
      host.append(heading("3D printer"));
      const play = (label: string, key: "printPlay" | "printPlayMoving") => {
        const row = el("label", "pop-row");
        row.append(el("span", "", label));
        const f = textField("pop-input");
        f.inputMode = "decimal";
        f.value = String(s[key]);
        f.addEventListener("change", () => {
          const v = Number(f.value.replace(",", "."));
          if (v >= 0 && v < 5) settings.set(key, v);
        });
        row.append(f);
        return row;
      };
      // Filament variants for a printer and nozzle: picking one sets the play, bed, flow and price below.
      const profRow = el("div", "pop-row print-profiles");
      const pick = el("div", "print-profile-list");
      for (const p of s.printProfiles ?? []) {
        const on = s.printProfile === p.name && matches(p, s);
        const b = el("button", `chip${on ? " active" : ""}`, p.name);
        b.title = `${p.filament} · ${tr("nozzle")} ${p.nozzle} mm · ${p.nozzleTemp}/${p.bedTemp} °C`;
        b.addEventListener("click", () => {
          settings.update({ ...profileValues(p), printProfile: p.name });
          ui.toast(tr("Printer profile: {0}").replace("{0}", p.name));
          refresh();
        });
        const x = el("button", "chip-x", "×");
        x.title = tr("Remove this profile");
        x.addEventListener("click", (e) => {
          e.stopPropagation();
          settings.set("printProfiles", (settings.value.printProfiles ?? []).filter((q) => q.name !== p.name));
          refresh();
        });
        const wrap = el("span", "chip-wrap");
        wrap.append(b, x);
        pick.append(wrap);
      }
      const keep = el("button", "text-btn", tr("Keep these values as a profile…"));
      keep.addEventListener("click", () => {
        const now = (settings.value.printProfiles ?? []).find((p) => p.name === settings.value.printProfile);
        void ui.dialog("Keep as a printer profile", [
          { key: "printer", label: "Printer", value: now?.printer ?? "" },
          { key: "nozzle", label: "Nozzle (mm)", value: String(now?.nozzle ?? 0.4) },
          { key: "filament", label: "Filament", value: now?.filament ?? "PLA" },
        ]).then((v) => {
          if (!v) return;
          const nozzle = Number(String(v.nozzle).replace(",", "."));
          if (!(nozzle > 0 && nozzle < 3)) return ui.toast("The nozzle is a size in mm, as 0.4", "error");
          const p = profileFrom(settings.value, v.printer, nozzle, v.filament, now);
          settings.update({ printProfiles: withProfile(settings.value.printProfiles ?? [], p), printProfile: p.name });
          ui.toast(tr("Printer profile: {0}").replace("{0}", p.name));
          refresh();
        });
      });
      profRow.append(el("span", "", tr("Printer, nozzle and filament")));
      host.append(profRow, pick, keep);
      host.append(
        play("Play between parts that fit (mm)", "printPlay"),
        play("Play between parts that move (mm)", "printPlayMoving"),
        el("div", "pop-note", "New bolts and nuts, lips, snaps, split pins and hinges start with these gaps. Print a test piece once and set what your printer needs: 0.1-0.3 mm for a fit, 0.3-0.5 mm for parts that turn."),
      );
      // STL files lighter: their triangles thinned out where the surface is flat or nearly so.
      const keepRow = segRow(
        "STL: triangles kept",
        String(s.stlKeep),
        [
          ["1", "All"],
          ["0.5", "50%"],
          ["0.25", "25%"],
          ["0.1", "10%"],
        ],
        (v) => settings.set("stlKeep", Number(v)),
      );
      keepRow.dataset.demo = "stlDecimate";
      const most = el("label", "pop-row");
      most.append(el("span", "", "STL: a point moved at most (mm)"));
      const mf = textField("pop-input");
      mf.inputMode = "decimal";
      mf.value = String(s.stlMost);
      mf.addEventListener("change", () => {
        const v = Number(mf.value.replace(",", "."));
        if (v > 0 && v < 10) settings.set("stlMost", v);
      });
      most.append(mf);
      host.append(keepRow, most, el("div", "pop-note", "Fewer triangles where the surface is flat or gently curved; edges, corners and small details stay. A smaller file for a slicer or for sending."));
      // Send to slicer: which file, and (Android app) straight to the app chosen last or the list every time.
      const slicerRow = segRow(
        "Send to slicer: file",
        s.slicerFormat,
        [
          ["step", "STEP"],
          ["3mf", "3MF"],
        ],
        (v) => settings.set("slicerFormat", v === "3mf" ? "3mf" : "step"),
      );
      host.append(slicerRow, toggleRow("Send to slicer: ask which app every time", s.slicerAsk, (v) => settings.set("slicerAsk", v)));
      {
        const last = lastSlicer();
        if (last) {
          const row = el("div", "pop-row");
          row.append(el("span", "", `Send to slicer goes straight to: ${last.label}`));
          const b = el("button", "text-btn", "Forget");
          b.addEventListener("click", () => (shareBridge()?.forgetShareTarget(), row.remove()));
          row.append(b);
          host.append(row);
        }
      }
      {
        // The slicer on a laptop in this Wi-Fi: the receiver there, this device paired with it (ui/receiverWindow.ts).
        const r = savedReceiver();
        const row = el("div", "pop-row");
        row.append(el("span", "", r ? `Computer in this network: ${r.name}` : "Computer in this network: none paired"));
        const b = el("button", "text-btn", r ? "Change…" : "Set up…");
        b.id = "receiver-setup";
        b.addEventListener("click", () => (ui.closePopover(), showReceiver(ui)));
        row.append(b);
        host.append(row);
        if (r) host.append(toggleRow("Send to slicer: to that computer (opens in its slicer)", s.slicerComputer, (v) => settings.set("slicerComputer", v)));
      }
      host.append(el("div", "pop-note", "STEP is the exact model (round faces stay round - the slicer makes them as fine as it prints); 3MF is a print file with each body's colour and filament slot, and the supports marked. In the Android app the file goes to the slicer app you pick (remembered for next time); in a browser it is shared, or downloaded to open in the slicer."));
  });

  // Appearance (camera, projection, grid, axes): back in the right-hand column.
  ui.addRight("appearance", "eye", "Appearance", kept("appearance", (host) => {
    const s = settings.value;
    host.append(
      heading("Appearance"),
      toggleRow("Animate camera", s.animateCamera, (v) => settings.set("animateCamera", v)),
      toggleRow("Orthographic", s.ortho, (v) => settings.set("ortho", v)),
      toggleRow("Show grid", s.showGrid, (v) => settings.set("showGrid", v)),
      toggleRow("Show world axes", s.showAxes, (v) => settings.set("showAxes", v)),
      toggleRow("Scale bar", s.showScaleBar, (v) => settings.set("showScaleBar", v)),
    );
  }), undefined, stash);

  // Mouse: which drags turn, move and zoom the view - the app's own way or another CAD program's, for hands used
  // to it. Only where there is a mouse.
  lists.mouse = (host) => {
    const s = settings.value;
    // Fly, in a part of its own, above the wheel's. (Where there are keys to fly with: with no mouse, it stands
    // before the keyboard shortcuts.)
    let flyShown = false;
    const flyPart = () => {
      flyShown = true;
      const fly = flyOf(view);
      if (!canFly() && !fly.on) return;
      host.append(heading("Fly"));
      host.append(toggleRow("Fly through the model", fly.on, (v) => fly.set(v)));
      host.append(el("div", "pop-note", tr("W A S D move, Q and E go down and up, the right mouse button held looks about, Shift goes faster, the wheel sets the speed. The other one-key shortcuts wait until it is switched off.") + (appKey("app:fly", "Shift+F") ? tr(` ${appKey("app:fly", "Shift+F")} switches it on and off.`) : "")));
    };
    // (The mouse's part only where there is a mouse; the keyboard's everywhere - a tablet may have one.)
    if (matchMedia("(any-pointer: fine)").matches) {
      const now = mousePreset(s.mouse);
      host.append(heading("Mouse buttons"));
      for (const m of MOUSE_PRESETS) {
        // (Drawn again where it is shown: the gear's list, or the App settings window - there it stayed lit on the old one.)
        const row = choiceRow(m.label, now.id === m.id, () => (settings.set("mouse", m.id), refresh()));
        row.title = m.text;
        host.append(row);
      }
      host.append(el("div", "pop-note", now.text));
      flyPart();
      host.append(heading("Wheel"));
      host.append(toggleRow("Forward zooms out", s.wheelReverse, (v) => settings.set("wheelReverse", v)));
      host.append(sliderRow("Zoom per notch (3D and 2D)", 3, 100, 1, s.zoomFactor ?? 50, (v) => settings.set("zoomFactor", v), (v) => String(v)));
      host.append(el("div", "pop-note", "Always: the wheel zooms where the pointer is, a plain right drag turns the view, Alt + left drag turns it too (a trackpad), and a left drag on empty space draws a box to select with."));
    }
    if (!flyShown) flyPart();
    // Shortcuts of one's own: a window with every command and its keys.
    host.append(heading("Keyboard shortcuts"));
    const custom = el("button", "pop-row pop-nav");
    const n = customCount();
    custom.append(el("span", "", "Custom"), el("span", "pop-value", n ? `${n} changed` : "All default"), el("span", "pop-chev", "›"));
    custom.addEventListener("click", () => (ui.closePopover(), showKeys()));
    host.append(custom);
  };

  // Views (standard and saved): the button at the view cube's bottom right.
  const cube = document.getElementById("viewcube")!;
  // Fly: a switch under the cube, between the orbit centre and Views - lit while it is on. (Only where there is a
  // keyboard, and in a headset, which flies with its thumbsticks: on a tablet it comes with the first key pressed on
  // a keyboard joined to it.)
  {
    const fly = flyOf(view);
    const b = el("button", "vc-roll bottom mid fly-btn");
    b.innerHTML = icons.fly;
    const show = () => {
      const key = appKey("app:fly", "Shift+F");
      b.hidden = !hasKeyboard() && !isHeadset;
      b.classList.toggle("on", fly.on);
      b.setAttribute("aria-pressed", String(fly.on));
      b.title = `Fly${key ? ` (${key})` : ""}: move through the model. W A S D move, Q and E go down and up, the right mouse button held looks about, Shift goes faster, the wheel sets the speed. The other one-key shortcuts wait until it is switched off.`;
    };
    b.addEventListener("click", () => fly.toggle());
    b.addEventListener("pointerenter", show);
    fly.changed = show;
    window.addEventListener("keydown", () => b.hidden && show());
    show();
    cube?.append(b);
  }
  ui.addRight("views", "views", "Views (tap to open / close)", (host) => {
    const body = el("div", "");
    host.append(heading("Views"), body);
    const showViews = () => {
      body.innerHTML = "";
      // Picking a view closes the list (it would only cover the view picked).
      const go = (label: string, n: Vec3, x?: Vec3) => choiceRow(label, false, () => (view.cam.flatUntilTurned(), view.cam.lookAlong(n, x), ui.closePopover()));
      body.append(choiceRow("⌂ Default view", false, () => (view.cam.iso(), view.fitAll(), ui.closePopover())));
      // (The model's back side as the view cube names it: "Back" alone is the way back - it read "Wstecz" here.)
      const back = tr("BACK").charAt(0) + tr("BACK").slice(1).toLowerCase();
      body.append(go("Top", [0, 0, 1]), go("Bottom", [0, 0, -1]), go("Front", [0, -1, 0]), go(back, [0, 1, 0], [-1, 0, 0]), go("Right", [1, 0, 0], [0, 1, 0]), go("Left", [-1, 0, 0], [0, -1, 0]));
      body.append(heading("Saved views"));
      store.doc.views.forEach((v, k) => {
        const row = choiceRow(v.name, false, () => (view.cam.restore(v), ui.closePopover()));
        const del = el("button", "icon-btn small", "✕");
        del.title = "Delete view";
        del.addEventListener("click", (e) => {
          e.stopPropagation();
          // (This one: two of the same name, from before names were kept apart, went together.)
          store.commit((d) => (d.views = d.views.filter((_, i) => i !== k)));
          showViews();
        });
        row.append(del);
        body.append(row);
      });
      body.append(
        choiceRow("＋ Save current view", false, () => {
          const name = newViewName(store.doc.views);
          const sv: SavedView = view.cam.savedView(name);
          store.commit((d) => d.views.push(sv));
          showViews();
        }),
      );
    };
    showViews();
  }, undefined, { host: cube, className: "vc-roll bottom right vc-views" });

  ui.addRight("display", "display", "Display modes", (host) => {
    const s = settings.value;
    host.append(heading("Shaders"));
    for (const [id, label] of [["wireframe", "Wireframe"], ["xray", "X-Ray"], ["shaded", "Shaded"]] as const) {
      host.append(choiceRow(label, s.shader === id, () => (settings.set("shader", id), refresh())));
    }
    host.append(heading("Options"));
    host.append(toggleRow("Show edges", s.showEdges, (v) => settings.set("showEdges", v)), toggleRow("Show hidden edges", s.showHiddenEdges, (v) => settings.set("showHiddenEdges", v)), toggleRow("Shadows in corners (ambient occlusion)", s.ambientOcclusion, (v) => settings.set("ambientOcclusion", v)));
    host.append(
      segRow("Views at once", s.multiViews, [["1", "1"], ["2", "2"], ["4", "4"]], (v) => settings.set("multiViews", v)),
      toggleRow("Views move together", s.multiLinked, (v) => settings.set("multiLinked", v)),
    );
    // Windows pulled to a size by their edges and corners (kept for each kind of window).
    const sized = Object.keys(s.winSizes ?? {}).length;
    const back = el("button", "text-btn", sized ? `All windows as they came (${sized})` : "All windows as they came");
    back.disabled = !sized;
    back.addEventListener("click", () => (settings.set("winSizes", {}), location.reload()));
    host.append(toggleRow("Resize windows by their edges and corners", s.winResize, (v) => settings.set("winResize", v)), back);
    // Automatic sizes (as SolidWorks' auto dimensions): shown by themselves, no dimension put on by hand.
    host.append(
      heading("Automatic sizes"),
      toggleRow("On bodies (overall X, Y, Z)", s.autoSizesModel, (v) => settings.set("autoSizesModel", v)),
      toggleRow("Holes and shafts (Ø)", s.autoSizesRound, (v) => settings.set("autoSizesRound", v)),
      toggleRow("Only the bodies picked", s.autoSizesPicked, (v) => settings.set("autoSizesPicked", v)),
      toggleRow("In a sketch (tap one: a dimension)", s.autoSizesSketch, (v) => settings.set("autoSizesSketch", v)),
    );
    // Surface analysis: how smoothly faces meet (zebra), how much they bend (curvature).
    host.append(heading("Analysis"));
    for (const [id, label] of [["none", "Off"], ["zebra", "Zebra stripes"], ["reflection", "Reflection lines"], ["curvature", "Curvature map"], ["draft", "Draft analysis"], ["thickness", "Wall thickness"], ["access", "Tool access"]] as const) {
      // (Off is lit while the overhang check, below the line, is the one that is on: none of these three is.)
      host.append(choiceRow(label, s.analysis === id, () => (settings.set("analysis", id), refresh())));
    }
    if (s.analysis === "zebra") {
      host.append(
        toggleRow("Horizontal stripes", s.zebraDirection === "horizontal", (v) => settings.set("zebraDirection", v ? "horizontal" : "vertical")),
        sliderRow("Stripes", 4, 48, 1, s.zebraStripes, (v) => settings.set("zebraStripes", v), (v) => String(v)),
      );
    }
    if (s.analysis === "curvature") {
      // On a log scale: a 0.5 mm fillet and a 5 m roof both get a useful setting.
      host.append(
        sliderRow("Full colour at radius", Math.log10(0.5), Math.log10(5000), 0.01, Math.log10(s.curvatureRadius), (v) => settings.set("curvatureRadius", +(10 ** v).toPrecision(2)), (v) => fmtLen(10 ** v)),
        el("div", "pop-note", "Red: domed. Green: flat. Blue: hollow."),
      );
    }
    if (s.analysis === "draft") {
      const pulls = ["+z", "-z", "+y", "-y", "+x", "-x"] as const;
      host.append(
        sliderRow("Least draft", 0, 10, 0.5, s.draftAngle, (v) => settings.set("draftAngle", v), (v) => fmtDeg(v)),
        el("div", "pop-note", "The mould opens along:"),
        ...pulls.map((p) => choiceRow(p.toUpperCase(), s.draftPull === p, () => (settings.set("draftPull", p), refresh()))),
        el("div", "pop-note", "Green: leans towards the way it opens by enough. Red: away from it by enough (the other half). Yellow: too near upright to come out."),
      );
    }
    if (s.analysis === "thickness") {
      host.append(
        sliderRow("Thinnest wall", 0.2, 10, 0.1, s.thinWall, (v) => settings.set("thinWall", +v.toFixed(1)), (v) => fmtLen(v)),
        el("div", "pop-note", "Red: thinner than this. Yellow to green to blue: up to three times as thick. Measured straight in from each point of the surface."),
      );
    }
    if (s.analysis === "reflection") host.append(el("div", "pop-note", "The room's lamps mirrored in the surface: where a lamp's line bends sharply or breaks, the surface has a crease or a dent. Turn the view to run them over it."));
    if (s.analysis === "access") {
      const froms = ["+z", "-z", "+x", "-x", "+y", "-y", "any"] as const;
      host.append(
        el("div", "pop-note", "The cutter comes from:"),
        ...froms.map((f) => choiceRow(f === "any" ? "Any of the six sides" : f.toUpperCase(), s.accessFrom === f, () => (settings.set("accessFrom", f), refresh()))),
        el("div", "pop-note", "Green: the cutter reaches it from there. Red: it faces away, or the part is in the way."),
      );
    }
    // For printing, apart from the surface analyses: which faces lean out too far to print without support.
    host.append(el("div", "pop-rule"));
    host.append(toggleRow("Overhang check", s.analysis === "overhang", (v) => (settings.set("analysis", v ? "overhang" : "none"), ui.refreshPopover())));
    if (s.analysis === "overhang") {
      host.append(
        sliderRow("Prints without support up to", 20, 80, 1, s.overhangAngle, (v) => settings.set("overhangAngle", v), (v) => fmtDeg(v)),
        el("div", "pop-note", "Red: needs support, printed upright as it stands. Yellow: close to the limit. The angle is how far a face leans out from upright."),
      );
    }
  }, () => (settings.value.analysis === "zebra" ? "Zebra" : settings.value.analysis === "curvature" ? "Curv." : settings.value.analysis === "overhang" ? "Overhang" : settings.value.analysis === "draft" ? "Draft" : settings.value.analysis === "thickness" ? "Thick." : settings.value.analysis === "reflection" ? "Reflect." : settings.value.analysis === "access" ? "Access" : ({ shaded: "Shaded", wireframe: "Wire", xray: "X-Ray" })[settings.value.shader]));

  ui.addRight("shot", "camera", "Screenshot", () => {
    void view.screenshot({ project: store.doc.name, isolated: isolatedNames() }).then((blob) => {
      if (!blob) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${projectFileName(store.doc.name, new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-"), " ")}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      ui.toast("Screenshot saved");
    });
  }, undefined, stash);

  // On-screen numpad: one tap on, one tap off (lit while on).
  const pad = ui.addRight("numpad", "numpad", "On-screen numpad for typing values (tap to switch on / off)", () => {
    settings.set("numpad", !settings.value.numpad);
    ui.toast(settings.value.numpad ? "On-screen numpad on" : "On-screen numpad off");
  }, () => "NumPad", stash);
  const markPad = () => pad.classList.toggle("on", settings.value.numpad);
  settings.onChange(() => (markPad(), ui.refreshRight()));
  markPad();
  ui.addRight("history", "history", "History", () => ui.toggleHistory(), undefined, stash);

  // Language: the app reloads in the one picked (the project is saved first).
  kept("lang", (host) => {
    host.append(heading("Language"));
    for (const [l, label] of LANGS) host.append(choiceRow(label, lang === l, () => void switchLang(l)));
  });
  const switchLang = async (l: Lang) => {
    if (l === lang) return;
    saveLang(l);
    await store.flush();
    location.reload();
  };

  // Theme: dark, light or black; the app reloads in it (the project is saved first).
  kept("theme", (host) => {
    host.append(heading("Theme"));
    for (const [t, label] of THEMES) host.append(choiceRow(label, theme === t, () => void switchTheme(t)));
    // The accent: what is on, picked and pressed - at once, with no reload.
    host.append(heading("Accent colour"));
    const row = el("div", "accent-row");
    for (const [c, label] of ACCENTS) {
      const b = el("button", `accent-sw${accent() === c ? " on" : ""}`);
      b.style.setProperty("--c", c);
      b.title = label;
      b.setAttribute("aria-label", label);
      b.addEventListener("click", () => {
        setAccent(c);
        row.querySelectorAll(".accent-sw").forEach((x) => x.classList.toggle("on", x === b));
      });
      row.append(b);
    }
    host.append(row);
  });
  const switchTheme = async (t: Theme) => {
    if (t === theme) return;
    saveTheme(t);
    await store.flush();
    location.reload();
  };

  // Update: in the window More → Update opens (./updatePackage.ts) - here, a way there.
  kept("update", (host) => {
    host.append(heading("Updates"));
    host.append(el("div", "pop-note", `Version ${__APP_VERSION__}. Your own update package, the Android app and what a new version brings are in the update window.`));
    const open = el("button", "pop-row", "Open the update window…");
    open.addEventListener("click", () => (ui.closePopover(), window.dispatchEvent(new CustomEvent("sg-open-update"))));
    host.append(open);
  });

  // Diagnostics: the log, and a report of it to copy, save, share or send.
  let diagNote = "";
  let diagCode = "";
  let diagBusy = false;
  kept("diag", (host) => {
    host.append(heading("Diagnostics"));
    const errors = logLines().filter((l) => l.level === "error").length;
    host.append(el("div", "pop-note", `The log keeps the last 400 lines: errors, messages shown and what was opened (now ${logLines().length}, errors ${errors}). A report adds the version, the device, the browser and the settings - nothing of the project's content.`));
    const note = document.createElement("textarea");
    note.className = "pop-input diag-note";
    note.rows = 3;
    note.placeholder = "What happened? (optional)";
    note.value = diagNote;
    note.addEventListener("input", () => (diagNote = note.value));
    note.addEventListener("keydown", (e) => e.stopPropagation());
    host.append(note);
    const button = (label: string, run: () => void | Promise<void>) => {
      const b = el("button", "pop-row", label);
      b.addEventListener("click", () => void run());
      host.append(b);
      return b;
    };
    const send = button(diagBusy ? "Sending…" : "Send the report for analysis", async () => {
      diagBusy = true;
      refresh();
      try {
        diagCode = await sendReport(await buildReport(diagNote));
        ui.toast(`Report sent - its code is ${diagCode}`);
      } catch (e) {
        ui.toast(`The report couldn't be sent (${e instanceof Error ? e.message : String(e)}): copy or save it instead`, "error");
      }
      diagBusy = false;
      refresh();
    });
    send.disabled = diagBusy;
    if (diagCode) host.append(el("div", "pop-note diag-code", `Sent - report code: ${diagCode}. Give this code in the chat.`));
    button("Copy the report", async () => {
      const text = await buildReport(diagNote);
      try {
        await navigator.clipboard.writeText(text);
        ui.toast("Report copied");
      } catch {
        ui.toast("Copying isn't allowed here: save the report instead", "error");
      }
    });
    button("Save the report (.txt)", async () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([await buildReport(diagNote)], { type: "text/plain" }));
      a.download = `supergeometry-report-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.txt`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    });
    button("Share the report", async () => {
      const text = await buildReport(diagNote);
      const native = (window as unknown as { SGAndroid?: { shareText?: (t: string) => void } }).SGAndroid;
      if (native?.shareText) return native.shareText(text);
      if (navigator.share) return void navigator.share({ title: "superGeometry.app report", text }).catch(() => undefined);
      ui.toast("Sharing isn't available here: copy or save the report instead", "error");
    });
    button("Clear the log", () => {
      clearLog();
      diagCode = "";
      refresh();
    });
  });

  // S Pen: what its side button does (in the Android app, which passes it on), in two kinds - at the screen and
  // from afar - each gesture a row saying its action; a tap opens the actions to pick from.
  type PenKey = "tap" | "drag" | "hover" | "click1" | "click2" | "click3" | "hold" | "wave";
  let penPage: null | "screen" | "afar" | PenKey | "smart" | `smart-${PenPlace}` = null;
  const PLACES: [PenPlace, string][] = [
    ["sketch", "In a sketch"],
    ["picked", "Something picked (a body, a face, an edge)"],
    ["model", "Nothing picked"],
    ["tool", "A tool's window open"],
  ];
  /** What a "Depends on where" choice is called: a plain action, or a command's name. */
  const smartName = (v: string): string => {
    if (!v.startsWith("cmd:")) return PEN_TAPS.find(([id]) => id === v)?.[1] ?? v;
    const id = v.slice(4);
    if (id.startsWith("@")) return id.slice(1);
    return keyCommandList().find((k) => k.id === id)?.label ?? id.replace(/^\w+:/, "");
  };
  let smartFind = "";
  const GESTURES: Record<PenKey, { label: string; group: "screen" | "afar"; drag?: boolean }> = {
    tap: { label: "Touch with the button held", group: "screen" },
    drag: { label: "Drag with the button held", group: "screen", drag: true },
    hover: { label: "Press the button over the screen", group: "screen" },
    click1: { label: "One press", group: "afar" },
    click2: { label: "Two presses", group: "afar" },
    click3: { label: "Three presses", group: "afar" },
    hold: { label: "Hold", group: "afar" },
    wave: { label: "Hold and wave the pen", group: "afar", drag: true },
  };
  const actionName = (k: PenKey) => {
    const v = penButtonSettings()[k];
    return ((GESTURES[k].drag ? PEN_DRAGS : PEN_TAPS) as [string, string][]).find(([id]) => id === v)?.[1] ?? "";
  };
  const penNav = (label: string, now: string, to: typeof penPage) => {
    const row = el("button", "pop-row pop-nav");
    row.append(el("span", "", label), el("span", "pop-value", now), el("span", "pop-chev", "›"));
    row.addEventListener("click", () => ((penPage = to), refresh()));
    return row;
  };
  const penBack = (label: string, to: typeof penPage) => {
    const b = el("button", "pop-row pop-back", `‹  ${label}`);
    b.addEventListener("click", () => ((penPage = to), refresh()));
    return b;
  };
  kept("pen", (host) => {
    const p = penButtonSettings();
    if (penPage === null) {
      host.append(heading("S Pen"));
      if (!("SGAndroid" in window)) host.append(el("div", "pop-note", "The side button works in the Android app (More → Update → Android app): a browser doesn't pass it on."));
      host.append(
        penNav("At the screen", actionName("tap"), "screen"),
        penNav("From afar (Air actions)", actionName("click1"), "afar"),
        // The wheel of tools round the pen (the side button held as the pen touches); off: the right-click menu.
        toggleRow("Radial menu", settings.value.penRadial, (v) => (settings.set("penRadial", v), refresh())),
      );
      host.append(el("div", "pop-note", "At the screen: the side button while the pen touches or hovers. From afar: over Bluetooth, the pen away from the screen, while the app is open."));
      return;
    }
    if (penPage === "screen" || penPage === "afar") {
      const group = penPage;
      host.append(penBack("S Pen", null), heading(group === "screen" ? "At the screen" : "From afar (Air actions)"));
      for (const k of Object.keys(GESTURES) as PenKey[]) if (GESTURES[k].group === group) host.append(penNav(GESTURES[k].label, actionName(k), k));
      if (group === "screen") host.append(penNav("Depends on where…", smartName(p.smart.sketch), "smart"));
      if (group === "afar") host.append(sliderRow("Wave speed", 0.3, 3, 0.1, p.waveSpeed, (v) => setPenButton({ waveSpeed: v }), (v) => `${v.toFixed(1)}×`));
      host.append(
        el(
          "div",
          "pop-note",
          group === "screen"
            ? "If pressing the button over the screen opens Samsung's Air command instead, switch that off in the phone's settings (S Pen → Air command), or set it to Nothing."
            : "Presses count as one, two or three when they come quickly one after another. Hold: the button kept down without moving the pen. Wave: the button kept down while the pen moves through the air.",
        ),
      );
      return;
    }
    if (penPage === "smart") {
      host.append(penBack("At the screen", "screen"), heading("Depends on where"));
      for (const [place, label] of PLACES) host.append(penNav(label, smartName(p.smart[place]), `smart-${place}`));
      host.append(el("div", "pop-note", "Set a gesture of the button to \"Depends on where\": it then does what is set here for where the pen is - e.g. Dimension in a sketch, Extrude with a body picked."));
      return;
    }
    if (penPage.startsWith("smart-")) {
      const place = penPage.slice(6) as PenPlace;
      const set = (v: string) => (setPenButton({ smart: { ...p.smart, [place]: v } }), (penPage = "smart"), (smartFind = ""), refresh());
      host.append(penBack("Depends on where", "smart"), heading(PLACES.find(([id]) => id === place)![1]));
      for (const [id, label] of PEN_TAPS) if (id !== "smart") host.append(choiceRow(label, p.smart[place] === id, () => set(id)));
      host.append(heading("A command"));
      const find = el("input", "pop-input") as HTMLInputElement;
      find.placeholder = tr("Search a tool or command…");
      find.value = smartFind;
      const list = el("div", "");
      const fill = () => {
        list.replaceChildren();
        const q = smartFind.trim().toLowerCase();
        const all = keyCommandList().filter((c) => (place === "sketch" ? c.id.startsWith("sketch:") || c.id.startsWith("app:") : !c.id.startsWith("sketch:") || c.anywhere));
        const hits = all.filter((c) => !q || tr(c.label).toLowerCase().includes(q) || c.label.toLowerCase().includes(q) || (c.where ?? "").toLowerCase().includes(q)).slice(0, 40);
        for (const c of hits) list.append(choiceRow(c.where && c.where !== c.label ? `${tr(c.label)}  ·  ${c.where.split(" › ").map((s) => tr(s)).join(" › ")}` : c.label, p.smart[place] === `cmd:${c.id}`, () => set(`cmd:${c.id}`)));
      };
      find.addEventListener("input", () => ((smartFind = find.value), fill()));
      fill();
      host.append(find, list);
      return;
    }
    const k = penPage as PenKey;
    const g = GESTURES[k];
    host.append(penBack(g.group === "screen" ? "At the screen" : "From afar (Air actions)", g.group), heading(g.label));
    for (const [id, label] of (g.drag ? PEN_DRAGS : PEN_TAPS) as [string, string][]) host.append(choiceRow(label, p[k] === id, () => (setPenButton({ [k]: id } as Partial<typeof p>), (penPage = g.group), refresh())));
  });

  // Settings: one row for each thing set now and then, saying how it is set; a tap opens its list (and back).
  let page: "units" | "snap" | "appearance" | "lang" | "update" | "diag" | "pen" | "theme" | "mouse" | "print" | null = null;
  const gear = ui.addRight(
    "settings",
    "settings",
    "Settings",
    (host) => {
      const s = settings.value;
      if (page) {
        const back = el("button", "pop-row pop-back", "‹  Settings");
        back.addEventListener("click", () => ((page = null), refresh()));
        host.append(back);
        lists[page](host);
        return;
      }
      const nav = (label: string, now: string, to: NonNullable<typeof page>) => {
        const row = el("button", "pop-row pop-nav");
        row.append(el("span", "", label), el("span", "pop-value", now), el("span", "pop-chev", "›"));
        row.addEventListener("click", () => ((page = to), (penPage = null), refresh()));
        return row;
      };
      const snaps = Object.values(s.snap).filter(Boolean).length;
      // The drawing's own settings here; the app's (its look, the mouse and pen, keys, updates...) are in More →
      // App settings (asked for: "the settings at the right only for the drawing: units, grid, snapping, look").
      host.append(
        heading("Drawing settings"),
        nav("Units & grid", `${UNIT_LABEL[units()]}${s.gridLocked ? ` · grid ${s.gridStep} mm` : ""}`, "units"),
        nav("Snapping", snaps ? `${snaps} of ${Object.keys(s.snap).length} on` : "Off", "snap"),
        nav("3D printing & slicer", s.printProfile || savedReceiver()?.name || "", "print"),
        // (Put into the app's language a piece at a time: "Orthographic · no grid" is not one text of the dictionary.)
        nav("Appearance", `${tr(s.ortho ? "Orthographic" : "Perspective")}${s.showGrid ? "" : ` · ${tr("no grid")}`}`, "appearance"),
      );
    },
    () => UNIT_LABEL[units()],
  );
  // (Opened afresh: its first page.)
  gear.addEventListener("pointerdown", () => (page = null));

  // More → App settings: everything set now and then that is not the drawing's, sorted into kinds - the screen,
  // the controls, the project, the app itself. A list in it is the same as the gear's was.
  type Sect = { id: string; label: string; rows: () => HTMLElement[] };
  let shown = "screen";
  let sub: string | null = null;
  const appSettings = (): void => {
    const back = el("div", "dialog-back");
    const box = el("div", "dialog app-settings");
    const head = el("div", "library-head");
    head.append(el("div", "panel-title", "App settings"));
    const x = el("button", "icon-btn library-close", "×");
    x.title = "Close";
    head.append(x);
    const nav = el("div", "aps-nav");
    const body = el("div", "aps-body");
    const wrap = el("div", "aps-wrap");
    wrap.append(nav, body);
    box.append(head, wrap);
    back.append(box);
    const go = (label: string, now: string, to: string) => {
      const row = el("button", "pop-row pop-nav");
      row.append(el("span", "", label), el("span", "pop-value", now), el("span", "pop-chev", "›"));
      row.addEventListener("click", () => ((sub = to), (penPage = null), draw()));
      return row;
    };
    const sects: Sect[] = [
      {
        id: "screen",
        label: "Screen",
        rows: () => [
          scaleRow(() => draw(), (t) => ui.toast(t, "error")),
          go("Theme", `${tr(THEMES.find(([t]) => t === theme)![1])} · ${tr(ACCENTS.find(([c]) => c === accent())?.[1] ?? "Blue")}`, "theme"),
          go("Language", LANGS.find(([l]) => l === lang)![1], "lang"),
          toggleRow("Number pad on screen", settings.value.numpad, (v) => (settings.set("numpad", v), draw())),
          // (A computer's mouse: the keyboard is there to type on - the pad only if wanted with it too.)
          ...(settings.value.numpad ? [toggleRow("Number pad with a mouse too", settings.value.numpadMouse, (v) => settings.set("numpadMouse", v))] : []),
          // The steps in a row along the bottom of the view (History's steps; its marker is the breakpoint).
          toggleRow("Timeline at the bottom", settings.value.timeline, (v) => (settings.set("timeline", v), ui.refreshTimeline())),
          // The round buttons beside what is picked (off: everything from the line at the bottom).
          toggleRow("Quick buttons", settings.value.quickButtons, (v) => settings.set("quickButtons", v)),
          toggleRow("Animated start", settings.value.startupSplash, (v) => settings.set("startupSplash", v)),
          // The variables' tags on the model, on or off (More > Variables opens their list).
          ...(vars ? [toggleRow("Show variables", vars.on(), (v) => (vars.set(v), draw()))] : []),
        ],
      },
      {
        id: "controls",
        label: "Controls",
        rows: () => {
          const keys = el("button", "pop-row pop-nav");
          keys.append(el("span", "", "Keyboard shortcuts"), el("span", "pop-value", "?"), el("span", "pop-chev", "›"));
          keys.addEventListener("click", () => void import("./commands").then((m) => m.showShortcuts()));
          return [
            ...(matchMedia("(any-pointer: fine)").matches ? [go("Mouse", mousePreset(settings.value.mouse).label.split(":")[0], "mouse")] : []),
            go("S Pen", "", "pen"),
            keys,
            // The radial menu (the S Pen's side button, S with a mouse): your own tools on it, edited on the wheel.
            heading("Radial menu"),
            toggleRow("S opens the radial menu at the pointer", settings.value.sOpensRadial, (v) => settings.set("sOpensRadial", v)),
            toggleRow("A pick's own tools first", settings.value.radialPicked, (v) => settings.set("radialPicked", v)),
            (() => {
              const b = el("button", "pop-row", `Edit my tools on the wheel… (${settings.value.radialTools.length || "groups"})`);
              b.addEventListener("click", () => (ui.closePopover(), window.dispatchEvent(new CustomEvent("sg-edit-radial"))));
              return b;
            })(),
            (() => {
              const b = el("button", "pop-row", "Back to the groups (no tools of my own)");
              b.disabled = !settings.value.radialTools.length;
              b.addEventListener("click", () => (settings.set("radialTools", []), draw()));
              return b;
            })(),
            el("div", "pop-note", "Hold a tool on the wheel (or tap ✎ in its middle) to edit it: drag a tool onto another to swap them, × takes one off, + adds one."),
            // The right mouse button: its menu (with Repeat first), or over nothing the last command again at once.
            heading("Right mouse button"),
            segRow("Over nothing", settings.value.repeatOnRight ? "repeat" : "menu", [["menu", "Menu"], ["repeat", "Repeat the last command"]], (v) => settings.set("repeatOnRight", v === "repeat")),
            el("div", "pop-note", "Over a body, a face, an edge or a line the right button always opens its own menu: its tools and properties. Repeat has a key of its own too (Enter, set in Keyboard shortcuts)."),
            // Touch: what a finger held, a double tap dragged, two and three fingers tapped do.
            heading("Touch"),
            segRow("Hold a finger still", settings.value.touchHold, [["radial", "Radial menu"], ["menu", "Menu & search"]], (v) => settings.set("touchHold", v)),
            segRow("Double tap, then drag", settings.value.touchDoubleDrag, [["pan", "Move"], ["zoom", "Zoom"], ["off", "Off"]], (v) => settings.set("touchDoubleDrag", v)),
            segRow("Two fingers tap", settings.value.touchTwoTap, [["undo", "Undo"], ["radial", "Radial"], ["search", "Search"], ["off", "Off"]], (v) => settings.set("touchTwoTap", v)),
            segRow("Three fingers tap", settings.value.touchThreeTap, [["redo", "Redo"], ["radial", "Radial"], ["search", "Search"], ["off", "Off"]], (v) => settings.set("touchThreeTap", v)),
            el("div", "pop-note", "A hold on a picked body or edge opens its own tools. Two fingers still pinch, move and turn the view."),
            // Pen only (as Shapr3D): the pen draws, a finger moves the view and picks.
            heading("Pen and finger"),
            segRow("Pen only draws", settings.value.penOnly, [["auto", "Once a pen touches"], ["on", "On"], ["off", "Off"]], (v) => settings.set("penOnly", v)),
            segRow("A finger's drag (pen only)", settings.value.penOnlyDrag, [["orbit", "Turns the view"], ["pan", "Moves the view"]], (v) => settings.set("penOnlyDrag", v)),
            segRow("A finger's tap (pen only)", settings.value.penOnlyTap, [["select", "Picks"], ["none", "Nothing"]], (v) => settings.set("penOnlyTap", v)),
            el("div", "pop-note", "Pen only: the pen draws and drags; a finger never draws - it moves the view, picks (in a sketch the drawing tool stays on) and, held, opens the radial menu."),
            segRow("Loupe", settings.value.loupe, [["drag", "While drawing"], ["always", "Also hovering"], ["off", "Off"]], (v) => settings.set("loupe", v)),
            sliderRow("Loupe magnifies", 1.5, 6, 0.5, settings.value.loupeZoom, (v) => settings.set("loupeZoom", v), (v) => `${v}×`),
            el("div", "pop-note", "The loupe shows what is under the pen's tip or a finger, snap marks too, in a circle just above it."),
            // Picking as in Fusion: a click picks one thing, Shift or Ctrl adds (a finger always adds).
            toggleRow("Click picks one, Shift adds", settings.value.clickReplaces, (v) => settings.set("clickReplaces", v)),
            // A rectangle or polygon drawn as its sides (lines joined at the corners): one side can be picked alone.
            toggleRow("Rectangles and polygons as lines", settings.value.shapesAsLines, (v) => settings.set("shapesAsLines", v)),
          ];
        },
      },
      {
        id: "project",
        label: "Project",
        rows: () => {
          const m = settings.value.autosaveMinutes;
          const out: HTMLElement[] = [heading("Autosave"), el("div", "pop-note", "Every change is saved on this device at once (the ✓ by the project's name). A copy also goes into File → Open's project list:")];
          for (const [v, label] of [[0, "When the app is left"], [1, "Every minute"], [2, "Every 2 minutes"], [5, "Every 5 minutes"], [10, "Every 10 minutes"]] as [number, string][]) out.push(choiceRow(label, m === v, () => (settings.set("autosaveMinutes", v), draw())));
          out.push(heading("Settings backup"), el("div", "pop-note", "All these settings (shortcuts, favourites, the pen...) in a file: for another device, or to keep them safe."));
          const exp = el("button", "pop-row", "Save settings to a file");
          exp.addEventListener("click", () => {
            const a = document.createElement("a");
            a.href = URL.createObjectURL(new Blob([prefsSnapshot()], { type: "application/json" }));
            a.download = "supergeometry-settings.json";
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 5000);
          });
          const imp = el("button", "pop-row", "Load settings from a file…");
          imp.addEventListener("click", () => {
            const f = document.createElement("input");
            f.type = "file";
            f.accept = ".json,application/json";
            f.addEventListener("change", async () => {
              const file = f.files?.[0];
              if (!file) return;
              const n = restorePrefs(await file.text());
              if (!n) return ui.toast("That file holds no settings of this app", "error");
              ui.toast("Settings loaded - the app starts again with them");
              setTimeout(() => location.reload(), 900);
            });
            f.click();
          });
          out.push(exp, imp);
          // Profiles: named sets of all these settings, on this device.
          out.push(heading("Settings profiles"), el("div", "pop-note", "All these settings kept under a name, to switch between them (one for the pen, one for the mouse...)."));
          const keep = el("button", "pop-row", "Save settings as a profile…");
          keep.addEventListener("click", async () => {
            const got = await ui.dialog("Settings profile", [{ key: "name", label: "Name", value: `${tr("Profile")} ${Object.keys(settingsProfiles()).length + 1}` }]);
            const name = String(got?.name ?? "").trim();
            if (!name) return;
            saveSettingsProfile(name);
            ui.toast(tr("Profile „{0}” saved").replace("{0}", name));
            draw();
          });
          out.push(keep);
          for (const name of Object.keys(settingsProfiles())) {
            const b = el("button", "pop-row settings-profile", name);
            b.addEventListener("click", async () => {
              const what = await ui.ask(name, "Load these settings? The app starts again with them.", [
                { id: "load", label: "Load profile", primary: true },
                { id: "delete", label: "Delete profile" },
                { id: "close", label: "Close" },
              ]);
              if (what === "delete") return void (deleteSettingsProfile(name), draw());
              if (what !== "load") return;
              if (!loadSettingsProfile(name)) return ui.toast("That profile holds no settings", "error");
              ui.toast("Settings loaded - the app starts again with them");
              setTimeout(() => location.reload(), 900);
            });
            out.push(b);
          }
          return out;
        },
      },
      {
        id: "print",
        label: "3D printing",
        rows: () => {
          const h = el("div", "");
          lists.print(h);
          return Array.from(h.children) as HTMLElement[];
        },
      },
      {
        id: "app",
        label: "App",
        rows: () => [go("Updates", `v${__APP_VERSION__}`, "update"), go("Diagnostics", `${logLines().filter((l) => l.level === "error").length} errors`, "diag")],
      },
    ];
    const draw = () => {
      nav.replaceChildren();
      for (const sct of sects) {
        const b = el("button", `aps-tab${sct.id === shown ? " on" : ""}`, sct.label);
        b.addEventListener("click", () => ((shown = sct.id), (sub = null), draw()));
        nav.append(b);
      }
      body.replaceChildren();
      if (sub && lists[sub]) {
        const bk = el("button", "pop-row pop-back", `‹  ${sects.find((x) => x.id === shown)!.label}`);
        bk.addEventListener("click", () => ((sub = null), draw()));
        body.append(bk);
        lists[sub](body);
      } else body.append(heading(sects.find((x) => x.id === shown)!.label), ...sects.find((x) => x.id === shown)!.rows());
    };
    refresh = draw;
    const close = () => {
      back.remove();
      refresh = () => ui.refreshPopover();
      window.removeEventListener("keydown", onKey, true);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !(e.target instanceof HTMLInputElement)) (e.preventDefault(), close());
    };
    x.addEventListener("click", close);
    back.addEventListener("pointerdown", (ev) => ev.target === back && close());
    window.addEventListener("keydown", onKey, true);
    document.body.append(back);
    draw();
  };
  openAppSettings = appSettings;
  // Sketch mode only (CSS shows it under body.sketching): show/hide the constraint column.
  const cons = ui.addRight("constraints", "constraints", "Constraints (sketch)", () => settings.set("showConstraints", !settings.value.showConstraints));
  cons.classList.add("sketch-only");
  const mark = () => cons.classList.toggle("on", settings.value.showConstraints);
  settings.onChange(mark);
  mark();
  settings.onChange(() => ui.refreshRight());
}

/** Interface size: − 100% +, a tenth at a time (a computer's browser zooms with Ctrl + / Ctrl −). */
function scaleRow(refresh: () => void, say: (text: string) => void = () => {}): HTMLElement {
  const row = el("div", "pop-row scale-row");
  row.append(el("span", "", "Interface size"));
  if (!uiScaleWorks()) {
    row.append(el("span", "pop-value", "Ctrl + / Ctrl −"));
    row.title = "On a computer the browser's own zoom sizes the app: Ctrl + and Ctrl −";
    return row;
  }
  const step = (d: number) => {
    const before = uiScale();
    const fitted = topBarFits();
    setUiScale(before + d);
    refresh();
    // Bigger, but the top bar that fitted no longer does (More, the only way back here, off the screen): back to the
    // size before.
    if (d > 0 && fitted)
      setTimeout(() => {
        if (topBarFits()) return;
        setUiScale(before);
        refresh();
        say("A bigger size does not fit this screen: the top bar would go off it");
      }, 400);
  };
  const minus = el("button", "scale-btn", "−");
  minus.title = "Smaller";
  minus.disabled = uiScale() <= UI_SCALE_MIN + 1e-6;
  minus.addEventListener("click", () => step(-0.1));
  const plus = el("button", "scale-btn", "+");
  plus.title = "Bigger";
  plus.disabled = uiScale() >= UI_SCALE_MAX - 1e-6;
  plus.addEventListener("click", () => step(0.1));
  const value = el("button", "scale-value", `${Math.round(uiScale() * 100)}%`);
  value.title = "Back to 100%";
  value.addEventListener("click", () => ((setUiScale(1)), refresh()));
  const box = el("span", "scale-box");
  box.append(minus, value, plus);
  row.append(box);
  return row;
}

function heading(text: string): HTMLElement {
  return el("div", "pop-heading", text);
}

function toggleRow(label: string, value: boolean, onChange: (v: boolean) => void): HTMLElement {
  const row = el("button", `pop-row toggle-row${value ? " on" : ""}`);
  row.append(el("span", "", label), el("span", "switch"));
  row.addEventListener("click", () => {
    const next = !row.classList.contains("on");
    row.classList.toggle("on", next);
    onChange(next);
  });
  return row;
}

/** A slider with its value beside it (set while dragging). */
function sliderRow(label: string, min: number, max: number, step: number, value: number, onChange: (v: number) => void, show: (v: number) => string): HTMLElement {
  const row = el("label", "pop-row slider-row");
  const out = el("span", "slider-value", show(value));
  const input = document.createElement("input");
  input.type = "range";
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);
  input.addEventListener("input", () => {
    out.textContent = show(Number(input.value));
    onChange(Number(input.value));
  });
  row.append(el("span", "slider-label", label), input, out);
  return row;
}

function fmtLen(mm: number): string {
  const v = +mm.toPrecision(2);
  return v >= 1000 ? `${v / 1000} m` : `${v} mm`;
}

/** A setting with a few choices side by side (Touch). */
function segRow<T extends string>(label: string, now: T, opts: [T, string][], set: (v: T) => void): HTMLElement {
  const row = el("div", "radial-look-row seg-setting");
  const g = el("div", "seg");
  for (const [v, name] of opts) {
    const b = el("button", `seg-btn${v === now ? " on" : ""}`, name);
    b.addEventListener("click", () => {
      set(v);
      for (const x of Array.from(g.children)) x.classList.toggle("on", x === b);
    });
    g.append(b);
  }
  row.append(el("span", "", label), g);
  return row;
}

function choiceRow(label: string, active: boolean, run: () => void, demo?: string): HTMLElement {
  const row = el("button", `pop-row choice-row${active ? " active" : ""}`, label);
  if (demo) row.dataset.demo = demo;
  row.addEventListener("click", run);
  return row;
}

function fmtStep(mm: number): string {
  // (In the unit in use: 10 mm was said as "1 cm" in a project of millimetres.)
  return lenText(mm, 4);
}
