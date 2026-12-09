import "server-only";
import { aiGuard, aiJson } from "../ai/provider";
import { mockAssign, mockContent, mockFullGroup } from "../ai/mock";
import { assignGroupPrompt, contentPrompt, fullGroupPrompt } from "../ai/prompts";
import type { Store } from "../store/types";
import type { ActiveBatch, GroupMethod, Grouping, Profile, UserWord, UserWordFull } from "../types";
import { chunk, sanitizeContent, summarize } from "../util";

// ================= 卡片内容 =================

/** 生成一个词（或词组）的卡片内容并存入共享词条表 */
async function generateEntry(store: Store, profile: Profile, term: string) {
  await aiGuard(store);
  const raw = await aiJson(profile.settings.aiProvider, contentPrompt(term), () => mockContent(term));
  const content = sanitizeContent(term, raw);
  if (!content) throw new Error("AI 返回的内容不完整");
  const summary = summarize(content);
  await store.saveEntry(term, content, summary);
  return { content, summary };
}

/** 并行执行（最多 4 个同时） */
async function pool<T>(items: T[], fn: (item: T) => Promise<void>) {
  const queue = [...items];
  const worker = async () => {
    while (queue.length) await fn(queue.shift()!);
  };
  await Promise.all(Array.from({ length: Math.min(4, items.length) }, worker));
}

/** 给缺少内容的单词调用 AI 生成，结果存入共享词条表 */
export async function ensureContent(store: Store, profile: Profile, words: UserWordFull[]) {
  const errors: Record<string, string> = {};
  await pool(
    words.filter((w) => !w.content),
    async (w) => {
      try {
        const r = await generateEntry(store, profile, w.term);
        w.content = r.content;
        w.summary = r.summary;
      } catch (e) {
        errors[w.id] = e instanceof Error ? e.message : "生成失败";
      }
    },
  );
  return errors;
}

/** 按词条取卡片内容（不要求在词库里）；generate=true 时缺的会即时生成 */
export async function ensureEntries(store: Store, profile: Profile, terms: string[], generate: boolean) {
  const contents = await store.getEntries(terms);
  const errors: Record<string, string> = {};
  if (generate) {
    await pool(
      terms.filter((t) => !contents[t]),
      async (t) => {
        try {
          contents[t] = (await generateEntry(store, profile, t)).content;
        } catch (e) {
          errors[t] = e instanceof Error ? e.message : "生成失败";
        }
      },
    );
  }
  return { contents, errors };
}

// ================= 分组 =================

const FULL_EVERY_WORDS = 100;
const FULL_EVERY_DAYS = 14;

function needFullRegroup(g: Grouping, total: number) {
  if (!g.method || !g.groups?.length || !g.at) return true;
  if (total - (g.countAt ?? 0) >= FULL_EVERY_WORDS) return true;
  const days = (Date.now() - new Date(g.at).getTime()) / 86400000;
  return days >= FULL_EVERY_DAYS;
}

const key = (s: string) => s.trim().toLowerCase();

