// What a tool's option does: the pointer (a mouse, a pen) held over an option of a tool - on the line at the bottom,
// in its lists or in the tool's window - a card by it says what it is for, many with a moving picture (a hole's head,
// its mouth chamfer, its drill point...). By finger: a tap on an option shows the card for a few seconds.
// Asked for: "more animations / instructions on hovering over options - Hole has no explanation of what Head or
// Mouth chamfer does".

import { tr } from "../i18n";
import { settings } from "../settings";
import { el } from "./ui";

interface Help {
  text: string;
  /** A picture (a small drawing, most of them moving). */
  pic?: string;
}

// ------------------------------------------------------------------ pictures

const W = 160;
const H = 96;
const svg = (body: string) => `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="opt-pic">${body}</svg>`;
/** A block cut through (grey), with a hole drawn in it (white): its outline as a path. */
const block = (holeD: string, extra = "") =>
  svg(`<rect x="10" y="22" width="140" height="66" class="op-solid"/><path d="${holeD}" class="op-hole"/>${extra}`);
/** A screw going into it (moving): a head and a shank. */
const screw = (head: string) => `<g class="op-screw">${head}<rect x="74" y="0" width="12" height="62" class="op-shank"/></g>`;
const flatHead = `<rect x="64" y="-8" width="32" height="10" rx="1" class="op-head"/>`;
const coneHead = `<path d="M60,0 L100,0 L86,14 L74,14 Z" class="op-head"/>`;

