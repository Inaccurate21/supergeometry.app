# Real browser tests

The app driven as a person drives it: a real mouse and a real keyboard in a real browser (Chromium, by Playwright),
on a computer's screen (1600 x 900, no touch). No function of the app is called and nothing is clicked by
`el.click()`: every click is `page.mouse` at a point of the screen, and before it the point is checked with
`document.elementFromPoint` - the button must really be what is under the pointer there. What happened is read off
the page (the drawing's own SVG, the windows) or, for the 3D view, off the pixels of a screenshot.

They are run by hand, not with the `tests/*.test.ts` scripts.

## Running them

```
npm install --no-save playwright      # once (not a dependency of the app)
npx playwright install chromium       # once

npm run build && npx vite preview --port 5179 --host 127.0.0.1     # the app, in one terminal
node tests/browser/24-palettes.real.mjs                            # a test, in another
```

`npx vite --port 5179 --host 127.0.0.1` (the dev server) works as well. Another address: `SG_URL=http://...`.

Another browser: `SG_BROWSER=firefox` (after `npx playwright install firefox`) - each has its own ways with clicks
and focus, and what is dead in one may answer in another. The two 2D tests run in Firefox as they are; the 3D one
reads colours off the picture and is tuned for Chromium.

Each test prints `PASS` / `FAIL` a step, writes a picture of every step and a report (`<name>.json`) into
`test-shots/` (not kept in git), and ends with code 1 when a step failed or the page reported an error
(`pageerror`, `console.error`). The browser has no window: nothing shows on the screen while they run.

| File | What it goes through |
|---|---|
| `24-palettes.real.mjs` | The Layers and Properties palettes of 2D design, docked and floating - every button; the Object snaps window; a dialog moved; the print window; the two block windows |
| `2d-tools.real.mjs` | 2D design's tools: Move and the others on what is picked already, Trim and Extend (the part lit, the scissors), Break, Offset, the question line, and 14 tools gone through without one press on it |
| `3d.real.mjs` | Sketch: Trim lighting the piece it would cut, the wheel of shortcuts (S) edited and kept, Move's window following the handle; the same window for bodies |
| `recheck-1-22.real.mjs` | The 22 points of release 1.10.37.0, each as its table says |
| `cmdline.real.mjs` | 2D design's command line: ZOOMFACTOR (the wheel in 2D and 3D, the slider in Settings, a reload), and the list of commands that fit what is typed (arrows, Tab, Enter, a click, Esc, a tool's options, what was used lately) |
| `dwg.real.mjs` | DWG drawings opened in 2D design (`tests/fixtures/dwg/`): by the ribbon's button and the command, layers and colours, sizes in mm, what was left out, saved as DXF and opened again, a damaged file, File → Import file from the 3D side |
| `meshsolid.real.mjs` | Mesh to Solid (`tests/fixtures/mesh/`): an STL file put in, the body picked, Modify › Fix › Mesh to Solid - the card, progress while it works (and the page still drawing), the result said, the solid in the project; Undo brings the mesh back; Cancel calls the work off |
| `meshfreeform.real.mjs` | Mesh to Solid on a box with a smooth bump (`bump-box.stl`): the bump made smooth faces, nothing left as flat triangles, a closed solid |
| `meshthread.real.mjs` | Mesh to Solid on an M10 screw (`screw-m10.stl`): the thread found and said, the shank plain, a Thread step cutting it again (the screw's own volume); Undo brings the mesh back with no Thread step |
| `leftrail.real.mjs` | The left rail with the Browser open: under its list at the left edge (not beside it over the model); back where it was when the Browser is shut |
| `tools-01.real.mjs` | Tool tests, batch 1 (items 1–50 of `TESTY-NARZEDZI.md`, the Create menu): each tool opened from the bottom line, used on a 20 mm box, a step made, Undo/Redo, Esc leaves nothing, no English on the screen; `SG_ONLY=3,7` runs only those. Helpers in `toolkit.mjs` |
| `tools-02.real.mjs` | Tool tests, batch 2 (items 51–100: the rest of Create, Modify, Combine, Transform, Construct, Freeform): a box at start, each tool used on it, a step made (taps, a value, Enter or the tick), Undo/Redo, its own windows (Texture, Infill) applied and closed, no English on the screen; `SG_ONLY=63,89` runs only those |
| `tools-03.real.mjs` | Tool tests, batch 3 (items 101–150: Freeform's last tools, More › Inspect / Insert / BIM / Render / Scripts / Versions / Configurations, the View rail, Project, the first sketch tools): each opened by mouse and keys, its result checked (mass 8000, a collision named, 12*3+4 = 40, a 20 mm edge, two bodies renamed, a line, arcs and splines drawn and undone), Esc or its own button leaves nothing, no English on the screen; `SG_ONLY=133,149` runs only those |
| `tools-04.real.mjs` | Tool tests, batch 4 (items 151–200: the sketch's Draw, Modify and Transform tools): a sketch on XY, the shapes a tool works on drawn first by mouse (on the grid's nodes, where clicks snap), the tool from the bottom line's menu (its kind chosen on its card), its clicks, a value typed or its dialog's OK; the sketch changed, no error, Undo takes it back, no English on the screen; `SG_ONLY=184,195` runs only those |
| `tools-05.real.mjs` | Tool tests, batch 5 (items 201–250): the sketch's patterns, Delete, OSNAP's 11 modes and its View (each setting changed by its word and put back); the drawing's tools on a drawing of a cylinder (a wedge for the auxiliary view, a capsule for the arcs) - the tool from the drawing's column, its taps on the sheet, its words or dialog; the drawing changed, Ctrl+Z takes it back; 2D design's Draw tools by their ribbon buttons and clicks on the drawing; no English on the screen; `SG_ONLY=214,244` runs only those |
| `tools-06.real.mjs` | Tool tests, batch 6 (items 251–300): 2D design's Draw and Modify tools by their ribbon buttons, real clicks on the drawing (checked under the pointer), typed values and the tools' own windows (blocks, text, points from a list); the drawing changed, the object count as expected, no error said, Ctrl+Z takes it back; no English on the screen; `SG_ONLY=272,296` runs only those |
| `tools-07.real.mjs` | Tool tests, batch 7 (items 301–350): 2D design's Modify (explode, array, divide, groups, draw order), Insert (a picture and a DXF given in the file window as a person picks them), Annotate, Layers, Inquiry and View tools by their ribbon buttons and real clicks; the drawing and what the app keeps of it (layers, groups, order) changed, or for the tools that only tell something, what they said; Ctrl+Z takes it back; no English on the screen; `SG_ONLY=310,332` runs only those |
| `tools-08.real.mjs` | Tool tests, batch 8, the last (items 351–382): 2D design's View tab (select similar, units, undo/redo, plot, DXF out, the wheel's zoom step typed, arranging the ribbon) and the app's windows - settings section by section, browser, history, variables, calculator, the S wheel, bars, project tabs, the projects' window, Save (Ctrl+S), Save as, Open (the saved file given back), Import (an STL), STEP/STL/3MF exports, the drawing's DXF/SVG/print, print/share, sync and updates only opened, About. Saved files come as downloads (the browser is started without the system Save as window) and are checked: name in Polish, not empty, the right kind; `SG_ONLY=356,370` runs only those |

## Two runs side by side

`SG_TAG=before` adds `-before` to the report's and the pictures' names, `SG_SKIP=4,12` leaves steps out - to run
the same steps against the code as it was (served at another port) and compare:

```
SG_URL=http://127.0.0.1:5180/ SG_TAG=before node tests/browser/2d-tools.real.mjs
```

## Writing one

`lib.mjs` has what they share: `open()` (the browser and the page, with the page's errors collected), `start()` /
`start2D()` (the start window and the tutorial question closed by real clicks), `click()` / `clickAt()` / `drag()`
(real, and checked), `clickW()` / `hoverW()` / `dragW()` (at a point of the 2D drawing), `cmd()` (typed on the
command line), `d2()` (what 2D design shows now) and `suite()` (the steps and the report). `png.mjs` reads a
screenshot's pixels.
