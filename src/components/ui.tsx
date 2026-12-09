"use client";
import { Loader2, X } from "lucide-react";
import { useEffect } from "react";
import { createPortal } from "react-dom";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

type BtnVariant = "primary" | "secondary" | "ghost" | "good" | "again" | "danger";

const VARIANTS: Record<BtnVariant, string> = {
  primary: "bg-accent text-on-accent hover:brightness-110 active:brightness-95",
  secondary: "bg-surface text-ink border border-line hover:bg-surface-2",
  ghost: "text-ink-2 hover:bg-surface-2",
  good: "bg-good text-white hover:brightness-110",
  again: "bg-again text-white hover:brightness-110",
  danger: "bg-surface text-danger border border-line hover:bg-surface-2",
};

export function Button({
  variant = "primary",
  loading,
  className,
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; loading?: boolean }) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-xl px-4 h-11 text-[15px] font-medium transition select-none disabled:opacity-50",
        VARIANTS[variant],
        className,
      )}
    >
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

export function Card({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...rest} className={cx("rounded-2xl bg-surface border border-line", className)}>
      {children}
    </div>
  );
}

export function Spinner({ className, label }: { className?: string; label?: string }) {
  return (
    <div className={cx("flex items-center justify-center gap-2 text-ink-3 text-sm", className)}>
      <Loader2 className="size-5 animate-spin" />
      {label}
    </div>
  );
}

export function PageHeader({ title, sub, right }: { title: string; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <header className="flex items-end justify-between gap-3 pt-6 pb-4">
      <div>
        <h1 className="text-[26px] font-semibold tracking-tight">{title}</h1>
        {sub && <p className="text-sm text-ink-3 mt-0.5">{sub}</p>}
      </div>
      {right}
    </header>
  );
}

export function ErrorNote({ msg, onRetry }: { msg: string; onRetry?: () => void }) {
  return (
    <div className="rounded-xl bg-again-soft text-again text-sm px-4 py-3 flex items-center justify-between gap-3">
      <span>{msg}</span>
      {onRetry && (
        <button onClick={onRetry} className="font-medium underline underline-offset-2 shrink-0">
          重试
        </button>
      )}
    </div>
  );
}

export function Empty({ icon, title, sub, action }: { icon: React.ReactNode; title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center py-16 px-6">
      <div className="size-14 rounded-2xl bg-surface-2 text-ink-3 flex items-center justify-center mb-4">{icon}</div>
      <p className="font-medium">{title}</p>
      {sub && <p className="text-sm text-ink-3 mt-1 max-w-xs">{sub}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** 底部弹出面板（手机）/ 居中对话框（电脑） */
/**
 * 底部弹出面板（手机）/ 居中对话框（电脑）
 * peek：阅读时用的轻量版——背景不变暗不模糊、高度较矮、电脑上从右侧滑出，不挡住正在读的文章
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  peek,
}: {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  peek?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    if (!peek) document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose, peek]);
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div
      data-no-flip
      onClick={(e) => e.stopPropagation()}
      className={cx(
        "fixed inset-0 z-50 flex items-end justify-center",
        peek ? "md:items-stretch md:justify-end pointer-events-none" : "md:items-center",
      )}
      role="dialog"
      aria-modal="true"
    >
      {/* peek 模式没有遮罩：可以继续滚动、直接点其他词 */}
      {!peek && <div className="absolute inset-0 bg-black/35 backdrop-blur-[2px] fade-up" onClick={onClose} />}
      <div
        className={cx(
          "relative w-full bg-surface rounded-t-3xl shadow-card flex flex-col fade-up safe-bottom",
          peek
            ? "pointer-events-auto border-t border-line max-h-[62dvh] md:max-h-none md:h-full md:w-[440px] md:rounded-none md:rounded-l-3xl md:border-l md:border-t-0"
            : "md:max-w-lg max-h-[88dvh] md:rounded-3xl",
        )}
      >
        <div className={cx("flex items-center justify-between px-5 pt-4", peek ? "pb-0" : "pb-2")}>
          <div className="font-semibold text-[17px]">{title}</div>
          <button
            onClick={onClose}
            aria-label="关闭"
            className="size-9 -mr-2 rounded-full flex items-center justify-center text-ink-3 hover:bg-surface-2"
          >
            <X className="size-5" />
          </button>
        </div>
        <div className={cx("overflow-y-auto thin-scroll px-5 overscroll-contain", footer ? "pb-4" : "pb-6", peek && "flex-1")}>
          {children}
        </div>
        {footer && <div className="px-5 pt-3 pb-4 border-t border-line">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  className,
  full,
}: {
  value: T;
  options: { value: T; label: React.ReactNode }[];
  onChange: (v: T) => void;
  className?: string;
  full?: boolean; // 撑满整行，选项平均分
}) {
  return (
    <div className={cx(full ? "flex w-full" : "inline-flex", "rounded-xl bg-surface-2 p-1 gap-1", className)}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          onClick={() => onChange(o.value)}
          className={cx(
            "px-3 h-8 rounded-lg text-sm transition whitespace-nowrap",
            full && "flex-1",
            o.value === value ? "bg-surface text-ink shadow-sm font-medium" : "text-ink-2",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx("relative w-11 h-6.5 rounded-full transition shrink-0", checked ? "bg-accent" : "bg-ink-3/40")}
    >
      <span className={cx("absolute top-0.5 size-5.5 rounded-full bg-white shadow transition-all", checked ? "left-5" : "left-0.5")} />
    </button>
  );
}
