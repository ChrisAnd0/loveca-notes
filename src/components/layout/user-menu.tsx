import Link from "next/link";
import { signOut } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";
import { getCurrentUser, isAdmin } from "@/lib/auth";

// Reads the session, so it must render inside <Suspense> (see Header).
export async function UserMenu() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <Link href="/login" className="text-sm text-muted-foreground hover:text-foreground">
        Sign in
      </Link>
    );
  }
  // One extra RPC per page view for signed-in users. Only shows a link: the admin
  // pages check again, and the database is the real gate.
  const admin = await isAdmin();
  return (
    <form action={signOut} className="flex items-center gap-3 text-sm">
      {admin && (
        <Link href="/admin" className="text-muted-foreground hover:text-foreground">
          Admin
        </Link>
      )}
      <span className="text-muted-foreground">{user.name}</span>
      <Button type="submit" variant="ghost" size="sm">
        Sign out
      </Button>
    </form>
  );
}