export async function runGrouping(store: Store, opts: { force?: boolean } = {}) {
  const profile = await store.getProfile();
  const words = await store.listWords();
  const g = profile.grouping ?? {};
  if (!words.length) return { mode: "none" as const, grouping: g };

  const byTerm = new Map(words.map((w) => [key(w.term), w]));
  const untagged = words.filter((w) => !w.tags.length);

  if (opts.force || needFullRegroup(g, words.length)) {
    const allowed: GroupMethod[] = words.length < 150 ? ["scene", "theme"] : ["scene", "theme", "synonym", "function"];
    const previous = g.method;
    let method: GroupMethod | undefined;
    const groupOrder: string[] = [];
    const primary = new Map<string, string>();
    const also = new Map<string, string>();

    for (const part of chunk(words, 300)) {
      await aiGuard(store);
      const items = part.map((w) => ({ term: w.term, zh: w.summary }));
      const p = method ? fullGroupPrompt(items, [method]) : fullGroupPrompt(items, allowed, previous);
      const res = await aiJson(profile.settings.aiProvider, p, () =>
        mockFullGroup(
          part.map((w) => w.term),
          method ?? allowed.find((m) => m !== previous) ?? "scene",
        ),
      );
      if (!method) method = allowed.includes(res.method) ? res.method : allowed[0];
      for (const grp of res.groups ?? []) {
        const name =
          String(grp.name ?? "")
            .trim()
            .slice(0, 12) || "其他";
        if (!groupOrder.includes(name)) groupOrder.push(name);
        for (const t of grp.words ?? []) {
          const w = byTerm.get(key(String(t)));
          if (w && !primary.has(w.id)) primary.set(w.id, name);
        }
      }
      for (const [t, name] of Object.entries(res.also ?? {})) {
        const w = byTerm.get(key(t));
        if (w && typeof name === "string" && name.trim()) also.set(w.id, name.trim().slice(0, 12));
      }
    }

    const tags = words.map((w) => {
      const p = primary.get(w.id) ?? "其他";
      const a = also.get(w.id);
      return { id: w.id, tags: a && a !== p && groupOrder.includes(a) ? [p, a] : [p] };
    });
    if (tags.some((t) => t.tags[0] === "其他") && !groupOrder.includes("其他")) groupOrder.push("其他");
    await store.setTags(tags);
    const grouping: Grouping = {
      method: method ?? "scene",
      groups: groupOrder,
      at: new Date().toISOString(),
      countAt: words.length,
      history: [...(g.history ?? []), method ?? "scene"].slice(-6),
    };
    await store.updateProfile({ grouping });
    return { mode: "full" as const, grouping };
  }

  if (!untagged.length) return { mode: "none" as const, grouping: g };

  const groupOrder = [...(g.groups ?? [])];
  const tags: { id: string; tags: string[] }[] = [];
  for (const part of chunk(untagged, 200)) {
    await aiGuard(store);
    const res = await aiJson(
      profile.settings.aiProvider,
      assignGroupPrompt(
        part.map((w) => ({ term: w.term, zh: w.summary })),
        groupOrder,
        g.method ?? "scene",
      ),
      () =>
        mockAssign(
          part.map((w) => w.term),
          groupOrder,
        ),
    );
    const assign = new Map(Object.entries(res.assign ?? {}).map(([t, n]) => [key(t), String(n).trim().slice(0, 12)]));
    for (const w of part) {
      const name = assign.get(key(w.term)) || "其他";
      if (!groupOrder.includes(name)) groupOrder.push(name);
      tags.push({ id: w.id, tags: [name] });
    }
  }
  await store.setTags(tags);
  const grouping: Grouping = { ...g, groups: groupOrder };
  await store.updateProfile({ grouping });
  return { mode: "incremental" as const, grouping };
}

// ================= Batch =================

/** 未学过的词，按分组顺序排好（同组的词放在一起） */
export function orderUnseen(words: UserWord[], grouping: Grouping, exclude: Set<string> = new Set()) {
  const idx = new Map((grouping.groups ?? []).map((n, i) => [n, i]));
  return words
    .filter((w) => w.seen_count === 0 && !exclude.has(w.id))
    .sort((a, b) => {
      const ga = idx.get(a.tags[0]) ?? 1e9;
      const gb = idx.get(b.tags[0]) ?? 1e9;
      if (ga !== gb) return ga - gb;
      return a.created_at.localeCompare(b.created_at);
    });
}

export function groupsOf(words: UserWord[]) {
  const out: string[] = [];
  for (const w of words) if (w.tags[0] && !out.includes(w.tags[0])) out.push(w.tags[0]);
  return out;
}

/** 校验进行中的 batch（单词可能已被删除） */
export function validBatch(b: ActiveBatch | null, words: UserWord[]): ActiveBatch | null {
  if (!b) return null;
  const exists = new Set(words.map((w) => w.id));
  const before = b.ids.slice(0, b.position).filter((id) => exists.has(id)).length;
  const ids = b.ids.filter((id) => exists.has(id));
  if (!ids.length || before >= ids.length) return null;
  return { ...b, ids, position: before };
}

export function nextBatchPreview(words: UserWord[], profile: Profile, active: ActiveBatch | null) {
  const exclude = new Set(active?.ids ?? []);
  const list = orderUnseen(words, profile.grouping, exclude).slice(0, profile.settings.batchSize);
  return { count: list.length, groups: groupsOf(list) };
}
