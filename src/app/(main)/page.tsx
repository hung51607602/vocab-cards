"use client";
import { ArrowRight, BookOpen, BookOpenText, ChevronRight, Keyboard, Layers, Plus, RotateCcw, Sparkles } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useMe } from "@/components/MeProvider";
import { Card, Empty, ErrorNote, Spinner } from "@/components/ui";
import { api, errMsg } from "@/lib/client/api";
import type { ActiveBatch } from "@/lib/types";

interface BatchState {
  active: ActiveBatch | null;
  next: { count: number; groups: string[] };
  unseen: number;
  total: number;
  toReview: number;
  seen: number;
  batchesDone: number;
  batchSize: number;
}

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return "夜深了";
  if (h < 12) return "早上好";
  if (h < 18) return "下午好";
  return "晚上好";
}

function GroupChips({ groups }: { groups: string[] }) {
  if (!groups.length) return null;
  const shown = groups.slice(0, 4);
  return (
    <div className="flex flex-wrap gap-1.5">
      {shown.map((g) => (
        <span key={g} className="text-[12px] text-on-accent/90 bg-on-accent/15 rounded-full px-2.5 py-0.5">
          {g}
        </span>
      ))}
      {groups.length > shown.length && <span className="text-[12px] text-on-accent/70 px-1 py-0.5">+{groups.length - shown.length}</span>}
    </div>
  );
}

export default function HomePage() {
  const { profile } = useMe();
  const [state, setState] = useState<BatchState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setState(await api<BatchState>("/api/batch"));
      setError(null);
    } catch (e) {
      setError(errMsg(e));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const name = profile?.display_name;

  return (
    <div className="pb-6">
      <header className="pt-8 pb-6">
        <p className="text-ink-3 text-sm">
          {greeting()}
          {name ? `，${name}` : ""}
        </p>
        <h1 className="text-[28px] font-semibold tracking-tight mt-1">今天背点什么？</h1>
      </header>

      {error && <ErrorNote msg={error} onRetry={load} />}
      {!state && !error && <Spinner className="py-20" />}

      {state && state.total === 0 && (
        <Card>
          <Empty
            icon={<Plus className="size-6" />}
            title="词库还是空的"
            sub="上传课堂上学的单词（可以粘贴、拍照、PDF、Excel），AI 会帮你分组、生成卡片。"
            action={
              <Link href="/upload" className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-accent text-on-accent font-medium">
                <Plus className="size-4" /> 上传单词
              </Link>
            }
          />
        </Card>
      )}

      {state && state.total > 0 && (
        <div className="space-y-4">
          {/* 主卡片：背新词 */}
          {state.active ? (
            <Link href="/learn" className="block rounded-3xl bg-accent text-on-accent p-6 shadow-card active:scale-[0.99] transition">
              <div className="flex items-center gap-2 text-on-accent/80 text-sm">
                <BookOpen className="size-4" /> 第 {state.active.number} 个 batch · 进行中
              </div>
              <p className="text-[26px] font-semibold mt-3">
                继续背 <span className="tabular-nums">{state.active.ids.length - state.active.position}</span> 个词
              </p>
              <div className="h-1.5 rounded-full bg-on-accent/20 mt-4 overflow-hidden">
                <div
                  className="h-full bg-on-accent rounded-full"
                  style={{ width: `${(state.active.position / state.active.ids.length) * 100}%` }}
                />
              </div>
              <div className="mt-4 flex items-end justify-between gap-3">
                <GroupChips groups={state.active.groups} />
                <span className="shrink-0 size-11 rounded-full bg-on-accent text-accent flex items-center justify-center">
                  <ArrowRight className="size-5" />
                </span>
              </div>
            </Link>
          ) : state.next.count > 0 ? (
            <Link href="/learn" className="block rounded-3xl bg-accent text-on-accent p-6 shadow-card active:scale-[0.99] transition">
              <div className="flex items-center gap-2 text-on-accent/80 text-sm">
                <BookOpen className="size-4" /> 第 {state.batchesDone + 1} 个 batch
              </div>
              <p className="text-[26px] font-semibold mt-3">
                开始背 <span className="tabular-nums">{state.next.count}</span> 个新词
              </p>
              <p className="text-on-accent/70 text-sm mt-1">还有 {state.unseen} 个词没学过</p>
              <div className="mt-4 flex items-end justify-between gap-3">
                <GroupChips groups={state.next.groups} />
                <span className="shrink-0 size-11 rounded-full bg-on-accent text-accent flex items-center justify-center">
                  <ArrowRight className="size-5" />
                </span>
              </div>
            </Link>
          ) : (
            <Card className="p-6">
              <div className="flex items-center gap-2 text-good text-sm font-medium">
                <Sparkles className="size-4" /> 新词全部学完了
              </div>
              <p className="text-ink-2 mt-2 text-[15px]">去复习巩固一下，或者上传新的单词。</p>
              <div className="flex gap-2 mt-4">
                <Link href="/review" className="h-10 px-4 rounded-xl bg-accent text-on-accent text-sm font-medium inline-flex items-center">
                  去复习
                </Link>
                <Link href="/upload" className="h-10 px-4 rounded-xl border border-line text-sm inline-flex items-center">
                  上传单词
                </Link>
              </div>
            </Card>
          )}

          {/* 其他入口 */}
          <div className="grid grid-cols-2 gap-3">
            <Link href="/spell" className="rounded-2xl bg-surface border border-line p-4 active:scale-[0.99] transition">
              <span className="size-9 rounded-xl bg-accent-soft text-accent flex items-center justify-center">
                <Keyboard className="size-[18px]" />
              </span>
              <p className="font-medium mt-3">拼写练习</p>
              <p className="text-[13px] text-ink-3 mt-0.5">听发音，写出单词</p>
            </Link>
            <Link href="/review" className="rounded-2xl bg-surface border border-line p-4 active:scale-[0.99] transition">
              <span className="size-9 rounded-xl bg-again-soft text-again flex items-center justify-center">
                <RotateCcw className="size-[18px]" />
              </span>
              <p className="font-medium mt-3">复习</p>
              <p className="text-[13px] text-ink-3 mt-0.5">{state.toReview > 0 ? `${state.toReview} 个还要背` : "巩固学过的词"}</p>
            </Link>
          </div>

          <Link
            href="/read"
            className="flex items-center gap-3 rounded-2xl bg-surface border border-line p-4 active:scale-[0.99] transition"
          >
            <span className="size-9 rounded-xl bg-good-soft text-good flex items-center justify-center shrink-0">
              <BookOpenText className="size-[18px]" />
            </span>
            <div className="flex-1 min-w-0">
              <p className="font-medium">阅读</p>
              <p className="text-[13px] text-ink-3 mt-0.5">用学过的词读一篇 DSE 短文</p>
            </div>
            <ChevronRight className="size-4 text-ink-3" />
          </Link>

          <Card className="p-4 flex items-center justify-around text-center">
            {[
              { n: state.total, l: "总词数" },
              { n: state.seen, l: "已学" },
              { n: state.unseen, l: "未学" },
              { n: state.batchesDone, l: "完成 batch" },
            ].map((x) => (
              <div key={x.l}>
                <p className="text-xl font-semibold tabular-nums">{x.n}</p>
                <p className="text-[12px] text-ink-3 mt-0.5">{x.l}</p>
              </div>
            ))}
          </Card>

          <Link href="/words" className="flex items-center gap-2 text-sm text-ink-3 justify-center pt-2 hover:text-ink-2">
            <Layers className="size-4" /> 查看全部单词与分组
          </Link>
        </div>
      )}
    </div>
  );
}
