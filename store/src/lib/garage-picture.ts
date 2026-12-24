import { accentOf, inkOn } from "@shared/format";
import type { GarageCar } from "./types";

const W = 1080, H = 1350, EDGE = 60, INK = "#14123a", SUN = "#ffd400", FLAME = "#ff5a1f";
const MOST = 12;

/** Through the store's own image service, because a canvas may only use pictures from this site. */
const small = (url: string) => (url.startsWith("/") && url.endsWith(".svg") ? url : `/_next/image?url=${encodeURIComponent(url)}&w=640&q=75`);
const load = (src: string) =>
  new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null); // one missing photo must not cost them the picture
    img.src = src;
  });

/** Draws a collector's cars, parked, as one upright picture for WhatsApp. */
export async function garagePicture({ cars, title, store, site, truck }: { cars: GarageCar[]; title: string; store: string; site: string; truck: string }) {
  const mine = cars.filter((c) => c.quantity), shown = mine.slice(0, mine.length > MOST ? MOST - 1 : MOST), more = mine.length - shown.length;
  const [photos, tow] = await Promise.all([Promise.all(shown.map((c) => (c.photo ? load(small(c.photo.url)) : null))), load(`/tow/${truck}.webp`), document.fonts.ready]);
  const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d")!;
  canvas.width = W;
  canvas.height = H;
  const family = getComputedStyle(document.body).fontFamily;
  /** Writes one line, as large as fits. */
  const write = (text: string, x: number, y: number, size: number, room: number, style = "900 italic") => {
    do ctx.font = `${style.includes("italic") ? "italic " : ""}${style.split(" ")[0]} ${size}px ${family}`; while (ctx.measureText(text).width > room && --size > 14);
    if (ctx.measureText(text).width > room) while (text.length > 4 && ctx.measureText(`${text}…`).width > room) text = text.slice(0, -1);
    ctx.fillText(text, x, y);
  };
  ctx.fillStyle = "#dfe6ff";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, W, 230);
  ctx.fillStyle = "#fff";
  write(title, EDGE, 118, 92, W - EDGE * 2);
  const models = mine.reduce((sum, c) => sum + c.quantity, 0), sets = new Map<string, GarageCar[]>();
  for (const c of cars) if (c.series) sets.set(c.series.toLowerCase(), [...(sets.get(c.series.toLowerCase()) ?? []), c]);
  const full = [...sets.values()].filter((set) => set.length > 1 && set.every((c) => c.quantity)).map((set) => set[0].series);
  ctx.fillStyle = SUN;
  write(`${models} ${models === 1 ? "car" : "cars"} parked${full.length ? `. Full set: ${full.join(", ")}` : ""}`, EDGE, 184, 40, W - EDGE * 2, "700");

  // The road, the truck and where to find the store.
  const road = H - 150;
  ctx.fillStyle = FLAME;
  ctx.fillRect(0, road, W, 150);
  ctx.fillStyle = "#b93400";
  ctx.fillRect(0, road, W, 8);
  const towWide = 330, towHigh = tow ? (towWide * tow.naturalHeight) / tow.naturalWidth : 0;
  if (tow) ctx.drawImage(tow, W - towWide - EDGE, road - towHigh + 6, towWide, towHigh);
  ctx.fillStyle = INK;
  write(store, EDGE, road + 72, 50, W - EDGE * 2);
  write(site, EDGE, road + 118, 32, W - EDGE * 2, "700");

  // The bays, as large as the number of cars allows.
  const count = shown.length + (more ? 1 : 0), top = 270, room = road - 175 - top, gap = 24;
  let columns = 1, size = 0;
  for (let c = 1; c <= 4; c++) {
    const rows = Math.ceil(count / c), wide = Math.min((W - EDGE * 2 - gap * (c - 1)) / c, ((room - gap * (rows - 1)) / rows - 44) / 0.75);
    if (wide > size) [columns, size] = [c, wide];
  }
  const high = size * 0.75, rows = Math.ceil(count / columns);
  const startY = top + (room - (rows * (high + 44) + gap * (rows - 1))) / 2;
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / columns), inRow = Math.min(columns, count - row * columns);
    const x = (W - (inRow * size + (inRow - 1) * gap)) / 2 + (i % columns) * (size + gap), y = startY + row * (high + 44 + gap);
    const car = shown[i], img = photos[i], accent = car ? accentOf(car.accent) : INK;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, size, high, 22);
    ctx.clip();
    ctx.fillStyle = accent;
    ctx.fillRect(x, y, size, high);
    const light = ctx.createRadialGradient(x + size / 2, y + high * 0.5, 0, x + size / 2, y + high * 0.5, size * 0.62);
    light.addColorStop(0, "rgba(255,255,255,0.95)");
    light.addColorStop(0.55, "rgba(255,255,255,0.6)");
    light.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = light;
    if (car) ctx.fillRect(x, y, size, high);
    if (img && car) {
      const cover = !car.photo!.plain, ratio = img.naturalWidth / img.naturalHeight, inside = cover ? 1 : 0.9;
      const wide = cover === ratio > size / high ? high * ratio * inside : size * inside;
      if (!cover) ctx.globalCompositeOperation = "multiply";
      ctx.drawImage(img, x + (size - wide) / 2, y + (high - wide / ratio) / 2, wide, wide / ratio);
      ctx.globalCompositeOperation = "source-over";
    }
    if (car && car.quantity > 1) {
      ctx.fillStyle = SUN;
      ctx.fillRect(x + size - 78, y, 78, 46);
      ctx.fillStyle = INK;
      ctx.textAlign = "center";
      write(`×${car.quantity}`, x + size - 39, y + 34, 30, 70);
    }
    if (!car) {
      ctx.fillStyle = inkOn(INK);
      ctx.textAlign = "center";
      write(`+${more} more`, x + size / 2, y + high / 2 + 16, 52, size - 30);
    }
    ctx.restore();
    if (car) {
      ctx.fillStyle = INK;
      write(car.name, x + 4, y + high + 32, 26, size - 8, "700");
    }
  }
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("no picture"))), "image/jpeg", 0.9));
}
