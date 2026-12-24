import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@shared/database.types";

/** Bypasses the access rules. Only checkout, payment confirmation and order emails use it. */
export const secretDb = () =>
  createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });
