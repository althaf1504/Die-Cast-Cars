"use client";
import { useEffect, useState } from "react";
import { estimateDelivery } from "@/app/actions";
import { isPin, savePin, usePin } from "@/lib/pin";
import { arrival } from "@shared/format";

/** Type a PIN code, see the delivery dates. */
export function PinCheck({ productId }: { productId: number }) {
  const saved = usePin();
  const [typed, setTyped] = useState<string | null>(null);
  const [answer, setAnswer] = useState<{ pin: string; text: string } | null>(null);
  const pin = typed ?? saved;
  useEffect(() => {
    if (!isPin(pin)) return;
    let stale = false;
    estimateDelivery(pin, productId).then(
      (e) => stale || setAnswer({ pin, text: e ? `Arrives ${arrival(e.min_days, e.max_days)}` : "We could not work out a date. You will see it at checkout." }),
      () => stale || setAnswer({ pin, text: "The store could not be reached. Check your connection." }),
    );
    return () => { stale = true; };
  }, [pin, productId]);
  return (
    <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
      <label className="field w-36">
        Your PIN code
        <input className="input tabular-nums" inputMode="numeric" autoComplete="postal-code" maxLength={6} value={pin}
          onChange={(e) => { const v = e.target.value.replace(/\D/g, ""); setTyped(v); if (isPin(v)) savePin(v); }} />
      </label>
      <p role="status" className="min-h-6 pb-2.5">
        {!isPin(pin) ? <span className="hint">See when it can reach you</span>
          : answer?.pin === pin ? <><strong key={answer.text} className="pop inline-block">{answer.text}</strong><span className="hint block">Our estimate if you order today</span></>
          : <span className="hint">Checking…</span>}
      </p>
    </div>
  );
}
