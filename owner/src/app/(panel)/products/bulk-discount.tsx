"use client";
import { startTransition, useActionState } from "react";
import type { FormState } from "@shared/action-form";
import { applyDiscount } from "@/app/actions";

export const BULK_FORM = "bulk";

/** Applies to the products ticked in the table below, whose boxes belong to this form. */
export function BulkDiscount() {
  const [state, run, pending] = useActionState(applyDiscount, {} as FormState);
  return (
    <form id={BULK_FORM} onSubmit={(e) => { e.preventDefault(); const form = new FormData(e.currentTarget); startTransition(() => run(form)); }}
      className="panel flex flex-wrap items-end gap-4">
      <label className="field w-44">Discount for ticked (%)<input name="discount_percent" type="number" min={0} max={100} step={1} required className="input" placeholder="0 to 100" /></label>
      <button className="btn" disabled={pending}>{pending ? "Working…" : "Apply discount"}</button>
      <p className="hint basis-60 grow">Tick products below, then apply. The usual price is struck through in the store. 0 removes the discount.</p>
      <p role="status" className="font-bold text-go">{!pending && state.done && "Discount applied"}</p>
      {state.error && !pending && <p role="alert" className="error">{state.error}</p>}
    </form>
  );
}
