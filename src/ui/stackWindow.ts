// Tolerance stack-up, in a window over the model: a chain of sizes typed as on a drawing ("50 ±0.1", "-20 g6"), each
// adding to or taking from the gap at the end; the gap's worst case and statistical range, live, each link's share,
// and whether it stays within what it must be.
import { parseLink, stackUp, type Link } from "../doc/stackup";
import { tr } from "../i18n";
import { el } from "./ui";

interface Row { name: string; text: string }
const KEY = "sg.stackup";
const FIRST: { rows: Row[]; lo: string; hi: string } = {
  rows: [
    { name: "Housing", text: "50 ±0.1" },
    { name: "Part", text: "-20 +0.05/-0.02" },
    { name: "Spacer", text: "-29.8 0/-0.1" },
  ],
  lo: "0.02",
  hi: "0.5",
};
function load(): typeof FIRST {
  try {
    const got = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (got && Array.isArray(got.rows)) return got;
  } catch {
    // (none kept, or none allowed)
  }
  const first = structuredClone(FIRST);
  first.rows.forEach((r) => (r.name = tr(r.name)));
  return first;
}
function keep(s: typeof FIRST): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // (not kept: still works)
  }
}

let win: HTMLElement | null = null;
const f3 = (v: number) => `${v >= 0 ? "" : "−"}${Math.abs(+v.toFixed(4))}`;

export function showStackup(): void {
  win?.remove();
  const st = load();
  const w = (win = el("div", "sel-filter inspect-win stack-win"));
  const head = el("div", "sel-filter-head");
  head.append(el("span", "", tr("Tolerance stack-up")));
  const x = el("button", "sel-filter-btn", "×");
  x.title = tr("Close");
  x.addEventListener("click", () => (w.remove(), (win = null)));
  head.append(x);
  const list = el("div", "stack-list");
  const out = el("div", "stack-out");
  const help = el("div", "var-empty", tr("Each size as on a drawing: 50 ±0.1 · 20 +0.05/-0.02 · 25 H7 · a minus in front takes it away from the gap."));
  const add = el("button", "text-btn", `+ ${tr("Add a size")}`);
  add.addEventListener("click", () => (st.rows.push({ name: `${tr("Size")} ${st.rows.length + 1}`, text: "10 ±0.05" }), draw()));
  const must = el("div", "inspect-row stack-must");
  const lo = el("input", "stack-in") as HTMLInputElement;
  const hi = el("input", "stack-in") as HTMLInputElement;
  lo.value = st.lo;
  hi.value = st.hi;
  lo.inputMode = hi.inputMode = "decimal";
  lo.oninput = hi.oninput = () => ((st.lo = lo.value), (st.hi = hi.value), result());
  must.append(el("span", "inspect-label", tr("The gap must be from")), lo, el("span", "inspect-label", tr("to")), hi);
  w.append(head, help, list, add, must, out);
  document.body.append(w);

  function result(): void {
    keep(st);
    out.replaceChildren();
    const links = st.rows.map((r) => parseLink(r.text, r.name));
    list.querySelectorAll<HTMLElement>(".stack-row").forEach((e, i) => e.classList.toggle("bad", !links[i]));
    const ok = links.filter((l): l is Link => !!l);
    if (!ok.length) return void out.append(el("div", "var-empty", tr("No sizes yet")));
    const r = stackUp(ok);
    const need = [Number(st.lo.replace(",", ".")), Number(st.hi.replace(",", "."))];
    const row = (label: string, value: string, cls = "") => {
      const e = el("div", `inspect-row ${cls}`);
      e.append(el("span", "inspect-label", label), el("span", "inspect-value", value));
      out.append(e);
    };
    const fits = (a: number, b: number) => (st.lo.trim() === "" || a >= need[0] - 1e-12) && (st.hi.trim() === "" || b <= need[1] + 1e-12);
    row(tr("Nominal gap"), `${f3(r.nominal)} mm`);
    const wc = fits(r.min, r.max);
    row(tr("Worst case"), `${f3(r.min)} … ${f3(r.max)} mm ${wc ? "✓" : "✗"}`, wc ? "stack-ok" : "stack-bad");
    // (Each part's range taken as its ±3σ: the gap's ±3σ is the root of the sum of their squares.)
    const sa = fits(r.mean - r.rss, r.mean + r.rss);
    row(tr("Statistical (RSS, 3σ)"), `${f3(r.mean)} ± ${f3(r.rss)} mm`);
    row(tr("That is"), `${f3(r.mean - r.rss)} … ${f3(r.mean + r.rss)} mm ${sa ? "✓" : "✗"}`, sa ? "stack-ok" : "stack-bad");
    // Each link's share: a bar for the worst case's, its number for both.
    const sh = el("div", "stack-shares");
    sh.append(el("div", "inspect-label", tr("What each adds to the spread (worst case · RSS)")));
    ok.forEach((l, i) => {
      const b = el("div", "stack-share");
      const bar = el("span", "stack-bar");
      bar.style.width = `${Math.round(r.share[i].worst * 100)}%`;
      b.append(el("span", "stack-share-name", l.name || `#${i + 1}`), el("span", "stack-bar-back"), el("span", "inspect-value", `${Math.round(r.share[i].worst * 100)}% · ${Math.round(r.share[i].rss * 100)}%`));
      b.children[1].append(bar);
      sh.append(b);
    });
    out.append(sh);
  }

  function draw(): void {
    list.replaceChildren();
    st.rows.forEach((r, i) => {
      const e = el("div", "stack-row");
      const name = el("input", "stack-in stack-name") as HTMLInputElement;
      name.value = r.name;
      name.oninput = () => ((r.name = name.value), result());
      const text = el("input", "stack-in stack-text") as HTMLInputElement;
      text.value = r.text;
      text.spellcheck = false;
      text.oninput = () => ((r.text = text.value), result());
      // (+ or - flips its sign in the text itself.)
      const sign = el("button", "sel-filter-btn stack-sign", r.text.trim().startsWith("-") ? "−" : "+");
      sign.title = tr("Adds to the gap, or takes from it");
      sign.addEventListener("click", () => {
        const t = r.text.trim();
        r.text = t.startsWith("-") || t.startsWith("−") ? t.slice(1).trim() : `-${t}`;
        draw();
      });
      const del = el("button", "sel-filter-btn", "×");
      del.title = tr("Remove");
      del.addEventListener("click", () => (st.rows.splice(i, 1), draw()));
      e.append(sign, name, text, del);
      list.append(e);
    });
    result();
  }
  draw();
}
