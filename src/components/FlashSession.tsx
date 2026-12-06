"use client";
import { Check, RotateCcw, Undo2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, errMsg } from "@/lib/client/api";
import { speak, stopSpeaking } from "@/lib/client/tts";
import { useWordContents } from "@/lib/client/useWords";
import type { UserWordFull, ViewMode } from "@/lib/types";
import { FlashCard } from "./FlashCard";
import { useMe } from "./MeProvider";
import { Button, ErrorNote, Spinner, cx } from "./ui";

type Mark = "known" | "learning";

/**
 * 一轮翻卡学习（背新词 / 复习共用）
 * - 每张卡标记一次 = 出现次数 +1
 * - 「撤销」回到上一张，重新标记只改标记，不重复计数
 */
export function FlashSession({
  ids,
  mode,
  title,
  startIndex = 0,
  onExit,
  onFinish,
  onComplete,
}: {
  ids: string[];
  mode: Extract<ViewMode, "learn" | "review">;
  title: string;
  startIndex?: number;
  onExit: () => void;
  onFinish: (summary: { known: number; learning: number }) => React.ReactNode;
  onComplete?: () => void; // 第一轮全部完成时调用一次
}) {
  const { settings } = useMe();
  const cache = useWordContents();
  const [round, setRound] = useState<{ ids: string[]; repeat: boolean }>({ ids, repeat: false });
  const [index, setIndex] = useState(startIndex);
  const [flipped, setFlipped] = useState(false);
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [basicError, setBasicError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const recorded = useRef(new Set<string>()); // 本轮已经计过次数的卡

  const list = round.ids;
  const done = index >= list.length;
  const currentId = list[index];
  const current: UserWordFull | undefined = currentId ? cache.words[currentId] : undefined;

  // 先拿到所有单词（正面需要），再按需生成后面几张卡的内容
  const { loadBasic, fetchIds } = cache;
  const loadAll = useCallback(async () => {
    setBasicError(null);
    try {
      const found = new Set((await loadBasic(ids)).map((w) => w.id));
      // 已被删除的词不再出现
      if (found.size < ids.length) setRound({ ids: ids.filter((id) => found.has(id)), repeat: false });
      setReady(true);
    } catch (e) {
      setBasicError(errMsg(e));
    }
  }, [ids, loadBasic]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!ready) return;
    const ahead = list.slice(index, index + 4).filter((id) => cache.words[id] && !cache.words[id].content && !cache.errors[id]);
    if (ahead.length) fetchIds(ahead);
  }, [ready, index, list, cache.words, cache.errors, fetchIds]);

  // 新卡出现时自动朗读
  const term = current?.term;
  useEffect(() => {
    if (term && settings.autoPlay && !done) speak(term, settings.accent, settings.speechRate);
  }, [term, settings.autoPlay, settings.accent, settings.speechRate, done]);
  useEffect(() => () => stopSpeaking(), []);

  const mark = useCallback(
    (m: Mark) => {
      if (!currentId || done) return;
      const id = currentId;
      const pos = index + 1;
      setMarks((s) => ({ ...s, [id]: m }));
      setFlipped(false);
      setIndex(pos);
      const key = `${round.repeat ? "r" : "f"}:${id}`;
      const req = recorded.current.has(key)
        ? api(`/api/words/${id}`, { method: "PATCH", body: { status: m } })
        : api("/api/words/view", {
            body: { id, mode, result: m, batchPosition: mode === "learn" && !round.repeat ? pos : undefined },
          });
      recorded.current.add(key);
      req.then(() => setSaveError(null)).catch((e) => setSaveError(`保存失败：${errMsg(e)}`));
    },
    [currentId, done, index, mode, round.repeat],
  );

  const undo = useCallback(() => {
    if (index <= 0) return;
    setIndex((i) => i - 1);
    setFlipped(true);
  }, [index]);

  // 键盘：空格翻面，→ 记住了，← 还要背，P 朗读，Z 撤销
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (document.querySelector("[role=dialog]")) return;
      if (e.key === " ") {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key === "ArrowRight") mark("known");
      else if (e.key === "ArrowLeft") mark("learning");
      else if (e.key.toLowerCase() === "p" && term) speak(term, settings.accent, settings.speechRate);
      else if (e.key.toLowerCase() === "z") undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mark, undo, term, settings.accent, settings.speechRate]);

  // 本轮标记的结果；断点续背时，之前背过的卡用数据库里的标记
  const resultOf = useCallback(
    (id: string): Mark | undefined => marks[id] ?? (cache.words[id]?.seen_count ? cache.words[id].status : undefined),
    [marks, cache.words],
  );
  const summary = useMemo(() => {
    const vals = list.map(resultOf).filter(Boolean);
    return { known: vals.filter((v) => v === "known").length, learning: vals.filter((v) => v === "learning").length };
  }, [list, resultOf]);

  const completedOnce = useRef(false);
  useEffect(() => {
    if (done && ready && !round.repeat && !completedOnce.current) {
      completedOnce.current = true;
      onComplete?.();
    }
  }, [done, ready, round.repeat, onComplete]);

  const again = list.filter((id) => resultOf(id) === "learning");

  if (basicError)
    return (
      <div className="p-6 max-w-md mx-auto pt-20">
        <ErrorNote msg={basicError} onRetry={loadAll} />
      </div>
    );
  if (!ready) return <Spinner className="h-dvh" label="正在准备卡片…" />;

  const progress = list.length ? Math.min(index, list.length) / list.length : 0;

  return (
    <div className="h-dvh flex flex-col max-w-xl mx-auto px-4 safe-bottom">
      {/* 顶部：关闭 + 进度 */}
      <div className="flex items-center gap-3 pt-[max(12px,env(safe-area-inset-top))] pb-3">
        <button
          onClick={onExit}
          aria-label="退出"
          className="size-10 -ml-2 rounded-full flex items-center justify-center text-ink-2 hover:bg-surface-2"
        >
          <X className="size-5" />
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline justify-between text-[13px] mb-1.5">
            <span className="text-ink-2 truncate">
              {title}
              {round.repeat && " · 再过一遍"}
            </span>
            <span className="text-ink-3 tabular-nums shrink-0 ml-2">
              {Math.min(index + (done ? 0 : 1), list.length)} / {list.length}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-surface-2 overflow-hidden">
            <div className="h-full bg-accent rounded-full transition-all duration-300" style={{ width: `${progress * 100}%` }} />
          </div>
        </div>
        <button
          onClick={undo}
          disabled={index === 0}
          aria-label="撤销"
          className="size-10 -mr-2 rounded-full flex items-center justify-center text-ink-2 hover:bg-surface-2 disabled:opacity-30"
        >
          <Undo2 className="size-5" />
        </button>
      </div>

      {saveError && (
        <div className="mb-2">
          <ErrorNote msg={saveError} />
        </div>
      )}

      {done ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center gap-6 pb-10 fade-up">
          <div className="size-16 rounded-full bg-good-soft text-good flex items-center justify-center">
            <Check className="size-8" />
          </div>
          <div>
            <p className="text-2xl font-semibold">这一轮完成了</p>
            <p className="text-ink-3 mt-2">
              记住了 <span className="text-good font-medium">{summary.known}</span> 个 · 还要背{" "}
              <span className="text-again font-medium">{summary.learning}</span> 个
            </p>
          </div>
          <div className="w-full max-w-xs flex flex-col gap-2.5">
            {again.length > 0 && (
              <Button
                variant="secondary"
                onClick={() => {
                  setRound({ ids: again, repeat: true });
                  setIndex(0);
                  setFlipped(false);
                }}
              >
                <RotateCcw className="size-4" /> 把还要背的 {again.length} 个再过一遍
              </Button>
            )}
            {onFinish(summary)}
          </div>
        </div>
      ) : (
        <>
          <div className="relative flex-1 min-h-0 my-1">
            {currentId && (
              <FlashCard
                key={`${round.repeat}-${index}-${currentId}`}
                term={current?.term ?? ""}
                word={current}
                loading={!!cache.loading[currentId]}
                error={cache.errors[currentId]}
                flipped={flipped}
                onFlip={() => setFlipped((f) => !f)}
                onSwipe={(d) => mark(d === "right" ? "known" : "learning")}
                onRetry={() => fetchIds([currentId])}
                onExtraChange={(extra) => cache.patch(currentId, { extra_examples: extra })}
              />
            )}
          </div>
          <div className="grid grid-cols-2 gap-3 pt-4 pb-4">
            <button
              onClick={() => mark("learning")}
              className={cx(
                "h-14 rounded-2xl font-medium text-[16px] flex items-center justify-center gap-2 transition active:scale-[0.98]",
                "bg-again-soft text-again",
              )}
            >
              <RotateCcw className="size-[18px]" /> 还要背
            </button>
            <button
              onClick={() => mark("known")}
              className="h-14 rounded-2xl font-medium text-[16px] flex items-center justify-center gap-2 bg-good-soft text-good transition active:scale-[0.98]"
            >
              <Check className="size-5" /> 记住了
            </button>
          </div>
        </>
      )}
    </div>
  );
}
