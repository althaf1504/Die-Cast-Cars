import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { customerDb } from "@/lib/supabase/session";
import { changePassword } from "../actions";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

export default async function PasswordPage() {
  await customerDb("/account/password");
  return (
    <div className="grid max-w-md gap-6">
      <h1 className="shout">Choose a new password</h1>
      <ActionForm action={changePassword} submit="Save password">
        <label className="field">New password<input name="password" type="password" className="input" required minLength={8} autoComplete="new-password" /><small>At least 8 characters.</small></label>
      </ActionForm>
    </div>
  );
}
