# superGeometry.app

**Free 3D CAD in your browser.** Sketch an idea, turn it into a solid part, and
send it to your printer, on a computer, a tablet, a phone or a VR headset.

👉 **Open it:** [superGeometry.app](https://supergeometry.app)

No account. No download. No subscription. Your work stays on your device.

## Why try it

- **Works on every device.** The same app with a mouse or a finger, and it
  keeps working without a connection once Offline mode is on.
- **Real CAD, not a toy.** Exact sizes, constraints and variables, and a
  History you can go back into: change a size from ten steps ago and the rest
  follows.
- **Made for 3D printing.** Screw holes by size, threads that fit, shells,
  lips, bosses, snap fits and ribs for cases, an overhang check, and export to
  STL, 3MF and STEP.
- **Your files, your formats.** Opens STEP, STL, OBJ, 3MF, glTF, FreeCAD, BRep,
  IFC, DXF and SVG. An imported mesh becomes a solid you can keep editing.
- **Shows you how.** Rest the pointer on any tool and a short animation acts
  out what it does; a tool you start shows the same on a phone.
- **Free and open source.** No ads, no tracking, no paid tier.

## What is in it

| | |
|---|---|
| **Sketch** | Lines, arcs, splines, text, constraints, dimensions, patterns |
| **Create** | Extrude, Revolve, Sweep, Loft, Hole, Lip, Boss, Snap Fit, Rib |
| **Modify** | Fillet, Chamfer, Shell, Thicken, Thread, push and pull faces, Split, Repair |
| **Combine** | Union, Subtract, Intersect, Mirror, linear and circular Patterns |
| **Freeform** | Smooth organic shapes pulled by their points, edges and faces |
| **Check** | Measure, Section View, zebra stripes, curvature, overhangs |
| **Share** | 2D drawings, a History timelapse as a video, AR and VR viewing |

## Start in two minutes

1. Open [superGeometry.app](https://supergeometry.app). A new project starts in a sketch.
2. Draw a rectangle and tap the tick.
3. Tap the shape and pull its arrow up: that is your first solid.
4. Tap an edge and drag its dot to round it.

**More → Tutorial** in the app builds a bolt and the nut that fits it with you,
one tap at a time. **More → Help** says what every button does.

The full walkthrough is in the **[manual](docs/MANUAL.md)**.

## Feedback and support

- A bug or an idea: [open an issue](https://github.com/superGeometry/supergeometry.app/issues), or use **More → Feedback** in the app.
- The app is free and one person makes it. If it is useful to you, a free
  [MakerWorld](https://makerworld.com/en/@supergeometry/upload) Boost or a
  coffee on [Ko-fi](https://ko-fi.com/supergeometry) helps a lot.

## For AI assistants

Start at [llms.txt](https://supergeometry.app/llms.txt): how to build a model in
a person's open tab, and how to teach the app step by step. The project file
format is in the [manual](docs/MANUAL.md#for-ai-assistants).

## For developers

```bash
npm install
npm run dev      # local dev server (add --host to open it from a tablet)
npm run build    # static site in dist/ - host it anywhere
npm run package  # the build as an update package: supergeometry-update-<version>.zip
npx tsx tests/engine.test.ts   # one of the test suites in tests/
```

- **Language.** The app is in Polish by default, English in Settings →
  Language. Texts stay English in the code; `src/i18n/index.ts` puts the
  Polish of each one (from `src/i18n/pl.json`) on screen as it appears.
  `npx tsx scripts/i18n-extract.ts` lists texts that have no Polish yet, and
  `sgUntranslated()` in the browser console lists those met while using it.
- **Update package.** Settings → Updates → *Load your own update package*
  takes the .zip `npm run package` makes and runs that version on the device
  (installed app too, offline too) in place of the site's, until it is removed.

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how it's built and why
- [docs/FEATURES.md](docs/FEATURES.md): feature list

Stack: TypeScript, Vite, three.js, replicad + OpenCascade (WebAssembly),
no UI framework. Project autosave in IndexedDB.

## This version

This is a modified version (a fork) of
[superGeometry.app](https://github.com/superGeometry/supergeometry.app), changed
since November 2026: a Polish translation and added tools (drawings,
annotations, sketch and modelling tools, sync, updates). Its complete source
code, as the GNU AGPL asks for software used over a network, is at
[github.com/Inaccurate21/supergeometry.app](https://github.com/Inaccurate21/supergeometry.app/tree/claude/happy-davinci-qorzf6),
and each version's files at its
[Releases](https://github.com/Inaccurate21/supergeometry.app/releases).

## Legal notices

- **Trademarks.** Autodesk, AutoCAD, Fusion, Fusion 360 and Inventor are
  trademarks of Autodesk, Inc.; SolidWorks of Dassault Systèmes; Shapr3D of
  Shapr3D Zrt.; Onshape of PTC Inc.; other names belong to their owners. They
  are named only to say what a tool works like, for people who know those
  programs. This project is not affiliated with, endorsed or sponsored by any
  of them, and uses none of their logos.
- **Written independently.** The tools here were made from what is publicly
  known about how CAD programs work, from engineering standards and from
  textbooks. No code, icons, images, sounds, help texts or other material of
  those programs was copied, decompiled or used, and no licence terms of theirs
  were accepted in order to build it. The ideas and ways of working of a
  program (what a tool does) are not protected by copyright - see the Court of
  Justice of the EU in *SAS Institute v World Programming*, C-406/10 (2012).
- **Standards.** Drawing symbols follow published standards: ISO 128 and ISO 129
  (views, dimensions), ISO 1101 (geometrical tolerances), ISO 1302 / ISO 21920
  (surface texture), ISO 2553 (welds), ISO 5457 and ISO 7200 (sheets, title
  blocks). Only the symbols are drawn; no text of the standards is reproduced.
- **Patents.** To the best of the contributors' knowledge no tool here carries
  out a method known to be under a patent in force; the tools are ones CAD
  programs have had for decades. Whoever believes otherwise is asked to open an
  issue on this repository: the tool will be checked, and changed or taken out
  if need be.
- **No warranty.** As the licence says, the program comes with no warranty of
  any kind. Check sizes, strength and fit before anything is made from it:
  the contributors are not liable for parts, prints or drawings made with it.
- **Takedown.** A rights holder who thinks something here infringes their
  rights can open an issue on this repository; it will be answered and, where
  justified, the material removed.

### Informacje prawne (po polsku)

Autodesk, AutoCAD, Fusion, Inventor i inne wymienione nazwy to znaki towarowe
ich właścicieli; podajemy je wyłącznie opisowo („działa jak w…”). Projekt nie
jest z nimi powiązany ani przez nich wspierany. Wszystko napisano
samodzielnie, bez kopiowania kodu, ikon, grafik ani tekstów pomocy tych
programów; symbole rysunkowe pochodzą z norm ISO. Program jest udostępniany bez żadnej gwarancji
(licencja AGPL): wymiary i wytrzymałość trzeba sprawdzić przed wykonaniem
części. Kto uważa, że coś tu narusza jego prawa (autorskie, patentowe, do znaku
towarowego), może zgłosić to w zgłoszeniu (issue) w tym repozytorium - sprawa
zostanie sprawdzona, a w uzasadnionym przypadku dana rzecz usunięta.

## License

AGPL-3.0-or-later: anyone can use, study, change and host it, but modified
versions offered to the public must stay open source. OpenCascade (via
`replicad-opencascadejs`) is LGPL-2.1; replicad and three.js are MIT; web-ifc
(the IFC reader) is MPL-2.0; fflate, opentype.js, qrcode-generator and
@netlify/blobs are MIT; jsQR is Apache-2.0; the fonts are SIL Open Font
Licence 1.1 (Roboto Slab: Apache-2.0). Their own licence texts come with them.
