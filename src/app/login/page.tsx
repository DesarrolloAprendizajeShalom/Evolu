import { Suspense } from "react";
import { getSafeRedirectPath } from "@/lib/auth";
import { LoginForm } from "./login-form";

type LoginSearchParams = Promise<{
  next?: string;
  error?: string;
}>;

async function LoginContent({
  searchParams,
}: {
  searchParams: LoginSearchParams;
}) {
  const params = await searchParams;
  const nextPath = getSafeRedirectPath(params.next, "/");

  return <LoginForm nextPath={nextPath} initialError={params.error} />;
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: LoginSearchParams;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-[#f8fafc] px-4 py-12">
      <Suspense
        fallback={
          <div className="h-[430px] w-full max-w-md animate-pulse rounded-2xl border border-slate-200 bg-white p-8" />
        }
      >
        <LoginContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
