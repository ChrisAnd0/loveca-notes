import { iconSrc, type GlossaryEntry } from "@/lib/card-text/glossary";
import { cn } from "@/lib/utils";

// The one place card text icons are drawn: the official image for a glossary entry,
// served from our own copies (public/card-icons/). Used for symbols ([E], hearts, ...)
// in any language, and for keyword badges (【登場】, ...) in Japanese text, since those
// images have Japanese baked in. English keyword badges are CSS, not images.
//
// Sized in em, so an icon scales with the text around it, wherever that text is. The
// images are trimmed to their visible edges when downloaded (scripts/download-icons.ts),
// so these sizes are the sizes you see:
// - Symbols are 1.05em tall, about the height of the text's capitals plus a little,
//   with width following their shape. Wide ones are capped at 1.4em and shrink to
//   fit, so Energy (nearly 2:1) doesn't stretch the line.
// - Keyword badge images are 1.08em tall, matching the English CSS badges.
// Both are centered on the middle of the capitals (about 0.35em above the baseline),
// where the eye expects an inline symbol.
//
// Below 16px text the badges' baked-in text gets too small to read, so card text uses
// CARD_TEXT_SIZE rather than picking its own size.
//
// A plain <img>, not next/image: these are small (about 10 KB), cached after the first
// view, and sized relative to the text, which next/image's fixed pixel sizes don't fit.

/** The text size for card text, so its icons stay legible: 16px on phones, 18px from
 *  tablet width up. (Chris judged 14px too small, 16px okay, 20px good.) */
export const CARD_TEXT_SIZE = "text-base sm:text-lg";

export function CardIcon({ entry, className }: { entry: GlossaryEntry; className?: string }) {
  const isSymbol = entry.kind === "icon";
  return (
    // eslint-disable-next-line @next/next/no-img-element -- see the note above
    <img
      src={iconSrc(entry)}
      alt={entry.labelEn}
      title={entry.labelEn}
      draggable={false}
      className={cn(
        "inline-block",
        // Each bottom offset is (0.35em - height / 2), which puts the image's center at
        // the middle of the capitals.
        isSymbol
          ? // mx: trimming removed the padding that used to separate repeated icons ([E][E]).
            "mx-[0.06em] h-[1.05em] w-auto max-w-[1.4em] object-contain align-[-0.175em]"
          : "h-[1.08em] w-auto align-[-0.19em]",
        className,
      )}
    />
  );
}
