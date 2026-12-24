import { TRUCKS, type Truck } from "@shared/trucks";

/* A vintage tow truck takes the model a shopper opens to the model's page.

   towAway() runs where the model was clicked: the truck backs in, hooks the model and leaves by the right edge, and then
   the page opens. deliver() runs on that page: the truck comes in from the left and drops the model on its stand. Only
   transforms and opacity move, every piece is taken away again, nothing here blocks a click, and a new click replaces
   the ride before it.

   track() is the same truck on an order's own page, where it stands at the step the order has reached. */

const SECOND = 1000, LEAVE = 800, ARRIVE = 1500;
// How long the towed model is next to the truck.
const LOAD = 0.72;
let truck = TRUCKS[0];
let sign: string[] | undefined;
// The banner stands on the truck: its height, and how far it rises above the truck, as shares of the truck's width.
const BANNER = 0.19, ABOVE = 0.21;
const picture = (part: string) => `/tow/${truck.id}-${part}.webp`;
const BRAKE = "cubic-bezier(0.15, 0.8, 0.3, 1)", LAUNCH = "cubic-bezier(0.6, 0, 0.9, 0.5)", LIFT = "cubic-bezier(0.3, 0, 0.3, 1)", FALL = "cubic-bezier(0.6, 0, 1, 0.7)";

type Box = { x: number; y: number; width: number; height: number };
/** `body` is where the model itself is on its picture, as shares of the picture. `framed` photos have a background, which travels along. */
type Load = { picture: HTMLCanvasElement | HTMLImageElement; ratio: number; framed: boolean; body: { left: number; right: number; top: number; floor: number } };
type Pose = Box & { turn: number };
type Trip = { href: string; load: Load; open?: () => void; stage: "leaving" | "opening" | "arriving"; stop: AbortController };
let trip: Trip | null = null;

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Sets the truck the owner picked and the words on its banner, and fetches its pictures ahead of the first click. */
export function sendTruck(next: Truck, words?: string[]) {
  truck = next;
  sign = words;
  if (!calm()) for (const src of ["body", "wheel", "hook"]) new Image().src = picture(src);
}

function endTrip() {
  trip?.stop.abort();
  trip = null;
}

function begin(href: string, load: Load) {
  endTrip();
  const stop = new AbortController(), { signal } = stop;
  trip = { href, load, stage: "leaving", stop };
  // Anything else the shopper does wins over the animation.
  addEventListener("click", (e) => {
    const used = e.target instanceof Element && e.target.closest<HTMLElement>("a, button, summary, input, select");
    if (used && !(used instanceof HTMLAnchorElement && used.pathname === href)) endTrip();
  }, { capture: true, signal });
  addEventListener("popstate", endTrip, { signal });
  return trip;
}

/** Where the whole picture sits in its frame. The frame is measured, not the <img>, which may be swelling under the mouse. */
function pictureBox(img: HTMLImageElement, ratio: number): Box {
  const box = (img.closest(".stage") ?? img).getBoundingClientRect(), pad = parseFloat(getComputedStyle(img).paddingLeft) || 0;
  const width = Math.min(box.width - pad * 2, (box.height - pad * 2) * ratio), height = width / ratio;
  return { x: box.x + (box.width - width) / 2, y: box.y + (box.height - height) / 2, width, height };
}

function piece(tag: "div" | "img" | "canvas", css: string, signal: AbortSignal, parent: Element = document.body) {
  const el = document.createElement(tag);
  el.setAttribute("aria-hidden", "true");
  el.style.cssText = css;
  parent.append(el);
  signal.addEventListener("abort", () => el.remove());
  return el;
}

const WHOLE = { left: 0, right: 1, top: 0, floor: 1 };

