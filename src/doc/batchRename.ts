/**
 * Many bodies renamed at once: a pattern for the new names - {name} the name now, {n} a number counted up from a
 * start, by a step, with as many digits as asked (zeros in front) - and a piece of text found in each name and
 * replaced first. "Śruba {n}" with start 1: Śruba 1, Śruba 2...; "{name} L" adds " L" to each.
 */

export interface RenameRule {
  pattern: string;
  start: number;
  step: number;
  digits: number;
  find: string;
  replace: string;
}

export const RENAME_DEFAULT: RenameRule = { pattern: "{name}", start: 1, step: 1, digits: 1, find: "", replace: "" };

/** The new names, in the same order (a name left empty by the rule: the old one). */
export function newNames(old: string[], rule: Partial<RenameRule>): string[] {
  const r = { ...RENAME_DEFAULT, ...rule };
  const pattern = r.pattern.trim() || "{name}";
  // (No {n} in it and more than one body: a number after each, so no two come out the same.)
  const withN = /\{n\}/i.test(pattern) || old.length < 2 || /\{name\}/i.test(pattern) ? pattern : `${pattern} {n}`;
  return old.map((name, i) => {
    const base = r.find ? name.split(r.find).join(r.replace) : name;
    const n = String(Math.round(r.start + i * r.step)).padStart(Math.max(1, Math.round(r.digits)), "0");
    const out = withN.replace(/\{name\}/gi, base).replace(/\{n\}/gi, n).trim();
    return out || name;
  });
}
