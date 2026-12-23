"use client";
import { startTransition, useActionState, useState } from "react";
import type { FormState } from "@shared/action-form";
import { LOW_STOCK } from "@shared/format";
import { setStock } from "@/app/actions";

/** Change how many you have without opening the product. */
export function StockCell({ id, name, stock, anyway }: { id: number; name: string; stock: number; anyway: boolean }) {
  const [value, setValue] = useState(String(stock));
  const [state, run, pending] = useActionState((_: FormState, to: number) => setStock(id, stock, to), {});
  const changed = value !== String(stock);
  const save = () => { if (changed && /^\d{1,6}$/.test(value)) startTransition(() => run(Number(value))); };
  const note = stock < 1 ? (anyway ? "Selling anyway" : "Sold out") : stock < LOW_STOCK ? "Low" : "";
  return (
    <div className="grid justify-items-end gap-1">
      <div className="flex items-center gap-2">
        {changed && <button type="button" onClick={save} disabled={pending} className="link font-bold">{pending ? "Saving…" : "Save"}</button>}
        <input aria-label={`Units of ${name}`} inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); save(); } }} className={`input w-20! text-right tabular-nums ${stock < LOW_STOCK && !anyway ? "border-stop!" : ""}`} />
      </div>
      {note && <span className={note === "Selling anyway" ? "hint" : "text-sm font-bold text-stop"}>{note}</span>}
      {state.error && <span role="alert" className="error max-w-48 text-sm">{state.error}</span>}
    </div>
  );
}
