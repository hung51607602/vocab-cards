"use client";
import { ChevronRight, RefreshCw } from "lucide-react";
import { Fragment, useState } from "react";
import { api, errMsg } from "@/lib/client/api";
import type { Example, ExtraExample, Sense, UserWordFull } from "@/lib/types";
import { SpeakButton } from "./SpeakButton";
import { Sheet, cx } from "./ui";
import { useMe } from "./MeProvider";

/** 在例句里高亮目标词（包括常见变形，如 abandoned / allocating） */
export function Highlight({ text, term }: { text: string; term: string }) {
  // 词组：原文里能完整找到就整段高亮
  if (term.includes(" ")) {
    const i = text.toLowerCase().indexOf(term.toLowerCase());
    if (i >= 0)
      return (
        <>
          {text.slice(0, i)}
          <span className="text-ink font-medium">{text.slice(i, i + term.length)}</span>
          {text.slice(i + term.length)}
        </>
      );
  }
  const words = term
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 2 && !["sth", "sb", "one's", "the"].includes(w.replace(/\.$/, "")));
  if (!words.length) return <>{text}</>;
  const stems = words.map((w) => {
    const base = w.replace(/\.$/, "");
    const stem = base.length > 4 ? base.replace(/(e|y)$/, "") : base;
    return stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  });
  const re = new RegExp(`\\b(${stems.join("|")})[a-z]*`, "gi");
  const parts: React.ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    parts.push(
      <span key={m.index} className="text-ink font-medium">
        {m[0]}
      </span>,
    );
    last = m.index + m[0].length;
  }
  parts.push(text.slice(last));
  return (
    <>
      {parts.map((p, i) => (
        <Fragment key={i}>{p}</Fragment>
      ))}
    </>
  );
}

export function Label({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between mb-2">
      <span className="text-[11px] font-medium tracking-[0.12em] text-ink-3">{children}</span>
      {right}
    </div>
  );
}

export function ExampleList({ list, term }: { list: Example[]; term: string }) {
  const { settings } = useMe();
  return (
    <ul className="space-y-3">
      {list.map((e, i) => (
        <li key={i} className="flex gap-1.5 items-start">
          <div className="flex-1 min-w-0">
            <p className="text-[15px] leading-relaxed text-ink-2">
              <Highlight text={e.en} term={term} />
            </p>
            {settings.showExampleZh && e.zh && <p className="text-[13px] text-ink-3 mt-0.5 leading-relaxed">{e.zh}</p>}
          </div>
          <SpeakButton text={e.en} size="sm" className="-mt-0.5" />
        </li>
      ))}
    </ul>
  );
}

/** 某个意思当前要显示的例句：有「换一批」的就显示最新一批，否则显示原始例句 */
export function currentExamples(sense: Sense, idx: number, extra: ExtraExample[]): Example[] {
  const mine = extra.filter((e) => e.sense === idx);
  if (!mine.length) return sense.examples;
  const latest = Math.max(...mine.map((e) => e.batch));
  return mine.filter((e) => e.batch === latest);
}

function useRegenerate(word: UserWordFull, onChange: (extra: ExtraExample[]) => void) {
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async (sense: number) => {
    setBusy(sense);
    setError(null);
    try {
      const r = await api<{ extra_examples: ExtraExample[] }>("/api/words/examples", { body: { id: word.id, sense } });
      onChange(r.extra_examples);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(null);
    }
  };
  return { busy, error, run };
}

