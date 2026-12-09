// Render studio: its settings, shots, files and framing (no page needed).
import { migrate } from "../src/doc/store";
import { emptyDoc } from "../src/doc/types";
import { RENDER_DEFAULTS, fileName, lightingOf, newShotName, pictureSize, readPrefs, samplesOf, shotOfView, standardShot, turnSteps, uniqueNames, withLightPreset, withRender } from "../src/render/setup";
import { LIGHTS, LOOKS, fovLens, frameFov, frameIn, lensFov, lookOf, namedLook } from "../src/view/render";
import { check, done } from "./kit";

const near = (a: number, b: number, e = 1e-6) => Math.abs(a - b) < e;

// Prefs: the defaults where nothing (or the wrong kind) is kept.
const p0 = readPrefs(undefined);
check("defaults", p0.size === "fhd" && p0.quality === "good" && p0.light === "studio" && p0.sunPower === LIGHTS[0].light.sunPower);
const p1 = readPrefs({ size: "uhd", quality: 5, bogus: 1, floor: false });
check("kept prefs taken, wrong kinds not", p1.size === "uhd" && p1.quality === "good" && p1.floor === false && !("bogus" in p1));

// Sizes.
check("fixed size", pictureSize({ ...p0, size: "hd" }, [100, 100]).join() === "1280,720");
check("as the view: twice its px", pictureSize({ ...p0, size: "view" }, [800, 500]).join() === "1600,1000");
check("own size clamped", pictureSize({ ...p0, size: "custom", width: 99999, height: 3 }, [1, 1]).join() === "8192,16");
check("samples", samplesOf({ ...p0, quality: "best" }) === 128 && samplesOf({ ...p0, quality: "?" }) === 48);

// Lights: a preset's values put in; the prefs make the lighting.
const sunset = withLightPreset(p0, "sunset");
check("light preset", sunset.light === "sunset" && sunset.sunElevation === 12 && sunset.sunColor === "#ffb067");
check("unknown preset: unchanged", withLightPreset(p0, "nope") === p0);
const L = lightingOf({ ...sunset, sunPower: 1.5, exposure: 1.3 });
check("lighting from prefs", L.sunPower === 1.5 && L.exposure === 1.3 && L.skyColor === "#93a8ff" && L.withCamera === true);

// Lens and framing.
check("50 mm ≈ 27°", near(lensFov(50), 26.99, 0.01), lensFov(50));
check("lens round trip", near(fovLens(lensFov(35)), 35, 1e-9));
check("narrower picture keeps the fov", frameFov(40, 2, 1) === 40);
const f = frameFov(40, 1, 2);
check("wider picture: less tall", f < 40 && near(Math.tan((f * Math.PI) / 360) * 2, Math.tan((40 * Math.PI) / 360), 1e-9), f);
const box = frameIn(1000, 500, 1);
check("frame in the view: centred square", box.w === 500 && box.h === 500 && box.x === 250 && box.y === 0, box);
const wide = frameIn(1000, 800, 16 / 9);
check("frame in the view: full width", near(wide.w, 1000) && near(wide.h, 562.5) && near(wide.y, 118.75), wide);

// Shots.
const iso = standardShot("iso", [1, 2, 3], 10, "a")!;
check("standard shot", iso.fit === true && iso.ortho === false && near(iso.distance, 40) && iso.target.join() === "1,2,3" && iso.on);
const top = standardShot("top", [0, 0, 0], 5, "b")!;
check("top: flat, a hair off straight down", top.ortho && top.elevation < Math.PI / 2 && top.elevation > Math.PI / 2 - 0.01);
check("unknown standard view", standardShot("x", [0, 0, 0], 1, "c") === null);
const sv = shotOfView({ name: "", target: [0, 0, 0], distance: 3, azimuth: 1, elevation: 0.5, ortho: true }, "d", "Shot 1");
check("shot of the view", sv.name === "Shot 1" && sv.id === "d" && sv.ortho && sv.on && !sv.fit);
check("new names", newShotName([]) === "Shot 1" && newShotName([{ name: "Shot 1" }, { name: "Shot 2" }]) === "Shot 3" && newShotName([], "Front") === "Front" && newShotName([{ name: "Front" }], "Front") === "Front 1");

// The project keeps shots and looks (cleaned when read).
const doc = emptyDoc();
check("nothing: no render part", withRender(doc, [], {}) === undefined);
const kept = migrate({ ...doc, render: withRender(doc, [iso, { ...sv, lens: 50 }, { name: "bad", target: [0, 0], distance: 1 }], { b1: { look: "chrome", color: "#AABBCC" }, b2: { look: "gold", color: "red" }, b3: 7 }) });
check("shots kept, a broken one dropped", kept.render?.shots.length === 2 && kept.render.shots[1].lens === 50 && kept.render.shots[0].fit === true, kept.render?.shots);
check("looks kept, a bad colour dropped", kept.render?.looks.b1?.color === "#AABBCC" && kept.render.looks.b2?.look === "gold" && !kept.render.looks.b2.color && !kept.render.looks.b3);
const wild = migrate({ ...doc, render: { shots: [{ name: "x", target: [0, 0, 0], distance: -1, azimuth: 0, elevation: 0 }, { name: "y", target: [0, 0, 0], distance: 2, azimuth: 0, elevation: 0, lens: 3 }] } });
check("bad distance dropped, bad lens forgotten", wild.render?.shots.length === 1 && wild.render.shots[0].lens === undefined, wild.render);
check("empty render part gone", migrate({ ...doc, render: { shots: [], looks: {} } }).render === undefined);

// Looks.
const chrome = namedLook("chrome", "#123456", 1)!;
check("named look", chrome.metalness === 1 && chrome.color === "#f2f4f7");
check("named look, own colour", namedLook("glossPlastic", "#123456", 0.5)!.color === "#123456" && namedLook("glossPlastic", "#123456", 0.5)!.opacity === 0.5);
check("named look, chosen colour", namedLook("chrome", "#123456", 1, "#ff0000")!.color === "#ff0000");
check("glass: see-through by transmission", namedLook("glass", "#123456", 0.3)!.opacity === 1);
check("unknown look", namedLook("nope", "#000000", 1) === null);
check("every look complete", LOOKS.every((l) => [l.look.metalness, l.look.roughness, l.look.transmission, l.look.clearcoat].every(Number.isFinite)));
check("by material: metal", lookOf("#888888", 1, { name: "Steel", category: "Metal", density: 7.8, color: "#999999" } as never).metalness === 1);

// Files.
const when = new Date(2026, 11, 9);
check("name: shot", fileName({ naming: "shot", format: "png" }, "Box/1", "Front", 1, when) === "Box_1 - Front.png");
check("name: with date", fileName({ naming: "shotDate", format: "jpeg" }, "Box", "Top", 1, when) === "Box - Top - 2026-12-09.jpg");
check("name: number", fileName({ naming: "number", format: "webp" }, "Box", "x", 7, when) === "Box 007.webp");
check("unique names", uniqueNames(["a.png", "b.png", "A.png", "a.png"]).join() === "a.png,b.png,A (2).png,a (3).png");

// Turntable.
const full = turnSteps(4, 360);
check("full turn: last not the first again", full.join() === "0,90,180,270", full);
const half = turnSteps(3, 180);
check("part turn: both ends", half.join() === "0,90,180", half);
check("turn frames clamped", turnSteps(1, 360).length === 2 && turnSteps(5000, 360).length === 720);
check("defaults sane", RENDER_DEFAULTS.turnFrames === 36 && RENDER_DEFAULTS.turnFps === 24);
done();
