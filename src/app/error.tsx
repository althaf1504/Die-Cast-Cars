"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto grid w-full max-w-7xl justify-items-start gap-4 px-4 py-16">
      <h1>This page did not load</h1>
      <p>Something went wrong on our side. Your cart is safe.</p>
      <button className="btn" onClick={reset}>Try again</button>
    </main>
  );
}
