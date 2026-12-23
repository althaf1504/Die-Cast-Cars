import { Photo } from "@shared/photo";
import { storeUrl } from "@/lib/store-url";

/** Sample products keep their pictures on the store itself, so those addresses need its name in front. */
export const mediaUrl = (url: string) => (url.startsWith("/") ? storeUrl(url) : url);

export function Thumb({ url }: { url: string | undefined }) {
  return (
    <span className="relative block h-12 w-16 shrink-0 max-sm:hidden">
      <Photo src={url && mediaUrl(url)} alt="" sizes="64px" className="absolute inset-0 h-full w-full object-contain text-[0.6rem]" />
    </span>
  );
}
