// What an exported file is called.

/**
 * The bodies an export takes: those chosen (picked, or isolated), hidden or not; with none chosen, those on show.
 * (STL and STEP took every body then, hidden ones too, where the other formats left them out.)
 */
export function exportBodies(all: readonly { id: string }[], chosen: readonly string[], hidden: (id: string) => boolean): string[] {
  return all.filter((b) => (chosen.length ? chosen.includes(b.id) : !hidden(b.id))).map((b) => b.id);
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
  const safe = (t: string) => t.replace(/[\\/:*?"<>|]+/g, "-").trim();
  const p = safe(project);
  const untitled = !p || /^untitled$/i.test(p);
  if (out.length !== 1) return p || "Untitled";
  const own = given[out[0].id];
  const body = safe(own ?? out[0].name) || "Body";
  if (untitled) return body;
  return bodies.length === 1 && !own ? p : `${p} - ${body}`;
}
