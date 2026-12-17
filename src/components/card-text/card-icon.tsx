import { iconSrc, type GlossaryEntry } from "@/lib/card-text/glossary";
import { cn } from "@/lib/utils";

// The one place card text icons are drawn: the official image for a glossary entry,
// served from our own copies (public/card-icons/). Used for symbols ([E], hearts, ...)
// in any language, and for keyword badges (【登場】, ...) in Japanese text, since those
// images have Japanese baked in. English keyword badges are CSS, not images.
//
// Sized in em, so an icon scales with the text around it, wherever that text is.
// Keyword badges are wide images (up to about 5:1), so they get the same height as the
// symbols and a width that follows from it.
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
  return (
    // eslint-disable-next-line @next/next/no-img-element -- see the note above
    <img
      src={iconSrc(entry)}
      alt={entry.labelEn}
      title={entry.labelEn}
      draggable={false}
      className={cn(
        // Sit the icon on the text line: about cap height above the baseline, a bit below.
        "inline-block h-[1.25em] w-auto align-[-0.3em]",
        className,
      )}
    />
  );
}
