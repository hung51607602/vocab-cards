"use client";
import { Check, Pencil, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button, Card, ErrorNote, PageHeader, Spinner, cx } from "@/components/ui";
import { api, errMsg } from "@/lib/client/api";
import type { Memo } from "@/lib/types";

export default function MemoPage() {
  const [memos, setMemos] = useState<Memo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState("");

  const load = useCallback(async () => {
    try {
      setMemos((await api<{ memos: Memo[] }>("/api/memos")).memos);
      setError(null);
    } catch (e) {
      setError(errMsg(e));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function add() {
    if (!draft.trim()) return;
    setAdding(true);
    try {
      const r = await api<{ memo: Memo }>("/api/memos", { body: { content: draft } });
      setMemos((m) => [...(m ?? []), r.memo]);
      setDraft("");
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setAdding(false);
    }
  }

  async function update(id: string, patch: Partial<Memo>) {
    setMemos((m) => m?.map((x) => (x.id === id ? { ...x, ...patch } : x)) ?? m);
    try {
      await api(`/api/memos/${id}`, { method: "PATCH", body: patch });
    } catch (e) {
      setError(errMsg(e));
      load();
    }
  }

  async function remove(id: string) {
    setMemos((m) => m?.filter((x) => x.id !== id) ?? m);
    try {
      await api(`/api/memos/${id}`, { method: "DELETE" });
    } catch (e) {
      setError(errMsg(e));
      load();
    }
  }

  const open = memos?.filter((m) => !m.done) ?? [];
  const done = memos?.filter((m) => m.done) ?? [];

  const item = (m: Memo) => (
    <li key={m.id} className="flex items-start gap-3 px-4 py-3.5">
      <button
        onClick={() => update(m.id, { done: !m.done })}
        aria-label={m.done ? "标记为未完成" : "标记为完成"}
        className={cx(
          "mt-0.5 size-5 shrink-0 rounded-md border flex items-center justify-center transition",
          m.done ? "bg-good border-good text-white" : "border-ink-3/60 hover:border-accent",
        )}
      >
        {m.done && <Check className="size-3.5" strokeWidth={3} />}
      </button>
      {editing === m.id ? (
        <div className="flex-1 space-y-2">
          <textarea value={editText} onChange={(e) => setEditText(e.target.value)} rows={3} className="input text-[15px]" autoFocus />
          <div className="flex gap-2 justify-end">
            <Button variant="ghost" className="h-9 text-sm" onClick={() => setEditing(null)}>
              取消
            </Button>
            <Button
              className="h-9 text-sm"
              onClick={() => {
                if (editText.trim()) update(m.id, { content: editText.trim() });
                setEditing(null);
              }}
            >
              保存
            </Button>
          </div>
        </div>
      ) : (
        <>
          <p className={cx("flex-1 text-[15px] leading-relaxed whitespace-pre-line", m.done && "line-through text-ink-3")}>{m.content}</p>
          <div className="flex shrink-0 -mr-2">
            <button
              aria-label="编辑"
              onClick={() => {
                setEditing(m.id);
                setEditText(m.content);
              }}
              className="size-8 rounded-lg text-ink-3 hover:bg-surface-2 hover:text-ink flex items-center justify-center"
            >
              <Pencil className="size-4" />
            </button>
            <button
              aria-label="删除"
              onClick={() => remove(m.id)}
              className="size-8 rounded-lg text-ink-3 hover:bg-surface-2 hover:text-danger flex items-center justify-center"
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        </>
      )}
    </li>
  );

  return (
    <div className="pb-6">
      <PageHeader title="备忘录" sub="之后想开发的功能、想法，随时记下来" />
      <div className="space-y-4">
        {error && <ErrorNote msg={error} onRetry={load} />}
        <Card className="p-3">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) add();
            }}
            rows={2}
            placeholder="写下一个新想法…"
            className="w-full bg-transparent outline-none resize-none text-[15px] px-1 py-1 placeholder:text-ink-3"
          />
          <div className="flex justify-end">
            <Button className="h-9 text-sm" onClick={add} loading={adding} disabled={!draft.trim()}>
              添加
            </Button>
          </div>
        </Card>

        {!memos && !error && <Spinner className="py-10" />}
        {open.length > 0 && (
          <Card className="overflow-hidden">
            <ul className="divide-y divide-line">{open.map(item)}</ul>
          </Card>
        )}
        {done.length > 0 && (
          <div>
            <p className="text-[13px] text-ink-3 px-1 mb-2">已完成 {done.length}</p>
            <Card className="overflow-hidden">
              <ul className="divide-y divide-line">{done.map(item)}</ul>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
