"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { browserDb } from "@shared/supabase/browser";

type Mode = "in" | "up" | "forgot";
const WORDS: Record<Mode, { title: string; button: string }> = {
  in: { title: "Sign in", button: "Sign in" },
  up: { title: "Create your account", button: "Create account" },
  forgot: { title: "Reset your password", button: "Email me a link" },
};

/** Runs in the browser, so the login service's limits apply to each visitor and not to the whole store. */
export function LoginForm({ next, expired }: { next: string; expired: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("in");
  const [error, setError] = useState(expired ? "That link has expired. Ask for a new one." : "");
  const [sent, setSent] = useState("");
  const [busy, setBusy] = useState(false);
  const change = (to: Mode) => { setMode(to); setError(""); setSent(""); };

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email")).trim(), password = String(form.get("password") ?? "");
    const auth = browserDb().auth;
    const callback = (to: string) => `${location.origin}/auth/callback?next=${encodeURIComponent(to)}`;
    setBusy(true);
    setError("");
    try {
      if (mode === "forgot") {
        const { error } = await auth.resetPasswordForEmail(email, { redirectTo: callback("/account/password") });
        if (error) throw error;
        return setSent("If that email has an account, a link to set a new password is on its way.");
      }
      const { data, error } = mode === "in"
        ? await auth.signInWithPassword({ email, password })
        : await auth.signUp({ email, password, options: { data: { name: String(form.get("name")).trim() }, emailRedirectTo: callback(next) } });
      if (error) throw error;
      if (!data.session) return setSent("Check your email for a link to finish. If you already have an account, sign in instead.");
      router.replace(next);
      router.refresh();
    } catch (e) {
      const code = (e as { code?: string }).code;
      setError(
        code === "invalid_credentials" ? "That email and password do not match."
        : code === "email_not_confirmed" ? "Open the link we emailed you first, then sign in."
        : code === "user_already_exists" ? "That email already has an account. Sign in instead."
        : code === "weak_password" ? "Choose a longer password that is harder to guess."
        : code?.startsWith("over_") ? "Too many tries. Wait a few minutes, then try again."
        : "That did not work. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-5">
      <h1 className="shout text-3xl! sm:text-4xl!">{WORDS[mode].title}</h1>
      {mode === "up" && <label className="field">Full name<input name="name" className="input" required maxLength={120} autoComplete="name" /></label>}
      <label className="field">Email<input name="email" type="email" className="input" required autoComplete="email" /></label>
      {mode !== "forgot" && (
        <label className="field">
          Password
          <input key={mode} name="password" type="password" className="input" required minLength={mode === "up" ? 8 : undefined} autoComplete={mode === "up" ? "new-password" : "current-password"} />
          {mode === "up" && <small>At least 8 characters.</small>}
        </label>
      )}
      <button className="btn" disabled={busy}>{busy ? "One moment…" : WORDS[mode].button}</button>
      <div role="status">{sent && <p className="font-bold text-go">{sent}</p>}</div>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {mode !== "in" && <button type="button" className="link" onClick={() => change("in")}>Sign in instead</button>}
        {mode !== "up" && <button type="button" className="link" onClick={() => change("up")}>Create an account</button>}
        {mode === "in" && <button type="button" className="link" onClick={() => change("forgot")}>Forgot your password?</button>}
      </div>
    </form>
  );
}
