import Link from "next/link";
import { Suspense } from "react";
import { UserMenu } from "./user-menu";

export function Header() {
  return (
    <header className="border-b border-border">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
        <Link href="/" className="text-lg font-semibold tracking-tight">
          Loveca Notes
        </Link>
        {/* The rest of the header prerenders; only the session-dependent part waits
            for the request. Without this boundary, every page would be request-time. */}
        <Suspense>
          <UserMenu />
        </Suspense>
      </div>
    </header>
  );
}
