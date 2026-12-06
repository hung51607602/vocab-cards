"use client";
import { useCallback, useRef, useState } from "react";
import type { UserWordFull } from "../types";
import { api, errMsg } from "./api";

/**
 * 单词卡内容的前端缓存：按需加载，并提前加载后面几张卡（AI 生成需要几秒）。
 */
export function useWordContents() {
  const [words, setWords] = useState<Record<string, UserWordFull>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState<Record<string, boolean>>({});
  const inflight = useRef(new Set<string>());
  const known = useRef<Record<string, UserWordFull>>({});

  const fetchIds = useCallback(async (ids: string[]) => {
    const todo = ids.filter((id) => !inflight.current.has(id) && !known.current[id]?.content);
    if (!todo.length) return;
    todo.forEach((id) => inflight.current.add(id));
    setLoading((l) => ({ ...l, ...Object.fromEntries(todo.map((id) => [id, true])) }));
    setErrors((e) => {
      const n = { ...e };
      todo.forEach((id) => delete n[id]);
      return n;
    });
    // 每次请求最多 3 个，几个请求并行，第一张卡最快出来
    const parts: string[][] = [];
    for (let i = 0; i < todo.length; i += 3) parts.push(todo.slice(i, i + 3));
    await Promise.all(
      parts.map(async (part) => {
        try {
          const r = await api<{ words: UserWordFull[]; errors: Record<string, string> }>("/api/words/content", { body: { ids: part } });
          for (const w of r.words) known.current[w.id] = w;
          setWords((s) => ({ ...s, ...Object.fromEntries(r.words.map((w) => [w.id, w])) }));
          const missing = part.filter((id) => !r.words.find((w) => w.id === id));
          const errs = { ...r.errors, ...Object.fromEntries(missing.map((id) => [id, "这个单词已被删除"])) };
          if (Object.keys(errs).length) setErrors((e) => ({ ...e, ...errs }));
        } catch (e) {
          setErrors((s) => ({ ...s, ...Object.fromEntries(part.map((id) => [id, errMsg(e)])) }));
        } finally {
          part.forEach((id) => inflight.current.delete(id));
          setLoading((l) => {
            const n = { ...l };
            part.forEach((id) => delete n[id]);
            return n;
          });
        }
      }),
    );
  }, []);

  /** 先不生成，只取回已有的内容（单词本身、已缓存的释义），用于显示卡片正面 */
  const loadBasic = useCallback(async (ids: string[]) => {
    const all: UserWordFull[] = [];
    for (let i = 0; i < ids.length; i += 50) {
      const r = await api<{ words: UserWordFull[] }>("/api/words/content", { body: { ids: ids.slice(i, i + 50), generate: false } });
      all.push(...r.words);
    }
    for (const w of all) known.current[w.id] = w;
    setWords((s) => ({ ...s, ...Object.fromEntries(all.map((w) => [w.id, w])) }));
    return all;
  }, []);

  const patch = useCallback((id: string, p: Partial<UserWordFull>) => {
    if (known.current[id]) known.current[id] = { ...known.current[id], ...p };
    setWords((s) => (s[id] ? { ...s, [id]: { ...s[id], ...p } } : s));
  }, []);

  return { words, errors, loading, fetchIds, loadBasic, patch };
}
