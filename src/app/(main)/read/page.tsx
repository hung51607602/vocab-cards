"use client";
import { BookOpenText, CheckSquare, ChevronRight, ListChecks, Search, Sparkles, Square, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Card, ErrorNote, PageHeader, Segmented, Sheet, Spinner, cx } from "@/components/ui";
import { api, errMsg } from "@/lib/client/api";
import { loadIds } from "@/lib/client/session";
import { GENRE_LABELS, type ArticleSummary, type UserWord } from "@/lib/types";

const MAX_CUSTOM = 15;
const PROGRESS = ["正在挑选题材和文体…", "正在写文章…", "正在标出词组和难词…", "快好了…"];

function StatusTag({ w }: { w: UserWord }) {
  if (w.seen_count === 0) return <span className="text-[11px] text-ink-3 bg-surface-2 rounded-md px-1.5 py-0.5 shrink-0">未学</span>;
  return w.status === "known" ? (
    <span className="text-[11px] text-good bg-good-soft rounded-md px-1.5 py-0.5 shrink-0">记住了</span>
  ) : (
    <span className="text-[11px] text-again bg-again-soft rounded-md px-1.5 py-0.5 shrink-0">还要背</span>
  );
}

export default function ReadPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"ai" | "custom">("ai");
  const [articles, setArticles] = useState<ArticleSummary[] | null>(null);
  const [words, setWords] = useState<UserWord[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [selection, setSelection] = useState<string[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ArticleSummary | null>(null);

  const load = useCallback(async () => {
    // 两个请求分开处理：文章列表出错时，不影响挑词
    setError(null);
    await Promise.all([
      api<{ articles: ArticleSummary[] }>("/api/reading")
        .then((a) => setArticles(a.articles))
        .catch((e) => setError(errMsg(e))),
      api<{ words: UserWord[] }>("/api/words")
        .then((w) => setWords(w.words))
        .catch((e) => setError(errMsg(e))),
    ]);
  }, []);

  useEffect(() => {
    load();
    const sel = loadIds("reviewSelection");
    setSelection(sel);
    // 从单词表「阅读」按钮进来：直接用勾选的词
    if (new URLSearchParams(window.location.search).get("from") === "words" && sel.length) {
      setMode("custom");
      setPicked(sel.slice(0, MAX_CUSTOM));
    }
  }, [load]);

  // 生成时轮换提示文字
  useEffect(() => {
    if (!busy) return;
    setStep(0);
    const t = setInterval(() => setStep((s) => Math.min(s + 1, PROGRESS.length - 1)), 9000);
    return () => clearInterval(t);
  }, [busy]);

  const byId = useMemo(() => new Map((words ?? []).map((w) => [w.id, w])), [words]);
  const pickedWords = picked.map((id) => byId.get(id)).filter((w): w is UserWord => !!w);
  const learnedCount = (words ?? []).filter((w) => w.seen_count > 0).length;

  const filtered = useMemo(() => {
    const kw = q.trim().toLowerCase();
    return (words ?? []).filter((w) => !kw || w.term.includes(kw) || (w.summary ?? "").includes(kw)).slice(0, 300);
  }, [words, q]);

  async function generate() {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ id: string }>("/api/reading", { body: mode === "custom" ? { mode, ids: picked } : { mode } });
      router.push(`/read/${r.id}`);
    } catch (e) {
      setError(errMsg(e));
      setBusy(false);
    }
  }

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= MAX_CUSTOM ? p : [...p, id]));

  return (
    <div className="pb-6">
      <PageHeader title="阅读" sub="用学过的词写一篇 DSE Part B2 程度的短文，读的时候点词、点句就能查" />

      <div className="space-y-4">
        {error && <ErrorNote msg={error} />}

        <Card className="p-5 space-y-4">
          <Segmented
            full
            value={mode}
            onChange={setMode}
            options={[
              { value: "ai", label: "AI 选词" },
              { value: "custom", label: "自选词" },
            ]}
          />

          {mode === "ai" ? (
            <p className="text-[14px] text-ink-2 leading-relaxed">
              AI 从你背过的词里挑约 10 个，以「还要背」的为主，也混入已记住的词，写成一篇文章。文体每次随机，会平均轮换。
              {words && learnedCount < 3 && <span className="block text-again mt-2">至少要背过 3 个词才能生成，先去背一组吧。</span>}
            </p>
          ) : (
            <div className="space-y-3">
              <p className="text-[14px] text-ink-2">从词库里挑 1–{MAX_CUSTOM} 个词（未学的也可以），AI 会尽量自然地用上。</p>
              {pickedWords.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {pickedWords.map((w) => (
                    <span
                      key={w.id}
                      className="inline-flex items-center gap-1 rounded-lg pl-2.5 pr-1 h-8 text-[14px] border border-line bg-surface"
                    >
                      {w.term}
                      <button
                        aria-label={`移除 ${w.term}`}
                        onClick={() => toggle(w.id)}
                        className="size-6 rounded-md flex items-center justify-center text-ink-3 hover:bg-surface-2"
                      >
                        <X className="size-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" className="h-9 text-sm" onClick={() => setPickerOpen(true)} disabled={!words}>
                  <ListChecks className="size-4" /> 从词库挑选（{picked.length}/{MAX_CUSTOM}）
                </Button>
                {selection.length > 0 && (
                  <Button variant="ghost" className="h-9 text-sm" onClick={() => setPicked(selection.slice(0, MAX_CUSTOM))}>
                    用单词表里选的 {Math.min(selection.length, MAX_CUSTOM)} 个
                  </Button>
                )}
              </div>
            </div>
          )}

          <Button
            className="w-full"
            loading={busy}
            disabled={!words || (mode === "custom" ? !picked.length : learnedCount < 3)}
            onClick={generate}
          >
            {busy ? (
              PROGRESS[step]
            ) : (
              <>
                <Sparkles className="size-4" /> 生成文章
              </>
            )}
          </Button>
          {busy && <p className="text-[12px] text-ink-3 text-center">大约需要 20–40 秒，生成后会自动保存</p>}
        </Card>

        <section>
          <p className="text-[13px] text-ink-3 px-1 mb-2">最近的文章</p>
          {!articles && !error && <Spinner className="py-10" />}
          {articles && articles.length === 0 && (
            <Card className="p-6 text-center text-sm text-ink-3">
              <BookOpenText className="size-6 mx-auto mb-2" />
              还没有文章，生成第一篇吧
            </Card>
          )}
          {articles && articles.length > 0 && (
            <Card className="overflow-hidden">
              <ul className="divide-y divide-line">
                {articles.map((a) => (
                  <li key={a.id} className="flex items-center">
                    <Link href={`/read/${a.id}`} className="flex-1 min-w-0 flex items-center gap-3 px-4 py-3.5 hover:bg-surface-2/60">
                      <div className="flex-1 min-w-0">
                        <p className="font-word text-[17px] leading-snug truncate">{a.title}</p>
                        <p className="text-[12px] text-ink-3 mt-0.5 truncate">
                          {GENRE_LABELS[a.genre] ?? a.genre}
                          {a.topic ? ` · ${a.topic}` : ""} · {new Date(a.created_at).toLocaleDateString()} ·{" "}
                          {a.mode === "custom" ? "自选" : "AI 选"} {a.targetCount} 词
                        </p>
                      </div>
                      <ChevronRight className="size-4 text-ink-3 shrink-0" />
                    </Link>
                    <button
                      aria-label="删除文章"
                      onClick={() => setConfirmDelete(a)}
                      className="size-10 mr-2 rounded-lg text-ink-3 hover:text-danger hover:bg-surface-2 flex items-center justify-center shrink-0"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </section>
      </div>

      {/* 从词库挑选 */}
      <Sheet open={pickerOpen} onClose={() => setPickerOpen(false)} title={`挑选词语（${picked.length}/${MAX_CUSTOM}）`}>
        <div className="space-y-3">
          <div className="relative">
            <Search className="size-4 text-ink-3 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="搜索单词或中文"
              className="input pl-10 h-11"
              autoCapitalize="none"
            />
          </div>
          {words && words.length === 0 && <p className="text-sm text-ink-3 text-center py-6">词库还是空的</p>}
          <ul className="divide-y divide-line -mx-1">
            {filtered.map((w) => {
              const on = picked.includes(w.id);
              const full = !on && picked.length >= MAX_CUSTOM;
              return (
                <li key={w.id}>
                  <button
                    onClick={() => toggle(w.id)}
                    disabled={full}
                    className="w-full flex items-center gap-3 px-1 py-2.5 text-left disabled:opacity-40"
                  >
                    {on ? <CheckSquare className="size-5 text-accent shrink-0" /> : <Square className="size-5 text-ink-3 shrink-0" />}
                    <div className="flex-1 min-w-0">
                      <p className="font-word text-[16px] truncate">{w.term}</p>
                      <p className="text-[12px] text-ink-3 truncate">{w.summary ?? "—"}</p>
                    </div>
                    <StatusTag w={w} />
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="sticky bottom-0 bg-surface pt-2">
            <Button className={cx("w-full")} onClick={() => setPickerOpen(false)}>
              完成（已选 {picked.length}）
            </Button>
          </div>
        </div>
      </Sheet>

      <Sheet open={!!confirmDelete} onClose={() => setConfirmDelete(null)} title="删除文章">
        <p className="text-[15px] text-ink-2">
          删除「<span className="font-word">{confirmDelete?.title}</span>」？查过的意思和句子解析也会一起删除。加入词库的词不受影响。
        </p>
        <div className="flex gap-2 mt-5">
          <Button variant="secondary" className="flex-1" onClick={() => setConfirmDelete(null)}>
            取消
          </Button>
          <Button
            variant="again"
            className="flex-1 !bg-danger"
            onClick={async () => {
              const a = confirmDelete;
              if (!a) return;
              setConfirmDelete(null);
              setArticles((xs) => xs?.filter((x) => x.id !== a.id) ?? xs);
              try {
                await api(`/api/reading/${a.id}`, { method: "DELETE" });
              } catch (e) {
                setError(errMsg(e));
                load();
              }
            }}
          >
            删除
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
