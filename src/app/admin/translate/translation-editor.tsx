"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { saveTranslation } from "@/app/admin/actions";
import { StatusBadge } from "@/components/admin/status-badge";
import { CardIcon } from "@/components/card-text/card-icon";
import { CardText, KeywordBadge } from "@/components/card-text/card-text";
import { Button, buttonVariants } from "@/components/ui/button";
import { STATUS_LABELS, STATUSES, translateHref, type EditorData, type Status, type Twin } from "@/lib/admin/types";
import { checkName, checkTranslation } from "@/lib/card-text/checks";
import { GLOSSARY, type GlossaryEntry } from "@/lib/card-text/glossary";
import { tokenize } from "@/lib/card-text/tokenize";
import { cn } from "@/lib/utils";

// The editing half of /admin/translate. A client component because everything here
// reacts to typing: the English preview, the warnings, inserting tokens at the cursor.
// All of that is plain TypeScript (tokenizer, glossary, checks), so it runs in the
// browser exactly as on the server, with no round trip per keystroke.
//
// Saving goes through the saveTranslation Server Action. useActionState gives the
// form a `pending` flag and the action's returned message. The two submit buttons
// send intent=save (stay here) or intent=next (go to the next card not reviewed yet).
//
// Keyboard: Ctrl/Cmd+Enter = Save & next, Ctrl/Cmd+S = Save.

