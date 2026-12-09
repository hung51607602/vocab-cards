"use client";
import {
  BookOpen,
  BookOpenText,
  ChartNoAxesColumn,
  Keyboard,
  ListChecks,
  NotebookPen,
  Plus,
  RotateCcw,
  Settings,
  User,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "./ui";
import { useMe } from "./MeProvider";

const FOCUS_ROUTES = ["/learn", "/review/session", "/spell/session", "/read/"];

const TABS = [
  { href: "/", label: "学习", icon: BookOpen, match: (p: string) => p === "/" || p.startsWith("/spell") || p.startsWith("/read") },
  { href: "/review", label: "复习", icon: RotateCcw, match: (p: string) => p.startsWith("/review") },
  { href: "/upload", label: "上传", icon: Plus, match: (p: string) => p.startsWith("/upload"), center: true },
  { href: "/words", label: "单词表", icon: ListChecks, match: (p: string) => p.startsWith("/words") },
  { href: "/me", label: "我的", icon: User, match: (p: string) => ["/me", "/memo", "/settings"].some((x) => p.startsWith(x)) },
];

const SIDE = [
  { href: "/", label: "背单词", icon: BookOpen, match: (p: string) => p === "/" },
  { href: "/spell", label: "拼写", icon: Keyboard, match: (p: string) => p.startsWith("/spell") },
  { href: "/review", label: "复习", icon: RotateCcw, match: (p: string) => p.startsWith("/review") },
  { href: "/read", label: "阅读", icon: BookOpenText, match: (p: string) => p.startsWith("/read") },
  { href: "/words", label: "单词表", icon: ListChecks, match: (p: string) => p.startsWith("/words") },
  { href: "/upload", label: "上传单词", icon: Plus, match: (p: string) => p.startsWith("/upload") },
  { href: "/me", label: "统计", icon: ChartNoAxesColumn, match: (p: string) => p === "/me" },
  { href: "/memo", label: "备忘录", icon: NotebookPen, match: (p: string) => p.startsWith("/memo") },
  { href: "/settings", label: "设置", icon: Settings, match: (p: string) => p.startsWith("/settings") },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const focus = FOCUS_ROUTES.some((r) => pathname.startsWith(r));
  const { demo } = useMe();

  if (focus) return <div className="min-h-dvh">{children}</div>;

  return (
    <div className="min-h-dvh md:flex">
      {/* 电脑：左侧导航 */}
      <aside className="hidden md:flex md:flex-col w-56 shrink-0 border-r border-line px-3 py-6 sticky top-0 h-dvh">
        <Link href="/" className="flex items-center gap-2.5 px-3 mb-8">
          <span className="size-8 rounded-lg bg-accent text-on-accent flex items-center justify-center font-word font-bold text-sm">
            Aa
          </span>
          <span className="font-semibold">背单词</span>
        </Link>
        <nav className="flex flex-col gap-0.5">
          {SIDE.map((t) => {
            const active = t.match(pathname);
            return (
              <Link
                key={t.href}
                href={t.href}
                className={cx(
                  "flex items-center gap-3 rounded-xl px-3 h-10 text-[15px] transition",
                  active ? "bg-surface text-ink font-medium shadow-sm border border-line" : "text-ink-2 hover:bg-surface-2",
                )}
              >
                <t.icon className={cx("size-[18px]", active ? "text-accent" : "")} />
                {t.label}
              </Link>
            );
          })}
        </nav>
        {demo && <p className="mt-auto px-3 text-xs text-ink-3">演示模式 · 数据只保存在本机</p>}
      </aside>

      <main className="flex-1 min-w-0 pb-[calc(76px+env(safe-area-inset-bottom))] md:pb-10">
        <div className="mx-auto max-w-3xl px-4 md:px-8">{children}</div>
      </main>

      {/* 手机：底部导航 */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-surface/90 backdrop-blur-xl border-t border-line safe-bottom">
        <div className="grid grid-cols-5 h-16">
          {TABS.map((t) => {
            const active = t.match(pathname);
            if (t.center)
              return (
                <Link key={t.href} href={t.href} className="flex items-center justify-center" aria-label={t.label}>
                  <span
                    className={cx(
                      "size-12 rounded-2xl flex items-center justify-center shadow-card transition",
                      active ? "bg-ink text-bg" : "bg-accent text-on-accent",
                    )}
                  >
                    <t.icon className="size-6" strokeWidth={2.4} />
                  </span>
                </Link>
              );
            return (
              <Link
                key={t.href}
                href={t.href}
                className={cx(
                  "flex flex-col items-center justify-center gap-1 text-[11px]",
                  active ? "text-accent font-medium" : "text-ink-3",
                )}
              >
                <t.icon className="size-[22px]" strokeWidth={active ? 2.2 : 1.8} />
                {t.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
