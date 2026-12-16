import { Suspense } from "react";
import { signIn } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";

const ERRORS: Record<string, string> = {
  start: "Couldn't start sign-in. Please try again.",
  callback: "Sign-in was cancelled or didn't complete. Please try again.",
};

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <div className="mx-auto flex max-w-sm flex-col gap-4 px-4 py-16">
      <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
      {/* searchParams are request-time data, so the part that reads them streams in
          behind a boundary while the heading prerenders into the static shell. */}
      <Suspense>
        <SignInForm searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SignInForm({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { next, error } = await searchParams;
  const message = typeof error === "string" ? ERRORS[error] : undefined;
  return (
    <form action={signIn} className="flex flex-col gap-3">
      {message && <p className="text-sm text-destructive">{message}</p>}
      <input type="hidden" name="next" value={typeof next === "string" ? next : "/"} />
      <Button type="submit" size="lg">
        Sign in with Discord
      </Button>
    </form>
  );
}
