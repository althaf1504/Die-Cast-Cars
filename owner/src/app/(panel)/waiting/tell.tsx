"use client";
import { startTransition, useActionState } from "react";
import type { FormState } from "@shared/action-form";
import { markTold, removeAlert } from "@/app/actions";

/** Opening the chat moves the person to the told list, where a slip can be put back. */
export function Tell({ id, link }: { id: number; link: string | null }) {
  const [state, run, pending] = useActionState((_: FormState, job: "told" | "back" | "remove") => (job === "remove" ? removeAlert(id) : markTold(id, job === "told")), {});
  const go = (job: "told" | "back" | "remove") => startTransition(() => run(job));
  return (
    <span className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
      {link ? <a className="btn" href={link} target="_blank" rel="noreferrer" onClick={() => go("told")}>Tell on WhatsApp</a>
        : <button type="button" className="link" disabled={pending} onClick={() => go("back")}>Put back</button>}
      <button type="button" className="link" disabled={pending} onClick={() => go("remove")}>Remove</button>
      {state.error && <span role="alert" className="error">{state.error}</span>}
    </span>
  );
}
