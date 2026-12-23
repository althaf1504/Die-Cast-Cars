"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CELEBRATE } from "@/components/confetti";
import { money } from "@shared/format";
import { pay } from "@/lib/payments/browser";

export function PayButton({ token, total }: { token: string; total: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  return (
    <div className="grid justify-items-start gap-3">
      <p>We are holding your items for 30 minutes from when you ordered.</p>
      <button className="btn" disabled={busy} onClick={async () => {
        setBusy(true);
        try { sessionStorage.setItem(CELEBRATE, token); } catch {}
        setError(await pay(token).catch(() => "The store could not be reached. Check your connection and try again."));
        setBusy(false);
        router.refresh();
      }}>{busy ? "Opening payment…" : `Pay ${money(total)}`}</button>
      {error && <p role="alert" className="error">{error}</p>}
    </div>
  );
}
