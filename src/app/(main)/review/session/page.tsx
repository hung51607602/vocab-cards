"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FlashSession } from "@/components/FlashSession";
import { Button, Spinner } from "@/components/ui";
import { loadIds } from "@/lib/client/session";

export default function ReviewSessionPage() {
  const router = useRouter();
  const [ids, setIds] = useState<string[] | null>(null);

  useEffect(() => {
    const list = loadIds("reviewSession");
    if (!list.length) router.replace("/review");
    else setIds(list);
  }, [router]);

  if (!ids) return <Spinner className="h-dvh" />;
  return (
    <FlashSession
      ids={ids}
      mode="review"
      title="复习"
      onExit={() => router.push("/review")}
      onFinish={() => (
        <>
          <Button onClick={() => router.push("/review")}>再来一组</Button>
          <Button variant="ghost" onClick={() => router.push("/")}>
            回首页
          </Button>
        </>
      )}
    />
  );
}
