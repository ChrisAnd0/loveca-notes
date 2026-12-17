import { notFound } from "next/navigation";
import { CARD_TEXT_SIZE, CardIcon } from "@/components/card-text/card-icon";
import { KeywordBadge } from "@/components/card-text/card-text";
import { GLOSSARY } from "@/lib/card-text/glossary";
import { TokenizerPlayground } from "./tokenizer-playground";

// Dev-only test page for the card text renderer. 404s in production builds.
// A tokenizer playground (type text, see how it splits), then every glossary icon,
// alone and inside a line of text.
export default function CardTextDevPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-16">
      <h1 className="text-2xl font-semibold tracking-tight">Card text renderer (dev)</h1>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Tokenizer playground</h2>
        <TokenizerPlayground />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Every glossary icon</h2>
        <ul className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3">
          {GLOSSARY.map((entry) => (
            <li key={entry.id} className="flex items-center gap-2 text-sm">
              <CardIcon entry={entry} />
              {entry.badge ? <KeywordBadge entry={entry} /> : <span>{entry.labelEn}</span>}
              <span className="text-muted-foreground">{entry.tokensJp[0]}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Inline: CARD_TEXT_SIZE, then 16px, 18px, 20px</h2>
        {[CARD_TEXT_SIZE, "text-base", "text-lg", "text-xl"].map((size) => (
          <p key={size} className={size}>
            <CardIcon entry={GLOSSARY[0]} /> <CardIcon entry={find("turn-1")} /> Pay{" "}
            <CardIcon entry={find("energy")} />
            <CardIcon entry={find("energy")} />: gain <CardIcon entry={find("blade")} /> and{" "}
            <CardIcon entry={find("heart-pink")} /> until the end of the live.
          </p>
        ))}
      </section>
    </div>
  );
}

function find(id: string) {
  const entry = GLOSSARY.find((e) => e.id === id);
  if (!entry) throw new Error(`No glossary entry "${id}"`);
  return entry;
}
