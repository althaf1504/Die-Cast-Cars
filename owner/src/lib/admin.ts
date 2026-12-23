import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { sessionDb } from "@shared/supabase/session";

/** Every page and action starts here. The database checks again on every read and write. */
export const adminDb = cache(async () => {
  const db = await sessionDb();
  const { data } = await db.auth.getUser();
  if (!data.user) redirect("/login");
  const { data: isAdmin } = await db.rpc("is_admin");
  if (!isAdmin) redirect("/login?denied=1");
  return db;
});
