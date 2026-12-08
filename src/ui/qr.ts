// QR codes: shown (pairing a device, a project to send) and read with the camera (the other device).
// Read by the browser's own reader where it has one (BarcodeDetector), else by jsQR (loaded only then).

import qrcode from "qrcode-generator";
import { el } from "./ui";

/** A QR code of `text`, as an SVG element `px` across (dark on white: cameras want it so whatever the theme). */
export function qrElement(text: string, px = 220): HTMLElement {
  const q = qrcode(0, "M");
  q.addData(text);
  q.make();
  const box = el("div", "qr-code");
  box.innerHTML = q.createSvgTag({ cellSize: 4, margin: 4, scalable: true });
  const svg = box.querySelector("svg");
  if (svg) svg.setAttribute("width", String(px)), svg.setAttribute("height", String(px));
  return box;
}

interface Detector {
  detect(src: CanvasImageSource): Promise<{ rawValue: string }[]>;
}

/**
 * The camera in `host` until a QR code is seen (resolves with its text), or `stop()` is called (null). Throws when
 * there is no camera, or it was not allowed.
 */
export function scanQr(host: HTMLElement): { result: Promise<string | null>; stop: () => void } {
  const video = el("video", "qr-video") as HTMLVideoElement;
  video.muted = true;
  video.playsInline = true;
  video.setAttribute("playsinline", "");
  const frame = el("div", "qr-frame");
  host.replaceChildren(video, frame);
  let stream: MediaStream | null = null;
  let done = false;
  let finish: (v: string | null) => void = () => undefined;
  const stop = () => {
    if (done) return;
    done = true;
    stream?.getTracks().forEach((t) => t.stop());
    video.remove();
    finish(null);
  };
  const result = new Promise<string | null>((resolve, reject) => {
    finish = resolve;
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } }, audio: false });
      } catch (err) {
        done = true;
        return reject(err);
      }
      if (done) return stream.getTracks().forEach((t) => t.stop());
      video.srcObject = stream;
      await video.play().catch(() => undefined);
      const Native = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
      let detector: Detector | null = null;
      try {
        if (Native) detector = new Native({ formats: ["qr_code"] });
      } catch {
        detector = null;
      }
      const jsqr = detector ? null : (await import("jsqr")).default;
      const canvas = document.createElement("canvas");
      const g = canvas.getContext("2d", { willReadFrequently: true })!;
      const look = async () => {
        if (done) return;
        if (video.videoWidth) {
          let text: string | null = null;
          try {
            if (detector) text = (await detector.detect(video))[0]?.rawValue ?? null;
            else if (jsqr) {
              const s = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
              canvas.width = Math.round(video.videoWidth * s);
              canvas.height = Math.round(video.videoHeight * s);
              g.drawImage(video, 0, 0, canvas.width, canvas.height);
              const img = g.getImageData(0, 0, canvas.width, canvas.height);
              text = jsqr(img.data, img.width, img.height, { inversionAttempts: "dontInvert" })?.data ?? null;
            }
          } catch {
            text = null;
          }
          if (text) {
            const f = finish;
            finish = () => undefined;
            stop();
            navigator.vibrate?.(30);
            return f(text);
          }
        }
        window.setTimeout(() => void look(), 180);
      };
      void look();
    })();
  });
  return { result, stop };
}

/** A camera to scan with, as far as can be told before asking for it. */
export function canScan(): boolean {
  return !!navigator.mediaDevices?.getUserMedia;
}
