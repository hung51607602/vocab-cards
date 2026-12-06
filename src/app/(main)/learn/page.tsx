"use client";
import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlashSession } from "@/components/FlashSession";
import { Button, ErrorNote, Spinner } from "@/components/ui";
import { api, errMsg } from "@/lib/client/api";
import type { ActiveBatch } from "@/lib/types";

export default function LearnPage() {
  const router = useRouter();
  const [batch, setBatch] = useState<ActiveBatch | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nextLoading, setNextLoading] = useState(false);
  const [sessionKey, setSessionKey] = useState(0);
  const [hasNext, setHasNext] = useState<boolean | null>(null);

  const start = useCallback(async () => {
    setError(null);
    try {
      const r = await api<{ batch: ActiveBatch }>("/api/batch", { body: { action: "start" } });
      setBatch(r.batch);
      setSessionKey((k) => k + 1);
    } catch (e) {
      setError(errMsg(e));
    }
  }, []);

  useEffect(() => {
    start();
  }, [start]);

  const completing = useRef<Promise<unknown>>(Promise.resolve());
  const complete = useCallback(() => {
    // 稍等片刻，让最后一张卡的记录先保存
    setHasNext(null);
    completing.current = new Promise((r) => setTimeout(r, 300))
      .then(() => api("/api/batch", { body: { action: "complete" } }))
      .then(() => api<{ next: { count: number } }>("/api/batch"))
      .then((r) => setHasNext(r.next.count > 0))
      .catch(() => setHasNext(true));
  }, []);

  if (error)
    return (
      <div className="max-w-md mx-auto p-6 pt-24 space-y-4">
        <ErrorNote msg={error} onRetry={start} />
        <Button variant="secondary" className="w-full" onClick={() => router.push("/")}>
          回首页
        </Button>
      </div>
    );
  if (!batch) return <Spinner className="h-dvh" label="正在准备这一组单词…" />;

  return (
    <FlashSession
      key={sessionKey}
      ids={batch.ids}
      startIndex={batch.position}
      mode="learn"
      title={`第 ${batch.number} 个 batch`}
      onExit={() => router.push("/")}
      onComplete={complete}
      onFinish={() => (
        <>
          {hasNext === false ? (
            <Button onClick={() => router.push("/review")}>新词都学完了，去复习</Button>
          ) : (
            <Button
              loading={nextLoading || hasNext === null}
              onClick={async () => {
                setNextLoading(true);
                await completing.current;
                setBatch(null);
                await start();
                setNextLoading(false);
              }}
            >
              下一个 batch <ArrowRight className="size-4" />
            </Button>
          )}
          <Button variant="ghost" onClick={() => router.push("/")}>
            回首页
          </Button>
        </>
      )}
    />
  );
}