/** Takes a model out of its picture: a cut-out as it is, a photo on white without the white. Any other photo stays whole. */
function loadOf(img: HTMLImageElement, plain: boolean): Load {
  const ratio = img.naturalWidth / img.naturalHeight, whole = { picture: img, ratio, framed: true, body: WHOLE };
  const canvas = document.createElement("canvas"), scale = Math.min(1, 900 / img.naturalWidth);
  const width = (canvas.width = Math.round(img.naturalWidth * scale)), height = (canvas.height = Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  try {
    ctx.drawImage(img, 0, 0, width, height);
    const pixels = ctx.getImageData(0, 0, width, height), { data } = pixels;
    let clear = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] < 20) clear++;
    const cut = clear > width * height * 0.05;
    if (!cut && !plain) return whole;
    let left = width, right = 0, top = height, floor = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (!cut) {
        const lightest = Math.min(data[i], data[i + 1], data[i + 2]), solid = 255 - lightest;
        if (solid) for (let c = 0; c < 3; c++) data[i + c] = ((data[i + c] - lightest) * 255) / solid;
        data[i + 3] = solid;
      }
      if (data[i + 3] < 190) continue; // shadows do not count
      const x = (i / 4) % width, y = Math.floor(i / 4 / width);
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      floor = y;
    }
    if (!cut) ctx.putImageData(pixels, 0, 0);
    const found = right - left > width * 0.3 && floor - top > height * 0.1;
    return { picture: canvas, ratio, framed: false, body: found ? { left: left / width, right: (right + 1) / width, top: top / height, floor: (floor + 1) / height } : WHOLE };
  } catch {
    return whole; // a photo from another site cannot be read
  }
}

const LAYER = "left:0;top:0;pointer-events:none;will-change:transform;", FIXED = `position:fixed;${LAYER}`;
/** Pieces ride over the window, or inside an element that is positioned. */
const layerIn = (parent: Element) => (parent === document.body ? FIXED : `position:absolute;${LAYER}`);

/** A board on two poles, behind the truck's body so that it seems to stand on the bed. */
function putUpBanner(rig: Element, width: number, words: string[], signal: AbortSignal) {
  const wide = width * 0.6, left = width * 0.22;
  for (const x of [left + wide * 0.12, left + wide * 0.86]) piece("div", `position:absolute;left:${x}px;top:${-width * 0.03}px;width:${width * 0.012}px;height:${width * 0.26}px;background:#3a3a44`, signal, rig);
  const board = piece("div", `position:absolute;left:${left}px;top:${-width * ABOVE}px;width:${wide}px;height:${width * BANNER}px;display:grid;align-content:center;justify-items:center;background:#ffd400;color:#14123a;border:${Math.max(2, width * 0.008)}px solid #14123a;border-radius:${width * 0.012}px;white-space:nowrap;line-height:1.05;font-weight:900;font-style:italic`, signal, rig);
  words.forEach((text, i) => {
    const line = document.createElement("span");
    line.textContent = text;
    line.style.fontSize = `${Math.min(width * (i ? 0.058 : 0.088), (wide * 1.5) / text.length)}px`;
    board.append(line);
  });
}

