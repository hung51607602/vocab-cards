"use client";
import { CheckSquare, Layers, ListChecks, Plus, Search, Square, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useMe } from "@/components/MeProvider";
import { DetailSkeleton, WordDetail } from "@/components/WordDetail";
import { Button, Card, Empty, ErrorNote, PageHeader, Segmented, Sheet, Spinner, cx } from "@/components/ui";
import { api, errMsg } from "@/lib/client/api";
import { saveIds } from "@/lib/client/session";
import { useWordContents } from "@/lib/client/useWords";
import { METHOD_LABELS, type UserWord, type WordStatus } from "@/lib/types";

type Filter = "all" | "learning" | "known" | "unseen";
type Sort = "added" | "countAsc" | "countDesc" | "alpha";
type View = "list" | "group";

const PAGE = 200;

function StatusTag({ w }: { w: UserWord }) {
  if (w.seen_count === 0) return <span className="text-[11px] text-ink-3 bg-surface-2 rounded-md px-1.5 py-0.5">未学</span>;
  return w.status === "known" ? (
    <span className="text-[11px] text-good bg-good-soft rounded-md px-1.5 py-0.5">记住了</span>
  ) : (
    <span className="text-[11px] text-again bg-again-soft rounded-md px-1.5 py-0.5">还要背</span>
  );
}

