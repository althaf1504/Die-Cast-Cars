import type { Metadata } from "next";
import "./globals.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { default: "Store manager", template: "%s | Store manager" }, robots: { index: false, follow: false } };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return <html lang="en-IN"><body className="flex min-h-dvh flex-col">{children}</body></html>;
}
