import { createClient } from "@supabase/supabase-js";
import type { Database } from "@shared/database.types";

/** Reads what any visitor may see. Carries no login. */
export const publicDb = () =>
  createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  });
