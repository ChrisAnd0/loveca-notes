import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { StatusBadge } from "@/components/admin/status-badge";
import { buttonVariants } from "@/components/ui/button";
import {
  getProductProgress,
  getProgress,
  listStems,
  PAGE_SIZE,
  type ProductProgress,
  type Progress,
} from "@/lib/admin/translations";
import {
  CARD_TYPES,
  isCardType,
  isProductCode,
  isStatus,
  STATUS_LABELS,
  STATUSES,
  translateHref,
} from "@/lib/admin/types";
import { requireAdmin } from "@/lib/auth";
import { cn } from "@/lib/utils";

// The admin home: translation progress, and every card stem, filterable, each linking
// to the editor. Hiding this from non-admins is only UX: the database refuses their
// writes regardless (migration 0010).
//
// Filters live in the URL (?type=live&status=draft&q=...), set by a plain GET form, so
// any view can be bookmarked or reloaded. <Form> from next/form submits it as a
// client-side navigation instead of a full page load.
export default function AdminPage({ searchParams }: PageProps<"/admin">) {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-10">
      <h1 className="text-2xl font-semibold tracking-tight">Translations</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <AdminOverview searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function AdminOverview({ searchParams }: Pick<PageProps<"/admin">, "searchParams">) {
  const params = await searchParams;
  const user = await requireAdmin("/admin");
  if (!user) return <p className="text-sm">This account isn&apos;t an admin.</p>;

  const product = isProductCode(params.product) ? params.product.toUpperCase() : null;
  const type = isCardType(params.type) ? params.type : null;
  const status = isStatus(params.status) ? params.status : null;
  const q = typeof params.q === "string" ? params.q : "";
  const page = Math.max(1, Number(params.page) || 1);

  const [progress, products, { rows, total }] = await Promise.all([
    getProgress(),
    getProductProgress(),
    listStems({ product, type, status, q, page }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageHref = (p: number) => {
    const sp = new URLSearchParams();
    if (product) sp.set("product", product);
    if (type) sp.set("type", type);
    if (status) sp.set("status", status);
    if (q) sp.set("q", q);
    if (p > 1) sp.set("page", String(p));
    const s = sp.toString();
    return s ? `/admin?${s}` : "/admin";
  };

  return (
    <>
      {params.done && (
        <p className="rounded-md border p-3 text-sm">
          Nothing left to review{product ? ` in ${product}` : ""}. 🎉
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Link href={translateHref(null, product)} className={buttonVariants({ size: "lg" })}>
          Review next card{product ? ` in ${product}` : ""}
        </Link>
        <span className="text-sm text-muted-foreground">
          Members and Lives first, in card-number order. Pick a product below to work through just the cards it introduced.
        </span>
      </div>

      <div className="flex flex-wrap gap-8">
        <ProgressTable progress={progress} />
        <ProductTable products={products} current={product} />
      </div>

      <section className="flex flex-col gap-3">
        <Form action="/admin" className="flex flex-wrap items-end gap-2 text-sm">
          <label className="flex flex-col gap-1">
            <span className="text-muted-foreground">Product</span>
            <select name="product" defaultValue={product ?? ""} className="h-8 max-w-56 rounded-md border bg-background px-2">
              <option value="">All</option>
              {products.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.code} {p.nameJp}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-muted-foreground">Type</span>
            <select name="type" defaultValue={type ?? ""} className="h-8 rounded-md border bg-background px-2">
              <option value="">All</option>
              {CARD_TYPES.map((t) => (
                <option key={t} value={t}>
                  {capitalize(t)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-muted-foreground">Status</span>
            <select name="status" defaultValue={status ?? ""} className="h-8 rounded-md border bg-background px-2">
              <option value="">All</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-muted-foreground">Search (card number, JP or EN name)</span>
            <input name="q" defaultValue={q} className="h-8 w-72 rounded-md border bg-background px-2" />
          </label>
          <button type="submit" className={buttonVariants({ variant: "outline" })}>
            Filter
          </button>
          {(product || type || status || q) && (
            <Link href="/admin" className={buttonVariants({ variant: "ghost" })}>
              Clear
            </Link>
          )}
        </Form>

        <p className="text-sm text-muted-foreground">
          {total} {total === 1 ? "card" : "cards"}
          {pages > 1 && ` · page ${page} of ${pages}`}
        </p>

        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Card</th>
                <th className="px-3 py-2 font-medium">Japanese name</th>
                <th className="px-3 py-2 font-medium">English name</th>
                <th className="px-3 py-2 font-medium">Type</th>
                <th className="px-3 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.cardStem} className="border-t hover:bg-muted/30">
                  <td className="px-3 py-1.5 whitespace-nowrap">
                    <Link
                      href={`/admin/translate?stem=${encodeURIComponent(row.cardStem)}`}
                      className="font-mono text-xs underline-offset-2 hover:underline"
                    >
                      {row.cardStem}
                    </Link>
                    {row.printCount > 1 && <span className="ml-1 text-xs text-muted-foreground">×{row.printCount}</span>}
                  </td>
                  <td className="px-3 py-1.5" lang="ja">
                    {row.nameJp}
                  </td>
                  <td className="px-3 py-1.5">{row.nameEn ?? <span className="text-muted-foreground">—</span>}</td>
                  <td className="px-3 py-1.5">{capitalize(row.cardType)}</td>
                  <td className="px-3 py-1.5">
                    <StatusBadge status={row.status} />
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">
                    No cards match.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {pages > 1 && (
          <nav className="flex items-center gap-2 text-sm">
            {page > 1 && (
              <Link href={pageHref(page - 1)} className={buttonVariants({ variant: "outline", size: "sm" })}>
                ← Previous
              </Link>
            )}
            {page < pages && (
              <Link href={pageHref(page + 1)} className={buttonVariants({ variant: "outline", size: "sm" })}>
                Next →
              </Link>
            )}
          </nav>
        )}
      </section>
    </>
  );
}

function ProgressTable({ progress }: { progress: Progress }) {
  return (
    <table className="w-full max-w-xl text-sm">
      <thead className="text-left text-muted-foreground">
        <tr>
          <th className="py-1 font-medium">Stems</th>
          {STATUSES.map((s) => (
            <th key={s} className="py-1 text-right font-medium">
              {STATUS_LABELS[s]}
            </th>
          ))}
          <th className="py-1 text-right font-medium">Done</th>
        </tr>
      </thead>
      <tbody>
        {CARD_TYPES.map((type) => {
          const counts = progress[type];
          const total = counts.untranslated + counts.draft + counts.reviewed;
          // Only reviewed counts as done.
          const done = total ? Math.floor((counts.reviewed / total) * 100) : 0;
          return (
            <tr key={type} className="border-t">
              <td className="py-1">{capitalize(type)}</td>
              {STATUSES.map((s) => (
                <td key={s} className="py-1 text-right tabular-nums">
                  {counts[s]}
                </td>
              ))}
              <td className="py-1 text-right tabular-nums">{done}%</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

// Each product's progress, with a link that starts the queue for it. A product's
// cards are the ones it introduced (their base print is in it), so reprints count
// once, under their original product. Counts include Energy, which the queue does last.
function ProductTable({ products, current }: { products: ProductProgress[]; current: string | null }) {
  return (
    <table className="text-sm">
      <thead className="text-left text-muted-foreground">
        <tr>
          <th className="py-1 pr-4 font-medium">Product</th>
          <th className="py-1 pr-4 text-right font-medium">To review</th>
          <th className="py-1 pr-4 text-right font-medium" title="Cards to review that have an AI draft of their text">AI drafted</th>
          <th className="py-1 pr-4 text-right font-medium">Stems</th>
          <th className="py-1 font-medium"></th>
        </tr>
      </thead>
      <tbody>
        {products.map((p) => (
          <tr key={p.code} className={cn("border-t", p.code === current && "bg-muted/50")}>
            <td className="py-1 pr-4">
              <Link href={`/admin?product=${p.code}`} className="underline-offset-2 hover:underline">
                <span className="font-mono">{p.code}</span>{" "}
                <span lang="ja" className="text-muted-foreground">
                  {p.nameJp}
                </span>
              </Link>
            </td>
            <td className="py-1 pr-4 text-right tabular-nums">{p.toReview}</td>
            <td className="py-1 pr-4 text-right tabular-nums text-muted-foreground">{p.drafted}</td>
            <td className="py-1 pr-4 text-right tabular-nums">{p.total}</td>
            <td className="py-1">
              {p.toReview > 0 ? (
                <Link href={translateHref(null, p.code)} className="text-xs underline">
                  review
                </Link>
              ) : (
                <span className="text-xs text-muted-foreground">done</span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
