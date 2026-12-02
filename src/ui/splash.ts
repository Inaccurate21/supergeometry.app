// The start of the app: a moment of its name and a turning cube while it loads, then it fades into the app. (After
// the animated startup of the Inpw Pro fork, 1npw/supergeometry.app, drawn here with the app's own name and colours.)
// Settings → Screen: Animated start, to go straight in.

import { settings } from "../settings";

export function showSplash(): void {
  if (typeof document === "undefined" || !settings.value.startupSplash) return;
  const s = document.createElement("div");
  s.id = "sg-splash";
  s.setAttribute("role", "status");
  s.innerHTML =
    '<div class="sg-splash-cube"><i></i><i></i><i></i><i></i><i></i><i></i></div>' +
    '<div class="sg-splash-name">superGeometry<span>.app</span></div>' +
    '<div class="sg-splash-bar"><b></b></div>';
  document.body.append(s);
  const began = performance.now();
  let gone = false;
  const go = () => {
    if (gone) return;
    gone = true;
    // (Seen long enough to be a start, not a flicker: 1.2 s at least.)
    window.setTimeout(() => {
      s.classList.add("out");
      window.setTimeout(() => s.remove(), 450);
    }, Math.max(0, 1200 - (performance.now() - began)));
  };
  window.addEventListener("sg-ready", go, { once: true });
  // (Never left over the app: gone after 6 s whatever happens.)
  window.setTimeout(go, 6000);
  s.addEventListener("click", go);
}
