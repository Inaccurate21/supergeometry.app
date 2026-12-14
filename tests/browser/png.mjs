/**
 * A screenshot's pixels read (the 3D view is drawn by the graphics card: what it shows is not in the page's own
 * elements, only on the picture). A small PNG reader of our own - 8 bits a channel, RGB or RGBA, not interlaced,
 * which is what the browser's screenshots are - and a few ways of asking about colours.
 */
import { inflateSync } from "node:zlib";

/** The picture's pixels: width, height, and RGBA bytes row by row. */
export function decodePNG(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error("not a PNG");
  let pos = 8;
  let width = 0;
  let height = 0;
  let type = 6;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const name = buf.toString("latin1", pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (name === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      type = data[9];
      if (data[8] !== 8 || (type !== 2 && type !== 6) || data[12] !== 0) throw new Error(`a kind of PNG this reader does not read (depth ${data[8]}, type ${type}, interlace ${data[12]})`);
    } else if (name === "IDAT") idat.push(data);
    else if (name === "IEND") break;
    pos += 12 + len;
  }
  const bpp = type === 6 ? 4 : 3;
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * bpp;
  const out = new Uint8Array(width * height * 4);
  const line = new Uint8Array(stride);
  const prev = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)];
    const src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? line[i - bpp] : 0;
      const b = prev[i];
      const c = i >= bpp ? prev[i - bpp] : 0;
      let v = src[i];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      line[i] = v & 255;
    }
    for (let x = 0; x < width; x++) {
      out[(y * width + x) * 4] = line[x * bpp];
      out[(y * width + x) * 4 + 1] = line[x * bpp + 1];
      out[(y * width + x) * 4 + 2] = line[x * bpp + 2];
      out[(y * width + x) * 4 + 3] = bpp === 4 ? line[x * bpp + 3] : 255;
    }
    prev.set(line);
  }
  return { width, height, data: out };
}

/** The page as it shows now, as pixels (`clip`: a part of it; its x and y are then the picture's 0, 0). */
export async function pixels(page, clip) {
  const img = decodePNG(await page.screenshot(clip ? { clip } : {}));
  return { ...img, at: (x, y) => [img.data[(y * img.width + x) * 4], img.data[(y * img.width + x) * 4 + 1], img.data[(y * img.width + x) * 4 + 2]] };
}

/** How many pixels of a box of the picture a test says yes to. */
export function count(img, box, test) {
  let n = 0;
  for (let y = Math.max(0, box.y); y < Math.min(img.height, box.y + box.height); y++)
    for (let x = Math.max(0, box.x); x < Math.min(img.width, box.x + box.width); x++) {
      const i = (y * img.width + x) * 4;
      if (test(img.data[i], img.data[i + 1], img.data[i + 2])) n++;
    }
  return n;
}

/** Colours told apart: the cut's red, the run added's green, a sketch line's white, a picked thing's blue. */
export const isRed = (r, g, b) => r > 190 && g < 125 && b < 125;
export const isGreen = (r, g, b) => g > 150 && r < 130 && b < 160 && g - r > 60;
export const isWhite = (r, g, b) => r > 205 && g > 205 && b > 205;
/** A sketch's own line, however it falls on the pixels (half on one row, half on the next: light grey, not white). */
export const isLine = (r, g, b) => r > 140 && g > 140 && b > 140 && Math.abs(r - g) < 30 && Math.abs(g - b) < 40;
export const isBlue = (r, g, b) => b > 170 && r < 140 && b - r > 60;
