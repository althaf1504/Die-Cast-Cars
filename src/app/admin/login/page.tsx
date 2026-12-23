import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { signIn } from "../actions";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function LoginPage({ searchParams }: PageProps<"/admin/login">) {
  const { denied } = await searchParams;
  return (
    <main className="m-auto grid w-full max-w-sm gap-6 px-4 py-16">
      <h1>Manage the store</h1>
      {denied && <p className="error">This login is not allowed to manage the store.</p>}
      <ActionForm action={signIn} submit="Sign in">
        <label className="field">Email<input name="email" type="email" required autoComplete="username" className="input" /></label>
        <label className="field">Password<input name="password" type="password" required autoComplete="current-password" className="input" /></label>
      </ActionForm>
    </main>
  );
}
