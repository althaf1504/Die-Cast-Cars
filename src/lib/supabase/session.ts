import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Database } from "../database.types";

/** Acts as the signed-in person, so the database's own access rules apply. */
export async function sessionDb() {
  const jar = await cookies();
  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => jar.getAll(),
        setAll: (all) => {
          try {
            all.forEach(({ name, value, options }) => jar.set(name, value, options));
          } catch {
            // Pages cannot set cookies. src/proxy.ts refreshes the login instead.
          }
        },
      },
    },
  );
}

/** Every account page and action starts here. */
export async function customerDb(next: string) {
  const db = await sessionDb();
  const { data } = await db.auth.getUser();
  if (!data.user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return { db, user: data.user };
}

/** Every admin page and action starts here. */
export async function adminDb() {
  const db = await sessionDb();
  const { data } = await db.auth.getUser();
  if (!data.user) redirect("/admin/login");
  const { data: isAdmin } = await db.rpc("is_admin");
  if (!isAdmin) redirect("/admin/login?denied=1");
  return db;
}
