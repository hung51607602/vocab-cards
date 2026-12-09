"use client";
import { BookPlus, Check, ChevronRight, Loader2 } from "lucide-react";
import { useState } from "react";
import type { ContextNote, SentenceNote, UserWord, WordContent, WordStatus } from "@/lib/types";
import { SpeakButton } from "./SpeakButton";
import { ExampleList, Highlight, Label } from "./WordDetail";
import { useMe } from "./MeProvider";
import { Button, ErrorNote, Segmented, Sheet } from "./ui";

/** 阅读时点词 / 词组弹出的卡片：「文中意思」最显眼，下面是原本的单词卡内容 */
export function ReadingWordCard({
  surface,
  sentence,
  note,
  noteError,
  content,
  contentLoading,
  contentError,
  phraseWords,
  onRetry,
  onLookupWord,
}: {
  surface: string;
  sentence: string | null;
  note: ContextNote | null;
  noteError?: string;
  content: WordContent | null;
  contentLoading: boolean;
  contentError?: string;
  phraseWords: string[] | null; // 词组里的单词（可以单独查）
  onRetry: () => void;
  onLookupWord: (w: string) => void;
}) {
  const { settings } = useMe();
  const [sensesOpen, setSensesOpen] = useState(false);
  const lemma = note?.lemma ?? surface.toLowerCase();
  const phon = content
    ? settings.accent === "uk"
      ? content.phonetic.uk || content.phonetic.us
      : content.phonetic.us || content.phonetic.uk
    : null;
  const main = content?.senses[0];

  return (
    <div className="space-y-5 pt-1">
      {/* 标题：原形 + 发音 */}
      <div>
        <div className="flex items-center gap-1.5">
          <h2 className="font-word text-[26px] leading-tight font-semibold break-words min-w-0">{lemma}</h2>
          <SpeakButton
            text={lemma
              .replace(/\b(sth|sb)\.?/g, "")
              .replace(/\s+/g, " ")
              .trim()}
          />
        </div>
        <p className="text-sm text-ink-3 mt-0.5">
          {phon}
          {surface.toLowerCase() !== lemma && (
            <span>
              {phon ? " · " : ""}文中：<span className="font-word">{surface}</span>
            </span>
          )}
        </p>
      </div>

      {/* 文中意思：最显眼 */}
      <section>
        {note ? (
          <>
            <div className="flex items-start gap-2.5">
              {note.pos && (
                <span className="mt-1.5 shrink-0 text-[12px] font-medium text-accent bg-accent-soft rounded-md px-1.5 py-0.5">
                  {note.pos}
                </span>
              )}
              <p className="text-[22px] leading-snug font-semibold flex-1">{note.zh}</p>
              {content && content.senses.length > 0 && (
                <button
                  onClick={() => setSensesOpen(true)}
                  className="mt-1 shrink-0 inline-flex items-center gap-0.5 text-[12px] text-ink-2 bg-surface-2 rounded-full pl-2.5 pr-1.5 h-7 hover:text-accent"
                >
                  词典 {content.senses.length} 义
                  <ChevronRight className="size-3.5" />
                </button>
              )}
            </div>
            {note.en && <p className="text-[15px] text-ink-2 mt-1.5 leading-relaxed">{note.en}</p>}
          </>
        ) : noteError ? (
          <ErrorNote msg={noteError} onRetry={onRetry} />
        ) : (
          <div className="flex items-center gap-2 text-ink-3 text-sm h-8">
            <Loader2 className="size-4 animate-spin" /> 正在查文中意思…
          </div>
        )}
      </section>

      {sentence && (
        <section>
          <Label>原句</Label>
          <p className="text-[15px] leading-relaxed text-ink-2 font-word">
            <Highlight text={sentence} term={surface} />
          </p>
        </section>
      )}

      {phraseWords && phraseWords.length > 1 && (
        <section>
          <Label>单独查词组里的词</Label>
          <div className="flex flex-wrap gap-1.5">
            {phraseWords.map((w, i) => (
              <button
                key={`${w}-${i}`}
                onClick={() => onLookupWord(w)}
                className="h-8 px-3 rounded-full border border-line text-[14px] font-word hover:border-accent hover:text-accent"
              >
                {w}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 原本的单词卡内容 */}
      {content ? (
        <>
          {content.collocations.length > 0 && (
            <section>
              <Label>搭配</Label>
              <ul className="space-y-1.5">
                {content.collocations.map((x, i) => (
                  <li key={i} className="flex items-baseline gap-2 flex-wrap">
                    <span className="text-[15px] text-ink">{x.phrase}</span>
                    <span className="text-[13px] text-ink-3">{x.zh}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {main && main.examples.length > 0 && (
            <section>
              <Label>例句</Label>
              <ExampleList list={main.examples} term={lemma} />
            </section>
          )}
          {content.usage && (
            <section>
              <Label>用法</Label>
              <p className="text-[14px] text-ink-2 leading-relaxed">{content.usage}</p>
            </section>
          )}
          {content.synonyms.length > 0 && (
            <section>
              <Label>辨析</Label>
              <ul className="space-y-1.5">
                {content.synonyms.map((s, i) => (
                  <li key={i} className="text-[14px] leading-relaxed">
                    <span className="text-ink font-medium">{s.word}</span>
                    <span className="text-ink-3"> · {s.diff}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      ) : contentError ? (
        <p className="text-[13px] text-again">
          完整卡片生成失败：{contentError}{" "}
          <button onClick={onRetry} className="underline underline-offset-2">
            重试
          </button>
        </p>
      ) : contentLoading ? (
        <div className="space-y-2.5 animate-pulse">
          <div className="h-4 w-1/2 rounded bg-surface-2" />
          <div className="h-4 w-5/6 rounded bg-surface-2" />
          <div className="h-16 w-full rounded-xl bg-surface-2" />
          <p className="text-xs text-ink-3">AI 正在生成完整卡片…</p>
        </div>
      ) : null}

      <Sheet open={sensesOpen} onClose={() => setSensesOpen(false)} title={<span className="font-word">{lemma} · 词典意思</span>}>
        <div className="space-y-6 pt-1">
          {content?.senses.map((s, i) => (
            <div key={i}>
              <div className="flex items-start gap-2.5">
                <span className="mt-1 shrink-0 text-[12px] font-medium text-accent bg-accent-soft rounded-md px-1.5 py-0.5">{s.pos}</span>
                <p className="text-[18px] font-semibold leading-snug">{s.zh}</p>
              </div>
              {s.en && <p className="text-[14px] text-ink-2 mt-1">{s.en}</p>}
              {s.examples.length > 0 && (
                <div className="mt-3">
                  <ExampleList list={s.examples} term={lemma} />
                </div>
              )}
            </div>
          ))}
        </div>
      </Sheet>
    </div>
  );
}

/** 卡片底部固定的词库操作：加入词库，或修改标记 */
export function ReadingWordFooter({
  ready,
  inLibrary,
  adding,
  addError,
  onAdd,
  onStatus,
}: {
  ready: boolean;
  inLibrary: UserWord | null;
  adding: boolean;
  addError?: string;
  onAdd: () => void;
  onStatus: (s: WordStatus) => void;
}) {
  return (
    <div>
      {inLibrary ? (
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-ink-3 flex items-center gap-1.5 min-w-0">
            <Check className="size-4 text-good shrink-0" />
            <span className="truncate">已在词库{inLibrary.tags[0] ? ` · ${inLibrary.tags[0]}` : ""}</span>
          </span>
          <Segmented
            value={inLibrary.status}
            onChange={onStatus}
            options={[
              { value: "learning", label: "还要背" },
              { value: "known", label: "记住了" },
            ]}
          />
        </div>
      ) : (
        <Button className="w-full" onClick={onAdd} loading={adding} disabled={!ready}>
          <BookPlus className="size-4" /> 加入词库
        </Button>
      )}
      {addError && <p className="text-xs text-again mt-2">{addError}</p>}
    </div>
  );
}

/** 点句子弹出的解析 */
export function SentenceCard({
  sentence,
  note,
  error,
  onRetry,
}: {
  sentence: string;
  note: SentenceNote | null;
  error?: string;
  onRetry: () => void;
}) {
  return (
    <div className="space-y-5 pt-1">
      <div className="flex gap-1.5 items-start">
        <p className="flex-1 font-word text-[17px] leading-relaxed text-ink">{sentence}</p>
        <SpeakButton text={sentence} size="sm" className="mt-0.5" />
      </div>
      {note ? (
        <>
          <section>
            <Label>翻译</Label>
            <p className="text-[17px] leading-relaxed font-medium">{note.translation}</p>
          </section>
          {note.main && (
            <section>
              <Label>句子主干</Label>
              <p className="text-[15px] leading-relaxed font-word text-ink-2">{note.main}</p>
            </section>
          )}
          {note.parts.length > 0 && (
            <section>
              <Label>结构拆解</Label>
              <ul className="space-y-3">
                {note.parts.map((p, i) => (
                  <li key={i}>
                    <p className="text-[15px] font-word text-ink leading-relaxed">{p.text}</p>
                    <p className="text-[13px] text-ink-3 mt-0.5 leading-relaxed">{p.note}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {note.points.length > 0 && (
            <section>
              <Label>值得学的句式</Label>
              <ul className="space-y-3">
                {note.points.map((p, i) => (
                  <li key={i}>
                    <p className="text-[15px] text-ink font-medium">{p.title}</p>
                    <p className="text-[13px] text-ink-2 mt-0.5 leading-relaxed">{p.explain}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      ) : error ? (
        <ErrorNote msg={error} onRetry={onRetry} />
      ) : (
        <div className="space-y-2.5 animate-pulse">
          <div className="h-5 w-5/6 rounded bg-surface-2" />
          <div className="h-5 w-2/3 rounded bg-surface-2" />
          <div className="h-16 w-full rounded-xl bg-surface-2" />
          <p className="text-xs text-ink-3">AI 正在解析这句话…</p>
        </div>
      )}
    </div>
  );
}
