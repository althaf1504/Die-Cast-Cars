"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="m-auto grid max-w-md justify-items-start gap-4 p-6">
      <h1>This page did not load</h1>
      <p>Nothing you saved before is lost. Try again, and check your connection if it keeps happening.</p>
      <button className="btn" onClick={reset}>Try again</button>
    </main>
  );
}
