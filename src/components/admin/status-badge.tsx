import { STATUS_LABELS, type Status } from "@/lib/admin/types";
import { cn } from "@/lib/utils";

export function StatusBadge({ status, className }: { status: Status; className?: string }) {
  return (
    <span
      className={cn(
        "inline-block rounded-full px-2 py-0.5 text-xs font-medium",
        status === "untranslated" && "bg-muted text-muted-foreground",
        status === "draft" && "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
        status === "reviewed" && "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
        className,
      )}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}
