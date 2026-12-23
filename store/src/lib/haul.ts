/* A vintage car fetches the model a shopper opens and brings it to the model's page.

   pickUp() runs where the model was clicked, while the page is already opening. deliver() runs on the page that
   opened, as soon as the car has left. The page can be used all along: only transforms and opacity move, every
   piece is taken away again, nothing here blocks a click, and a new click replaces the ride before it. */

const SECOND = 1000, PICK_UP = 520, DELIVERY = 1150;
const BODY = "/art/vintage-body.webp", WHEEL = "/art/vintage-wheel.webp";
// Where things are on the picture of the car, as shares of its width or height.
const CAR = { ratio: 387 / 960, wheels: [0.2092, 0.8227], axle: 0.767, wheel: 0.183, road: 0.99, deckX: 0.222, deckY: 0.375, load: 0.47 };
const BRAKE = "cubic-bezier(0.15, 0.8, 0.3, 1)", LAUNCH = "cubic-bezier(0.6, 0, 0.9, 0.5)", LIFT = "cubic-bezier(0.3, 0, 0.3, 1)";

type Box = { x: number; y: number; width: number; height: number };
type Load = { picture: HTMLCanvasElement | HTMLImageElement; ratio: number; plain: boolean; floor: number };
type Trip = { href: string; load: Load; since: number; stage: "leaving" | "arriving"; stop: AbortController };
let trip: Trip | null = null;

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Fetches the car's pictures ahead of the first click. */
export function warmUp() {
  if (!calm()) for (const src of [BODY, WHEEL]) new Image().src = src;
}

function endTrip() {
  trip?.stop.abort();
  trip = null;
}

