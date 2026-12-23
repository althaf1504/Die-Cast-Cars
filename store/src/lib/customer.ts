import "server-only";
import { redirect } from "next/navigation";
import { sessionDb } from "@shared/supabase/session";

/** Every account page and action starts here. */
export async function customerDb(next: string) {
  const db = await sessionDb();
  const { data } = await db.auth.getUser();
  if (!data.user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return { db, user: data.user };
}
