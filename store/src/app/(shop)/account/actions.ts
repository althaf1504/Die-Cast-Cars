"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@shared/action-form";
import { Address, Phone } from "@/lib/details";
import { sessionDb } from "@shared/supabase/session";
import { customerDb } from "@/lib/customer";

// The database only lets a login touch its own rows, whatever ids are sent here.

function finish(error: { code?: string; message: string } | null): FormState {
  if (error) {
    if (error.code === "P0001") return { error: error.message };
    console.error("account", error);
    return { error: "That did not save. Try again in a minute." };
  }
  revalidatePath("/account");
  return { done: true };
}

export async function signOut() {
  await (await sessionDb()).auth.signOut({ scope: "local" });
  redirect("/");
}

export async function saveProfile(_: FormState, form: FormData): Promise<FormState> {
  const { db, user } = await customerDb("/account");
  const values = z.object({ name: z.string().trim().min(2, "Enter your full name").max(120), phone: z.literal("").or(Phone) })
    .safeParse({ name: form.get("name"), phone: form.get("phone") });
  if (!values.success) return { error: values.error.issues[0].path[0] === "phone" ? "Enter a 10-digit Indian mobile number" : "Enter your full name" };
  return finish((await db.from("profiles").upsert({ user_id: user.id, ...values.data, whatsapp_ok: form.get("whatsapp_ok") === "on" })).error);
}

export async function saveAddress(id: number | null, _: FormState, form: FormData): Promise<FormState> {
  const { db } = await customerDb("/account");
  const values = Address.safeParse(Object.fromEntries(form));
  if (!values.success) return { error: values.error.issues[0].message };
  const row = { ...values.data, label: String(form.get("label") ?? "").trim().slice(0, 40) };
  return finish((id ? await db.from("addresses").update(row).eq("id", id) : await db.from("addresses").insert(row)).error);
}
export async function removeAddress(id: number): Promise<FormState> {
  const { db } = await customerDb("/account");
  return finish((await db.from("addresses").delete().eq("id", id)).error);
}
export async function makeDefault(id: number): Promise<FormState> {
  const { db } = await customerDb("/account");
  return finish((await db.rpc("set_default_address", { p_id: id })).error);
}

/** Adds an order placed as a guest to the account of whoever holds its private link. */
export async function claimOrder(token: string): Promise<FormState> {
  const { db } = await customerDb(`/order/${token}`);
  const state = finish((await db.rpc("claim_order", { p_token: token })).error);
  revalidatePath(`/order/${token}`);
  return state;
}

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
  const { db } = await customerDb("/account/password");
  const password = String(form.get("password") ?? "");
  if (password.length < 8) return { error: "Use at least 8 characters." };
  const { error } = await db.auth.updateUser({ password });
  if (error?.code === "same_password") return { error: "That is already your password. Choose a different one." };
  if (error?.code === "reauthentication_needed") return { error: "Sign out, use “Forgot your password?”, and open the link we email you." };
  if (error) return { error: "That password was not accepted. Try a longer one." };
  redirect("/account");
}