/** The truck, standing off screen. drive() takes its stops as [moment 0..1, x, easing to the next stop]. */
function towTruck(width: number, road: number, signal: AbortSignal, parent: Element = document.body) {
  const { wheels: axles, boom, chainTop, chain } = truck, height = width * truck.ratio, top = road - height;
  const layer = (z: number) => piece("div", `${layerIn(parent)}z-index:${z};width:${width}px;height:${height}px;transform:translate(-200vw,0)`, signal, parent);
  // The model rides between the truck and its hook.
  const rig = layer(60), front = layer(62);
  const part = (src: string, css: string, parent: Element) => {
    const img = piece("img", `position:absolute;max-width:none;${css}`, signal, parent) as HTMLImageElement;
    img.src = src;
    return img;
  };
  if (sign && parent === document.body) putUpBanner(rig, width, sign, signal);
  const body = part(picture("body"), "inset:0;width:100%;height:100%", rig);
  const wheels = axles.map(([x, y, size]) => part(picture("wheel"), `width:${size * width}px;height:${size * width}px;left:${(x - size / 2) * width}px;top:${(y - size / 2) * width}px`, rig));
  const hook = part(picture("hook"), `height:${chain * width}px;left:${boom * width}px;top:${chainTop * width}px;translate:-50% 0;transform-origin:50% 0`, front);
  type Stop = [at: number, x: number, easing?: string];
  const drive = (stops: Stop[], timing: KeyframeAnimationOptions) => {
    const options = { fill: "both", ...timing } as const;
    for (const el of [rig, front]) el.animate(stops.map(([offset, x, easing = "linear"]) => ({ offset, easing, transform: `translate(${x}px, ${top}px)` })), options);
    const turn = (x: number) => ((x - stops[0][1]) / (Math.PI * axles[0][2] * width)) * 360;
    for (const wheel of wheels) wheel.animate(stops.map(([offset, x, easing = "linear"]) => ({ offset, easing, transform: `rotate(${turn(x)}deg)` })), options);
  };
  /** The springs give when the weight comes on or off. */
  const dip = (delay: number) => body.animate([{ transform: "none" }, { transform: "translateY(2%) rotate(-1deg)" }, { transform: "none" }], { duration: 240, delay, easing: "ease-out" });
  /** An empty hook swings. */
  const swing = (delay: number, duration: number) => hook.animate([16, -12, 8, -4, 0].map((turn) => ({ transform: `rotate(${turn}deg)` })), { duration, delay, easing: "ease-in-out" });
  /** The model behind a truck at x: its nose on the hook, its back wheels on the road. */
  const towed = (x: number, { ratio, body }: Load): Pose => {
    const share = body.right - body.left, shape = (share * ratio) / (body.floor - body.top);
    const long = Math.min(width * LOAD, width * 0.5 * shape), w = long / share, h = w / ratio;
    const reach = long * 0.83, rise = road - top - truck.hook * width;
    const under = Math.max(long * 0.07, rise - reach * Math.sin(Math.PI / 20)), angle = Math.asin((rise - under) / reach);
    const nose = [body.right * w - long * 0.05, body.floor * h - under];
    return {
      x: x + truck.boom * width - nose[0] * Math.cos(angle) - nose[1] * Math.sin(angle),
      y: top + truck.hook * width + nose[0] * Math.sin(angle) - nose[1] * Math.cos(angle),
      width: w, height: h, turn: (-angle * 180) / Math.PI,
    };
  };
  return { drive, dip, swing, towed };
}

/** The model itself, drawn at its largest size and scaled down from there so that it stays sharp. */
function model({ picture, ratio, framed }: Load, largest: number, signal: AbortSignal, parent: Element = document.body) {
  const el = piece("canvas", `${layerIn(parent)}z-index:61;width:${largest}px;height:${largest / ratio}px;transform-origin:0 0;transform:translate(-200vw,0);${framed ? "border-radius:14px" : ""}`, signal, parent) as HTMLCanvasElement;
  const [width, height] = picture instanceof HTMLImageElement ? [picture.naturalWidth, picture.naturalHeight] : [picture.width, picture.height];
  // The canvas never needs more dots than the screen shows.
  const scale = Math.min(1, (largest * Math.min(devicePixelRatio, 2)) / width);
  el.width = Math.round(width * scale);
  el.height = Math.round(height * scale);
  el.getContext("2d")!.drawImage(picture, 0, 0, el.width, el.height);
  const at = (b: Box & { turn?: number }) => `translate(${b.x}px, ${b.y}px) scale(${b.width / largest}) rotate(${b.turn ?? 0}deg)`;
  return { el, at };
}

function dust(x: number, road: number, delay: number, signal: AbortSignal) {
  for (let i = 0; i < 4; i++) {
    const size = 26 + i * 9;
    piece("div", `${FIXED}width:${size}px;height:${size}px;z-index:62;border-radius:50%;background:#c9b99a;opacity:0`, signal).animate([
      { transform: `translate(${x}px, ${road - size * 0.8}px) scale(0.3)`, opacity: 0.55 },
      { transform: `translate(${x - 50 - i * 34}px, ${road - size - i * 11}px) scale(1.5)`, opacity: 0 },
    ], { duration: 420, delay: delay + i * 45, easing: "ease-out" });
  }
}

const hide = (el: Element, signal: AbortSignal) => {
  const hidden = el.animate([{ opacity: 0 }, { opacity: 0 }], { duration: SECOND, iterations: Infinity });
  signal.addEventListener("abort", () => hidden.cancel());
};
const moved = <B extends Box>(b: B, x: number, y = 0): B => ({ ...b, x: b.x + x, y: b.y + y });

