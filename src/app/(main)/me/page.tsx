"use client";
import { ChevronRight, LogOut, NotebookPen, Settings } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useMe } from "@/components/MeProvider";
import { Card, ErrorNote, PageHeader, Spinner } from "@/components/ui";
import { api, errMsg } from "@/lib/client/api";
import { supabaseBrowser } from "@/lib/supabase/browser";
import type { Stats } from "@/lib/types";

const WEEK = ["日", "一", "二", "三", "四", "五", "六"];

export default function MePage() {
  const { profile, demo } = useMe();
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      setStats(await api<Stats>(`/api/stats?tz=${encodeURIComponent(tz)}`));
      setError(null);
    } catch (e) {
      setError(errMsg(e));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function logout() {
    await supabaseBrowser().auth.signOut();
    window.location.href = "/login";
  }

  const max = Math.max(1, ...(stats?.daily.map((d) => d.n) ?? [1]));

  return (
    <div className="pb-6">
      <PageHeader title="我的" sub={profile?.username ?? undefined} />
      {error && <ErrorNote msg={error} onRetry={load} />}
      {!stats && !error && <Spinner className="py-16" />}

      {stats && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {[
              { n: stats.total, l: "总词数", c: "text-ink" },
              { n: stats.seen, l: "已学过", c: "text-accent" },
              { n: stats.known, l: "记住了", c: "text-good" },
              { n: stats.learning, l: "还要背", c: "text-again" },
            ].map((x) => (
              <Card key={x.l} className="p-4">
                <p className="text-[13px] text-ink-3">{x.l}</p>
                <p className={`text-[28px] font-semibold tabular-nums mt-1 ${x.c}`}>{x.n}</p>
              </Card>
            ))}
          </div>

          <Card className="p-5">
            <div className="flex items-baseline justify-between">
              <p className="font-medium">最近 7 天</p>
              <p className="text-[13px] text-ink-3">今天看了 {stats.today} 张卡</p>
            </div>
            <div className="mt-5 flex items-end justify-between gap-2 h-32">
              {stats.daily.map((d, i) => {
                const isToday = i === stats.daily.length - 1;
                const date = new Date(`${d.day}T12:00:00`);
                return (
                  <div key={d.day} className="flex-1 flex flex-col items-center gap-1.5 h-full">
                    <span className="text-[11px] text-ink-3 tabular-nums">{d.n || ""}</span>
                    <div className="flex-1 w-full flex items-end">
                      <div
                        className={`w-full rounded-md ${isToday ? "bg-accent" : "bg-accent/30"}`}
                        style={{ height: `${Math.max(d.n ? 6 : 2, (d.n / max) * 100)}%` }}
                      />
                    </div>
                    <span className={`text-[11px] ${isToday ? "text-ink font-medium" : "text-ink-3"}`}>
                      {isToday ? "今天" : WEEK[date.getDay()]}
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>

          {stats.hardest.length > 0 && (
            <Card className="p-5">
              <p className="font-medium">最常忘的词</p>
              <p className="text-[12px] text-ink-3 mt-0.5">出现很多次但仍标记「还要背」</p>
              <ul className="mt-3 divide-y divide-line">
                {stats.hardest.map((w) => (
                  <li key={w.id} className="flex items-center justify-between py-2.5 gap-3">
                    <div className="min-w-0">
                      <p className="font-word text-[16px]">{w.term}</p>
                      <p className="text-[12px] text-ink-3 truncate">{w.summary}</p>
                    </div>
                    <span className="text-[12px] text-ink-3 tabular-nums shrink-0">×{w.seen_count}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card className="overflow-hidden divide-y divide-line">
            {[
              { href: "/memo", icon: NotebookPen, label: "备忘录", sub: "之后要开发的功能和想法" },
              { href: "/settings", icon: Settings, label: "设置", sub: "每组词数、发音、例句场景、AI" },
            ].map((x) => (
              <Link key={x.href} href={x.href} className="flex items-center gap-3 px-4 py-3.5 hover:bg-surface-2/60">
                <x.icon className="size-5 text-ink-3" />
                <div className="flex-1">
                  <p className="text-[15px]">{x.label}</p>
                  <p className="text-[12px] text-ink-3">{x.sub}</p>
                </div>
                <ChevronRight className="size-4 text-ink-3" />
              </Link>
            ))}
            {!demo && (
              <button onClick={logout} className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-surface-2/60 text-left">
                <LogOut className="size-5 text-ink-3" />
                <span className="text-[15px] text-danger">退出登录</span>
              </button>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
