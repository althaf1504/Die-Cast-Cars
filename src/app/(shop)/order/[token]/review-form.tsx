import { submitReview } from "@/app/actions";
import { ActionForm } from "@/components/action-form";

const LABELS = ["Poor", "Below average", "Fine", "Good", "Excellent"];

export function ReviewForm({ token, itemId, item, name }: { token: string; itemId: number; item: string; name: string }) {
  return (
    <details>
      <summary className="link w-fit">Review {item}</summary>
      <ActionForm action={submitReview.bind(null, token, itemId)} submit="Post review" done="Posted" className="mt-4 grid gap-4">
        <fieldset>
          <legend className="font-semibold">Rating</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            {LABELS.map((label, i) => (
              <label key={label} className="flex min-h-9 items-center gap-1.5">
                <input type="radio" name="rating" value={i + 1} required className="size-4 accent-enamel" />{i + 1} {label}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="field">Headline (optional)<input name="title" className="input" maxLength={120} /></label>
        <label className="field">What should other buyers know? (optional)<textarea name="body" className="input" maxLength={3000} /></label>
        <label className="field">Name to show<input name="name" className="input" required maxLength={60} defaultValue={name} /></label>
      </ActionForm>
    </details>
  );
}