/** Sends the truck to a model that was clicked, and calls `open` once it has left. Returns false when the shopper prefers no motion or there is no photo. */
export function towAway(img: HTMLImageElement | null, plain: boolean, href: string, open: () => void) {
  if (trip?.href === href && trip.stage !== "arriving") {
    trip.open?.(); // clicked twice: no more waiting for the truck
    return true;
  }
  if (!img?.naturalWidth || calm()) {
    endTrip();
    return false;
  }
  const load = loadOf(img, plain), { body } = load, from = pictureBox(img, load.ratio);
  const mine = begin(href, load), { stop: { signal } } = mine;
  mine.open = () => {
    mine.open = undefined;
    mine.stage = "opening";
    open();
  };

  const long = from.width * (body.right - body.left), width = Math.min(Math.max(long / LOAD, 230), 620);
  const road = Math.min(Math.max(from.y + from.height * body.floor, width * (truck.ratio + (sign ? ABOVE : 0)) + 12), innerHeight - 6);
  const { drive, dip, swing, towed } = towTruck(width, road, signal);
  // Next to the right edge the model is pulled over to the truck, so that the truck can be seen.
  const stopAt = Math.min(from.x + from.width * body.right - width * truck.boom, innerWidth - width * 0.75);
  const hooked = towed(stopAt, load), gone = innerWidth + width * LOAD + 50;
  drive([[0, innerWidth + 20, BRAKE], [0.32, stopAt], [0.46, stopAt, LAUNCH], [1, gone]], { duration: LEAVE });
  swing(0, 0.36 * LEAVE);
  const { el: cargo, at } = model(load, Math.max(from.width, hooked.width), signal);
  cargo.animate([
    { offset: 0, transform: at(from) },
    { offset: 0.28, transform: at(from), easing: LIFT },
    { offset: 0.42, transform: at(hooked) },
    { offset: 0.46, transform: at(hooked), easing: LAUNCH },
    { offset: 1, transform: at(moved(hooked, gone - stopAt)) },
  ], { duration: LEAVE, fill: "both" });
  dip(0.4 * LEAVE);
  dust(stopAt + width * 0.3, road, 0.48 * LEAVE, signal);
  for (const shot of img.closest(".stage")?.querySelectorAll(".shot") ?? [img]) hide(shot, signal);

  const later = (ms: number, work: () => void) => {
    const timer = setTimeout(work, ms);
    signal.addEventListener("abort", () => clearTimeout(timer));
  };
  later(LEAVE, () => mine.open?.());
  // On a slow connection the truck keeps driving along the bottom until the page is here.
  later(LEAVE + 350, () => {
    const w = Math.min(width, 300), slow = towTruck(w, innerHeight - 8, signal), lap = { duration: 2000, iterations: Infinity };
    const start = -w, end = innerWidth + w * LOAD, rest = slow.towed(start, load), small = model(load, rest.width, signal);
    slow.drive([[0, start], [1, end]], lap);
    small.el.animate([{ transform: small.at(rest) }, { transform: small.at(moved(rest, end - start)) }], lap);
  });
  later(20 * SECOND, endTrip);
  return true;
}

