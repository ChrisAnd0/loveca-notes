import type { GlossaryEntry } from "@/lib/card-text/glossary";
import { dropSpacesAfterKeywords, isKeyword, tokenize } from "@/lib/card-text/tokenize";
import { cn } from "@/lib/utils";
import { CARD_TEXT_SIZE, CardIcon } from "./card-icon";

// Renders a card's ability text: plain text, with its tokens drawn as icons and badges.
//
//                     Japanese text              English text
//   keyword badges    official badge image       <KeywordBadge> (CSS, English label)
//   icons             official icon image        official icon image (no words in it)
//
// Line breaks in the text are kept (each ability is its own line on the card).
export function CardText({
  text,
  lang,
  className,
}: {
  text: string;
  lang: "jp" | "en";
  className?: string;
}) {
  const segments = dropSpacesAfterKeywords(tokenize(text));

  return (
    <p lang={lang === "jp" ? "ja" : "en"} className={cn(CARD_TEXT_SIZE, "whitespace-pre-line", className)}>
      {segments.map((segment, i) => {
        if (segment.kind === "text") return segment.text;
        const { entry } = segment;
        if (!isKeyword(entry)) return <CardIcon key={i} entry={entry} />;
        // Badges keep their gap with a right margin, since spaces after them are dropped.
        return lang === "jp" ? (
          <CardIcon key={i} entry={entry} className="mr-[0.2em]" />
        ) : (
          <KeywordBadge key={i} entry={entry} className="mr-[0.2em]" />
        );
      })}
    </p>
  );
}

// An English keyword badge, drawn like the official ones: a solid tab in the badge's
// color, top-left and bottom-right corners rounded, bold text. Its text sits on the
// line's baseline, so it reads as part of the sentence.
export function KeywordBadge({ entry, className }: { entry: GlossaryEntry; className?: string }) {
  return (
    <span
      title={entry.labelEn}
      className={cn(
        // Sizes in em of the badge's own (smaller) font.
        "inline-block rounded-tl-[0.55em] rounded-br-[0.55em] px-[0.5em] align-baseline text-[0.8em] leading-[1.35] font-bold whitespace-nowrap",
        className,
      )}
      style={{ backgroundColor: entry.badge?.bg, color: entry.badge?.fg }}
    >
      {entry.labelEn}
    </span>
  );
}
