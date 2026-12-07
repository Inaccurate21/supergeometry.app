// The drawing sheet's colours on the screen (Drawing › ◐): an SVG filter on the sheet that maps its white to the
// paper's colour and its black to the lines' - the colours between (the blue of what is picked, grey hatching)
// going between them channel by channel. Printing and the files made keep the sheet black on white.

const ID = "sg-sheet-look";

const ch = (hex: string): [number, number, number] => {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/** The filter set to [paper, lines] (null: the sheet as it is). */
export function sheetLookFilter(pair: [string, string] | null): void {
  let host = document.getElementById(ID);
  if (!pair) return void host?.remove();
  const [p, i] = [ch(pair[0]), ch(pair[1])];
  const f = (k: number) => `<feFunc${"RGB"[k]} type="table" tableValues="${i[k].toFixed(3)} ${p[k].toFixed(3)}"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute"><filter id="${ID}-f" color-interpolation-filters="sRGB"><feComponentTransfer>${f(0)}${f(1)}${f(2)}</feComponentTransfer></filter></svg>`;
  if (!host) {
    host = document.createElement("div");
    host.id = ID;
    host.setAttribute("aria-hidden", "true");
    host.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
    document.body.append(host);
  }
  host.innerHTML = svg;
}
