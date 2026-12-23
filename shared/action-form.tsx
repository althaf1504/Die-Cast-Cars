"use client";
import { startTransition, useActionState, useEffect, useRef } from "react";

export type FormState = { error?: string; done?: boolean };

/** Runs a server action, keeps what was typed when it is refused, and says how it went. */
export function ActionForm({ action, submit, done = "Saved", confirm, danger, plain, resets, className = "grid gap-4", children }: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  submit: string; done?: string; confirm?: string; danger?: boolean; plain?: boolean; resets?: boolean;
  className?: string; children?: React.ReactNode;
}) {
  const [state, run, pending] = useActionState(action, {});
  const form = useRef<HTMLFormElement>(null);
  const sure = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (state.done && resets) form.current?.reset();
  }, [state, resets]);
  const send = () => startTransition(() => run(new FormData(form.current!)));
  return (
    <form ref={form} className={className} onSubmit={(e) => { e.preventDefault(); if (confirm) sure.current?.showModal(); else send(); }}>
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button className={`btn ${danger ? "btn-danger" : plain ? "btn-plain" : ""}`} disabled={pending}>{pending ? "Working…" : submit}</button>
        <span role="status">{!pending && state.done && done}</span>
      </div>
      {state.error && !pending && <p role="alert" className="error">{state.error}</p>}
      {confirm && (
        <dialog ref={sure} className="panel m-auto max-w-md backdrop:bg-ink/70">
          <p className="mb-5">{confirm}</p>
          <div className="flex gap-3">
            <button type="button" className={`btn ${danger ? "btn-danger" : ""}`} onClick={() => { sure.current?.close(); send(); }}>{submit}</button>
            <button type="button" className="btn btn-plain" onClick={() => sure.current?.close()}>Go back</button>
          </div>
        </dialog>
      )}
    </form>
  );
}
