import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getEditorData, nextUntranslatedStem } from "@/lib/admin/translations";
import { isProductCode, translateHref } from "@/lib/admin/types";
import { requireAdmin } from "@/lib/auth";
import { TranslationEditor } from "./translation-editor";

// The translation editor for one card stem: /admin/translate?stem=PL!N-sd1-001.
// Without ?stem, it jumps to the next untranslated card. With ?product=BP01, the
// queue (that jump, Skip, Save & next) stays within the cards first released in BP01.
//
// The stem is a query parameter rather than a path segment (/admin/translate/PL!N-…)
// because card numbers contain characters like ! that are awkward in paths; the
// public card pages still have to settle on a URL form.
//
// This server component loads everything the editor needs (the card, its prints,
// identical cards, name suggestions) and hands it to <TranslationEditor>, a client
// component, which owns the form, the live preview and the warnings.
export default function TranslatePage({ searchParams }: PageProps<"/admin/translate">) {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8">
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Editor searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Editor({ searchParams }: Pick<PageProps<"/admin/translate">, "searchParams">) {
  const params = await searchParams;
  const stem = typeof params.stem === "string" && params.stem !== "" ? params.stem : null;
  const product = isProductCode(params.product) ? params.product : null;
  const here = translateHref(stem, product);
  const user = await requireAdmin(here);
  if (!user) {
    return (
      <p className="text-sm">
        This account isn&apos;t an admin. <Link href="/" className="underline">Home</Link>
      </p>
    );
  }

  if (!stem) {
    const next = await nextUntranslatedStem(undefined, product);
    redirect(next ? translateHref(next, product) : product ? `/admin?done=1&product=${product}` : "/admin?done=1");
  }

  const [data, skipTo] = await Promise.all([getEditorData(stem), nextUntranslatedStem(stem, product)]);
  if (!data) notFound();

  // key: a new stem gets a fresh editor. Without it, React would keep the previous
  // card's typed text in state when "Save & next" navigates here.
  return <TranslationEditor key={stem} data={data} skipTo={skipTo} product={product} />;
}
