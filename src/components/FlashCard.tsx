"use client";
import { animate, motion, useMotionValue, useTransform } from "motion/react";
import { Check, RotateCcw } from "lucide-react";
import { useEffect } from "react";
import type { ExtraExample, UserWordFull } from "@/lib/types";
import { SpeakButton } from "./SpeakButton";
import { DetailSkeleton, WordDetail } from "./WordDetail";
import { useMe } from "./MeProvider";
import { cx } from "./ui";

const SWIPE = 110;

/**
 * 单词卡：正面单词，背面释义。
 * 点击翻面；右滑 = 记住了，左滑 = 还要背。
 */
export function FlashCard({
  term,
  word,
  loading,
  error,
  flipped,
  onFlip,
  onSwipe,
  onRetry,
  onExtraChange,
}: {
  term: string;
  word?: UserWordFull;
  loading: boolean;
  error?: string;
  flipped: boolean;
  onFlip: () => void;
  onSwipe: (dir: "left" | "right") => void;
  onRetry: () => void;
  onExtraChange: (extra: ExtraExample[]) => void;
}) {
  const { settings } = useMe();
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-300, 300], [-10, 10]);
  const knownOpacity = useTransform(x, [20, SWIPE], [0, 1]);
  const againOpacity = useTransform(x, [-SWIPE, -20], [1, 0]);

  useEffect(() => {
    x.set(0);
  }, [term, x]);

  const c = word?.content;
  const phon = c ? (settings.accent === "uk" ? c.phonetic.uk || c.phonetic.us : c.phonetic.us || c.phonetic.uk) : null;
  const len = term.length;
  const size = len > 22 ? "text-[30px]" : len > 14 ? "text-[38px]" : len > 9 ? "text-[46px]" : "text-[54px]";

  return (
    <motion.div
      className="absolute inset-0 flip-scene"
      style={{ x, rotate, touchAction: "pan-y" }}
      drag="x"
      dragDirectionLock
      dragSnapToOrigin
      dragElastic={0.6}
      onDragEnd={(_, info) => {
        const dx = info.offset.x;
        const v = info.velocity.x;
        if (dx > SWIPE || v > 800) {
          animate(x, 600, { duration: 0.2 }).then(() => onSwipe("right"));
        } else if (dx < -SWIPE || v < -800) {
          animate(x, -600, { duration: 0.2 }).then(() => onSwipe("left"));
        }
      }}
      onTap={(e) => {
        const t = e.target as HTMLElement | null;
        if (t?.closest("button, a, [data-no-flip]")) return;
        onFlip();
      }}
    >
      {/* 滑动时的提示 */}
      <motion.div
        style={{ opacity: knownOpacity }}
        className="pointer-events-none absolute z-20 top-5 left-5 rounded-xl border-2 border-good text-good px-3 py-1 font-semibold -rotate-6 bg-surface/80 flex items-center gap-1"
      >
        <Check className="size-4" /> 记住了
      </motion.div>
      <motion.div
        style={{ opacity: againOpacity }}
        className="pointer-events-none absolute z-20 top-5 right-5 rounded-xl border-2 border-again text-again px-3 py-1 font-semibold rotate-6 bg-surface/80 flex items-center gap-1"
      >
        <RotateCcw className="size-4" /> 还要背
      </motion.div>

      <div className={cx("flip-inner", flipped && "is-flipped")}>
        {/* 正面 */}
        <div className="flip-face rounded-[28px] bg-surface border border-line shadow-card flex flex-col select-none">
          {word?.tags[0] && <span className="absolute top-5 left-6 text-[12px] text-ink-3">{word.tags[0]}</span>}
          <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
            <h2 className={cx("font-word font-semibold tracking-tight leading-tight break-words max-w-full", size)}>{term}</h2>
            <div className="mt-4 flex items-center gap-1 h-9">
              {phon && <span className="text-[15px] text-ink-3">{phon}</span>}
              <SpeakButton text={term} />
            </div>
          </div>
          <p className="pb-5 text-center text-[12px] text-ink-3">轻点翻面 · 右滑记住了 · 左滑还要背</p>
        </div>

        {/* 背面 */}
        <div className="flip-face flip-back rounded-[28px] bg-surface border border-line shadow-card overflow-hidden flex flex-col">
          <div className="flex-1 overflow-y-auto thin-scroll px-6 pt-6 pb-8 overscroll-contain">
            {word?.content ? (
              <WordDetail word={word} onExtraChange={onExtraChange} />
            ) : error ? (
              <div className="h-full flex flex-col items-center justify-center text-center gap-3">
                <p className="font-word text-3xl font-semibold">{term}</p>
                <p className="text-sm text-again">{error}</p>
                <button data-no-flip onClick={onRetry} className="text-sm text-accent font-medium px-4 h-9 rounded-lg hover:bg-accent-soft">
                  重新生成
                </button>
              </div>
            ) : loading || !word ? (
              <DetailSkeleton />
            ) : (
              <DetailSkeleton />
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
