// What the words of Strength and of Stress Analysis mean, for someone who never did either (ui/workCard.ts shows them).

import type { Word } from "../ui/workCard";

const HELD = "The faces that can not move: where the part is screwed or glued to a wall, clamped in a vice, or stands on the floor. Without them it would only fly away under the load, so at least one is needed. On a shelf bracket: the side against the wall. Tap only what is really held - with more, the part looks stronger than it is.";

export const HELD_NOW = "Tap the faces that can not move: where the part is screwed, glued or clamped, or what it stands on. On a shelf bracket: the side against the wall.";
export const PUSHED_NOW = "Now tap the faces the load is on: the top of a shelf, the inside of a hook, a pedal. Then set how much.";

/** A body that presses (pressing.ts), in both. */
const PRESS: Word[] = [
  { name: "Load from", art: "pushed", text: "Faces you tap: you say how much is on them. A body that presses: another body in the project does it, where it touches the part." },
  { name: "Pressing body", art: "way", text: "It goes down (or the way you set) from where it stands until it touches the part; it need not touch it yet. It is taken as hard: only the part bends. Reaching out past the part it presses harder on that side." },
  { name: "Where", art: "held", text: "As it stands: straight on from where the body is in the project. Or tap a place on the part: the body is put over it, its middle there. Nothing in the project moves." },
  { name: "How hard", art: "bend", text: "Its weight: what it weighs, on Earth, on the Moon or with a gravity of your own. A force: so many newtons, as a press gives. A drop: it falls from a height. A hit: it comes at a speed. The weight is from the body's material; with none given it is weighed as printed plastic, and you can type your own." },
  { name: "A drop, a hit", art: "safety", text: "The blow goes into bending the part: a stiff part is hit much harder than one that gives. The card says how many newtons it comes to at its hardest. It is reckoned on the safe side: nothing lost in the bounce or a dent." },
];

export const STRENGTH_WORDS: Word[] = [
  { name: "Held", art: "held", text: HELD },
  { name: "Pushed", art: "pushed", text: "The faces the load presses on or hangs from: the top of a shelf, the inside of a hook, a pedal." },
  { name: "Load (kg)", art: "bend", text: "How much stands or hangs there, all of it together; it is shared over the pushed faces. A kilogram pulls down with about 10 newtons." },
  { name: "Way", art: "way", text: "Which way the load goes: Down as a weight does, Into the face as a hand that pushes, Out of the face as one that pulls." },
  { name: "Material", art: "layers", text: "What the part is made of: how easily it bends, and how much it takes. A printed part is weaker between its layers; wood is taken along its grain. A body given a material in the app starts with that one." },
  { name: "Load stays on", art: "safety", text: "On: it hangs there for months or years. Plastic and wood slowly give way under it, so they take much less; steel does not mind." },
  { name: "Solid (100% infill)", art: "mesh", text: "A printed part is walls with a thin infill inside, as set in the print settings. On: as if it were printed full." },
  { name: "The colours", art: "scale", text: "Blue: hardly loaded. Red: all the material takes - there it stays bent, or breaks. The bend is drawn much larger than it is; the card says how much it really is." },
  ...PRESS,
];

export const STRESS_WORDS: Word[] = [
  { name: "Held fixed", art: "held", text: HELD },
  { name: "Force on", art: "pushed", text: "The faces the force acts on: the top of a shelf, the inside of a hook, a hole a bolt pulls in." },
  { name: "Force (N)", art: "bend", text: "How hard, in newtons, all together: a weight of 1 kg is about 10 N, of 100 kg about 1000 N." },
  { name: "Direction", art: "way", text: "Which way the force goes: straight into the face or out of it, or along an axis (−Z is down, as a weight goes)." },
  { name: "Material", art: "layers", text: "Its stiffness E says how little it bends (steel 210 GPa, wood about 10, plastic 1-3); its limit how much stress it takes before it stays bent (yield) or breaks. Wood is taken along its grain." },
  { name: "Mesh", art: "mesh", text: "The part is worked out as many small blocks. Finer: closer to the truth round corners and in thin places, but longer." },
  { name: "Von Mises stress", art: "scale", text: "How hard the material is loaded at each spot (MPa: newtons on each square millimetre), pulling, bending and twisting put into one number. Blue: hardly; red: the most there is in the part. Compare it with what the material takes." },
  { name: "Safety factor", art: "safety", text: "How many times larger the force could be before the material gives way. Under 1: it gives way. For steel 1.5-2 is usual; for what breaks with no warning (glass, stone, cast iron), or where someone could get hurt, much more." },
  ...PRESS,
];