function begin(href: string, load: Load) {
  endTrip();
  const stop = new AbortController(), { signal } = stop;
  trip = { href, load, since: performance.now(), stage: "leaving", stop };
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

/** Lifts a model off its white background, and finds how far down the picture its wheels touch the floor. */
function cutOut(img: HTMLImageElement) {
  const canvas = document.createElement("canvas"), scale = Math.min(1, 900 / img.naturalWidth);
  const width = (canvas.width = Math.round(img.naturalWidth * scale)), height = (canvas.height = Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  let floor = 0.8;
  try {
    ctx.drawImage(img, 0, 0, width, height);
    const pixels = ctx.getImageData(0, 0, width, height), { data } = pixels;
    for (let i = 0; i < data.length; i += 4) {
      const lightest = Math.min(data[i], data[i + 1], data[i + 2]), solid = 255 - lightest;
      if (solid > 190) floor = i / 4 / width / height;
      if (solid) for (let c = 0; c < 3; c++) data[i + c] = ((data[i + c] - lightest) * 255) / solid;
      data[i + 3] = solid;
    }
    ctx.putImageData(pixels, 0, 0);
    return { picture: canvas, floor };
  } catch {
    return { picture: img, floor }; // a photo from another site cannot be read, so carry it as it is
  }
}

const FIXED = "position:fixed;left:0;top:0;pointer-events:none;z-index:60;will-change:transform;";

/** The car, standing off screen. drive() takes its stops as [moment 0..1, x, easing to the next stop]. */
function vintage(width: number, road: number, signal: AbortSignal) {
  const height = width * CAR.ratio, top = road - height * CAR.road, size = width * CAR.wheel;
  const car = piece("div", `${FIXED}width:${width}px;height:${height}px;transform:translate(-200vw,0)`, signal);
  const body = piece("img", "position:absolute;inset:0;width:100%;height:100%", signal, car) as HTMLImageElement;
  body.src = BODY;
  const wheels = CAR.wheels.map((x) => {
    const wheel = piece("img", `position:absolute;width:${size}px;height:${size}px;left:${x * width - size / 2}px;top:${CAR.axle * height - size / 2}px`, signal, car) as HTMLImageElement;
    wheel.src = WHEEL;
    return wheel;
  });
  type Stop = [at: number, x: number, easing?: string];
  const drive = (stops: Stop[], timing: KeyframeAnimationOptions) => {
    const options = { fill: "both", ...timing } as const;
    car.animate(stops.map(([offset, x, easing = "linear"]) => ({ offset, easing, transform: `translate(${x}px, ${top}px)` })), options);
    const turn = (x: number) => ((x - stops[0][1]) / (Math.PI * size)) * 360;
    for (const wheel of wheels) wheel.animate(stops.map(([offset, x, easing = "linear"]) => ({ offset, easing, transform: `rotate(${turn(x)}deg)` })), options);
  };
  /** The springs give when the model lands on the deck. */
  const dip = (delay: number) => body.animate([{ transform: "none" }, { transform: "translateY(2.5%) rotate(-0.8deg)" }, { transform: "none" }], { duration: 260, delay, easing: "ease-out" });
  const deck = (x: number, { ratio, plain, floor }: Load): Box => {
    const w = plain ? width * CAR.load : Math.min(width * 0.42, width * 0.3 * ratio), h = w / ratio;
    return { x: x + width * CAR.deckX - w / 2, y: top + height * CAR.deckY - h * floor, width: w, height: h };
  };
  return { car, drive, dip, deck };
}

/** The model itself, drawn at its largest size and scaled down from there so that it stays sharp. Photos not on white keep their frame. */
function model({ picture, ratio, plain }: Load, largest: number, signal: AbortSignal) {
  const el = piece("canvas", `${FIXED}width:${largest}px;height:${largest / ratio}px;transform-origin:0 0;transform:translate(-200vw,0);${plain ? "" : "border-radius:14px"}`, signal) as HTMLCanvasElement;
  const [width, height] = picture instanceof HTMLImageElement ? [picture.naturalWidth, picture.naturalHeight] : [picture.width, picture.height];
  // The canvas never needs more dots than the screen shows.
  const scale = Math.min(1, (largest * Math.min(devicePixelRatio, 2)) / width);
  el.width = Math.round(width * scale);
  el.height = Math.round(height * scale);
  el.getContext("2d")!.drawImage(picture, 0, 0, el.width, el.height);
  const at = (b: Box, turn = 0) => `translate(${b.x}px, ${b.y}px) scale(${b.width / largest}) rotate(${turn}deg)`;
  return { el, at };
}

function dust(x: number, road: number, delay: number, signal: AbortSignal) {
  for (let i = 0; i < 4; i++) {
    const size = 26 + i * 9;
    piece("div", `${FIXED}width:${size}px;height:${size}px;border-radius:50%;background:#c9b99a;opacity:0`, signal).animate([
      { transform: `translate(${x}px, ${road - size * 0.8}px) scale(0.3)`, opacity: 0.55 },
      { transform: `translate(${x - 50 - i * 34}px, ${road - size - i * 11}px) scale(1.5)`, opacity: 0 },
    ], { duration: 420, delay: delay + i * 45, easing: "ease-out" });
  }
}

const hide = (el: Element, signal: AbortSignal) => {
  const hidden = el.animate([{ opacity: 0 }, { opacity: 0 }], { duration: SECOND, iterations: Infinity });
  signal.addEventListener("abort", () => hidden.cancel());
};
const moved = (b: Box, x: number, y = 0): Box => ({ ...b, x: b.x + x, y: b.y + y });

/** Sends the car to a model that was clicked. Returns false when the shopper prefers no motion or there is no photo. */
export function pickUp(img: HTMLImageElement | null, plain: boolean, href: string) {
  if (trip?.href === href && trip.stage === "leaving") return true; // clicked twice: this ride is already on its way
  if (!img?.naturalWidth || calm()) {
    endTrip();
    return false;
  }
  const ratio = img.naturalWidth / img.naturalHeight, from = pictureBox(img, ratio);
  const load: Load = { ratio, plain, ...(plain ? cutOut(img) : { picture: img, floor: 1 }) };
  const { stop: { signal } } = begin(href, load);

  const width = Math.min(Math.max(from.width * 1.5, 300), 620, innerWidth * 0.95);
  const road = Math.min(Math.max(from.y + from.height * 1.02, width * CAR.ratio + 20), innerHeight - 6);
  const { drive, dip, deck } = vintage(width, road, signal);
  const stopAt = from.x + from.width / 2 - width * CAR.deckX, gone = Math.max(innerWidth, stopAt + width) + 60;
  drive([[0, -width - 40, BRAKE], [0.4, stopAt], [0.6, stopAt, LAUNCH], [1, gone]], { duration: PICK_UP });
  const { el: cargo, at } = model(load, from.width, signal);
  const seat = deck(stopAt, load);
  cargo.animate([
    { offset: 0, transform: at(from), easing: LIFT },
    { offset: 0.3, transform: at(moved(from, 0, -from.height * 0.16), -3), easing: LIFT },
    { offset: 0.52, transform: at(seat) },
    { offset: 0.6, transform: at(seat), easing: LAUNCH },
    { offset: 1, transform: at(moved(seat, gone - stopAt)) },
  ], { duration: PICK_UP, fill: "both" });
  dip(0.5 * PICK_UP);
  dust(stopAt + width * 0.15, road, 0.62 * PICK_UP, signal);
  hide(img.closest(".stage") ? img.parentElement! : img, signal);

  const later = (ms: number, work: () => void) => {
    const timer = setTimeout(work, ms);
    signal.addEventListener("abort", () => clearTimeout(timer));
  };
  // On a slow connection the car keeps driving along the bottom until the page is here.
  later(PICK_UP + 350, () => {
    const w = Math.min(width, 340), slow = vintage(w, innerHeight - 8, signal), lap = { duration: 1700, iterations: Infinity };
    slow.drive([[0, -w], [1, innerWidth]], lap);
    const small = model(load, w * CAR.load, signal), rest = slow.deck(-w, load);
    small.el.animate([{ transform: small.at(rest) }, { transform: small.at(moved(rest, innerWidth + w)) }], lap);
  });
  later(20 * SECOND, endTrip);
  return true;
}

/** Called by a product page as it appears. `photo` holds the picture the model turns into. */
export function deliver(photo: HTMLElement, href: string) {
  if (trip?.href !== href || trip.stage !== "leaving") return;
  const { load, since, stop } = trip;
  hide(photo, stop.signal);
  const timer = setTimeout(() => unload(photo, href, load), Math.max(0, PICK_UP - (performance.now() - since)));
  stop.signal.addEventListener("abort", () => clearTimeout(timer));
}

function unload(photo: HTMLElement, href: string, load: Load) {
  const mine = begin(href, load), { stop: { signal } } = mine;
  mine.stage = "arriving";
  hide(photo, signal);
  // The page scrolls to its top after this, so measure on the next frame.
  requestAnimationFrame(() => {
    const img = photo.querySelector("img");
    if (signal.aborted) return;
    if (!img) return endTrip();
    const to = pictureBox(img, load.ratio), stage = photo.parentElement!.getBoundingClientRect();
    const width = Math.min(stage.width * 0.95, 780), road = Math.min(stage.bottom - 10, innerHeight - 6);
    const { drive, dip, deck } = vintage(width, road, signal);
    const stopAt = to.x + to.width / 2 - width * CAR.deckX * 1.35, start = -width - 40, gone = Math.max(innerWidth, stopAt + width) + 60;
    const duration = DELIVERY;
    drive([[0, start, BRAKE], [0.4, stopAt], [0.5, stopAt, LAUNCH], [0.86, gone], [1, gone]], { duration });
    const { el: cargo, at } = model(load, to.width, signal), seat = deck(stopAt, load);
    const unloading = cargo.animate([
      { offset: 0, transform: at(moved(seat, start - stopAt)), easing: BRAKE },
      { offset: 0.4, transform: at(seat) },
      { offset: 0.46, transform: at(seat), easing: LIFT },
      { offset: 0.8, transform: at({ x: to.x - to.width * 0.02, y: to.y - to.height * 0.02, width: to.width * 1.04, height: to.height * 1.04 }), easing: "ease-in-out" },
      { offset: 1, transform: at(to) },
    ], { duration, fill: "both" });
    dip(0.44 * duration);
    dust(stopAt + width * 0.15, road, 0.52 * duration, signal);
    // Hand over once the page's own, sharper photo is ready.
    Promise.all([unloading.finished, Promise.race([img.decode(), new Promise((done) => setTimeout(done, 4 * SECOND))]).catch(() => {})])
      .then(() => { if (!signal.aborted) endTrip(); }, () => {});
  });
}
