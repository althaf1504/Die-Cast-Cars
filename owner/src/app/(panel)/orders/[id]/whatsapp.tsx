"use client";
import { useState } from "react";
import { whatsappLink } from "@/lib/whatsapp";

export function WhatsApp({ phone, message, agreed }: { phone: string; message: string; agreed: boolean }) {
  const [text, setText] = useState(message);
  return (
    <section className="panel grid gap-4">
      <h2>Tell the customer on WhatsApp</h2>
      {!agreed && <p>This customer did not ask for WhatsApp updates. Message them only if they need to know something about this order.</p>}
      <label className="field">Message<textarea className="input min-h-36!" value={text} onChange={(e) => setText(e.target.value)} /><small>It is written for the order’s current step. Change anything you like.</small></label>
      <div className="flex flex-wrap items-center gap-3">
        <a className="btn" href={whatsappLink(phone, text)} target="_blank" rel="noreferrer">Open in WhatsApp</a>
        <span className="hint">You press send there, from your own WhatsApp Business.</span>
      </div>
    </section>
  );
}
