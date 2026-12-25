// Tools by what they are for: type "otwór" (or "hole", "dziura", "wiercenie")
// and the search shows every tool that can make a hole, not only the one
// called Hole. Each purpose lists the words that name it - stems, folded to
// plain letters, so "otworu", "otwory", "otworów" all find "otwor" - and the
// tools that do it, by their English names (as the menus label them), each
// with an optional note on how ("Extrude|a circle, cut through").
// Pure: no DOM, so it is tested on its own.

export interface Purpose {
  /** What it is for, shown over the tools found ("Make a hole"). */
  name: string;
  /** Stems that name it (plain letters, lower case): a typed word that starts with one, or a start of one, finds it. */
  words: string[];
  /** Words that start like a stem but mean something else ("otworz" - open - is not "otwor" - hole). */
  not?: string[];
  /** The tools, by label; "Label|how" adds a note. */
  tools: string[];
}

/** Lower case, accents off, ł → l: "Otwór" → "otwor". */
export function fold(s: string): string {
  return s
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

export const PURPOSES: Purpose[] = [
  {
    name: "Make a hole",
    words: ["otwor", "dziur", "hole", "drill", "bore", "wierc", "nawierc", "przelot", "pogleb", "countersink", "counterbore", "fasolk"],
    not: ["otworz"],
    tools: ["Hole|drilled, counterbored, countersunk, threaded", "Extrude|a circle in a sketch, cut through", "Press Pull|a round face pushed in", "Subtract|a cylinder taken away", "Combine|cut one body with another", "Revolve|a turned groove or bore", "Thread", "Circle|draw it, then cut", "Slot", "Boss|a post with a hole for a screw", "Fits (ISO 286)|the hole's size limits", "Mill 2.5D|drilled or pocketed on a CNC", "Laser / Cut Layout|cut out of a sheet", "Pattern|many holes in a row or round", "Fill hole|the opposite: close one"],
  },
  {
    name: "Cut a thread, screws and nuts",
    words: ["gwint", "thread", "srub", "screw", "bolt", "nakret", "nut", "wkret", "metryczn", "unc", "unf", "trapez", "rurow"],
    tools: ["Thread", "Hole|threaded holes", "Bolt & Nut", "Standard Part|screw, nut, washer from the library", "Coil|a thread-like helix", "Fits (ISO 286)"],
  },
  {
    name: "Round an edge",
    words: ["zaokragl", "fillet", "round", "promien", "radius", "oblu", "zaobl", "lagodn"],
    tools: ["Fillet", "Press Pull|an edge: round it", "Arc", "Chamfer|a flat cut instead"],
  },
  {
    name: "Bevel an edge",
    words: ["faz", "chamfer", "sfazow", "bevel", "scos", "skos"],
    tools: ["Chamfer", "Fillet|a round instead", "Draft"],
  },
  {
    name: "Hollow it out, walls",
    words: ["wydraz", "pust", "shell", "hollow", "skorup", "scian", "wall", "obudow", "pudel", "pojemn", "enclosure", "box"],
    tools: ["Shell", "Thicken", "Offset Face", "Lip|where the lid meets the box", "Snap Fit", "Boss", "Rib"],
  },
  {
    name: "Cut or split",
    words: ["ciec", "ciac", "przetn", "przecin", "cut", "split", "podziel", "rozdziel", "rozcin", "dziel", "przytn", "trim", "obetn"],
    tools: ["Split Body", "Split Face", "Subtract", "Extrude|cut", "Intersect", "Split for Printing", "Trim", "Trim Surface", "Break", "Section View|only to look inside"],
  },
  {
    name: "Join bodies",
    words: ["polacz", "lacz", "scal", "sum", "join", "union", "merge", "zespol", "skle", "zszyj", "stitch"],
    tools: ["Union", "Combine", "Join", "Connect", "Stitch", "Create Component|keep them apart, but together"],
  },
  {
    name: "Copy many times",
    words: ["szyk", "wzor", "powiel", "kopi", "pattern", "array", "repeat", "rozmn", "seri", "kopiu", "rzad", "rozmiesc"],
    tools: ["Pattern", "Linear", "Circular", "From a List (CSV)", "Pattern on Path", "Fill Pattern", "Mirror", "Copy"],
  },
  {
    name: "Mirror",
    words: ["lustr", "odbic", "odbij", "symetr", "mirror"],
    tools: ["Mirror"],
  },
  {
    name: "Move or turn",
    words: ["przesun", "obroc", "obrot", "move", "rotate", "translat", "przenies", "ustaw", "wyrown", "align", "przemiesc"],
    tools: ["Move/Rotate", "Translate", "Rotate Around Axis", "Rotate About", "Align", "Move/Rotate Body", "Move/Rotate Face", "Joint"],
  },
  {
    name: "Change the size",
    words: ["skal", "powiek", "zmniejsz", "scale", "resiz", "rozmiar", "wiekszy", "mniejszy", "rozciag", "stretch", "wydluz", "skroc"],
    tools: ["Scale", "Scale Edge", "Scale Face", "Offset Face", "Press Pull", "Variables|sizes by name, changed at once", "Configurations"],
  },
  {
    name: "Measure",
    words: ["mierz", "pomiar", "odleglo", "measur", "distanc", "wymiar", "dlugos", "length", "kat", "angle", "srednic", "diamet"],
    not: ["katalog"],
    tools: ["Measure", "Sizes", "Dimension", "Physical Properties", "Interference", "Calculator"],
  },
  {
    name: "Mass, volume, centre of mass",
    words: ["mas", "wag", "ciezar", "objeto", "volum", "weight", "srodek ciez", "centr", "pole powierzch", "area", "bezwladn", "inerti", "moment"],
    not: ["maszyn", "maska"],
    tools: ["Physical Properties|with the moments of inertia", "Materials", "Material", "Technical Sheet"],
  },
  {
    name: "Strength and bending",
    words: ["wytrzym", "naprez", "stress", "fea", "obciaz", "load", "ugiec", "ugin", "zlam", "pekn", "strength", "sztywn", "bend"],
    tools: ["Stress Analysis", "Rib|stiffen it", "Fillet|soften corners that crack", "Thicken"],
  },
  {
    name: "Air flowing round it",
    words: ["powietrz", "aerodyn", "tunel", "wiatr", "opor", "oplyw", "przeplyw", "air", "wind", "drag", "flow", "lift", "nosn"],
    tools: ["Airflow"],
  },
  {
    name: "Gears and belts",
    words: ["zeb", "kol", "gear", "przekladn", "pulley", "pas", "belt", "naped", "drive", "zebat", "lancuch", "chain", "sprocket", "slimak", "worm", "stozk", "bevel", "skosn", "helical"],
    not: ["kolor", "kolumn", "kolek", "kolk", "pasow", "pask", "kolan", "lancuch wym"],
    tools: ["Gear|spur, helical, bevel, worm", "Sprocket & Chain", "Pulley & Belt", "Assemblies|make them turn together"],
  },
  {
    name: "Springs, spirals, helices",
    words: ["sprezyn", "spring", "coil", "helis", "heli", "spiral", "slimak", "zwoj", "zwin"],
    tools: ["Spring|compression, extension, torsion - with its rate", "Coil", "Spiral", "Thread", "Sweep|a shape along a helix"],
  },
  {
    name: "3D printing",
    words: ["druk", "print", "drukar", "3d", "stl", "3mf", "podpor", "support", "warstw", "layer", "filament", "stol", "bed", "wypelni", "infill", "gyroid", "plaster", "honeycomb", "tekstur", "texture", "fuzzy", "chropow"],
    tools: ["Infill (gyroid, honeycomb)", "Surface Structure|patterns, knurls, fuzzy skin or bumps from a picture", "Print Orientation", "Print Supports", "Split for Printing", "Print-in-place Hinge", "Snap Fit", "Materials|what a print costs", "Print / Share|save as STL / 3MF", "Shell"],
  },
  {
    name: "CNC, laser, cutting out",
    words: ["cnc", "frez", "mill", "laser", "plazm", "plasma", "gcod", "g-cod", "wycin", "wypal", "ploter", "dxf", "svg", "nesting", "rozkroj"],
    tools: ["Mill 2.5D", "Laser / Cut Layout", "Flat Pattern", "Cut List", "Unroll to Sketch"],
  },
  {
    name: "Plates joined at a corner",
    words: ["wczep", "jaskolcz", "dovetail", "finger", "box joint", "stolar", "skrzyn", "pudel", "box", "polaczen plyt", "sklejk", "plywood", "wpust", "wystep", "tab", "slot", "polk", "shelf"],
    tools: ["Finger / Dovetail Joint", "Living Hinge|a bend in a cut plate", "Laser / Cut Layout"],
  },
  {
    name: "Sheet metal",
    words: ["blach", "sheet", "giec", "gieci", "zagi", "zagin", "flange", "hem", "kolnierz", "rozwin", "unfold", "metal"],
    tools: ["Flange", "Hem", "Flat Pattern", "Sheet Metal", "Thicken", "Unroll to Sketch"],
  },
  {
    name: "Moulds and casting",
    words: ["form", "mold", "mould", "odlew", "cast", "wtrysk", "inject", "silikon", "zywic", "resin", "pochyl", "draft"],
    not: ["format", "formul", "formular"],
    tools: ["Mould", "Draft", "Shell", "Split Body"],
  },
  {
    name: "Tubes, pipes, wires",
    words: ["rur", "pipe", "tube", "przewod", "kabel", "wire", "cable", "drut", "wez", "hose", "porecz", "rail", "kolan", "elbow", "trojnik", "tee", "redukc", "reducer", "ksztaltk", "fitting", "kielich", "instalac"],
    tools: ["Pipe Fitting|an elbow, a tee, a reducer", "Pipe", "Sweep", "Frame", "Coil"],
  },
  {
    name: "Frames from profiles",
    words: ["rama", "ramy", "profil", "frame", "ksztaltown", "stelaz", "aluminiow", "kratown", "truss", "belk", "beam", "ceown", "katown", "dwuteow"],
    tools: ["Frame", "Cut List", "Pipe"],
  },
  {
    name: "Text, engraving, embossing",
    words: ["tekst", "napis", "text", "grawer", "engrav", "emboss", "wytlocz", "liter", "logo", "naklejk", "decal", "znak"],
    tools: ["Text", "Wrap & Emboss", "Extrude|text, raised or cut in", "Note", "Reference Image|trace a logo"],
  },
  {
    name: "A grip",
    words: ["chwyt", "grip", "radel", "knurl", "uchwyt", "antypo", "pokretl", "knob"],
    tools: ["Knurl", "Fillet"],
  },
  {
    name: "Hinges, clips, things that move",
    words: ["zawias", "hinge", "przegub", "zatrzask", "clip", "snap", "wcisk", "ruch", "mechan", "motion", "animac", "suwak", "slider", "polaczen ruch"],
    tools: ["Print-in-place Hinge", "Living Hinge|slots so a plate bends", "Snap Fit", "Joint", "Assemblies", "Interference"],
  },
  {
    name: "Screw posts and ribs",
    words: ["tulej", "slupek", "slupk", "boss", "zebro", "zeber", "wzmoc", "usztyw", "rib", "stiff", "insert", "wtopk"],
    tools: ["Boss", "Rib", "Hole", "Fillet"],
  },
  {
    name: "Lids and fits",
    words: ["pokryw", "wieko", "lid", "przylg", "lip", "pasow", "toleran", "luz", "fit", "clearanc", "spasow", "ciasn", "wcisk", "press fit"],
    tools: ["Lip", "Fits (ISO 286)", "Tolerance stack-up|the gap at the end of a chain of sizes", "Snap Fit", "Bolt & Nut|holes that fit the screw", "Hole", "Offset Face|a little play on a face", "Shell"],
  },
  {
    name: "Bend or wrap onto a surface",
    words: ["owin", "wrap", "nawin", "zwin na", "na walec", "oklej", "rozwin", "unroll"],
    tools: ["Wrap & Emboss", "Unroll to Sketch", "Flange", "Project as Sketch"],
  },
  {
    name: "Free, smooth shapes",
    words: ["gladk", "organ", "freeform", "rzezb", "sculpt", "oplyw", "swobod", "ksztalt swob", "smooth", "aerodyn", "ergonom"],
    tools: ["Box", "Sphere", "Cylinder", "Torus", "Surface", "Freeform Face", "Edit Freeform", "Connect", "Loft", "Fill"],
  },
  {
    name: "Surfaces and patches",
    words: ["powierzch", "surface", "latk", "late", "patch", "wypeln", "fill", "zaslep", "plat", "zszyj"],
    tools: ["Fill", "Fill to Plane", "Fill hole", "Thicken", "Offset Surface", "Ruled Surface", "Trim Surface", "Stitch", "Unstitch", "Extract Faces", "Make Faces"],
  },
  {
    name: "A mesh (STL, a scan) made a solid",
    words: ["siatk", "mesh", "stl", "obj", "3mf", "skan", "scan", "trojkat", "triang", "na bryl", "to solid", "reverse", "odwrotn", "inzynieria odwr"],
    tools: ["Mesh to Solid|true flat and round faces from a mesh's triangles", "Make Faces|flat and round faces of a mesh put in long ago", "Repair Body", "Insert|bring the mesh file in first"],
  },
  {
    name: "Repair or simplify",
    words: ["napraw", "repair", "fix", "heal", "uprosc", "simplif", "siatk", "mesh", "blad", "dziurawy", "szczelin", "gap"],
    tools: ["Repair Body", "Simplify", "Close Gaps", "Replace Face", "Stitch", "Make Faces"],
  },
  {
    name: "Pockets, grooves, slots",
    words: ["kieszen", "wybran", "zaglebien", "pocket", "recess", "rowek", "rowk", "slot", "wpust", "groove", "wneka", "wnek", "rygiel", "fasolk"],
    tools: ["Extrude|cut a sketched shape", "Press Pull", "Slot", "Mill 2.5D", "Subtract", "Revolve|a groove round a shaft"],
  },
  {
    name: "Turned parts, shafts",
    words: ["toczon", "tocz", "lathe", "walek", "wal ", "shaft", "os obrot", "revolv", "obrotow", "tuleja", "pierscien", "ring"],
    tools: ["Revolve", "Cylinder", "Torus", "Thread", "Chamfer", "Fits (ISO 286)"],
  },
  {
    name: "Thickness",
    words: ["grubo", "gruby", "grubsz", "cien", "thick", "odsun", "offset", "nadlew", "naddat"],
    tools: ["Thicken", "Offset Face", "Offset Edge", "Offset Surface", "Shell", "Offset Sides", "Offset"],
  },
  {
    name: "Basic solids",
    words: ["bryl", "prostopad", "szescian", "kostk", "box", "cube", "walec", "cylind", "kula", "kul", "sphere", "stozek", "stozk", "cone", "torus", "pierscien", "piramid", "pyramid", "klin", "wedge", "graniast", "prism", "primit", "podstaw"],
    tools: ["Primitives", "Box", "Cylinder", "Cone", "Sphere", "Torus", "Coil", "Pyramid", "Wedge", "Prism", "Tube", "Ellipsoid", "Extrude|any sketched shape"],
  },
  {
    name: "Curves and shapes in a sketch",
    words: ["krzyw", "curve", "spline", "luk", "arc", "okrag", "circle", "elips", "ellips", "wielokat", "polygon", "prostokat", "rectang", "lini", "line", "punkt", "point", "szkic", "sketch", "rysuj", "narysuj", "draw"],
    not: ["linijk"],
    tools: ["Sketch", "Line", "Arc", "Spline", "Rectangle", "Circle", "Ellipse", "Polygon", "Slot", "Point", "Text", "Equation curve", "Spiral", "Project"],
  },
  {
    name: "Drawings and documentation",
    words: ["rysun", "dokument", "drawing", "blueprint", "plan", "pdf", "warsztat", "karta", "zestawien", "bom", "list czesc", "parts list", "tolerancj geom", "chropow", "surface finish"],
    tools: ["Drawings", "Create Drawing", "Technical Sheet", "Dimension", "Auto Dimension", "3D Annotation", "Geometric Tolerance", "Surface Finish", "Print / Share"],
  },
  {
    name: "2D drafting with layers",
    words: ["2d", "kresl", "rysowa", "draft", "warstw", "layer", "plan", "rzut", "szkic plask", "deska", "dwg", "dxf", "polilin", "kreskow", "hatch", "wydruk", "plot", "drukow"],
    tools: ["2D Design|lines, arcs, layers, commands typed by name", "Drawings|views of the 3D model", "Sketch|a profile for a 3D body"],
  },
  {
    name: "Pictures and renders",
    words: ["zdjec", "foto", "render", "wizual", "obraz", "picture", "photo", "image", "prezent", "obrot 360", "turntabl", "kolor", "color", "colour", "wyglad", "look"],
    tools: ["Render", "Color", "Material", "Image on plane", "Reference Image"],
  },
  {
    name: "Bring in a file",
    words: ["wczyt", "import", "wstaw", "insert", "step", "stp", "obj", "gltf", "freecad", "dodaj plik"],
    tools: ["File", "Project", "Image on plane", "Reference Image", "Standard Part"],
  },
  {
    name: "Save, send, share",
    words: ["zapis", "save", "eksport", "export", "wysl", "send", "udostep", "share", "pobier", "download", "drukuj papier", "wersj", "version", "kopia zapas", "backup"],
    tools: ["Save", "Save as…", "Print / Share", "Versions", "STEP", "STL"],
  },
  {
    name: "Assemblies",
    words: ["zlozen", "zloz", "assembl", "komponent", "component", "czesc", "part", "kolizj", "koliz", "nachodz", "interfer", "clash", "wybuch", "exploded"],
    tools: ["Assemblies", "Joint", "Create Component", "Interference", "Standard Part", "Physical Properties"],
  },
  {
    name: "Standard parts",
    words: ["lozysk", "bearing", "podkladk", "washer", "kolek", "kolk", "dowel", "norm", "katalog", "biblio", "library", "znormaliz", "iso", "din"],
    tools: ["Standard Part", "Bolt & Nut", "Fits (ISO 286)", "Gear", "Pulley & Belt"],
  },
  {
    name: "Names and changeable sizes",
    words: ["param", "zmienn", "variabl", "konfig", "config", "wariant", "variant", "tabel", "rownan", "equation", "wzor matem", "formula"],
    tools: ["Variables", "Configurations", "Variable", "Equation curve", "Scripts", "From a List (CSV)"],
  },
  {
    name: "Cost and material",
    words: ["koszt", "cena", "cost", "price", "material", "stal", "steel", "alumin", "drewn", "wood", "plastik", "pla", "petg", "abs"],
    tools: ["Materials", "Material", "Technical Sheet", "Physical Properties", "Cut List"],
  },
  {
    name: "Look inside",
    words: ["przekr", "section", "wnetrz", "insid", "srodek", "przezroc", "transpar", "ukryj", "hide", "izol", "isolat"],
    not: ["srodek ciez"],
    tools: ["Section View", "Section Box", "Isolate", "Filter"],
  },
  {
    name: "Planes and axes to work from",
    words: ["plaszczyzn", "plane", "os ", "osi", "axis", "uklad wsp", "coordinat", "datum", "baz", "odniesien", "reference"],
    tools: ["Point|a construction point", "Plane", "Offset Plane", "Midplane", "Through 3 Points", "Axis", "Coordinate System", "Datum"],
  },
  {
    name: "Automate steps",
    words: ["makr", "macro", "skrypt", "script", "automat", "powtorz", "batch", "seria", "nazw", "renam", "repeat"],
    tools: ["Repeat the last command|Enter or the right button", "Rename bodies…|many at once", "Scripts", "From a List (CSV)", "Points from a List", "Configurations"],
  },
];

/** The purposes a typed text names: any word of 3 letters or more that starts one of their stems, or begins with one. */
export function purposesFor(query: string): Purpose[] {
  const q = fold(query).trim();
  if (q.length < 3) return [];
  const typed = [q, ...q.split(/\s+/).filter((w) => w.length >= 3)];
  return PURPOSES.filter((p) =>
    typed.some((w) => {
      if (p.not?.some((n) => w.startsWith(n))) return false;
      return p.words.some((s) => s.startsWith(w) || (s.length >= 3 && w.startsWith(s)));
    }),
  );
}

/** Each tool the text's purposes name (by label, lower case) → the note on how, or "" - in the order the purposes give them. */
export function purposeTools(query: string): Map<string, { purpose: string; how: string; at: number }> {
  const out = new Map<string, { purpose: string; how: string; at: number }>();
  let at = 0;
  for (const p of purposesFor(query))
    for (const t of p.tools) {
      const [label, how = ""] = t.split("|");
      const k = label.trim().toLowerCase();
      if (!out.has(k)) out.set(k, { purpose: p.name, how, at: at++ });
    }
  return out;
}
