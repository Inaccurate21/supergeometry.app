// Gear › Units & grid › Computer in this network: the receiver on a laptop (install it from here, on the laptop) and a
// phone paired with it (scan its QR code), so that Send to slicer opens the file in the slicer on the laptop.
// See io/lanSend.ts and receiver/.

import { desktopOS, keepReceiver, localReceiver, parsePair, RECEIVER_FILES, receiverUrl, savedReceiver, sendToComputer, type DesktopOS } from "../io/lanSend";
import { tr } from "../i18n";
import { icons } from "./icons";
import { canScan, qrElement, scanQr } from "./qr";
import { el, textButton } from "./ui";

export interface ReceiverHost {
  toast(text: string, kind?: "error"): void;
}

const OS_NAME: Record<DesktopOS, string> = {
  windows: "Windows",
  "macos-apple": "macOS (Apple M1…M4)",
  "macos-intel": "macOS (Intel)",
  linux: "Linux",
};

export function showReceiver(host: ReceiverHost): void {
  const back = el("div", "dialog-back");
  const box = el("div", "dialog sync-window receiver-window");
  const head = el("div", "library-head");
  head.append(el("div", "panel-title", "Computer in this network"));
  const closeBtn = el("button", "icon-btn library-close");
  closeBtn.title = "Close";
  closeBtn.innerHTML = icons.close;
  head.append(closeBtn);
  const body = el("div", "dialog-list sync-body");
  box.append(head, body);
  back.append(box);
  document.body.append(back);

  let scanning: { stop: () => void } | null = null;
  let timer = 0;
  let closed = false;
  const close = () => {
    closed = true;
    scanning?.stop();
    clearTimeout(timer);
    back.remove();
    window.removeEventListener("keydown", onKey, true);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") (e.preventDefault(), e.stopPropagation(), close());
  };
  window.addEventListener("keydown", onKey, true);
  closeBtn.addEventListener("click", close);
  back.addEventListener("pointerdown", (ev) => ev.target === back && close());

  const note = (t: string) => el("div", "dialog-note", t);
  const heading = (t: string) => el("div", "sync-heading", t);
  const row = (...kids: HTMLElement[]) => {
    const r = el("div", "panel-buttons sync-row");
    r.append(...kids);
    return r;
  };

  /** This device sends to: the paired computer, with Test and Forget. */
  const pairedCard = () => {
    const card = el("div", "sync-card");
    const r = savedReceiver();
    if (!r) {
      card.append(heading("This device sends to: no computer yet"), note("Pair it: scan the QR code the receiver shows on the computer (its page, or this window in the app on that computer)."));
      if (canScan()) card.append(row(textButton("Scan the computer's QR code", "", () => scan(), true)));
      else card.append(note("No camera here."));
      return card;
    }
    card.append(heading(`This device sends to: ${r.name}`));
    const test = textButton("Send a test file", "", async () => {
      test.disabled = true;
      try {
        const step = new Blob([TEST_STEP], { type: "model/step" });
        const s = await sendToComputer(step, "superGeometry-test.step", r);
        host.toast(tr(s.opened ? "{0}: opened {1}" : "{0}: saved {1}").replace("{0}", s.computer).replace("{1}", s.saved));
      } catch (err) {
        host.toast((err as Error).message, "error");
      } finally {
        test.disabled = false;
      }
    });
    const forget = textButton("Forget", "", () => (keepReceiver(null), draw()));
    card.append(row(test, forget));
    if (canScan()) card.append(row(textButton("Pair with another computer", "", () => scan())));
    return card;
  };

  const scan = () => {
    scanning?.stop();
    clearTimeout(timer);
    body.replaceChildren(heading("Scan the QR code the receiver shows"));
    const cam = el("div", "qr-camera");
    body.append(cam, row(textButton("Back", "Esc", () => (scanning?.stop(), (scanning = null), draw()))));
    const s = scanQr(cam);
    scanning = s;
    s.result.then(
      (text) => {
        scanning = null;
        if (!text) return;
        const r = parsePair(text);
        if (!r) return host.toast("That QR code is not a receiver's", "error"), draw();
        keepReceiver(r);
        host.toast(`Paired with ${r.name}: Send to slicer goes there now`);
        draw();
      },
      () => {
        scanning = null;
        cam.replaceChildren(note("The camera could not be used here."));
      },
    );
  };

  /** On a computer: download and install the receiver; once it runs, its QR code for the phone. */
  const installCard = (os: DesktopOS) => {
    const card = el("div", "sync-card");
    card.append(heading("The receiver on this computer"));
    const state = el("div", "receiver-state");
    card.append(state);
    const files = el("div", "receiver-files");
    const first = os.startsWith("macos") ? (["macos-apple", "macos-intel"] as DesktopOS[]) : [os];
    for (const o of first) {
      const a = el("a", "text-btn primary receiver-download", `Download for ${OS_NAME[o]}`) as HTMLAnchorElement;
      a.href = receiverUrl(o);
      a.download = RECEIVER_FILES[o];
      a.rel = "noopener";
      files.append(a);
    }
    card.append(files);
    const steps: Record<"windows" | "macos" | "linux", string[]> = {
      windows: ["Open the downloaded file. Windows may warn that the program is not known (it is not signed): More info › Run anyway.", "Allow it on private networks when the firewall asks.", "It copies itself to your user folder, starts with Windows and opens its page with the QR code."],
      macos: ["Unzip it and open «superGeometry odbiornik». The first time: right-click › Open › Open (it is not signed by Apple).", "Allow incoming connections when asked.", "It starts with the system from then on and opens its page with the QR code."],
      linux: ["Make the file runnable (chmod +x) and start it.", "It copies itself to ~/.local/share/supergeometry, starts with the system and opens its page with the QR code."],
    };
    const ol = el("ol", "receiver-steps");
    for (const s of steps[os.startsWith("macos") ? "macos" : (os as "windows" | "linux")]) ol.append(el("li", "", s));
    card.append(ol, note("It only takes STEP and 3MF files sealed with the key from its QR code, from this home network; it opens them in the program the system opens such files with, or one you choose on its page."));
    const others = el("details", "receiver-others");
    others.append(el("summary", "", "Other systems"));
    for (const o of Object.keys(RECEIVER_FILES) as DesktopOS[]) {
      if (first.includes(o)) continue;
      const a = el("a", "text-btn", OS_NAME[o]) as HTMLAnchorElement;
      a.href = receiverUrl(o);
      a.download = RECEIVER_FILES[o];
      others.append(a);
    }
    card.append(others);

    const poll = async () => {
      const local = await localReceiver();
      if (closed) return;
      state.replaceChildren();
      if (!local) {
        state.append(note("Not running here yet (looked at this computer every few seconds)."));
        files.hidden = false;
      } else {
        files.hidden = true;
        state.append(el("div", "receiver-ok", `Running on ${local.name} (${local.addresses.join(", ") || "no Wi-Fi address"})`), note("Scan this with the phone (this window on the phone: Scan the computer's QR code):"), qrElement(local.text, 220));
        const me = savedReceiver();
        const r = parsePair(local.text);
        if (r && me?.id !== r.id) state.append(row(textButton("Send from this app to this computer too", "", () => (keepReceiver({ ...r, last: "127.0.0.1" }), draw()))));
        const open = el("a", "text-btn", "The receiver's page (folder, program)") as HTMLAnchorElement;
        open.href = "http://127.0.0.1:47800/";
        open.target = "_blank";
        open.rel = "noopener";
        state.append(row(open));
      }
      timer = window.setTimeout(() => void poll(), local ? 8000 : 3000);
    };
    void poll();
    return card;
  };

  const draw = () => {
    clearTimeout(timer);
    body.replaceChildren();
    body.append(note("Send to slicer from the phone opens the file in the slicer on a laptop in the same Wi-Fi. The laptop needs the receiver (install it there, from this window in the app on the laptop); the phone scans its QR code once. Only in the Android app on the phone; nothing goes over the internet."));
    const os = desktopOS();
    if (os) body.append(installCard(os));
    body.append(pairedCard());
  };
  draw();
}

/** A tiny STEP file (an empty model) for Send a test file. */
const TEST_STEP = `ISO-10303-21;
HEADER;
FILE_DESCRIPTION(('superGeometry test'),'2;1');
FILE_NAME('superGeometry-test.step','',(''),(''),'','superGeometry','');
FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));
ENDSEC;
DATA;
ENDSEC;
END-ISO-10303-21;
`;
