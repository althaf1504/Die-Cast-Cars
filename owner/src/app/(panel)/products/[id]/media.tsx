"use client";
import { useState } from "react";
import { ActionForm } from "@shared/action-form";
import { Photo } from "@shared/photo";
import { mediaUrl } from "@/components/thumb";
import type { Tables } from "@shared/database.types";
import { browserDb } from "@shared/supabase/browser";
import { addMedia, describePhoto, makeMainPhoto, removePhoto } from "@/app/actions";

/** Phone photos are far larger than the store needs, so shrink them before upload. */
async function shrink(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const cut = trim(canvas);
  // Safari cannot write WebP and returns PNG instead, so use whatever type came back.
  const image = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("empty"))), "image/webp", 0.85));
  return { image, cut, ...study(canvas) };
}

/** Crops the empty space around a model that was cut out of its background. Returns false for any other photo. */
function trim(photo: HTMLCanvasElement) {
  const { width, height } = photo, ctx = photo.getContext("2d")!, { data } = ctx.getImageData(0, 0, width, height);
  let left = width, right = 0, top = height, bottom = 0, clear = 0;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 20) { clear++; continue; }
    const x = ((i - 3) / 4) % width, y = Math.floor(i / 4 / width);
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); bottom = y;
  }
  if (clear < width * height * 0.05 || right <= left || bottom <= top) return false;
  const edge = Math.round((right - left) * 0.03), w = right - left + 1, h = bottom - top + 1;
  const model = ctx.getImageData(left, top, w, h);
  photo.width = w + edge * 2;
  photo.height = h + edge * 2;
  ctx.putImageData(model, edge, edge);
  return true;
}

/** Is the background plain white, and what colour is the car? The store lights its stand to match. */
function study(photo: HTMLCanvasElement) {
  const size = 72, small = document.createElement("canvas");
  small.width = small.height = size;
  const ctx = small.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(photo, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);
  let edge = 0, white = 0;
  const hues = Array.from({ length: 24 }, () => ({ weight: 0, r: 0, g: 0, b: 0 }));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4, [r, g, b, a] = data.subarray(i, i + 4);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), range = max - min;
    if (x < 2 || y < 2 || x >= size - 2 || y >= size - 2) { edge++; if (a < 20 || min > 238) white++; }
    if (a < 200 || range < 60) continue;
    const hue = (max === r ? ((g - b) / range + 6) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4) * 4;
    const bin = hues[Math.floor(hue) % 24], weight = (range / max) * (max / 255);
    bin.weight += weight; bin.r += r * weight; bin.g += g * weight; bin.b += b * weight;
  }
  const top = hues.reduce((a, b) => (b.weight > a.weight ? b : a));
  const accent = top.weight > 8 ? `#${[top.r, top.g, top.b].map((c) => Math.round(c / top.weight).toString(16).padStart(2, "0")).join("")}` : undefined;
  return { plain: white / edge > 0.9, accent };
}

const VIDEO_TYPES: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" };

export function MediaManager({ productId, media }: { productId: number; media: Tables<"product_images">[] }) {
  const [progress, setProgress] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const firstPhoto = media.find((m) => m.kind === "image")?.id;

  async function send(file: File) {
    const bucket = (name: string) => browserDb().storage.from(name);
    if (file.type.startsWith("video/")) {
      const type = VIDEO_TYPES[file.type];
      if (!type) throw new Error("use an MP4, WebM or MOV video");
      if (file.size > 50 * 1024 * 1024) throw new Error("videos can be up to 50 MB, so trim or compress it");
      const path = `${productId}/${crypto.randomUUID()}.${type}`;
      const { error } = await bucket("product-videos").upload(path, file, { contentType: file.type, cacheControl: "31536000" });
      if (error) throw error;
      return addMedia(productId, { path, kind: "video" });
    }
    const { image, cut, plain, accent } = await shrink(file);
    // The store knows a model without a background by "-cut" in the name of its photo.
    const path = `${productId}/${crypto.randomUUID()}${cut ? "-cut" : ""}.${image.type.split("/")[1]}`;
    const { error } = await bucket("product-images").upload(path, image, { contentType: image.type, cacheControl: "31536000" });
    if (error) throw error;
    return addMedia(productId, { path, kind: "image", plain, accent });
  }

  async function upload(files: FileList) {
    const failed: string[] = [];
    let n = 0;
    for (const file of files) {
      setProgress(`Uploading ${++n} of ${files.length}…`);
      try {
        const saved = await send(file);
        if (saved.error) throw new Error(saved.error);
      } catch (e) {
        console.error(e);
        const reason = e instanceof Error && /^(use|videos)/.test(e.message) ? e.message : "use a JPG, PNG or WebP photo, or an MP4 video";
        failed.push(`${file.name} did not upload: ${reason}.`);
      }
    }
    setProgress("");
    setErrors(failed);
  }

  return (
    <section className="grid gap-4">
      <h2>Photos and videos</h2>
      {media.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {media.map((m) => (
            <li key={m.id} className="panel grid content-start gap-3">
              <div className="relative aspect-[4/3]">
                {m.kind === "video" ? <video src={mediaUrl(m.url)} controls preload="metadata" className="absolute inset-0 h-full w-full bg-ink object-contain" />
                  : <Photo src={mediaUrl(m.url)} alt={m.alt} sizes="20rem" className="object-contain" />}
              </div>
              {m.kind === "image" && !m.plain && <p>This photo has a background, so the tow truck takes the whole picture. Use a PNG without a background to show only the car.</p>}
              <ActionForm action={describePhoto.bind(null, m.id)} submit="Save description" plain className="grid gap-2"><label className="field">What it shows<input name="alt" className="input" defaultValue={m.alt} /></label></ActionForm>
              <div className="flex flex-wrap gap-3">
                {m.id === firstPhoto ? <strong className="self-center">Main photo</strong>
                  : m.kind === "image" && <ActionForm action={makeMainPhoto.bind(null, productId, m.id)} submit="Make main photo" plain className="contents" />}
                <ActionForm action={removePhoto.bind(null, m.id)} submit={m.kind === "video" ? "Remove video" : "Remove photo"} danger confirm={`Remove this ${m.kind === "video" ? "video" : "photo"} from the product?`} className="contents" />
              </div>
            </li>
          ))}
        </ul>
      )}
      <label className="field w-fit">
        {media.length ? "Add more photos or videos" : "Add photos or videos"}
        <input type="file" accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm,video/quicktime" multiple disabled={!!progress} className="input" onChange={async (e) => { const input = e.currentTarget; if (input.files?.length) await upload(input.files); input.value = ""; }} />
        <small>Choose as many as you like. Use PNG photos with a transparent background, so that the tow truck takes only the car. MP4 videos (up to 50 MB) play everywhere.</small>
      </label>
      <p role="status">{progress}</p>
      {errors.map((e) => <p key={e} role="alert" className="error">{e}</p>)}
    </section>
  );
}
