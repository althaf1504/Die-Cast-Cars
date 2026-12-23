import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto grid w-full max-w-7xl justify-items-start gap-4 px-4 py-16">
      <h1 className="shout">Wrong turn</h1>
      <p>The page you asked for does not exist or is no longer for sale.</p>
      <Link href="/shop" className="btn">See every model</Link>
    </main>
  );
}
