import Link from "next/link";

export default function NotFound() {
  return (
    <main className="m-auto grid max-w-md justify-items-start gap-4 p-6">
      <h1>Nothing here</h1>
      <p>This page does not exist, or what it showed was removed.</p>
      <Link href="/" className="btn">Go to Today</Link>
    </main>
  );
}
