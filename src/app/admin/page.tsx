import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentUser, isAdmin } from "@/lib/auth";

// Placeholder admin page: shows who you're signed in as and whether Postgres treats you
// as an admin. The translation editor replaces this. Hiding the page from non-admins
// is only UX: the database refuses their writes regardless (migration 0010).
export default function AdminPage() {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-16">
      <h1 className="text-2xl font-semibold tracking-tight">Admin</h1>
      <Suspense fallback={<p className="text-muted-foreground">Checking access…</p>}>
        <AdminStatus />
      </Suspense>
    </div>
  );
}

async function AdminStatus() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/admin");

  if (!(await isAdmin())) {
    return <p className="text-sm">Signed in as {user.name}, but this account isn&apos;t an admin.</p>;
  }
  return <p className="text-sm">Signed in as {user.name}. You&apos;re an admin.</p>;
}
