// Render's files: a picture as a file of its type, many pictures in one ZIP, a turntable as a video.

import { zipSync } from "fflate";

/** A canvas as a file (PNG, JPEG, WebP). */
export function canvasBlob(c: HTMLCanvasElement, mime: string, quality = 0.92): Promise<Blob> {
  return new Promise((resolve, reject) => {
    // (JPEG has no see-through: what is transparent goes white, not black.)
    let src = c;
    if (mime === "image/jpeg") {
      src = document.createElement("canvas");
      src.width = c.width;
      src.height = c.height;
      const g = src.getContext("2d")!;
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(c, 0, 0);
    }
    src.toBlob((b) => (b ? resolve(b) : reject(new Error("The picture could not be made into a file"))), mime, quality);
  });
}

export async function dataUrlBlob(url: string): Promise<Blob> {
  return (await fetch(url)).blob();
}

/** Many files in one ZIP (pictures are not packed again: they are packed already). */
export async function zipFiles(files: { name: string; blob: Blob }[]): Promise<Blob> {
  const entries: Record<string, [Uint8Array, { level: 0 }]> = {};
  for (const f of files) entries[f.name] = [new Uint8Array(await f.blob.arrayBuffer()), { level: 0 }];
  return new Blob([zipSync(entries)], { type: "application/zip" });
}

/** A small copy of a picture for a list (a JPEG data URL, `w` wide at most). */
export function thumbOf(c: HTMLCanvasElement, w = 240): string {
  const k = Math.min(1, w / c.width);
  const t = document.createElement("canvas");
  t.width = Math.max(1, Math.round(c.width * k));
  t.height = Math.max(1, Math.round(c.height * k));
  const g = t.getContext("2d")!;
  // (Transparent pictures on a checker, as the gallery shows them.)
  g.fillStyle = "#e6e8eb";
  g.fillRect(0, 0, t.width, t.height);
  g.drawImage(c, 0, 0, t.width, t.height);
  return t.toDataURL("image/jpeg", 0.8);
}

const VIDEO_KINDS: [string, string][] = [
  ["video/mp4;codecs=avc1.42E01F", "mp4"],
  ["video/mp4", "mp4"],
  ["video/webm;codecs=vp9", "webm"],
  ["video/webm;codecs=vp8", "webm"],
  ["video/webm", "webm"],
];

/** Whether this browser can make a video, and of what kind. */
export function videoKind(): [string, string] | null {
  if (typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream) return null;
  return VIDEO_KINDS.find(([m]) => MediaRecorder.isTypeSupported(m)) ?? null;
}

/**
 * The pictures one after another as a video, `fps` a second (played in real time to the browser's recorder, so it
 * takes as long as the video lasts); `loops` times round.
 */
export async function framesVideo(frames: HTMLCanvasElement[], fps: number, loops = 1): Promise<{ blob: Blob; ext: string } | null> {
  const kind = videoKind();
  if (!kind || !frames.length) return null;
  const [mime, ext] = kind;
  const c = document.createElement("canvas");
  // (Even sizes: some encoders take nothing else.)
  c.width = frames[0].width - (frames[0].width % 2);
  c.height = frames[0].height - (frames[0].height % 2);
  const g = c.getContext("2d", { alpha: false })!;
  const draw = (f: HTMLCanvasElement) => {
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(f, 0, 0);
  };
  draw(frames[0]);
  const stream = c.captureStream(0);
  const track = stream.getVideoTracks()[0] as MediaStreamTrack & { requestFrame?(): void };
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: Math.min(40_000_000, c.width * c.height * fps * 0.25) });
  const parts: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const stopped = new Promise<void>((done) => (rec.onstop = () => done()));
  rec.start();
  const ms = 1000 / Math.max(1, fps);
  const t0 = performance.now();
  let k = 0;
  for (let l = 0; l < Math.max(1, loops); l++)
    for (const f of frames) {
      draw(f);
      track.requestFrame?.();
      k++;
      // Each picture held for its own time (measured from the start: no drift).
      const wait = t0 + k * ms - performance.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    }
  rec.stop();
  await stopped;
  return { blob: new Blob(parts, { type: mime.split(";")[0] }), ext };
}
