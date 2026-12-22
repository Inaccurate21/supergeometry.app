// Filament variants for a printer and a nozzle: each is a name (as "Prusa-like 0.4 · PETG") and the values that
// belong to that pairing - the play for fits and for moving parts, the bed, how fast it lays plastic, the
// filament's price, its nozzle and bed temperatures (shown with it, to set in the slicer). Picking one
// sets those values for every tool that uses them; the values in use can be kept as a new one.

export interface PrintProfile {
  name: string;
  printer: string;
  nozzle: number;
  filament: string;
  nozzleTemp: number;
  bedTemp: number;
  play: number;
  playMoving: number;
  flow: number;
  price: number;
  bed: [number, number, number];
}

/** What a profile sets, under the settings' own names. */
export interface ProfileValues {
  printPlay: number;
  printPlayMoving: number;
  printFlow: number;
  printPrice: number;
  printBed: [number, number, number];
}

/** A starting set: the usual nozzles and plastics, with typical values (each to adjust to one's own printer). */
export const STARTER_PROFILES: PrintProfile[] = [
  { name: "0.4 · PLA", printer: "", nozzle: 0.4, filament: "PLA", nozzleTemp: 210, bedTemp: 60, play: 0.2, playMoving: 0.4, flow: 12, price: 90, bed: [220, 220, 250] },
  { name: "0.4 · PETG", printer: "", nozzle: 0.4, filament: "PETG", nozzleTemp: 240, bedTemp: 80, play: 0.25, playMoving: 0.45, flow: 10, price: 95, bed: [220, 220, 250] },
  { name: "0.4 · ABS", printer: "", nozzle: 0.4, filament: "ABS", nozzleTemp: 250, bedTemp: 100, play: 0.25, playMoving: 0.45, flow: 11, price: 90, bed: [220, 220, 250] },
  { name: "0.4 · TPU", printer: "", nozzle: 0.4, filament: "TPU", nozzleTemp: 225, bedTemp: 50, play: 0.3, playMoving: 0.5, flow: 4, price: 140, bed: [220, 220, 250] },
  { name: "0.6 · PLA", printer: "", nozzle: 0.6, filament: "PLA", nozzleTemp: 220, bedTemp: 60, play: 0.3, playMoving: 0.5, flow: 22, price: 90, bed: [220, 220, 250] },
  { name: "0.2 · PLA", printer: "", nozzle: 0.2, filament: "PLA", nozzleTemp: 205, bedTemp: 60, play: 0.12, playMoving: 0.25, flow: 3, price: 90, bed: [220, 220, 250] },
];

export const profileValues = (p: PrintProfile): ProfileValues => ({ printPlay: p.play, printPlayMoving: p.playMoving, printFlow: p.flow, printPrice: p.price, printBed: [...p.bed] as [number, number, number] });

/** A profile's name made from its parts: "<printer> <nozzle> · <filament>". */
export const profileName = (printer: string, nozzle: number, filament: string): string => `${printer.trim() ? `${printer.trim()} ` : ""}${nozzle} · ${filament.trim() || "PLA"}`;

/** The values in use kept as a profile (temperatures from the one picked before, else the plastic's usual). */
export function profileFrom(v: ProfileValues, printer: string, nozzle: number, filament: string, temps?: { nozzleTemp: number; bedTemp: number }): PrintProfile {
  const usual = STARTER_PROFILES.find((p) => p.filament.toLowerCase() === filament.trim().toLowerCase()) ?? STARTER_PROFILES[0];
  return { name: profileName(printer, nozzle, filament), printer: printer.trim(), nozzle, filament: filament.trim() || "PLA", nozzleTemp: temps?.nozzleTemp ?? usual.nozzleTemp, bedTemp: temps?.bedTemp ?? usual.bedTemp, play: v.printPlay, playMoving: v.printPlayMoving, flow: v.printFlow, price: v.printPrice, bed: [...v.printBed] as [number, number, number] };
}

/** The list with `p` in it: one of the same name replaced, else added; in name order. */
export const withProfile = (list: PrintProfile[], p: PrintProfile): PrintProfile[] => [...list.filter((x) => x.name !== p.name), p].sort((a, b) => a.name.localeCompare(b.name));

/** Is what is in use still that profile (nothing changed by hand since it was picked)? */
export const matches = (p: PrintProfile, v: ProfileValues): boolean =>
  p.play === v.printPlay && p.playMoving === v.printPlayMoving && p.flow === v.printFlow && p.price === v.printPrice && p.bed.every((x, i) => x === v.printBed[i]);
