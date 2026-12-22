// What an exported file is called.
import { tr } from "../i18n";

/** A project with no name yet ("Untitled", or nothing) is "Untitled" in the user's language in a file's name. */
const named = (p: string) => (!p || /^untitled$/i.test(p) ? tr("Untitled") : p.replace(/^untitled(?= \(\d+\)$)/i, tr("Untitled")));

/** A project's name without a file ending it was opened with (".super", ".super.json" from a phone's saving). */
const bare = (p: string) => p.replace(/\.(super|tessel)(\.json)?$/i, "").trim();

/**
 * The bodies an export takes: those chosen (picked, or isolated), hidden or not; with none chosen, those on show.
 * (STL and STEP took every body then, hidden ones too, where the other formats left them out.)
 */
export function exportBodies(all: readonly { id: string }[], chosen: readonly string[], hidden: (id: string) => boolean): string[] {
  return all.filter((b) => (chosen.length ? chosen.includes(b.id) : !hidden(b.id))).map((b) => b.id);
}

/**
 * A file's name (without its ending) from a text: signs a file name cannot have (/ \ : * ? " < > |) are dashes, and
 * with nothing left, `fallback`. (Some downloads went to the browser as they were: a project called "Lid 1/2".)
 */
export function fileNameOf(text: string, fallback = "Untitled"): string {
  // (Signs or dots alone - "???", "..." - are no name: they made a file called "-.super" or "....super".)
  const name = text.replace(/[\\/:*?"<>|]+/g, "-").trim();
  return /^[-.\s]*$/.test(name) ? fallback : name;
}

/**
 * A download named after the project and what it is ("Lid - parts list"): the project's name made a file name first,
 * then `what` put after it (`join` between). (Joined first and cleaned after, a project called "???" gave
 * "- timelapse.mp4".) `what` must be a file name already.
 */
export function projectFileName(project: string, what: string, join = " - "): string {
  return `${named(fileNameOf(bare(project)))}${join}${tr(what)}`;
}

/** A project opened from a file: named after the file, without its ending (a file called just ".super": Untitled). */
export function projectNameOf(file: string): string {
  return bare(file) || "Untitled";
}

/**
 * The name of an exported file (without its ending), from the bodies in it (`ids`; none given: all of them).
 *
 * One body: its own name - by itself in a project that has no name yet, after the project's name otherwise (left out
 * where it is the project's only body and was never given a name). Several: the project's name.
 */
export function exportName(project: string, bodies: { id: string; name: string }[], given: Record<string, string>, ids: string[] = []): string {
  const out = ids.length ? bodies.filter((b) => ids.includes(b.id)) : bodies;
  // (Signs a file name cannot have are dashes, in the project's name too, and a backslash with them: they were kept
  // there, and a project called "Lid 1/2" or a body "A\B" went to the browser as they were.)
  const safe = (t: string) => fileNameOf(t, "");
  const p = named(safe(bare(project)));
  const untitled = !safe(bare(project)) || /^untitled$/i.test(safe(bare(project)));
  if (out.length !== 1) return named(p);
  const own = given[out[0].id];
  // (A body never named is called as the app shows it: "Bryła 1", not "Body 1".)
  const body = safe(own ?? tr(out[0].name)) || tr("Body");
  if (untitled) return body;
  return bodies.length === 1 && !own ? p : `${p} - ${body}`;
}

/**
 * A body's file name in the ZIP of "each body in its own file", with its ending. Signs a file name cannot have are
 * dashes; a name Windows keeps for itself (CON, NUL, COM1...) gets a "_"; a dot or space at the end is left off and a
 * very long name is cut to 100 letters (they went into the ZIP as they were, and Windows could not unpack them).
 * `used` holds the names given so far, in small letters: a name again gets a number.
 */
export function eachFileName(name: string, ending: string, used: Set<string>): string {
  const tidy = (t: string) => t.trim().replace(/[. ]+$/, "");
  let base = tidy(Array.from(tidy(name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-"))).slice(0, 100).join("")) || "Body";
  base = base.replace(/^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(?=\.|$)/i, "$1_");
  let n = base;
  for (let k = 2; used.has(n.toLowerCase()); k++) n = `${base} ${k}`;
  used.add(n.toLowerCase());
  return `${n}.${ending}`;
}
