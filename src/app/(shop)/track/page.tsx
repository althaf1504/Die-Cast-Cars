import type { Metadata } from "next";
import { trackOrder } from "@/app/actions";
import { ActionForm } from "@/components/action-form";

export const metadata: Metadata = { title: "Track order" };

export default function TrackPage() {
  return (
    <div className="grid max-w-md gap-6">
      <h1 className="shout">Track your order</h1>
      <ActionForm action={trackOrder} submit="Find order">
        <label className="field">Order number<input name="number" className="input uppercase" required placeholder="DC-" autoComplete="off" /></label>
        <label className="field">Email you ordered with<input name="email" type="email" className="input" required autoComplete="email" /></label>
      </ActionForm>
    </div>
  );
}
