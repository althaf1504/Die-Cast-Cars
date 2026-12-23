import Image from "next/image";

export function Photo({ src, alt, sizes, className = "", priority }: {
  src: string | null | undefined; alt: string; sizes: string; className?: string; priority?: boolean;
}) {
  if (!src) return <div className={`grid place-items-center text-tarmac-soft ${className}`}>Photo coming soon</div>;
  return (
    <Image src={src} alt={alt} fill sizes={sizes} preload={priority} unoptimized={src.endsWith(".svg")} className={className} />
  );
}