function RegenButton({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  return (
    <button
      data-no-flip
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      disabled={busy}
      className="inline-flex items-center gap-1 text-xs text-accent px-2 h-7 -mr-2 rounded-lg hover:bg-accent-soft disabled:opacity-60"
    >
      <RefreshCw className={cx("size-3.5", busy && "animate-spin")} />
      {busy ? "生成中" : "换一批"}
    </button>
  );
}

/** 卡片背面 / 单词详情：主次分明，重点（意思）最大最黑，次要信息浅灰小字 */
export function WordDetail({
  word,
  onExtraChange,
  showHeader = true,
}: {
  word: UserWordFull;
  onExtraChange: (extra: ExtraExample[]) => void;
  showHeader?: boolean;
}) {
  const { settings } = useMe();
  const [moreOpen, setMoreOpen] = useState(false);
  const c = word.content!;
  const main = c.senses[0];
  const others = c.senses.slice(1);
  const regen = useRegenerate(word, onExtraChange);
  const phon = settings.accent === "uk" ? c.phonetic.uk || c.phonetic.us : c.phonetic.us || c.phonetic.uk;

  return (
    <div className="space-y-6">
      {showHeader && (
        <div>
          <div className="flex items-center gap-1.5">
            <h2 className="font-word text-[28px] leading-tight font-semibold break-words min-w-0">{word.term}</h2>
            <SpeakButton text={word.term} />
          </div>
          {phon && <p className="text-sm text-ink-3 mt-0.5 break-words">{phon}</p>}
        </div>
      )}

      {/* 最常用的意思：最显眼 */}
      <section>
        <div className="flex items-start gap-2.5">
          <span className="mt-1.5 shrink-0 text-[12px] font-medium text-accent bg-accent-soft rounded-md px-1.5 py-0.5">{main.pos}</span>
          <p className="text-[22px] leading-snug font-semibold flex-1">{main.zh}</p>
          {others.length > 0 && (
            <button
              data-no-flip
              onClick={(e) => {
                e.stopPropagation();
                setMoreOpen(true);
              }}
              className="mt-1 shrink-0 inline-flex items-center gap-0.5 text-[12px] text-ink-2 bg-surface-2 rounded-full pl-2.5 pr-1.5 h-7 hover:text-accent"
            >
              +{others.length} 义
              <ChevronRight className="size-3.5" />
            </button>
          )}
        </div>
        {main.en && <p className="text-[15px] text-ink-2 mt-1.5 leading-relaxed">{main.en}</p>}
      </section>

      {c.collocations.length > 0 && (
        <section>
          <Label>搭配</Label>
          <ul className="space-y-1.5">
            {c.collocations.map((x, i) => (
              <li key={i} className="flex items-baseline gap-2 flex-wrap">
                <span className="text-[15px] text-ink">{x.phrase}</span>
                <span className="text-[13px] text-ink-3">{x.zh}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <Label right={<RegenButton busy={regen.busy === 0} onClick={() => regen.run(0)} />}>例句</Label>
        <ExampleList list={currentExamples(main, 0, word.extra_examples)} term={word.term} />
        {regen.error && <p className="text-xs text-again mt-2">{regen.error}</p>}
      </section>

      {c.usage && (
        <section>
          <Label>用法</Label>
          <p className="text-[14px] text-ink-2 leading-relaxed">{c.usage}</p>
        </section>
      )}

      {c.synonyms.length > 0 && (
        <section>
          <Label>辨析</Label>
          <ul className="space-y-1.5">
            {c.synonyms.map((s, i) => (
              <li key={i} className="text-[14px] leading-relaxed">
                <span className="text-ink font-medium">{s.word}</span>
                <span className="text-ink-3"> · {s.diff}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {word.tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {word.tags.map((t) => (
            <span key={t} className="text-[11px] text-ink-3 bg-surface-2 rounded-full px-2 py-0.5">
              {t}
            </span>
          ))}
        </div>
      )}

      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title={<span className="font-word">{word.term} · 其他意思</span>}>
        <div className="space-y-6 pt-1">
          {others.map((s, i) => {
            const idx = i + 1;
            return (
              <div key={idx}>
                <div className="flex items-start gap-2.5">
                  <span className="mt-1 shrink-0 text-[12px] font-medium text-accent bg-accent-soft rounded-md px-1.5 py-0.5">{s.pos}</span>
                  <p className="text-[18px] font-semibold leading-snug">{s.zh}</p>
                </div>
                {s.en && <p className="text-[14px] text-ink-2 mt-1">{s.en}</p>}
                <div className="mt-3">
                  <Label right={<RegenButton busy={regen.busy === idx} onClick={() => regen.run(idx)} />}>例句</Label>
                  <ExampleList list={currentExamples(s, idx, word.extra_examples)} term={word.term} />
                </div>
              </div>
            );
          })}
          {regen.error && <p className="text-xs text-again">{regen.error}</p>}
        </div>
      </Sheet>
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div className="space-y-5 animate-pulse">
      <div className="h-7 w-2/3 rounded-lg bg-surface-2" />
      <div className="h-4 w-full rounded bg-surface-2" />
      <div className="h-4 w-5/6 rounded bg-surface-2" />
      <div className="h-20 w-full rounded-xl bg-surface-2" />
      <p className="text-xs text-ink-3 text-center">AI 正在生成这张卡片…</p>
    </div>
  );
}
