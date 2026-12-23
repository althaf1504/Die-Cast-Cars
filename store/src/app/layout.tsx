import type { Metadata } from "next";
import { getSettings } from "@/lib/catalog";
import "./globals.css";

// Prices, stock and offers must be right on every visit, so nothing is cached at build time.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { store_name } = await getSettings();
  return {
    title: { default: store_name, template: `%s | ${store_name}` },
    description: "Die-cast model cars and collectables, delivered across India.",
  };
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" data-scroll-behavior="smooth">
      <body className="flex min-h-dvh flex-col antialiased">{children}</body>
    </html>
  );
}
