/**
 * 2D design's tools as they are laid out: the ribbon's tabs and groups (a computer's), and which tools stay on after
 * a shape is done - as the 3D sketch's drawing tools do, until Esc or another tool.
 */

/** Tabs, each with its groups of commands (the first of a group a big button). */
export const RIBBON: [string, [string, string[]][]][] = [
  // The everyday tab: drawing, changing, notes, and - as panels, not tools - the layers, the look (colour, linetype,
  // lineweight) and the favourites. A group named "@…" is such a panel (its tools, if any, beside it).
  [
    "Home",
    [
      ["Draw", ["LINE", "PLINE", "CIRCLE", "ARC", "RECTANG", "POLYGON", "ELLIPSE", "SPLINE", "HATCH"]],
      ["Modify", ["MOVE", "COPY", "SCALE", "ROTATE", "MIRROR", "OFFSET", "TRIM", "FILLET", "ERASE"]],
      ["Annotation", ["MTEXT", "DIMLINEAR", "MLEADER"]],
      ["@layers", []],
      ["@props", ["MATCHPROP"]],
      ["Block", ["BLOCK", "INSERT"]],
      ["@favs", []],
    ],
  ],
  [
    "Draw",
    [
      ["Lines", ["LINE", "PLINE", "CONSTRUCTION", "XLINE", "RAY", "TANLINE", "POINT", "PTLIST"]],
      ["Rectangles and circles", ["RECTANG", "RECTCEN", "RECT3P", "CIRCLE", "CIRCLE2P", "CIRCLE3P", "CIRCLETTR", "DONUT"]],
      ["Arcs", ["ARC", "ARCCEN", "ARCTAN", "ARCSER", "ARCSEA"]],
      ["Curves", ["SPLINE", "BLEND", "ELLIPSE", "CONIC", "SPIRAL", "EQUATION"]],
      ["Shapes", ["POLYGON", "SLOT", "SLOTOVERALL", "SLOTCEN", "ARCSLOT"]],
      ["Fill and blocks", ["HATCH", "BLOCK", "INSERT"]],
    ],
  ],
  [
    "Insert",
    [
      ["Block", ["INSERT", "BLOCK"]],
      ["Reference", ["IMAGEATTACH", "DXFIN"]],
      ["Content", ["TABLE", "MTEXT", "MLEADER", "PTLIST", "POINT"]],
    ],
  ],
  [
    "Modify",
    [
      ["Move", ["MOVE", "COPY", "ROTATE", "SCALE", "MIRROR", "ALIGN", "STRETCH"]],
      ["Change", ["TRIM", "EXTEND", "OFFSET", "OFFSETBOTH", "FILLET", "CHAMFER", "LENGTHEN", "BREAK", "BREAKATPOINT", "JOIN", "CLOSEGAPS", "EXPLODE"]],
      ["More", ["ARRAY", "DIVIDE", "MEASURE", "MATCHPROP", "OVERKILL", "ERASE"]],
      ["Draw order", ["DRAWORDER", "TEXTTOFRONT", "HATCHTOBACK"]],
      ["Groups", ["GROUP", "UNGROUP", "GROUPEDIT"]],
    ],
  ],
  [
    "Annotate",
    [
      ["Dimensions", ["DIMLINEAR", "DIMALIGNED", "DIMANGULAR", "DIMRADIUS", "DIMDIAMETER", "DIMARC", "DIMORDINATE", "DIMCONTINUE", "DIMBASELINE"]],
      ["Text", ["MTEXT", "TEXT", "MLEADER", "TABLE", "REVCLOUD", "FIND"]],
      ["Leaders", ["LEADERADD", "LEADERREMOVE"]],
      ["Centres", ["CENTERMARK", "CENTERLINE"]],
    ],
  ],
  [
    "Layers",
    [
      ["Layers", ["LAYER", "LAYMCUR", "LAYMCH", "LAYISO", "LAYUNISO", "LAYOFF", "LAYON", "LAYFRZ", "LAYLCK", "LAYULK"]],
      ["Look", ["MATCHPROP", "PROPERTIES"]],
    ],
  ],
  [
    "Inquiry",
    [["Measure", ["QMEASURE", "DIST", "MEASURERADIUS", "MEASUREANGLE", "MEASURELENGTH"]], ["Information", ["AREA", "ID", "LIST"]]],
  ],
  [
    "View",
    [
      ["Zoom", ["ZOOM"]],
      ["Select", ["SELECTALL", "SELECTSIMILAR"]],
      ["Drawing", ["UNITS", "UNDO", "REDO"]],
      ["Output", ["PLOT", "DXFOUT", "DXFIN"]],
    ],
  ],
];

/** Tools that start again when a shape is done (Esc, or Enter at their first point, puts them away). */
export const STICKY = new Set([
  "LINE", "PLINE", "SPLINE", "XLINE", "RAY", "POINT", "RECTANG", "CIRCLE", "ARC", "POLYGON", "ELLIPSE", "SLOT", "DONUT", "HATCH",
  "RECTCEN", "RECT3P", "CIRCLE2P", "CIRCLE3P", "CIRCLETTR", "ARCCEN", "ARCTAN", "ARCSER", "ARCSEA", "SLOTOVERALL", "SLOTCEN", "ARCSLOT", "SPIRAL", "CONIC", "TANLINE", "CENTERMARK", "CENTERLINE",
  "TEXT", "MTEXT", "MLEADER", "REVCLOUD", "DIMLINEAR", "DIMALIGNED", "DIMANGULAR", "DIMRADIUS", "DIMDIAMETER", "DIMARC", "DIMORDINATE",
]);
