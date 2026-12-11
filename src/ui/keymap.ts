// Shortcuts of one's own (Settings > Controls > Custom): which keys run which command.
//
// Every command has the shortcut the app gives it (or none). A shortcut set here goes over that: it is one to three
// presses in a row, each a key with or without Ctrl, Alt and Shift - "Q", "Ctrl+Shift+K", "G L". They are kept in the
// browser, per device. A command's own key stops running it once it has another (or none), unless that key is also
// some other command's that still has it.

/** A command a shortcut can be given to. */
export interface KeyCommand {
  /** "app:undo", "tool:Create › Extrude", "sketch:Line": where it works is its first part. */
  id: string;
  label: string;
  /** Where it is ("Create › Extrude"), where that says more than its name. */
  where?: string;
  /** The heading it is listed under. */
  group: string;
  /** The shortcut the app gives it ("E", "Ctrl+Z"). */
  def?: string;
  /** A sketch's tool that can be started from the model too (Line: a sketch is begun with it). */
  anywhere?: boolean;
  /** Run it: false where it cannot be run as things are (the key then goes on to mean what it did). */
  run(): boolean;
}

export type Scope = "model" | "sketch" | "other";

const STORE = "sg.keys";
const QUIET = new Set(["Control", "Shift", "Alt", "Meta", "AltGraph", "CapsLock", "NumLock", "ScrollLock", "Dead", "Unidentified", "Process", "OS", "Fn"]);

/** One press, as it is written: "Ctrl+Shift+K", "G", "?", "F2". Null for a modifier on its own. */
export function strokeOf(e: { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; shiftKey?: boolean }): string | null {
  if (!e.key || QUIET.has(e.key)) return null;
  const one = e.key.length === 1;
  const name = e.key === " " ? "Space" : one ? e.key.toUpperCase() : e.key;
  // (A sign that needs Shift to be typed - "?" - is that sign, not Shift and something.)
  const shift = !!e.shiftKey && !(one && e.key !== " " && !/[a-z0-9]/i.test(e.key));
  return [e.ctrlKey || e.metaKey ? "Ctrl" : "", e.altKey ? "Alt" : "", shift ? "Shift" : "", name].filter(Boolean).join("+");
}

/** Why a shortcut cannot be this (null: it can). */
export function refused(combo: string): string | null {
  const first = combo.split(" ")[0];
  if (/^(Escape|Enter|Tab|Backspace|Delete)$/.test(first)) return `${first} has its own job in every tool`;
  if (/^[0-9.,\-(]$/.test(first) || first === "Space") return "Digits, signs and Space type values into the tools";
  return null;
}

function load(): Record<string, string> {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) ?? "{}") as unknown;
    // (Keys that can't be given, kept all the same in a damaged store - Escape, Enter, a digit: they ran the command
    // in every tool, and Escape closed nothing, a typed value lost its digit.)
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, x]) => typeof x === "string" && !(x && refused(x)))) as Record<string, string>;
  } catch {
    // (No storage, or not what was kept: the app's own shortcuts.)
  }
  return {};
}

let custom: Record<string, string> = load();
const listeners = new Set<() => void>();

/** The shortcuts set by hand: a command's id to its shortcut ("" for none at all). */
export const customKeys = {
  get all(): Readonly<Record<string, string>> {
    return custom;
  },
  /** A shortcut for a command; null: the app's own again. */
  set(id: string, combo: string | null): void {
    const next = { ...custom };
    if (combo === null) delete next[id];
    else next[id] = combo;
    this.replace(next);
  },
  replace(next: Record<string, string>): void {
    custom = next;
    try {
      if (Object.keys(next).length) localStorage.setItem(STORE, JSON.stringify(next));
      else localStorage.removeItem(STORE);
    } catch {
      // (Kept for this visit only.)
    }
    listeners.forEach((fn) => fn());
  },
  onChange(fn: () => void): void {
    listeners.add(fn);
  },
};

const scopeOf = (id: string) => id.split(":")[0];
const SCOPES: Scope[] = ["model", "sketch", "other"];
/** Can the two be on at the same time (so one key cannot be both)? A sketch's tools and the model's are not. */
const together = (a: string, b: string) => scopeOf(a) === "app" || scopeOf(b) === "app" || scopeOf(a) === scopeOf(b);
/** A sketch's tool that can be started from the model too (Line: a sketch is begun with it). */
const fromModel = (c: KeyCommand | undefined) => !!c && scopeOf(c.id) === "sketch" && !!c.anywhere;
/** As `together`, knowing the commands: a sketch's tool that also starts from the model (Line by L) is on with the
 * model's tools there. */
const meet = (a: KeyCommand, b: string, cmds: KeyCommand[]): boolean => {
  if (together(a.id, b)) return true;
  const other = cmds.find((c) => c.id === b);
  return (fromModel(a) && scopeOf(b) === "tool") || (fromModel(other) && scopeOf(a.id) === "tool");
};
/**
 * A model's tool and a sketch's that also starts from the model, of the same name (Offset Edge, O for both): one action
 * in two places, each run where it belongs (the tool with an edge picked, the sketch's in a sketch). They may have the
 * same keys: neither takes them from the other.
 */