/** Called by a product page as it appears. `photo` holds the picture the model turns into. */
export function deliver(photo: HTMLElement, href: string) {
  if (trip?.href !== href || trip.stage === "arriving") return;
  const { load } = trip, mine = begin(href, load), { stop: { signal } } = mine;
  mine.stage = "arriving";
  hide(photo, signal);
  // The page scrolls to its top after this, so measure on the next frame.
  requestAnimationFrame(() => {
    const img = photo.querySelector("img");
    if (signal.aborted) return;
    if (!img) return endTrip();
    const { body } = load, to = pictureBox(img, load.ratio), stand = photo.parentElement!.getBoundingClientRect();
    const long = to.width * (body.right - body.left), room = innerWidth - Math.max(stand.left, 0);
    const width = Math.min(long / LOAD, room / (1 + LOAD), 760), road = Math.min(stand.bottom - 10, innerHeight - 6);
    const { drive, dip, swing, towed } = towTruck(width, road, signal);
    const stopAt = Math.min(to.x + to.width * body.right - width * truck.boom, innerWidth - width * 0.97);
    const start = -width - 40, gone = innerWidth + 60, duration = ARRIVE;
    drive([[0, start, BRAKE], [0.4, stopAt], [0.58, stopAt, LAUNCH], [0.92, gone], [1, gone]], { duration });
    const { el: cargo, at } = model(load, Math.max(to.width, 1), signal), hooked = towed(stopAt, load);
    const landing = cargo.animate([
      { offset: 0, transform: at(moved(hooked, start - stopAt)), easing: BRAKE },
      { offset: 0.4, transform: at(hooked) },
      { offset: 0.46, transform: at(hooked), easing: LIFT },
      { offset: 0.7, transform: at({ ...moved(to, 0, -to.height * 0.1), turn: -2 }), easing: FALL },
      { offset: 0.84, transform: at(to), easing: "ease-out" },
      { offset: 0.92, transform: at({ ...moved(to, 0, -to.height * 0.018), turn: 0.4 }), easing: "ease-in" },
      { offset: 1, transform: at(to) },
    ], { duration, fill: "both" });
    dip(0.47 * duration);
    swing(0.5 * duration, 0.4 * duration);
    dust(stopAt + width * 0.3, road, 0.6 * duration, signal);
    const ground = Math.min(to.y + to.height * body.floor, road);
    dust(to.x + to.width * body.left + long * 0.2, ground, 0.84 * duration, signal);
    dust(to.x + to.width * body.left + long * 0.85, ground, 0.84 * duration, signal);
    // Hand over once the page's own, sharper photo is ready.
    Promise.all([landing.finished, Promise.race([img.decode(), new Promise((done) => setTimeout(done, 4 * SECOND))]).catch(() => {})])
      .then(() => { if (!signal.aborted) endTrip(); }, () => {});
  });
}

/** Drives a truck with the ordered model along a road, to `to`: a share of the road's width. A delivered model is set
    down there and the truck leaves. `from` is where an earlier drive ended, or null to come in from the left. */
export function track(road: HTMLElement, next: Truck, img: HTMLImageElement | null, plain: boolean, { from, to, done }: { from: number | null; to: number; done: boolean }, signal: AbortSignal) {
  truck = next;
  const room = road.clientWidth, ground = road.clientHeight - 16, width = Math.min(room * 0.36, 230);
  const load = img?.naturalWidth ? loadOf(img, plain) : null, tail = load ? width * LOAD : 0, rig = width + tail;
  const { drive, dip, swing, towed } = towTruck(width, ground, signal, road);
  const spot = (share: number) => Math.min(Math.max(share * room - rig / 2, 6), room - rig - 6) + tail;
  const hooked = towed(0, load ?? { picture: new Image(), ratio: 1, framed: true, body: WHOLE });
  // A delivered model stands on the road, as far right as its step is.
  const long = load ? hooked.width * (load.body.right - load.body.left) : 0;
  const nose = Math.min(to * room + long / 2, room - 6), landed = load && {
    x: nose - hooked.width * load.body.right, y: ground - hooked.height * load.body.floor, width: hooked.width, height: hooked.height,
  };
  const start = from === null ? -width - 10 : spot(from), stop = done && load ? nose - width * truck.boom : spot(to);
  const travel = start === stop ? 0 : Math.min(900 + Math.abs(stop - start) * 2.4, 3000);
  const leave = done ? 1500 : 0, total = Math.max(travel + leave, 1), arrived = travel / total, gone = room + 20;
  const cruise = "cubic-bezier(0.35, 0.1, 0.25, 1)";
  drive(done ? [[0, start, cruise], [arrived, stop], [arrived + (1 - arrived) * 0.45, stop, LAUNCH], [1, gone]] : [[0, start, cruise], [1, stop]], { duration: total });
  if (travel) dip(travel * 0.85);
  if (done) swing(travel + leave * 0.3, leave * 0.6);
  if (!load || !landed) return;
  const { el, at } = model(load, hooked.width, signal, road);
  el.animate(done ? [
    { offset: 0, transform: at(moved(hooked, start)), easing: cruise },
    { offset: arrived, transform: at(moved(hooked, stop)), easing: LIFT },
    { offset: arrived + (1 - arrived) * 0.35, transform: at(landed) },
    { offset: 1, transform: at(landed) },
  ] : [{ transform: at(moved(hooked, start)), easing: cruise }, { transform: at(moved(hooked, stop)) }], { duration: total, fill: "both" });
}
