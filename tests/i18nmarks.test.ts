// Run: npx tsx tests/i18nmarks.test.ts
//
// Words put into the app's language (Polish here: there is no setting kept) when a mark stands before them: a
// warning on the warning line ("⚠ …", from the tool tests, TESTY-NARZEDZI.md) as well as the marks there were.
import { readFileSync } from "node:fs";
import { check, done } from "./kit";
import { tr } from "../src/i18n";
import { FITS } from "../src/doc/iso286";
import { drawingOptions } from "../src/bim/drawingSheet";
import { withinLimits } from "../src/ui/choices";

check("a warning with its number, after the ⚠ mark: translated, the mark kept", tr("⚠ Nothing on it overhangs more than 45°: it needs no supports") === "⚠ Nic na niej nie wisi bardziej niż 45°: nie potrzebuje podpór", tr("⚠ Nothing on it overhangs more than 45°: it needs no supports"));
check("...one kept whole in the list still the list's own", tr("⚠ The two points are the same - pick another") === "⚠ Te dwa punkty są takie same - wybierz inny");
check("the marks there were still work (▾ Bodies)", tr("▾ Bodies") !== "▾ Bodies" && tr("▾ Bodies").startsWith("▾ "), tr("▾ Bodies"));
check("every common fit's use has its Polish words (the Fits window's note)", FITS.every((f) => tr(f.use) !== f.use), FITS.filter((f) => tr(f.use) === f.use).map((f) => f.use));
// The tools' own errors (the Lip's, found by the tool tests): the ones a person reads are all in the list.
const lip = "That face does not go round an opening: tap the rim of a hollow body (or set the side to Outside).";
check("the Lip's error on its warning line comes out Polish", tr("⚠ " + lip).startsWith("⚠ Ta ściana nie obiega otworu"), tr("⚠ " + lip));
check("...and a flange's", tr("A flange goes on a straight edge") === "Kołnierz dodaje się na prostej krawędzi");
// A tool waiting for its part: the whole name in Polish, not its first word by another pattern ("Surface {0}",
// "Rotate {0}") with the rest left in English (tool tests, batch 2).
// A value typed past its limits (sketch-07 poz. 361: "Sides: 3 is the least it takes" came out half English).
check("a count kept at its least: in Polish, the box's name too", tr(withinLimits(2, { min: 3, max: 64 }, "Sides").said!) === "Boki: 3 to najmniej, ile można", tr(withinLimits(2, { min: 3, max: 64 }, "Sides").said!));
check("...and at its most", tr(withinLimits(80, { min: 3, max: 64 }, "Sides").said!) === "Boki: 64 to najwięcej, ile można", tr(withinLimits(80, { min: 3, max: 64 }, "Sides").said!));
check("Surface Texture: tap the model", tr("Surface Texture: tap the model") === "Chropowatość: kliknij model", tr("Surface Texture: tap the model"));
check("Rotate Around Axis: tap the model", tr("Rotate Around Axis: tap the model") === "Obróć wokół osi: kliknij model", tr("Rotate Around Axis: tap the model"));
check("Finish picking first: On face", tr("Finish picking first: On face") === "Najpierw dokończ wybieranie: Na ścianie", tr("Finish picking first: On face"));
// The Technical Sheet's warning and total (tool tests, batch 3): whole sentences, the counts in Polish.
check("sheet: 3 bodies without a material", tr("3 bodies have no material yet: no mass for them. Give each body a material in BIM - Materials.").startsWith("3 bryły nie mają jeszcze materiału, więc nie mają masy"), tr("3 bodies have no material yet: no mass for them. Give each body a material in BIM - Materials."));
check("sheet: 5 parts", tr("5 parts") === "5 części", tr("5 parts"));
check("sheet: 2 parts", tr("2 parts") === "2 części", tr("2 parts"));
// Renaming several bodies (tool tests, batch 3): the counts in Polish.
check("rename: Zmień nazwy 2 brył…", tr("Rename {0} bodies…").replace("{0}", "2") === "Zmień nazwy 2 brył…", tr("Rename {0} bodies…"));
check("rename: 1 body", tr("Rename 1 body") === "Zmień nazwę 1 bryły");
check("search: what 2D drafting is for", tr("2D drafting with layers") !== "2D drafting with layers");
// The sketch's Project kinds (tool tests, batch 4): its words are what each kind takes.
check("sketch: Project edges' words", tr("edges and curves tapped") === "krawędzie i krzywe wskazane kliknięciem", tr("edges and curves tapped"));
// A drawing of a project with no name of its own (tool tests, batch 5): its title in Polish, as the project's tab has it.
check("drawing: a project not named - its title Bez nazwy", drawingOptions({ name: "Untitled" } as never).title === "Bez nazwy", drawingOptions({ name: "Untitled" } as never).title);
check("drawing: a named project keeps its name", drawingOptions({ name: "Wspornik" } as never).title === "Wspornik");
// A pattern of three pieces side by side ("{0}{1}{2} removed…") was tried on every long help text at start-up, each
// try seconds long: the app hung on its first screen. The long texts of the help translate in well under a second.
{
  const help = readFileSync(new URL("../src/ui/help.ts", import.meta.url), "utf8");
  const long = [...help.matchAll(/"((?:[^"\\]|\\.){200,})"/g)].map((m) => JSON.parse(`"${m[1]}"`) as string);
  const t0 = performance.now();
  for (const t of long) tr(t);
  const ms = performance.now() - t0;
  check(`the ${long.length} long help texts translate quickly`, long.length > 20 && ms < 300, `${Math.round(ms)} ms`);
  const pl = JSON.parse(readFileSync(new URL("../src/i18n/pl.json", import.meta.url), "utf8")) as Record<string, string>;
  const piled = Object.keys(pl).filter((k) => /\{\d+\}\{\d+\}\{\d+\}/.test(k));
  check("no text to translate has three pieces side by side", piled.length === 0, piled);
  check("a removed sketch item's note in Polish", tr("Line removed - tap it again to put it back") === "Usunięto: Linia – kliknij jeszcze raz, aby przywrócić", tr("Line removed - tap it again to put it back"));
}
// The units' short names stay as they are (settings-03b poz. 151: the units button read "do środka" for inches,
// a bare "in" put in for the airflow's openings); the airflow's own words still come out Polish.
for (const u of ["mm", "cm", "m", "in", "ft"]) check(`the unit "${u}" kept as it is`, tr(u) === u, tr(u));
check("...and an opening the air flows into still says so", tr("flowing in") === "do środka" && tr("flowing out") === "na zewnątrz", [tr("flowing in"), tr("flowing out")]);
done();
