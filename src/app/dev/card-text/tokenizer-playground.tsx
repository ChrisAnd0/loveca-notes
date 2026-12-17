"use client";

import { useState } from "react";
import { CardIcon } from "@/components/card-text/card-icon";
import { CardText } from "@/components/card-text/card-text";
import { tokenize } from "@/lib/card-text/tokenize";
import { cn } from "@/lib/utils";

// Type or paste any card text and see how tokenize() splits it. A client component,
// so it re-tokenizes on every keystroke: the tokenizer is plain TypeScript, so it runs
// in the browser just as it does on the server.

// Real card text, copied from the DB (2026-12-17), picked to cover the tricky cases.
const SAMPLES: { label: string; text: string }[] = [
  {
    label: "PL!S-bp2-003-R: full-width ［ ］",
    text: "【自動】［ターン1回］エールにより公開された自分のカードの中にライブカードが1枚以上あるとき、ライブ終了時まで、［緑ハート］を得る。",
  },
  {
    label: "PL!N-bp4-025-L: every bladeheart, hearts, 2 lines",
    text: "【ライブ開始時】ライブ終了時まで、エールによって公開される自分のカードが持つ[桃ブレードハート]、[赤ブレードハート]、[黄ブレードハート]、[緑ブレードハート]、[紫ブレードハート]、[ALLブレード]は、すべて[青ブレードハート]になる。\n【ライブ成功時】エールにより公開された自分の『虹ヶ咲』のメンバーカードが持つハートの中に[heart01]、[heart02]、[heart03]、[heart04]、[heart05]、[heart06]がある場合、このカードのスコアを＋１する。",
  },
  {
    label: "PL!-bp6-001-R＋: two keywords in a row",
    text: "【ライブ開始時】【センター】自分のライブカード置き場に『μ's』のカードがある場合、ライブ終了時まで、自分のステージにいるすべての『μ's』のメンバーは[ブレード]を得る。\n【ライブ成功時】エールにより公開された自分のカードの中に、ブレードハートを持たない『μ's』のメンバーカードがある場合、カードを1枚引き、手札を1枚控え室に置く。",
  },
  {
    label: "PL!-bp6-022-L: colorless hearts",
    text: "【常時】このカードが自分の成功ライブカード置き場にあるかぎり、自分の元々のスコアが５以上の『μ's』のライブカードの必要ハートを[heart0][heart0]減らす。この効果は重複しない。",
  },
  {
    label: "PL!S-bp6-009-R＋: [スコア] icon vs the word スコア",
    text: "【常時】相手の成功ライブカード置き場にあるカードの枚数が自分より多いかぎり、その差に等しい数の[ブレード]を得る。\n【ライブ成功時】【センター】エールにより公開された自分のカードの中に、[スコア]を持つ『Aqours』のライブカードがある場合、ライブの合計スコアを＋１する。",
  },
  {
    label: "PL!S-bp6-002-P: ALL hearts",
    text: "【自動】[ターン1回]『Aqours』のライブカードが自分のライブカード置き場から控え室に置かれたとき、そのライブカードをデッキの一番上か一番下に置いてもよい。\n【ライブ開始時】自分のライブカード置き場にあるカードが『Aqours』のみで、かつそれらの必要ハートに含まれる[heart02]と[heart04]と[heart05]の合計が12以上の場合、ライブ終了時まで、[ALLハート][ALLハート]を得る。",
  },
  {
    label: "English: aliases, case, unknown bracket",
    text: "[Entry][1/turn]Pay [E][E]: until the end of the live, gain [Blade] and [pink heart].\n[Live Success][Center]Draw a card. [Not a token] stays as text.",
  },
];

export function TokenizerPlayground() {
  const [text, setText] = useState(SAMPLES[0].text);
  const segments = tokenize(text);
  const tokenCount = segments.filter((s) => s.kind === "token").length;
  // Any kana or kanji means Japanese. (Real pages know the language; this is a guess.)
  const lang = /[぀-ヿ一-鿿]/.test(text) ? "jp" : "en";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {SAMPLES.map((sample) => (
          <button
            key={sample.label}
            type="button"
            onClick={() => setText(sample.text)}
            className={cn(
              "rounded-md border px-2 py-1 text-xs hover:bg-muted",
              text === sample.text && "bg-muted font-medium",
            )}
          >
            {sample.label}
          </button>
        ))}
      </div>

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={5}
        className="w-full rounded-md border bg-background p-2 font-mono text-sm"
        spellCheck={false}
      />

      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-medium">
          Segments: {segments.length} ({tokenCount} tokens, {segments.length - tokenCount} text)
        </h3>
        {/* Each segment in its own box. Text boxes show their exact content, with line
            breaks as ↵, so you can see precisely where each split falls. */}
        <ol className="flex flex-wrap items-center gap-1 text-sm">
          {segments.map((segment, i) =>
            segment.kind === "token" ? (
              <li
                key={i}
                className="flex items-center gap-1 rounded-md border border-blue-300 bg-blue-50 px-1.5 py-0.5 dark:border-blue-800 dark:bg-blue-950"
                title={`raw: ${segment.raw}`}
              >
                <CardIcon entry={segment.entry} />
                <code className="text-xs">#{segment.entry.id}</code>
              </li>
            ) : (
              <li key={i} className="rounded-md border border-dashed px-1.5 py-0.5 whitespace-pre-wrap">
                {segment.text.replace(/\n/g, "↵\n")}
              </li>
            ),
          )}
        </ol>
      </div>

      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-medium">Rendered by &lt;CardText lang=&quot;{lang}&quot;&gt;</h3>
        <CardText text={text} lang={lang} className="rounded-md border p-3" />
      </div>
    </div>
  );
}
