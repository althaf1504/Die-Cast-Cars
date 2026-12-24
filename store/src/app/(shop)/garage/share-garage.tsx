"use client";
import { useEffect, useRef, useState } from "react";
import { garagePicture } from "@/lib/garage-picture";
import type { GarageCar } from "@/lib/types";

/** Makes a picture of the garage and shows it before anything is shared. */
export function ShareGarage({ cars, title, store, truck }: { cars: GarageCar[]; title: string; store: string; truck: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [picture, setPicture] = useState<{ file: File; url: string } | null>(null);
  const [state, setState] = useState<"" | "busy" | "failed">("");
  useEffect(() => () => { if (picture) URL.revokeObjectURL(picture.url); }, [picture]);

  async function make() {
    setState("busy");
    try {
      const file = new File([await garagePicture({ cars, title, store, site: location.host, truck })], "my-garage.jpg", { type: "image/jpeg" });
      setPicture({ file, url: URL.createObjectURL(file) });
      setState("");
      dialog.current!.showModal();
    } catch (e) {
      console.error("garage picture", e);
      setState("failed");
    }
  }
  const words = () => `${title} at ${store}: ${location.origin}`;
  const canShare = picture && navigator.canShare?.({ files: [picture.file] });

  return (
    <>
      <div className="flex flex-wrap items-center gap-4">
        <button className="btn" onClick={make} disabled={state === "busy"}>{state === "busy" ? "Parking the cars…" : "Share my garage"}</button>
        {state === "failed" && <p className="error">The picture could not be made. Check your connection and try again.</p>}
      </div>
      <dialog ref={dialog} aria-label="Your garage picture" className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-[20px] bg-white p-5 text-ink backdrop:bg-ink/70">
        {picture && (
          <div className="grid gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={picture.url} alt="Your cars, parked in your garage" className="mx-auto max-h-[62dvh] rounded-[10px]" />
            {!canShare && <p className="hint">This browser cannot attach the picture by itself. Save it, then add it to your WhatsApp chat.</p>}
            <div className="flex flex-wrap gap-3">
              {canShare
                ? <button className="btn" onClick={() => navigator.share({ files: [picture.file], text: words() }).catch(() => {})}>Send it</button>
                : <button className="btn btn-plain" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(words())}`, "_blank", "noreferrer")}>Open WhatsApp</button>}
              <a className={`btn ${canShare ? "btn-plain" : "order-first"}`} href={picture.url} download="my-garage.jpg">Save picture</a>
              <button className="link ml-auto" onClick={() => dialog.current!.close()}>Close</button>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
