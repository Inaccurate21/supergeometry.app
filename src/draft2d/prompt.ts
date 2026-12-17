// 2D design's questions in the app's language (kept apart from the workspace, so they can be tried alone).
import { tr } from "../i18n";

/**
 * A prompt in the app's language, without its [keywords] (they're buttons): whole, or its words and the default or
 * hint in brackets after them each on their own ("Radius <5>", "Point (Enter: done)").
 */
export function trPrompt(prompt: string): string {
  const q = prompt.replace(/\s*\[[^\]]*\]/, "").trim();
  const whole = tr(q);
  if (whole !== q) return whole;
  // The default at the end on its own first: "Radius (minus: the long way round) <22.5>" is the list's whole words
  // and its default (split at the first bracket, its words in brackets were left in English). A word as the default
  // (<No>) in Polish too.
  const d = /^(.*?)(\s*<([^<>]*)>)$/.exec(q);
  if (d && d[1] && tr(d[1]) !== d[1]) return `${tr(d[1])}${d[2].replace(`<${d[3]}>`, `<${/^[A-Za-z]/.test(d[3]) ? tr(d[3]) : d[3]}>`)}`;
  const m = /^(.*?)(\s*[<(].*)$/.exec(q);
  if (!m || !m[1]) return whole;
  return tr(m[1]) + m[2].replace(/\(([^)]*)\)/g, (_a, x: string) => `(${tr(x)})`);
}
