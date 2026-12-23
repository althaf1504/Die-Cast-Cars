"use client";
import { getImageProps } from "next/image";
import { useEffect, useState } from "react";
import type { Media } from "@shared/photo";
import { lengthText, type Size } from "@/lib/size";

const COIN = 27, HAND = { width: 118, height: 185 }; // millimetres: a ₹10 coin, and an adult's hand
type Cut = { src: string; width: number; height: number; x: number; y: number; w: number; h: number };

/** Finds the model in a photo on white, so its real length can be matched to the drawing. */
async function findModel(url: string): Promise<Cut | null> {
  const { props } = getImageProps({ src: url, alt: "", width: 640, height: 640 });
  const img = new Image();
  img.src = props.src;
  try {
    await img.decode();
    const { naturalWidth: width, naturalHeight: height } = img;
    const canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, width, height);
    let left = width, right = 0, top = height, bottom = 0;
    for (let y = 0; y < height; y += 2) for (let x = 0; x < width; x += 2) {
      const i = (y * width + x) * 4;
      const light = Math.min(data[i], data[i + 1], data[i + 2]), strong = Math.max(data[i], data[i + 1], data[i + 2]) - light;
      // Skips the white around the model and the soft grey shadow under it.
      if (data[i + 3] < 128 || light > 215 || (strong < 40 && light > 100)) continue;
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    return right - left > 20 && bottom - top > 5 ? { src: props.src, width, height, x: left, y: top, w: right - left, h: bottom - top } : null;
  } catch {
    return null;
  }
}

/** The model beside a coin and a hand, all drawn to one scale. */
export function ActualSize({ size, photos }: { size: Size; photos: Media[] }) {
  const [cut, setCut] = useState<Cut | null>(null);
  const plain = photos.filter((p) => p.plain).slice(0, 5).map((p) => p.url).join("\n");
  useEffect(() => {
    if (!plain) return;
    let stale = false;
    // The widest view is the one taken most from the side, which shows the length best.
    Promise.all(plain.split("\n").map(findModel)).then((all) => {
      if (!stale) setCut(all.reduce((best, c) => (c && (!best || c.w / c.h > best.w / best.h) ? c : best), null));
    });
    return () => { stale = true; };
  }, [plain]);

  const { mm } = size, gap = Math.max(14, mm * 0.06), tall = cut ? (mm * cut.h) / cut.w : mm * 0.3;
  const width = gap + COIN + gap + mm + gap + HAND.width + gap, letters = width / 23;
  const floor = Math.max(HAND.height, tall) + gap, height = floor + letters * 2.6;
  const modelAt = gap + COIN + gap, handAt = modelAt + mm + gap;
  const words = lengthText(size);
  return (
    <figure className="grid gap-3 rounded-[20px] bg-[color-mix(in_oklab,var(--accent)_14%,white)] p-4 sm:p-6">
      <figcaption>
        <h2>How big is it?</h2>
        <p>{words} long, next to a ₹10 coin and an adult’s hand.{!size.measured && <span className="hint"> Worked out from its scale, so the real model may differ a little.</span>}</p>
      </figcaption>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Drawing to scale: the model is ${words.toLowerCase()} long, a ₹10 coin is 2.7 cm wide and an adult hand is 18.5 cm tall`} className="max-h-[26rem] w-full">
        <path d={`M0 ${floor}H${width}`} stroke="var(--color-ink)" strokeWidth={width / 400} />
        <g transform={`translate(${gap + COIN / 2} ${floor - COIN / 2})`}>
          <circle r={COIN / 2} fill="#d9a92f" /><circle r={COIN / 3} fill="#d7dae3" />
          <text textAnchor="middle" y={COIN * 0.13} fontSize={COIN * 0.36} fontWeight="800" fill="var(--color-ink)">₹10</text>
        </g>
        {cut ? (
          <svg x={modelAt} y={floor - tall} width={mm} height={tall} viewBox={`${cut.x} ${cut.y} ${cut.w} ${cut.h}`} style={{ mixBlendMode: "multiply" }}>
            <image href={cut.src} width={cut.width} height={cut.height} />
          </svg>
        ) : <rect x={modelAt} y={floor - tall} width={mm} height={tall} rx={tall * 0.25} fill="var(--accent)" />}
        <g transform={`translate(${handAt + 24} ${floor - HAND.height})`} fill="none" stroke="#aab4ea" strokeLinecap="round" strokeLinejoin="round" strokeWidth="17">
          <path d="M26 118 15 45M45 114 41 10M65 114 69 19" strokeWidth="18.5" /><path d="M82 122 95 57" strokeWidth="16" /><path d="M34 158C16 150 4 132-11 105" strokeWidth="21" />
          <path d="M29 116C45 106 66 106 81 119 83 140 77 156 72 176H37C35 164 29 150 27 136Z" fill="#aab4ea" />
        </g>
        <g stroke="var(--color-ink)" strokeWidth={width / 300}>
          <path d={`M${modelAt} ${floor + letters * 0.5}v${letters * 0.6}M${modelAt + mm} ${floor + letters * 0.5}v${letters * 0.6}M${modelAt} ${floor + letters * 0.8}H${modelAt + mm}`} />
        </g>
        <text x={modelAt + mm / 2} y={floor + letters * 2.1} textAnchor="middle" fontSize={letters} fontWeight="800" fill="var(--color-ink)">{words}</text>
      </svg>
    </figure>
  );
}
