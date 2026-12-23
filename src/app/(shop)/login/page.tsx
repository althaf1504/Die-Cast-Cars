import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Photo } from "@/components/photo";
import { nextPath } from "@/lib/next-path";
import { sessionDb } from "@/lib/supabase/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = nextPath(params.next);
  const { data } = await (await sessionDb()).auth.getUser();
  if (data.user) redirect(next);
  return (
    <div className="grid overflow-hidden rounded-[20px] bg-white md:grid-cols-2" style={{ "--accent": "#ffc400" } as React.CSSProperties}>
      <div className="stage grid min-h-44 content-end p-6 sm:p-10 md:min-h-[34rem]">
        <div className="absolute inset-0"><Photo src="/art/gt-side.webp" alt="" sizes="(min-width: 768px) 40vw, 100vw" priority className="roll-in object-contain p-6" /></div>
        <p className="shout relative hidden text-4xl md:block">Your garage, all in one place</p>
      </div>
      <div className="p-6 sm:p-10">
        <LoginForm next={next} expired={params.expired !== undefined} />
      </div>
    </div>
  );
}
