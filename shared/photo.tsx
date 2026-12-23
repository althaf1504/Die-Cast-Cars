import Image from "next/image";

export type Media = { url: string; alt: string; position: number; kind: string; plain: boolean };

/** Photos only, main one first. */
export const photosOf = <T extends Media>(media: T[]) =>
  media.filter((m) => m.kind === "image").sort((a, b) => a.position - b.position);

export function Photo({ src, alt, sizes, className = "", priority }: {
  src: string | null | undefined; alt: string; sizes: string; className?: string; priority?: boolean;
}) {
  if (!src) return <div className={`grid place-items-center text-ink-soft ${className}`}>Photo coming soon</div>;
  return <Image src={src} alt={alt} fill sizes={sizes} preload={priority} unoptimized={src.endsWith(".svg")} className={className} />;
}