export function TranslationEditor({
  data,
  skipTo,
  product,
}: {
  data: EditorData;
  skipTo: string | null;
  /** The product queue being worked through (?product=BP01), or null for all cards. */
  product: string | null;
}) {
  const { translation, prints, textTwins, nameTwins, nameSuggestion, nameHints, aiDraft } = data;
  const base = prints[0];

  // Pre-fill empty fields. Pre-filled values aren't saved until you press Save, and a
  // note says where they came from. Text: a reviewed identical card first (your own
  // checked wording), then the AI draft, then any identical card. Name: the AI draft
  // (Live song titles), then the dictionary or a translated twin.
  const reviewedTwin = textTwins.find((t) => t.textEn && t.status === "reviewed");
  const anyTwin = textTwins.find((t) => t.textEn);
  const textSource: { kind: "twin"; twin: Twin } | { kind: "ai" } | null = reviewedTwin
    ? { kind: "twin", twin: reviewedTwin }
    : aiDraft?.textEn
      ? { kind: "ai" }
      : anyTwin
        ? { kind: "twin", twin: anyTwin }
        : null;
  const prefilledText = translation.textEn === null ? textSource : null;
  const nameSource: "ai" | "suggestion" | null = aiDraft?.nameEn ? "ai" : nameSuggestion ? "suggestion" : null;
  const prefilledName = translation.nameEn === null ? nameSource : null;

  const [name, setName] = useState(
    translation.nameEn ?? (nameSource === "ai" ? aiDraft!.nameEn! : nameSuggestion?.value) ?? "",
  );
  const [text, setText] = useState(
    translation.textEn ??
      (textSource?.kind === "twin" ? textSource.twin.textEn : textSource?.kind === "ai" ? aiDraft!.textEn : null) ??
      "",
  );
  // Saving means "I checked this", so the default is Reviewed. Draft stays choosable,
  // for a card you want to come back to.
  const [status, setStatus] = useState<Status>("reviewed");
  const [shownPrint, setShownPrint] = useState(0);

  const [state, formAction, pending] = useActionState(saveTranslation, null);

  const formRef = useRef<HTMLFormElement>(null);
  const saveRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);

  const textWarnings = useMemo(() => checkTranslation(base.textJp, text), [base.textJp, text]);
  const nameWarnings = useMemo(() => checkName(name), [name]);
  const warnings = [...nameWarnings.map((w) => ({ ...w, message: `Name: ${w.message}` })), ...textWarnings];

  // The distinct tokens in the Japanese text, offered as one-click inserts.
  const jpTokens = useMemo(() => uniqueTokens(base.textJp ?? ""), [base.textJp]);

  const dirty =
    name !== (translation.nameEn ?? "") || text !== (translation.textEn ?? "") || status !== translation.status;

  // Inserts a snippet at the cursor (replacing any selection), then puts the cursor
  // after it. Clicking a button moves focus off the textarea, but it remembers its
  // selection, so this works.
  function insert(snippet: string) {
    const el = textRef.current;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    setText(text.slice(0, start) + snippet + text.slice(end));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + snippet.length, start + snippet.length);
    });
  }

  // The shortcuts listen on the whole page, not just the form, so they work wherever
  // focus is (after clicking the card image, say). An effect adds the listener after
  // render and removes it on cleanup; it re-subscribes when `pending` changes, so the
  // handler never sees a stale value.
  useEffect(() => {
    function onKeyDown(e: globalThis.KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey)) return;
      const button = e.key === "Enter" ? nextRef.current : e.key.toLowerCase() === "s" ? saveRef.current : null;
      if (!button) return;
      e.preventDefault();
      // requestSubmit(button) submits as if that button was clicked, including its
      // name/value (intent), and runs the form's action.
      if (!pending) formRef.current?.requestSubmit(button);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pending]);

  const shown = prints[shownPrint] ?? base;

  return (
    <>
      {/* Header: which card, where it stands, how to move on. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link href={product ? `/admin?product=${product}` : "/admin"} className="text-sm text-muted-foreground hover:text-foreground">
          ← All cards
        </Link>
        <h1 className="font-mono text-xl font-semibold">{translation.cardStem}</h1>
        <StatusBadge status={translation.status} />
        <span className="text-sm text-muted-foreground">
          {capitalize(base.cardType)}
          {base.expansionCode && ` · ${base.expansionCode}`}
          {base.idolGroup?.length ? ` · ${base.idolGroup.join(", ")}` : ""}
          {base.unit?.length ? ` · ${base.unit.join(", ")}` : ""}
        </span>
        <span className="ml-auto flex items-center gap-2 text-sm">
          {product ? (
            <span className="rounded-full border px-2 py-0.5 text-xs">
              Queue: {product.toUpperCase()} ·{" "}
              <Link href={translateHref(translation.cardStem, null)} className="underline">
                all products
              </Link>
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">Queue: all products</span>
          )}
          {skipTo && (
            <Link href={translateHref(skipTo, product)} className={buttonVariants({ variant: "ghost", size: "sm" })}>
              Skip →
            </Link>
          )}
        </span>
      </div>

      <div className="grid gap-8 lg:grid-cols-[300px_minmax(0,1fr)]">
        {/* Left: the card as printed. */}
        <aside className="flex flex-col gap-3 lg:sticky lg:top-4 lg:self-start">
          {shown.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- hotlinked official image, shown as-is
            <img
              src={shown.imageUrl}
              alt={`${shown.cardNumber} ${shown.nameJp}`}
              referrerPolicy="no-referrer"
              className="w-full rounded-lg border"
            />
          ) : (
            <div className="flex aspect-[63/88] items-center justify-center rounded-lg border text-sm text-muted-foreground">
              No image
            </div>
          )}
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
            <dt className="text-muted-foreground">Print</dt>
            <dd className="font-mono">{shown.cardNumber}</dd>
            <dt className="text-muted-foreground">Product</dt>
            <dd>
              {shown.expansionCode ?? "—"}
              {shown.expansionNameJp && (
                <span lang="ja" className="ml-1">
                  {shown.expansionNameJp}
                </span>
              )}
            </dd>
          </dl>
          <p className="text-xs text-muted-foreground">
            The image shows the printed text, which can be older than the site&apos;s (errata).
          </p>
          {prints.length > 1 && (
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-muted-foreground">{prints.length} prints</span>
              <div className="flex flex-wrap gap-1">
                {prints.map((p, i) => (
                  <button
                    key={p.cardNumber}
                    type="button"
                    onClick={() => setShownPrint(i)}
                    className={cn(
                      "rounded border px-1.5 py-0.5 font-mono text-xs hover:bg-muted",
                      i === shownPrint && "bg-muted font-semibold",
                    )}
                  >
                    {p.rarity ?? p.cardNumber}
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>

        {/* Right: Japanese above each English field. */}
        <form ref={formRef} action={formAction} className="flex min-w-0 flex-col gap-6">
          <input type="hidden" name="stem" value={translation.cardStem} />
          {product && <input type="hidden" name="product" value={product} />}

          {/* Name */}
          <section className="flex flex-col gap-2">
            <SectionLabel>Name</SectionLabel>
            <p lang="ja" className="text-lg">
              {base.nameJp}
            </p>
            <input
              name="name_en"
              // Start in the field there is to check: the text box, or for cards with
              // no text (Energy, vanilla Members) the name.
              autoFocus={!base.textJp}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="English name"
              className="h-9 rounded-md border bg-background px-3"
              autoComplete="off"
              spellCheck={false}
            />
            {prefilledName === "ai" && <AiDraftNote />}
            {prefilledName === "suggestion" && nameSuggestion && (
              <Note>
                Pre-filled from the {nameSuggestion.source}
                {nameSuggestion.missing.length > 0 && <>; not in the dictionary: {nameSuggestion.missing.join(", ")}</>}.
              </Note>
            )}
            {!prefilledName && nameSuggestion && nameSuggestion.value !== name && (
              <Note>
                Suggestion ({nameSuggestion.source}):{" "}
                <button type="button" className="underline" onClick={() => setName(nameSuggestion.value)}>
                  {nameSuggestion.value}
                </button>
              </Note>
            )}
            <TwinList label="Same Japanese name" twins={nameTwins} field="nameEn" />
          </section>

          {/* Text */}
          {base.textJp ? (
            <section className="flex flex-col gap-2">
              <SectionLabel>Text</SectionLabel>
              <CardText text={base.textJp} lang="jp" className="rounded-md border bg-muted/30 p-3" />
              <details className="text-xs text-muted-foreground">
                <summary className="cursor-pointer">Raw Japanese text</summary>
                <pre lang="ja" className="mt-1 font-sans text-sm whitespace-pre-wrap select-all">
                  {base.textJp}
                </pre>
              </details>

              <InsertBar
                tokens={jpTokens}
                nameHints={nameHints}
                onInsert={insert}
              />

              <textarea
                ref={textRef}
                autoFocus
                name="text_en"
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={Math.max(4, base.textJp.split("\n").length * 3)}
                placeholder="[Entry]Look at the top 5 cards of your deck…"
                className="w-full rounded-md border bg-background p-3 font-mono text-sm"
                spellCheck
              />
              {prefilledText?.kind === "twin" && (
                <Note>
                  Pre-filled from {prefilledText.twin.cardStem}, which has identical Japanese text ({STATUS_LABELS[prefilledText.twin.status]}).
                </Note>
              )}
              {prefilledText?.kind === "ai" && <AiDraftNote />}
              {aiDraft && aiDraft.notes.length > 0 && (
                <Note>
                  {aiDraft.notes.map((n, i) => (
                    <span key={i} className="block">AI note: {n}</span>
                  ))}
                </Note>
              )}
              <TwinList
                label="Identical Japanese text"
                twins={textTwins}
                field="textEn"
                onUse={(value) => setText(value)}
              />

              <span className="text-xs font-medium text-muted-foreground">Preview</span>
              {text.trim() ? (
                <CardText text={text} lang="en" className="rounded-md border p-3" />
              ) : (
                <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">Nothing typed yet.</p>
              )}
            </section>
          ) : (
            <section className="flex flex-col gap-2">
              <SectionLabel>Text</SectionLabel>
              <p className="text-sm text-muted-foreground">This card has no ability text.</p>
              {/* Keep any existing English text if the card somehow has some. */}
              <input type="hidden" name="text_en" value={text} />
            </section>
          )}

          {warnings.length > 0 && (
            <ul className="flex flex-col gap-1 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
              {warnings.map((w, i) => (
                <li key={i}>⚠ {w.message}</li>
              ))}
            </ul>
          )}

          {/* Status and save */}
          <section className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t pt-4">
            <fieldset className="flex items-center gap-3 text-sm">
              <legend className="sr-only">Status</legend>
              {STATUSES.map((s) => (
                <label key={s} className="flex items-center gap-1.5">
                  <input
                    type="radio"
                    name="status"
                    value={s}
                    checked={status === s}
                    onChange={() => setStatus(s)}
                  />
                  {STATUS_LABELS[s]}
                </label>
              ))}
            </fieldset>

            <div className="flex items-center gap-2">
              <Button ref={saveRef} type="submit" name="intent" value="save" variant="outline" disabled={pending}>
                Save
              </Button>
              <Button ref={nextRef} type="submit" name="intent" value="next" disabled={pending}>
                Save &amp; next
              </Button>
            </div>

            <span className="text-sm" aria-live="polite">
              {pending ? (
                <span className="text-muted-foreground">Saving…</span>
              ) : state && !state.ok ? (
                <span className="text-destructive">{state.message}</span>
              ) : state?.ok && !dirty ? (
                <span className="text-emerald-700 dark:text-emerald-400">{state.message}</span>
              ) : dirty ? (
                <span className="text-muted-foreground">Unsaved changes</span>
              ) : null}
            </span>
            <span className="text-xs text-muted-foreground">Ctrl+Enter: save &amp; next · Ctrl+S: save</span>
          </section>
        </form>
      </div>
    </>
  );
}

function uniqueTokens(text: string): GlossaryEntry[] {
  const seen = new Map<string, GlossaryEntry>();
  for (const s of tokenize(text)) if (s.kind === "token") seen.set(s.entry.id, s.entry);
  return [...seen.values()];
}

/** What to type for a token: the short alias if there is one ([E], [1/Turn]), else the label. */
function typingForm(entry: GlossaryEntry): string {
  return `[${entry.aliasesEn?.[0] ?? entry.labelEn}]`;
}

// One-click inserts: the tokens this card's Japanese uses, the names it quotes (as
// "English name", following the 『』 → "..." rule), and every other token, folded away.
function InsertBar({
  tokens,
  nameHints,
  onInsert,
}: {
  tokens: GlossaryEntry[];
  nameHints: EditorData["nameHints"];
  onInsert: (snippet: string) => void;
}) {
  const others = GLOSSARY.filter((e) => !tokens.includes(e));
  return (
    <div className="flex flex-col gap-2 text-sm">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-muted-foreground">Insert:</span>
        {tokens.map((entry) => (
          <TokenButton key={entry.id} entry={entry} onInsert={onInsert} />
        ))}
        {nameHints.map((hint) =>
          hint.en ? (
            <button
              key={hint.jp}
              type="button"
              onClick={() => onInsert(`"${hint.en}"`)}
              className="rounded border px-1.5 py-0.5 text-xs hover:bg-muted"
              title={hint.jp}
            >
              <span lang="ja">{hint.jp}</span> → &quot;{hint.en}&quot;
            </button>
          ) : (
            <span key={hint.jp} className="rounded border border-dashed px-1.5 py-0.5 text-xs text-muted-foreground">
              <span lang="ja">{hint.jp}</span>: no English name yet
            </span>
          ),
        )}
      </div>
      <details>
        <summary className="cursor-pointer text-xs text-muted-foreground">All tokens</summary>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {others.map((entry) => (
            <TokenButton key={entry.id} entry={entry} onInsert={onInsert} />
          ))}
        </div>
      </details>
    </div>
  );
}

function TokenButton({ entry, onInsert }: { entry: GlossaryEntry; onInsert: (snippet: string) => void }) {
  const typed = typingForm(entry);
  return (
    <button
      type="button"
      onClick={() => onInsert(typed)}
      title={`Insert ${typed}`}
      className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-xs hover:bg-muted"
    >
      {entry.kind === "icon" ? <CardIcon entry={entry} /> : <KeywordBadge entry={entry} />}
      <code>{typed}</code>
    </button>
  );
}

// Other stems with the same Japanese name or text, with their English if any.
function TwinList({
  label,
  twins,
  field,
  onUse,
}: {
  label: string;
  twins: EditorData["textTwins"];
  field: "nameEn" | "textEn";
  onUse?: (value: string) => void;
}) {
  if (twins.length === 0) return null;
  return (
    <details className="text-xs text-muted-foreground">
      <summary className="cursor-pointer">
        {label}: {twins.length} other {twins.length === 1 ? "card" : "cards"} (
        {twins.filter((t) => t[field]).length} translated)
      </summary>
      <ul className="mt-1 flex flex-col gap-1">
        {twins.map((twin) => (
          <li key={twin.cardStem} className="flex flex-wrap items-baseline gap-2">
            <Link href={translateHref(twin.cardStem, null)} className="font-mono underline">
              {twin.cardStem}
            </Link>
            <StatusBadge status={twin.status} />
            {twin[field] && <span className="whitespace-pre-line text-foreground">{twin[field]}</span>}
            {onUse && twin[field] && (
              <button type="button" className="underline" onClick={() => onUse(twin[field]!)}>
                use
              </button>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{children}</h2>;
}

function Note({ children }: { children: ReactNode }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// Stands out more than <Note>: an AI draft is unchecked text, so it should be hard to
// save one without noticing.
function AiDraftNote() {
  return (
    <p className="w-fit rounded-sm bg-violet-100 px-1.5 py-0.5 text-xs text-violet-900 dark:bg-violet-950 dark:text-violet-200">
      AI draft: check it against the Japanese before saving.
    </p>
  );
}