const oneAction = (a: KeyCommand, b: KeyCommand | undefined): boolean =>
  !!b && a.label === b.label && ((scopeOf(a.id) === "tool" && fromModel(b)) || (scopeOf(b.id) === "tool" && fromModel(a)));
/** Is the command on (its shortcut set by hand run) in this scope? */
const inScope = (c: { id: string; anywhere?: boolean }, scope: Scope) => {
  const s = scopeOf(c.id);
  return s === "app" || (scope === "model" && (s === "tool" || (s === "sketch" && !!c.anywhere))) || (scope === "sketch" && s === "sketch");
};

/** The shortcut a command has now: its own by hand, or the app's (undefined: none). */
export function keyOf(c: KeyCommand, set: Readonly<Record<string, string>> = custom): string | undefined {
  return c.id in set ? set[c.id] || undefined : c.def;
}

/**
 * What stands in the way of giving `combo` to command `id`: another command set by hand to the same keys, or to
 * keys that begin the same way ("G" and "G L" cannot both be: the first would always run before the second).
 */
export function clash(combo: string, id: string, cmds: KeyCommand[], set: Readonly<Record<string, string>> = custom): { with: KeyCommand; how: "same" | "start" } | null {
  const me = cmds.find((c) => c.id === id);
  for (const c of cmds) {
    const have = set[c.id];
    if (c.id === id || !have || !meet(c, id, cmds)) continue;
    // (The model's Offset Edge and a sketch's can both be the same keys: in the model with an edge picked the tool
    // runs, in a sketch the sketch's. Keys that begin the other's still clash: the longer could never be reached.)
    if (have === combo && !oneAction(c, me)) return { with: c, how: "same" };
    if (have.startsWith(`${combo} `) || combo.startsWith(`${have} `)) return { with: c, how: "start" };
  }
  return null;
}

/**
 * Every command that gives up `combo` when `id` is given it: each one set by hand to the same keys that is on with
 * `id` (a 'same' clash). Where both Offset Edge rows have the keys, a command on with both takes them from both: from
 * one only, the other would keep keys that never run it (in a sketch Line's would run first).
 */
export function takenFrom(combo: string, id: string, cmds: KeyCommand[], set: Readonly<Record<string, string>> = custom): KeyCommand[] {
  const me = cmds.find((c) => c.id === id);
  return cmds.filter((c) => c.id !== id && set[c.id] === combo && meet(c, id, cmds) && !oneAction(c, me));
}

/**
 * Commands by name, for a note: "Fillet and Extend". A sketch's that has a model tool's name among `cmds` is "the
 * sketch's Offset Edge": "taken from Offset Edge" would not say which of the two lost its keys.
 */
export function named(xs: KeyCommand[], cmds: KeyCommand[] = xs): string {
  return xs.map((x) => (scopeOf(x.id) === "sketch" && cmds.some((y) => y.id !== x.id && y.label === x.label) ? `the sketch's ${x.label}` : x.label)).join(" and ");
}

/** The commands whose own (the app's) shortcut is `combo` and still is, among those that work in a scope with `id`. */
export function sharesDefault(combo: string, id: string, cmds: KeyCommand[], set: Readonly<Record<string, string>> = custom): KeyCommand[] {
  return cmds.filter((c) => c.id !== id && c.def === combo && !(c.id in set) && meet(c, id, cmds));
}

/**
 * Where a command's own (the app's) key runs it: where the command is on. But a key of the app's own without Ctrl
 * (F fits the view, ? lists the keys) only in the model: with a sketch or another tool open, the plain keys are the
 * tool's, and the app reads them only with no tool open.
 */
export function ownKeyScopes(c: KeyCommand): Scope[] {
  const plain = scopeOf(c.id) === "app" && !c.def?.startsWith("Ctrl+");
  return SCOPES.filter((s) => inScope(c, s) && (!plain || s === "model"));
}

/**
 * Where command `c`'s own key runs it no more once `id` has keys that begin with that key: where `id` is on (its first
 * key waits there for the rest) and the key ran `c`. None where the two never meet: a sketch's Construction given
 * "F X" leaves Fit's F as it was (F fits the view only in the model, and Construction is on only in a sketch).
 */
export function stopsIn(c: KeyCommand, id: string, cmds: KeyCommand[]): Scope[] {
  const me = cmds.find((x) => x.id === id) ?? { id };
  return ownKeyScopes(c).filter((s) => inScope(me, s));
}

/**
 * The commands whose own (the app's) shortcut begins `combo`, or is begun by it, and runs them no more somewhere
 * (see stopsIn): given "E X", Extrude's own E waits for the X and runs no more.
 */