const PIC = {
  plain: block("M74,22 L86,22 L86,88 L74,88 Z", screw(flatHead.replace('y="-8"', 'y="-12"'))),
  counterbore: block("M62,22 L98,22 L98,36 L86,36 L86,88 L74,88 L74,36 L62,36 Z", screw(flatHead.replace('y="-8"', 'y="4"'))),
  countersink: block("M60,22 L100,22 L86,36 L86,88 L74,88 L74,36 Z", screw(coneHead)),
  chamfer: block("M68,22 L92,22 L86,28 L86,88 L74,88 L74,28 Z", `<path d="M68,22 L74,28 M92,22 L86,28" class="op-mark"/>`),
  through: block("M74,22 L86,22 L86,88 L74,88 Z", `<path d="M80,4 L80,94" class="op-arrow"/>`),
  blind: block("M74,22 L86,22 L86,64 L74,64 Z", `<path d="M92,22 L92,64" class="op-dim"/><text x="96" y="47" class="op-t">↧</text>`),
  drill: block("M74,22 L86,22 L86,64 L80,72 L74,64 Z", `<path d="M70,64 L80,72 L90,64" class="op-mark"/>`),
  flat: block("M74,22 L86,22 L86,66 L74,66 Z", `<path d="M70,66 L90,66" class="op-mark"/>`),
  headDia: block("M62,22 L98,22 L98,36 L86,36 L86,88 L74,88 L74,36 L62,36 Z", `<path d="M62,15 L98,15" class="op-dim"/>`),
  headDepth: block("M62,22 L98,22 L98,36 L86,36 L86,88 L74,88 L74,36 L62,36 Z", `<path d="M104,22 L104,36" class="op-dim"/>`),
  dia: block("M74,22 L86,22 L86,88 L74,88 L74,22 Z", `<path d="M74,15 L86,15" class="op-dim"/>`),
  // Add / Cut / New body / Intersect: a box and a block pulled up from it.
  join: svg(`<rect x="20" y="52" width="120" height="36" class="op-solid"/><rect x="58" y="18" width="44" height="36" class="op-new op-grow"/>`),
  cut: svg(`<rect x="20" y="40" width="120" height="48" class="op-solid"/><rect x="58" y="40" width="44" height="26" class="op-hole op-grow"/>`),
  newBody: svg(`<rect x="20" y="52" width="120" height="36" class="op-solid"/><rect x="58" y="14" width="44" height="36" class="op-other op-grow"/>`),
  intersect: svg(`<rect x="20" y="30" width="80" height="50" class="op-ghost"/><rect x="60" y="20" width="80" height="50" class="op-ghost"/><rect x="60" y="30" width="40" height="40" class="op-new"/>`),
  // A fillet and a chamfer on a corner.
  fillet: svg(`<path d="M20,88 L20,20 L100,20 A40,40 0 0 1 140,60 L140,88 Z" class="op-solid"/><path d="M100,20 A40,40 0 0 1 140,60" class="op-mark"/>`),
  chamferPic: svg(`<path d="M20,88 L20,20 L104,20 L140,56 L140,88 Z" class="op-solid"/><path d="M104,20 L140,56" class="op-mark"/>`),
  shell: svg(`<rect x="20" y="20" width="120" height="68" class="op-solid"/><rect x="32" y="20" width="96" height="56" class="op-hole op-grow"/>`),
  symmetric: svg(`<rect x="20" y="44" width="120" height="8" class="op-sketch"/><rect x="40" y="18" width="80" height="60" class="op-new op-grow2"/>`),
  oneSide: svg(`<rect x="20" y="70" width="120" height="8" class="op-sketch"/><rect x="40" y="22" width="80" height="50" class="op-new op-grow"/>`),
  taper: svg(`<path d="M30,84 L130,84 L110,24 L50,24 Z" class="op-new"/>`),
  thread: svg(`<rect x="60" y="8" width="40" height="80" class="op-solid"/>${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M56,${14 + i * 13} L104,${20 + i * 13}" class="op-mark"/>`).join("")}`),
  copy: svg(`<rect x="22" y="30" width="44" height="44" class="op-ghost"/><rect x="94" y="30" width="44" height="44" class="op-new op-slide"/>`),
};

// ------------------------------------------------------------------ words

/** By the option's name (as written in the code), or "Its field/The choice" for one of a choice's options. */
const HELP: Record<string, Help> = {
  // ---- Hole
  Screw: { text: "The screw the hole is for (M2 to M12): its diameter, and the head's size for a counterbore or countersink, come from it. Other: a size of your own.", pic: PIC.plain },
  Head: { text: "How the top of the hole takes the screw's head: None - a plain hole; Counterbore - a step, so a cap screw's head sits below the face; Countersink - a cone, for a flat (countersunk) screw flush with the face.", pic: PIC.counterbore },
  "Head/None": { text: "A plain hole the same size all the way: the screw's head stays on top of the face.", pic: PIC.plain },
  "Head/Counterbore": { text: "A wider step at the top, as deep as Head depth: a cap screw's (socket head) round head sits in it, below the face.", pic: PIC.counterbore },
  "Head/Countersink": { text: "A cone at the top: a flat (countersunk) screw's head sits in it flush with the face.", pic: PIC.countersink },
  "Head diameter": { text: "How wide the step or the cone for the screw's head is at the face.", pic: PIC.headDia },
  "Head depth": { text: "How deep the counterbore's step goes: as tall as the screw's head, or a little more for it to sit below the face.", pic: PIC.headDepth },
  "Mouth chamfer": { text: "A small bevel round the edge of the hole at the face (0: none): the screw goes in easier, and there is no sharp edge. As Fusion's.", pic: PIC.chamfer },
  Through: { text: "On: the hole goes right through the body. Off: to the depth set (a blind hole).", pic: PIC.through },
  Depth: { text: "How deep it goes, from the face.", pic: PIC.blind },
  Bottom: { text: "The bottom of a hole that does not go through: Flat, or Drill point - the cone a drill leaves.", pic: PIC.drill },
  "Bottom/Flat": { text: "A flat bottom (as an end mill leaves it).", pic: PIC.flat },
  "Bottom/Drill point": { text: "The cone a drill's tip leaves at the bottom (118°, as most drills).", pic: PIC.drill },
  "Point angle": { text: "How pointed the drill's tip is: 118° for most drills, 135° for harder metal.", pic: PIC.drill },
  Diameter: { text: "How wide it is across.", pic: PIC.dia },
  // ---- Extrude, Revolve...
  Operation: { text: "What the new shape does to the bodies it touches: Add joins it on, Cut takes it away, Intersect keeps only where they overlap, New body makes it a body of its own. Auto: Add or Cut by which way it goes.", pic: PIC.join },
  "Operation/Add": { text: "The new shape joins the body it touches: one body.", pic: PIC.join },
  "Operation/Cut": { text: "The new shape is taken out of the bodies it goes into.", pic: PIC.cut },
  "Operation/New body": { text: "The new shape is a body of its own, even where it touches another.", pic: PIC.newBody },
  "Operation/Intersect": { text: "Only where the new shape and the body overlap is kept.", pic: PIC.intersect },
  "Operation/Auto": { text: "Add when it is pulled out of a body, Cut when it is pushed into one, a new body in empty space.", pic: PIC.join },
  Sides: { text: "One side: from the sketch one way. Symmetric: the same both ways from the sketch (the distance is the whole).", pic: PIC.symmetric },
  "Sides/One side": { text: "From the sketch one way only.", pic: PIC.oneSide },
  "Sides/Symmetric": { text: "The same both ways from the sketch: it stays in the middle.", pic: PIC.symmetric },
  Ends: { text: "Where it stops: at a Distance, Through all of the body, or Up to a face or a plane picked." },
  "Ends/Distance": { text: "As far as the distance typed or dragged." },
  "Ends/Through all": { text: "Right through every body in the way - a cut that goes all the way, however thick it gets." },
  "Ends/Up to": { text: "Up to a face or a plane you pick: it follows that face if it moves." },
  "Taper end %": { text: "How big the far end is, as a part of the start (100: the same; 50: half as big): a tapered shape.", pic: PIC.taper },
  "Draft angle": { text: "The sides lean in (or out) by this angle as it goes: a mould's draft, so a part comes out of it.", pic: PIC.taper },
  Taper: { text: "The sides lean in (or out) as it goes.", pic: PIC.taper },
  Thickness: { text: "How thick the wall (or the sheet) is.", pic: PIC.shell },
  Angle: { text: "How far round it goes, in degrees (360: all the way round)." },
  "New body": { text: "On: what is made is a body of its own, not joined to the one it touches.", pic: PIC.newBody },
  Copy: { text: "On: a copy is moved (or turned, mirrored...) and the original stays where it was.", pic: PIC.copy },
  "Both sides": { text: "The same each way from where it starts.", pic: PIC.symmetric },
  // ---- Fillet, Chamfer, Shell
  Blend: { text: "The shape of the round: Round - a circle's arc; Smooth (G2) - eases into the faces with no visible edge where it starts (as for a nice, hand-held part).", pic: PIC.fillet },
  "Blend/Round": { text: "A circle's arc between the faces.", pic: PIC.fillet },
  "Blend/Smooth (G2)": { text: "Eases into the faces gently: no line where the round starts, a nicer reflection.", pic: PIC.fillet },
  Size: { text: "Radius: the round's radius. Chord width: how wide it is across, from face to face.", pic: PIC.fillet },
  Type: { text: "Constant / Equal distance: the same all along. Variable / Two distances: different at each end, or on each face.", pic: PIC.chamferPic },
  "Type/Equal distance": { text: "The bevel cuts the same distance into each face.", pic: PIC.chamferPic },
  "Type/Two distances": { text: "A different distance on each of the two faces: a steeper or flatter bevel.", pic: PIC.chamferPic },
  "Corner setback": { text: "Where three rounded edges meet: how far back the corner's patch starts - a smoother corner.", pic: PIC.fillet },
  // ---- Thread
  Pitch: { text: "How far one turn of the thread goes along it (M6: 1 mm; fine threads less).", pic: PIC.thread },
  "Left-hand": { text: "On: the thread turns the other way (tightened anticlockwise) - as on a bicycle's left pedal.", pic: PIC.thread },
  Clearance: { text: "A little room between the bolt and the nut, so that printed parts screw together (0.1-0.3 mm for a 3D printer).", pic: PIC.thread },
  Starts: { text: "How many threads run side by side: more is a faster screw (as a bottle's cap)." },
  // ---- Patterns and moves
  Count: { text: "How many there are, the first one counted." },
  Spacing: { text: "How far apart each one is from the next." },
  Total: { text: "From the first to the last: typed, the spacing is shared out evenly." },
  Link: { text: "On: the copies stay alike - a change of the first one is made on them all." },
  "Mirror across": { text: "The plane (or the face) the mirrored copy is made across." },
  Scale: { text: "Uniform: the same each way. X / Y / Z: each way by its own factor. By reference: a size you know made the size you want." },
  Factor: { text: "How many times bigger (2: twice; 0.5: half)." },
  // ---- Split, Combine
  "Extend splitting tool": { text: "On: a face or a sketch line that is too short is carried on past its ends, so it cuts right through the body." },
  "Body to split": { text: "The body that is cut in pieces." },
  "Splitting tool": { text: "What cuts it: a plane, a face (flat or round), sketch lines, or another body." },
  // ---- Sweep, Loft
  "Profile position": { text: "Where the shape is carried from: where it is drawn, or moved to the path's start." },
  Orientation: { text: "Normal to path: the shape turns with the path. Parallel to profile: it keeps facing one way." },
  Corners: { text: "At a sharp corner of the path: Round turns round it, Mitre meets at a cut (as a picture frame's corner)." },
  "Straight sides": { text: "On: straight lines from one shape to the next, not a smooth curve through them." },
  "Closed loop": { text: "On: the last shape joins back to the first - a ring." },
  Twist: { text: "How far the shape turns as it goes along the path." },
  "End size": { text: "How big the shape is at the end, as a part of the start (1: the same)." },
};

const helpFor = (field: string | undefined, option: string | undefined): Help | null => (field && option ? HELP[`${field}/${option}`] : undefined) ?? (field ? HELP[field] : undefined) ?? (option ? HELP[option] : undefined) ?? null;

// ------------------------------------------------------------------ what is under the pointer

interface Said {
  field?: string;
  option?: string;
}

/** The option an element of a tool is (its field's name and, for one of a choice's, the option's), as written in the code. */
function optionOf(target: Element): { el: HTMLElement; said: Said } | null {
  // The line at the bottom and its lists: a word of the tool's own ("p-<type>-<label>", an option "…-<id>").
  const word = target.closest<HTMLElement & { word?: { key: string; label: string; cap?: string; kind: string } }>(".sn-word[data-key^='p-']");
  if (word?.word) {
    const w = word.word;
    const m = /^p-(choice|toggle|number|slider|slot|chips)-(.+)$/.exec(w.key);
    if (!m) return null;
    const [, kind, rest] = m;
    // (A choice's option: its key has the option's id after the field's name.)
    if (kind === "choice" && !w.cap && w.kind === "verb") {
      const cut = rest.lastIndexOf("-");
      return { el: word, said: { field: cut > 0 ? rest.slice(0, cut) : rest, option: w.label } };
    }
    return { el: word, said: { field: w.cap ?? w.label } };
  }
  // The tool's window.
  const opt = target.closest<HTMLElement>("[data-opt]");
  if (opt) {
    const [field, option] = (opt.dataset.opt ?? "").split("|");
    return { el: opt, said: { field: field || undefined, option: option || undefined } };
  }
  return null;
}

// ------------------------------------------------------------------ the card

let card: HTMLElement | null = null;
let over: HTMLElement | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let gone: ReturnType<typeof setTimeout> | undefined;

function hide(): void {
  clearTimeout(timer);
  clearTimeout(gone);
  card?.remove();
  card = null;
  over = null;
}

function show(at: HTMLElement, said: Said, help: Help): void {
  hide();
  over = at;
  const c = el("div", "tooltip-card opt-help");
  const head = el("div", "tooltip-head");
  head.append(el("span", "tooltip-name", said.option ? `${tr(said.field ?? "")} · ${tr(said.option)}` : tr(said.field ?? said.option ?? "")));
  c.append(head);
  if (help.pic) {
    const art = el("div", "tooltip-art opt-art");
    art.innerHTML = help.pic;
    c.append(art);
  }
  c.append(el("div", "tooltip-text", help.text));
  document.body.append(c);
  card = c;
  // Over it, or under it where there is no room (the line at the bottom: over it).
  const r = at.getBoundingClientRect();
  const w = c.offsetWidth;
  const h = c.offsetHeight;
  const x = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
  const y = r.top - h - 10 >= 8 ? r.top - h - 10 : Math.min(window.innerHeight - h - 8, r.bottom + 10);
  c.style.left = `${x}px`;
  c.style.top = `${y}px`;
}

/** Is there a card for this option (for the tests)? */
export function optionHelpOf(field: string, option?: string): string | null {
  return helpFor(field, option)?.text ?? null;
}

export function setupOptionHelp(): void {
  if (typeof document === "undefined") return;
  document.addEventListener("pointerover", (ev) => {
    if (ev.pointerType === "touch" || !settings.value.showHints) return;
    const hit = ev.target instanceof Element ? optionOf(ev.target) : null;
    const help = hit ? helpFor(hit.said.field, hit.said.option) : null;
    if (!hit || !help) {
      if (over && !(ev.target instanceof Node && over.contains(ev.target))) hide();
      return;
    }
    if (hit.el === over) return;
    hide();
    over = hit.el;
    timer = setTimeout(() => hit.el.isConnected && over === hit.el && show(hit.el, hit.said, help), 600);
  });
  // By finger: a tap on an option shows its card for a while (the tap does its work too).
  let down: { x: number; y: number; t: number; el: HTMLElement; said: Said; help: Help } | null = null;
  document.addEventListener(
    "pointerdown",
    (ev) => {
      hide();
      down = null;
      if (ev.pointerType !== "touch" || !settings.value.showHints) return;
      const hit = ev.target instanceof Element ? optionOf(ev.target) : null;
      const help = hit ? helpFor(hit.said.field, hit.said.option) : null;
      if (hit && help) down = { x: ev.clientX, y: ev.clientY, t: performance.now(), el: hit.el, said: hit.said, help };
    },
    true,
  );
  document.addEventListener(
    "pointerup",
    (ev) => {
      const d = down;
      down = null;
      if (!d || Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 14 || performance.now() - d.t > 700) return;
      // (After the tap's own work: the line may be drawn again - the card goes by where the option was.)
      setTimeout(() => {
        const r = d.el.getBoundingClientRect();
        const stand = d.el.isConnected ? d.el : Object.assign(document.createElement("div"), { getBoundingClientRect: () => r });
        show(stand as HTMLElement, d.said, d.help);
        gone = setTimeout(hide, 5000);
      }, 80);
    },
    true,
  );
  document.addEventListener("keydown", hide, true);
  window.addEventListener("blur", hide);
}
