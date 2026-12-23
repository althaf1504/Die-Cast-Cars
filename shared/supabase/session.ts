import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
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
            // Pages cannot set cookies. proxy.ts refreshes the login instead.
          }
        },
      },
    },
  );
}