export default function WordsPage() {
  const router = useRouter();
  const { profile } = useMe();
  const [words, setWords] = useState<UserWord[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [group, setGroup] = useState("");
  const [sort, setSort] = useState<Sort>("added");
  const [view, setView] = useState<View>("list");
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [limit, setLimit] = useState(PAGE);
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string[] | null>(null);
  const [deleting, setDeleting] = useState(false);
  const cache = useWordContents();

  const load = useCallback(async () => {
    try {
      const r = await api<{ words: UserWord[] }>("/api/words");
      setWords(r.words);
      setError(null);
    } catch (e) {
      setError(errMsg(e));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const groupOrder = useMemo(() => {
    const order = [...(profile?.grouping.groups ?? [])];
    for (const w of words ?? []) if (w.tags[0] && !order.includes(w.tags[0])) order.push(w.tags[0]);
    return order;
  }, [profile, words]);

  const shown = useMemo(() => {
    if (!words) return [];
    const kw = q.trim().toLowerCase();
    let list = words.filter((w) => {
      if (kw && !w.term.includes(kw) && !(w.summary ?? "").includes(kw)) return false;
      if (filter === "unseen" && w.seen_count > 0) return false;
      if (filter === "learning" && !(w.seen_count > 0 && w.status === "learning")) return false;
      if (filter === "known" && !(w.seen_count > 0 && w.status === "known")) return false;
      if (group && !w.tags.includes(group)) return false;
      return true;
    });
    list = [...list];
    if (sort === "added") list.reverse();
    if (sort === "countAsc") list.sort((a, b) => a.seen_count - b.seen_count);
    if (sort === "countDesc") list.sort((a, b) => b.seen_count - a.seen_count);
    if (sort === "alpha") list.sort((a, b) => a.term.localeCompare(b.term));
    return list;
  }, [words, q, filter, group, sort]);

  const sections = useMemo(() => {
    if (view !== "group") return null;
    const map = new Map<string, UserWord[]>();
    for (const w of shown) {
      const g = w.tags[0] || "未分组";
      if (!map.has(g)) map.set(g, []);
      map.get(g)!.push(w);
    }
    const names = [...groupOrder.filter((g) => map.has(g)), ...[...map.keys()].filter((g) => !groupOrder.includes(g))];
    return names.map((name) => ({ name, words: map.get(name)! }));
  }, [view, shown, groupOrder]);

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const setMany = (ids: string[], on: boolean) =>
    setSelected((s) => {
      const n = new Set(s);
      ids.forEach((id) => (on ? n.add(id) : n.delete(id)));
      return n;
    });

  const openWord = (id: string) => {
    setOpenId(id);
    cache.fetchIds([id]);
  };

  async function setStatus(id: string, status: WordStatus) {
    setWords((ws) => ws?.map((w) => (w.id === id ? { ...w, status } : w)) ?? ws);
    cache.patch(id, { status });
    try {
      await api(`/api/words/${id}`, { method: "PATCH", body: { status } });
    } catch (e) {
      setError(errMsg(e));
      load();
    }
  }

  async function doDelete(ids: string[]) {
    setDeleting(true);
    try {
      await api("/api/words", { method: "DELETE", body: { ids } });
      const set = new Set(ids);
      setWords((ws) => ws?.filter((w) => !set.has(w.id)) ?? ws);
      setSelected(new Set());
      setConfirmDelete(null);
      if (openId && set.has(openId)) setOpenId(null);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setDeleting(false);
    }
  }

  function goPractice(path: "/review" | "/spell" | "/read?from=words") {
    saveIds("reviewSelection", [...selected]);
    router.push(path);
  }

  const openWordData = openId ? cache.words[openId] : undefined;
  const openBasic = openId ? words?.find((w) => w.id === openId) : undefined;
  const allShownSelected = shown.length > 0 && shown.every((w) => selected.has(w.id));

  const row = (w: UserWord) => (
    <li key={w.id}>
      <button
        onClick={() => (selecting ? toggle(w.id) : openWord(w.id))}
        className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-surface-2/60 active:bg-surface-2 transition"
      >
        {selecting &&
          (selected.has(w.id) ? (
            <CheckSquare className="size-5 text-accent shrink-0" />
          ) : (
            <Square className="size-5 text-ink-3 shrink-0" />
          ))}
        <div className="flex-1 min-w-0">
          <p className="font-word text-[17px] leading-tight truncate">{w.term}</p>
          <p className="text-[13px] text-ink-3 truncate mt-0.5">{w.summary ?? "—"}</p>
        </div>
        <span className="text-[12px] text-ink-3 tabular-nums shrink-0" title="出现次数">
          ×{w.seen_count}
        </span>
        <StatusTag w={w} />
      </button>
    </li>
  );

  const counts = useMemo(() => {
    const ws = words ?? [];
    return {
      all: ws.length,
      learning: ws.filter((w) => w.seen_count > 0 && w.status === "learning").length,
      known: ws.filter((w) => w.seen_count > 0 && w.status === "known").length,
      unseen: ws.filter((w) => w.seen_count === 0).length,
    };
  }, [words]);

  return (
    <div className={cx(selecting && "pb-20")}>
      <PageHeader
        title="单词表"
        sub={
          profile?.grouping.method
            ? `${counts.all} 个词 · 当前${METHOD_LABELS[profile.grouping.method]}分组`
            : words
              ? `${counts.all} 个词`
              : undefined
        }
        right={
          words && words.length > 0 ? (
            <Button
              variant={selecting ? "primary" : "secondary"}
              className="h-9 px-3 text-sm"
              onClick={() => {
                setSelecting((s) => !s);
                setSelected(new Set());
              }}
            >
              {selecting ? (
                "完成"
              ) : (
                <>
                  <ListChecks className="size-4" /> 选择
                </>
              )}
            </Button>
          ) : null
        }
      />

      {error && (
        <div className="mb-3">
          <ErrorNote msg={error} onRetry={load} />
        </div>
      )}
      {!words && !error && <Spinner className="py-20" />}

      {words && words.length === 0 && (
        <Card>
          <Empty
            icon={<Plus className="size-6" />}
            title="还没有单词"
            action={
              <Link href="/upload" className="inline-flex h-10 px-4 items-center rounded-xl bg-accent text-on-accent text-sm font-medium">
                上传单词
              </Link>
            }
          />
        </Card>
      )}

      {words && words.length > 0 && (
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
            {q && (
              <button onClick={() => setQ("")} aria-label="清除" className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-3">
                <X className="size-4" />
              </button>
            )}
          </div>

          <div className="flex gap-2 overflow-x-auto thin-scroll -mx-4 px-4 pb-1">
            {(
              [
                ["all", "全部"],
                ["learning", "还要背"],
                ["known", "记住了"],
                ["unseen", "未学"],
              ] as [Filter, string][]
            ).map(([v, l]) => (
              <button
                key={v}
                onClick={() => setFilter(v)}
                className={cx(
                  "shrink-0 h-8 px-3 rounded-full text-[13px] border transition",
                  filter === v ? "bg-ink text-bg border-ink" : "bg-surface border-line text-ink-2",
                )}
              >
                {l} <span className="opacity-60 tabular-nums">{counts[v]}</span>
              </button>
            ))}
          </div>

          <div className="flex gap-2 items-center">
            <select
              value={group}
              onChange={(e) => setGroup(e.target.value)}
              className="input h-9 py-0 text-sm pr-7 flex-1 min-w-0"
              aria-label="分组"
            >
              <option value="">全部分组</option>
              {groupOrder.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
              className="input h-9 py-0 text-sm pr-7 flex-1 min-w-0"
              aria-label="排序"
            >
              <option value="added">最近添加</option>
              <option value="countAsc">次数 少→多</option>
              <option value="countDesc">次数 多→少</option>
              <option value="alpha">A → Z</option>
            </select>
            <button
              onClick={() => setView((v) => (v === "list" ? "group" : "list"))}
              aria-label={view === "list" ? "按分组显示" : "按列表显示"}
              title={view === "list" ? "按分组显示" : "按列表显示"}
              className={cx(
                "h-9 shrink-0 px-3 rounded-xl border text-sm inline-flex items-center gap-1.5 transition",
                view === "group" ? "bg-ink text-bg border-ink" : "bg-surface border-line text-ink-2",
              )}
            >
              <Layers className="size-4" /> 分组
            </button>
          </div>

          {shown.length === 0 ? (
            <p className="text-center text-sm text-ink-3 py-12">没有符合条件的单词</p>
          ) : sections ? (
            <div className="space-y-4">
              {sections.map((s) => {
                const all = s.words.every((w) => selected.has(w.id));
                return (
                  <section key={s.name}>
                    <div className="flex items-center justify-between px-1 mb-1.5">
                      <p className="text-[13px] font-medium text-ink-2">
                        {s.name} <span className="text-ink-3 font-normal">{s.words.length}</span>
                      </p>
                      {selecting && (
                        <button
                          onClick={() =>
                            setMany(
                              s.words.map((w) => w.id),
                              !all,
                            )
                          }
                          className="text-[12px] text-accent"
                        >
                          {all ? "取消本组" : "选择本组"}
                        </button>
                      )}
                    </div>
                    <Card className="overflow-hidden">
                      <ul className="divide-y divide-line">{s.words.map(row)}</ul>
                    </Card>
                  </section>
                );
              })}
            </div>
          ) : (
            <>
              <Card className="overflow-hidden">
                <ul className="divide-y divide-line">{shown.slice(0, limit).map(row)}</ul>
              </Card>
              {shown.length > limit && (
                <Button variant="ghost" className="w-full" onClick={() => setLimit((l) => l + PAGE)}>
                  显示更多（还有 {shown.length - limit} 个）
                </Button>
              )}
            </>
          )}
        </div>
      )}

      {/* 选择模式的操作栏 */}
      {selecting && (
        <div className="fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] md:bottom-0 md:left-56 z-30 px-4 pb-3 pt-2">
          <div className="max-w-3xl mx-auto rounded-2xl bg-surface border border-line shadow-card p-2 flex items-center gap-1">
            <button
              onClick={() =>
                setMany(
                  shown.map((w) => w.id),
                  !allShownSelected,
                )
              }
              className="h-10 px-2 rounded-xl text-sm text-ink-2 hover:bg-surface-2 shrink-0"
            >
              {allShownSelected ? "取消全选" : "全选"}
            </button>
            <span className="text-sm text-ink-3 tabular-nums flex-1 whitespace-nowrap">已选 {selected.size}</span>
            <button
              disabled={!selected.size}
              onClick={() => setConfirmDelete([...selected])}
              aria-label="删除所选"
              className="size-9 shrink-0 rounded-xl text-danger hover:bg-surface-2 flex items-center justify-center disabled:opacity-30"
            >
              <Trash2 className="size-[18px]" />
            </button>
            <Button
              variant="secondary"
              className="h-10 px-2.5 text-sm shrink-0"
              disabled={!selected.size}
              onClick={() => goPractice("/spell")}
            >
              拼写
            </Button>
            <Button
              variant="secondary"
              className="h-10 px-2.5 text-sm shrink-0"
              disabled={!selected.size}
              onClick={() => goPractice("/read?from=words")}
            >
              阅读
            </Button>
            <Button className="h-10 px-2.5 text-sm shrink-0" disabled={!selected.size} onClick={() => goPractice("/review")}>
              复习
            </Button>
          </div>
        </div>
      )}

      {/* 单词详情 */}
      <Sheet open={!!openId} onClose={() => setOpenId(null)} title={null}>
        {openId && (
          <div className="space-y-6">
            {openWordData?.content ? (
              <WordDetail word={openWordData} onExtraChange={(extra) => cache.patch(openId, { extra_examples: extra })} />
            ) : cache.errors[openId] ? (
              <ErrorNote msg={cache.errors[openId]} onRetry={() => cache.fetchIds([openId])} />
            ) : (
              <DetailSkeleton />
            )}
            {openBasic && (
              <div className="border-t border-line pt-4 space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-ink-3">出现次数</span>
                  <span className="tabular-nums">{openBasic.seen_count} 次</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-ink-3">标记</span>
                  <Segmented
                    value={openBasic.status}
                    onChange={(v) => setStatus(openBasic.id, v)}
                    options={[
                      { value: "learning", label: "还要背" },
                      { value: "known", label: "记住了" },
                    ]}
                  />
                </div>
                <Button variant="danger" className="w-full" onClick={() => setConfirmDelete([openBasic.id])}>
                  <Trash2 className="size-4" /> 删除这个词
                </Button>
              </div>
            )}
          </div>
        )}
      </Sheet>

      <Sheet open={!!confirmDelete} onClose={() => setConfirmDelete(null)} title="确认删除">
        <p className="text-[15px] text-ink-2">删除 {confirmDelete?.length} 个单词？它们的学习记录也会一起删除，无法恢复。</p>
        <div className="flex gap-2 mt-5">
          <Button variant="secondary" className="flex-1" onClick={() => setConfirmDelete(null)}>
            取消
          </Button>
          <Button variant="again" className="flex-1 !bg-danger" loading={deleting} onClick={() => confirmDelete && doDelete(confirmDelete)}>
            删除
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
