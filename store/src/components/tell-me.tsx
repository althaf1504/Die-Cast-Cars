import { askForAlert } from "@/app/actions";
import { ActionForm } from "@shared/action-form";

/** Leaves a WhatsApp number for one message about one car. */
export function TellMe({ productId, launch }: { productId: number; launch?: boolean }) {
  return (
    <ActionForm action={askForAlert.bind(null, productId)} submit={launch ? "Tell me when it drops" : "Tell me when it’s back"} resets
      done="Done. We’ll message you on WhatsApp." className="panel grid max-w-md gap-4">
      <label className="field">
        Your WhatsApp number
        <input name="phone" type="tel" inputMode="tel" autoComplete="tel" required className="input" />
        <small>Only for this one message. We delete it within 30 days of telling you.</small>
      </label>
    </ActionForm>
  );
}
