import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { nextPath } from "@/lib/next-path";
import { sessionDb } from "@shared/supabase/session";

/** Links in "confirm your email" and "reset your password" messages land here. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const { auth } = await sessionDb();
  const code = params.get("code"), token_hash = params.get("token_hash"), type = params.get("type") as EmailOtpType | null;
  const { error } = code ? await auth.exchangeCodeForSession(code)
    : token_hash && type ? await auth.verifyOtp({ token_hash, type })
    : { error: true };
  redirect(error ? "/login?expired=1" : nextPath(params.get("next")));
}
