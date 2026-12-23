"use client";
import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { Photo } from "@/components/photo";
import type { Tables } from "@/lib/database.types";
import { browserDb } from "@/lib/supabase/browser";
import { addPhoto, describePhoto, makeMainPhoto, removePhoto } from "../../../actions";

/** Phone photos are far larger than the store needs, so shrink them before upload. */
async function shrink(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  // Safari cannot write WebP and returns PNG instead, so use whatever type came back.
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("empty"))), "image/webp", 0.85));
}

export function Photos({ productId, photos }: { productId: number; photos: Tables<"product_images">[] }) {
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");

  async function upload(files: FileList) {
    setError("");
    const failed: string[] = [];
    let n = 0;
    for (const file of files) {
      setProgress(`Uploading ${++n} of ${files.length}…`);
      try {
        const image = await shrink(file);
        const path = `${productId}/${crypto.randomUUID()}.${image.type.split("/")[1]}`;
        const { error } = await browserDb().storage.from("product-images").upload(path, image, { contentType: image.type, cacheControl: "31536000" });
        if (error) throw error;
        const saved = await addPhoto(productId, path);
        if (saved.error) throw new Error(saved.error);
      } catch (e) {
        console.error(e);
        failed.push(file.name);
      }
    }
    setProgress("");
    if (failed.length) setError(`These did not upload: ${failed.join(", ")}. Use JPG, PNG or WebP photos.`);
  }

  return (
    <section className="grid gap-4">
      <h2>Photos</h2>
      {photos.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {photos.map((photo, i) => (
            <li key={photo.id} className="panel grid content-start gap-3">
              <div className="relative aspect-[4/3]"><Photo src={photo.url} alt={photo.alt} sizes="20rem" className="absolute inset-0 h-full w-full object-contain" /></div>
              <ActionForm action={describePhoto.bind(null, photo.id)} submit="Save description" plain className="grid gap-2"><label className="field">What the photo shows<input name="alt" className="input" defaultValue={photo.alt} /></label></ActionForm>
              <div className="flex flex-wrap gap-3">
                {i === 0 ? <strong className="self-center">Main photo</strong> : <ActionForm action={makeMainPhoto.bind(null, productId, photo.id)} submit="Make main photo" plain className="contents" />}
                <ActionForm action={removePhoto.bind(null, photo.id)} submit="Remove photo" danger confirm="Remove this photo from the product?" className="contents" />
              </div>
            </li>
          ))}
        </ul>
      )}
      <label className="field w-fit">
        {photos.length ? "Add more photos" : "Add photos"}
        <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple disabled={!!progress} className="input" onChange={async (e) => { const input = e.currentTarget; if (input.files?.length) await upload(input.files); input.value = ""; }} />
        <small>Photos on a plain white background look best in the store.</small>
      </label>
      <p role="status">{progress}</p>
      {error && <p role="alert" className="error">{error}</p>}
    </section>
  );
}
