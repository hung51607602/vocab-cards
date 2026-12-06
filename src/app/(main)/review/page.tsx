"use client";
import { ListChecks, RotateCcw, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Card, ErrorNote, PageHeader, Segmented } from "@/components/ui";
import { api, errMsg } from "@/lib/client/api";
import { clearIds, loadIds, saveIds } from "@/lib/client/session";

export default function ReviewPage() {
  const router = useRouter();
  const [selection, setSelection] = useState<string[]>([]);
  const [scope, setScope] = useState<"all" | "learning">("all");
  const [count, setCount] = useState(20);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSelection(loadIds("reviewSelection"));
  }, []);

  async function start(ids?: string[]) {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ ids: string[] }>("/api/review", { body: ids ? { ids } : { scope, count } });
      saveIds("reviewSession", r.ids);
      router.push("/review/session");
    } catch (e) {
      setError(errMsg(e));
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader title="复习" sub="出现次数越少、标记「还要背」的词，会越常出现" />
      <div className="space-y-4">
        {error && <ErrorNote msg={error} />}

        {selection.length > 0 && (
          <Card className="p-5 border-accent/40">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm text-accent font-medium flex items-center gap-1.5">
                  <ListChecks className="size-4" /> 自选范围
                </p>
                <p className="text-[17px] font-semibold mt-1.5">单词表里选了 {selection.length} 个词</p>
              </div>
              <button
                onClick={() => {
                  clearIds("reviewSelection");
                  setSelection([]);
                }}
                aria-label="清除自选范围"
                className="size-8 rounded-full text-ink-3 hover:bg-surface-2 flex items-center justify-center"
              >
                <X className="size-4" />
              </button>
            </div>
            <Button className="w-full mt-4" loading={busy} onClick={() => start(selection)}>
              复习这 {selection.length} 个词
            </Button>
          </Card>
        )}

        <Card className="p-5 space-y-5">
          <p className="font-medium flex items-center gap-2">
            <RotateCcw className="size-4 text-ink-3" /> 自动挑选
          </p>
          <div className="space-y-2">
            <p className="text-[13px] text-ink-3">范围</p>
            <Segmented
              value={scope}
              onChange={setScope}
              options={[
                { value: "all", label: "全部学过的" },
                { value: "learning", label: "只看还要背" },
              ]}
            />
          </div>
          <div className="space-y-2">
            <p className="text-[13px] text-ink-3">数量</p>
            <Segmented value={count} onChange={setCount} options={[10, 20, 30, 50].map((n) => ({ value: n, label: `${n}` }))} />
          </div>
          <Button className="w-full" variant={selection.length ? "secondary" : "primary"} loading={busy} onClick={() => start()}>
            开始复习
          </Button>
        </Card>

        <p className="text-[13px] text-ink-3 text-center">
          想复习特定的词？去{" "}
          <Link href="/words" className="text-accent">
            单词表
          </Link>{" "}
          勾选范围
        </p>
      </div>
    </div>
  );
}
