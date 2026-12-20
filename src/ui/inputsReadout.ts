// What this device's buttons, sticks and wheels send to the page: a small readout at the top left, shown when the
// page's address has ?inputs in it. For a device no one here can try by hand (a headset's controllers, a new kind of
// mouse): its owner opens the page with ?inputs, presses things, and reads off what arrives.

export function showInputsIfAsked(): void {
  if (!/[?&]inputs\b/.test(location.search)) return;
  const box = document.createElement("pre");
  box.style.cssText =
    "position:fixed;left:8px;top:60px;z-index:99999;margin:0;padding:8px 10px;max-width:46vw;max-height:70vh;overflow:hidden;white-space:pre-wrap;" +
    "font:12px/1.35 ui-monospace,Consolas,monospace;color:#e8e9ec;background:rgba(20,22,26,.92);border:1px solid #3d8bff;border-radius:8px;pointer-events:none";
  document.body.append(box);
  const lines: string[] = [];
  let pads = "";
  const draw = () => (box.textContent = `INPUTS\n${pads}\n${lines.join("\n")}`);
  const say = (text: string) => {
    // (The same thing again and again - a move, a scroll - is one line with a count.)
    const last = lines[0]?.replace(/ x\d+$/, "");
    if (last === text) lines[0] = `${text} x${(Number(/ x(\d+)$/.exec(lines[0])?.[1]) || 1) + 1}`;
    else lines.unshift(text);
    lines.length = Math.min(lines.length, 14);
    draw();
  };
  const r = (v: number) => Math.round(v * 10) / 10;
  for (const type of ["pointerdown", "pointerup", "pointercancel"] as const)
    window.addEventListener(type, (e) => say(`${type} ${e.pointerType} button ${e.button} buttons ${e.buttons}`), true);
  let moves = 0;
  window.addEventListener("pointermove", (e) => e.buttons && ++moves % 5 === 0 && say(`pointermove ${e.pointerType} buttons ${e.buttons}`), true);
  window.addEventListener("wheel", (e) => say(`wheel dx ${r(e.deltaX)} dy ${r(e.deltaY)} mode ${e.deltaMode}${e.ctrlKey ? " ctrl" : ""}`), { capture: true, passive: true });
  window.addEventListener("keydown", (e) => say(`key ${e.key} (${e.code})`), true);
  for (const type of ["touchstart", "touchend", "contextmenu", "scroll", "gesturestart"]) window.addEventListener(type, () => say(type), true);
  window.addEventListener("gamepadconnected", (e) => say(`gamepad joined: ${e.gamepad.id}`));
  const watch = () => {
    const list = [...(navigator.getGamepads?.() ?? [])].filter((p): p is Gamepad => !!p && p.connected);
    const now = list.length
      ? list
          .map((p) => {
            const down = p.buttons.map((b, i) => (b.pressed ? i : -1)).filter((i) => i >= 0);
            return `pad ${p.index} ${(p as Gamepad & { hand?: string }).hand ?? ""} [${p.mapping || "no mapping"}] ${p.id.slice(0, 28)}\n  axes ${p.axes.map(r).join(" ")}  pressed ${down.join(",") || "-"}`;
          })
          .join("\n")
      : "no game controllers seen by the page";
    if (now !== pads) (pads = now), draw();
    requestAnimationFrame(watch);
  };
  watch();
}