export function startsDefault(combo: string, id: string, cmds: KeyCommand[], set: Readonly<Record<string, string>> = custom): KeyCommand[] {
  return cmds.filter((c) => c.id !== id && !!c.def && !(c.id in set) && (combo.startsWith(`${c.def} `) || c.def.startsWith(`${combo} `)) && stopsIn(c, id, cmds).length > 0);
}

const PLACE: Record<Scope, string> = { model: "in the model", sketch: "in a sketch", other: "with another tool open" };

/**
 * What to say of `startsDefault`: "Circle's own C begins the same way: it runs no more in the model", with where it
 * stops when that is not everywhere the key ran it (Chamfer given "C H": in a sketch C still draws a circle). A name
 * with the same key in the model and in a sketch (Move/Rotate's M) is said once, and where it ran is where any of
 * its rows ran (Chamfer given "M X": in a sketch M still moves). Null: nothing to say.
 */
export function startsNote(combo: string, id: string, cmds: KeyCommand[], set: Readonly<Record<string, string>> = custom): string | null {
  const by = new Map<string, { stops: Set<Scope>; ran: Set<Scope> }>();
  for (const c of startsDefault(combo, id, cmds, set)) {
    const name = `${c.label}'s own ${c.def}`;
    const e = by.get(name) ?? { stops: new Set<Scope>(), ran: new Set<Scope>() };
    stopsIn(c, id, cmds).forEach((s) => e.stops.add(s));
    // (Its rows whose key does not stop count too: the sketch's Move/Rotate, for a model tool given "M X".)
    for (const x of cmds) if (x.id !== id && x.label === c.label && x.def === c.def && !(x.id in set)) ownKeyScopes(x).forEach((s) => e.ran.add(s));
    by.set(name, e);
  }
  // (Those that stop in the same places are said together.)
  const at = new Map<string, string[]>();
  for (const [name, e] of by) {
    const where = e.stops.size === e.ran.size ? "" : ` ${SCOPES.filter((s) => e.stops.has(s)).map((s) => PLACE[s]).join(" and ")}`;
    at.set(where, [...(at.get(where) ?? []), name]);
  }
  return [...at].map(([where, names]) => `${names.join(" and ")} begins the same way: it runs no more${where}`).join("; ") || null;
}

/**
 * Keys as they are pressed, matched against the shortcuts set by hand. `press` says what became of one: "run" (a
 * command ran), "wait" (the start of a longer shortcut: more to come), "off" (the app's own key of a command that
 * has been given another: it does nothing now), or null (not one of these: it means what it always did).
 */
export class KeyRunner {
  private held: string[] = [];
  private at = 0;

  constructor(
    private commands: () => KeyCommand[],
    private scope: () => Scope,
    /** How long a shortcut of several presses waits for its next one (ms). */
    private patience = 1200,
  ) {}

  press(stroke: string, now = Date.now()): "run" | "wait" | "off" | null {
    const set = customKeys.all;
    if (!Object.keys(set).length) return null;
    if (now - this.at > this.patience) this.held = [];
    this.at = now;
    const cmds = this.commands();
    const scope = this.scope();
    const mine = cmds.filter((c) => set[c.id] && inScope(c, scope));
    const seq = [...this.held, stroke].slice(-3);
    // The longest run of presses that is a shortcut (or the start of one) wins.
    for (let n = seq.length; n >= 1; n--) {
      const tail = seq.slice(-n).join(" ");
      const exact = mine.filter((c) => set[c.id] === tail);
      if (exact.length) {
        this.held = [];
        for (const c of exact) if (c.run()) return "run";
        // (None of them can be run as things are: the key is no one's just now.)
        break;
      }
      if (mine.some((c) => set[c.id].startsWith(`${tail} `))) {
        this.held = seq.slice(-n);
        return "wait";
      }
    }
    this.held = [];
    // The app's own key of commands that all have another shortcut now: it runs nothing.
    const owners = cmds.filter((c) => c.def === stroke && inScope(c, scope));
    if (owners.length && owners.every((c) => c.id in set)) return "off";
    return null;
  }
}

/**
 * The shortcut to show beside one of the app's own commands in a menu ("app:fit"): the one set by hand (nothing where
 * it was set to none), else `def`, the app's own key where it runs the command. (Zoom to Fit said F in the menu with
 * a pick or a tool open, where F does something else or nothing, and after Fit was given another key.)
 */
export function appKey(id: string, def: string | undefined): string | undefined {
  return id in custom ? custom[id] || undefined : def;
}

/**
 * The shortcut to show beside a command's name on a button: the one set by hand, where there is one (nothing where
 * it was set to none), else the app's own as given.
 */
export function shownKey(label: string, def: string | undefined, sketch: boolean): string | undefined {
  const keys = Object.keys(custom);
  if (!keys.length) return def;
  const id = keys.find((k) => (sketch ? k === `sketch:${label}` : k.startsWith("tool:") && (k === `tool:${label}` || k.endsWith(` › ${label}`))));
  return id === undefined ? def : custom[id] || undefined;
}
