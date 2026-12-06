"use client";
import { Keyboard } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Button, Card, Empty, ErrorNote, PageHeader, Segmented, Spinner } from "@/components/ui";
import { api, errMsg } from "@/lib/client/api";
import { loadIds, saveIds } from "@/lib/client/session";
import type { UserWord } from "@/lib/types";
import { shuffle } from "@/lib/util";

type Source = "recent" | "learning" | "all" | "selection";

export default function SpellSetupPage() {
  const router = useRouter();
  const [words, setWords] = useState<UserWord[] | null>(null);
  const [selection, setSelection] = useState<string[]>([]);
  const [source, setSource] = useState<Source>("recent");
  const [count, setCount] = useState(20);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSelection(loadIds("reviewSelection"));
    api<{ words: UserWord[] }>("/api/words")
      .then((r) => setWords(r.words))
      .catch((e) => setError(errMsg(e)));
  }, []);

  const pools = useMemo(() => {
    const seen = (words ?? []).filter((w) => w.seen_count > 0);
    const sel = new Set(selection);
    return {
      recent: [...seen].sort((a, b) => (b.last_seen_at ?? "").localeCompare(a.last_seen_at ?? "")),
      learning: seen.filter((w) => w.status === "learning"),
      all: seen,
      selection: (words ?? []).filter((w) => sel.has(w.id)),
    } satisfies Record<Source, UserWord[]>;
  }, [words, selection]);

  function start() {
    const pool = pools[source];
    const picked = source === "recent" ? shuffle(pool.slice(0, count)) : shuffle(pool).slice(0, count);
    saveIds(
      "spellSession",
      picked.map((w) => w.id),
    );
    router.push("/spell/session");
  }

  const options: { value: Source; label: string }[] = [
    { value: "recent", label: "最近学的" },
    { value: "learning", label: "还要背" },
    { value: "all", label: "全部" },
    ...(selection.length ? [{ value: "selection" as Source, label: "自选范围" }] : []),
  ];
  const available = pools[source].length;

  return (
    <div>
      <PageHeader title="拼写练习" sub="听发音，写出单词。拼错的词会自动标记为「还要背」" />
      {error && <ErrorNote msg={error} />}
      {!words && !error && <Spinner className="py-20" />}
      {words && pools.all.length === 0 && (
        <Card>
          <Empty
            icon={<Keyboard className="size-6" />}
            title="还没有学过的词"
            sub="先在「学习」里背一组单词，再来练拼写。"
            action={
              <Link href="/" className="inline-flex h-10 px-4 items-center rounded-xl bg-accent text-on-accent text-sm font-medium">
                去背单词
              </Link>
            }
          />
        </Card>
      )}
      {words && pools.all.length > 0 && (
        <Card className="p-5 space-y-5">
          <div className="space-y-2">
            <p className="text-[13px] text-ink-3">练哪些词</p>
            <Segmented value={source} onChange={setSource} options={options} className="flex-wrap" />
            <p className="text-[12px] text-ink-3">共 {available} 个可选</p>
          </div>
          <div className="space-y-2">
            <p className="text-[13px] text-ink-3">数量</p>
            <Segmented value={count} onChange={setCount} options={[10, 20, 30].map((n) => ({ value: n, label: `${n}` }))} />
          </div>
          <Button className="w-full" disabled={!available} onClick={start}>
            开始拼写（{Math.min(count, available)} 个）
          </Button>
        </Card>
      )}
    </div>
  );
}
