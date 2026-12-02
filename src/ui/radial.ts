// A radial menu (a wheel of tools round the pen): the S Pen's side button held as the pen touches the screen opens
// it there - the tools of what is picked, or the groups of the line at the bottom; a group opens its own ring, the
// middle goes back (or closes). After the radial menu of the Inpw Pro fork (1npw/supergeometry.app), made over for
// this app's tools. Switched off in Settings → S Pen (the side button then opens the menu a right-click does).

import { icons, type IconName } from "./icons";
import type { ToolItem } from "./ui";
import { el } from "./ui";

let overlay: HTMLElement | null = null;

export function closeRadial(): void {
  overlay?.remove();
  overlay = null;
}

export function radialOpen(): boolean {
  return !!overlay;
}

/** Usable for the wheel: a tool that runs, or a group with tools in it (dividers and disabled ones left out). */
function usable(items: ToolItem[]): ToolItem[] {
  return items.filter((it) => !it.id.startsWith("---") && !it.disabled && (!!it.run || usable(it.children ?? []).length));
}

export function openRadial(x: number, y: number, items: ToolItem[]): void {
  closeRadial();
  const top = usable(items);
  if (!top.length) return;
  const back = el("div", "radial-back");
  const wheel = el("div", "radial-wheel");
  back.append(wheel);
  document.body.append(back);
  overlay = back;
  // (Pressed off the wheel: closed. A press must not reach the model under it.)
  back.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    if (e.target === back) closeRadial();
  });
  back.addEventListener("contextmenu", (e) => e.preventDefault());
  const levels: ToolItem[][] = [];
  const draw = (entries: ToolItem[]) => {
    wheel.replaceChildren();
    const size = Math.min(380, innerWidth - 24, innerHeight - 24);
    const r = size * 0.36;
    Object.assign(wheel.style, { width: `${size}px`, height: `${size}px`, left: `${Math.max(size / 2 + 12, Math.min(x, innerWidth - size / 2 - 12))}px`, top: `${Math.max(size / 2 + 12, Math.min(y, innerHeight - size / 2 - 12))}px` });
    // (Ten at most round the ring: the rest under More, a ring of their own.)
    const shown: ToolItem[] = entries.length > 10 ? [...entries.slice(0, 9), { id: "radial-more", label: "More", icon: "more" as IconName, children: entries.slice(9) }] : entries;
    shown.forEach((it, i) => {
      const a = (i * Math.PI * 2) / shown.length - Math.PI / 2;
      const b = el("button", "radial-item");
      b.type = "button";
      b.style.left = `${size / 2 + Math.cos(a) * r}px`;
      b.style.top = `${size / 2 + Math.sin(a) * r}px`;
      const ic = el("span", "radial-icon");
      ic.innerHTML = icons[it.icon as IconName] ?? "";
      b.append(ic, el("span", "radial-label", it.label));
      if (it.children?.length) b.append(el("span", "radial-kids", "›"));
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        const kids = usable(it.children ?? []);
        if (kids.length && !it.run) {
          levels.push(entries);
          return draw(kids);
        }
        closeRadial();
        it.run?.();
      });
      wheel.append(b);
    });
    const mid = el("button", "radial-center", levels.length ? "←" : "×");
    mid.type = "button";
    mid.title = levels.length ? "Back" : "Close";
    mid.addEventListener("click", (e) => {
      e.stopPropagation();
      const prev = levels.pop();
      if (prev) draw(prev);
      else closeRadial();
    });
    wheel.append(mid);
  };
  draw(top);
}

if (typeof window !== "undefined") {
  window.addEventListener("resize", closeRadial);
  window.addEventListener("keydown", (e) => e.key === "Escape" && overlay && (e.stopPropagation(), closeRadial()), true);
}
