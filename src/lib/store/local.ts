import "server-only";
import { promises as fs } from "fs";
import path from "path";
import {
  DEFAULT_SETTINGS,
  type Article,
  type ArticleSummary,
  type ContextNote,
  type SentenceNote,
  type ExtraExample,
  type Memo,
  type Profile,
  type Stats,
  type UserWord,
  type UserWordFull,
  type ViewMode,
  type ViewResult,
  type WordContent,
  type WordStatus,
} from "../types";
import { dayKey, lastNDays } from "../util";
import type { ProfilePatch, Store } from "./types";

/**
 * 演示模式：数据存在项目目录下 .data/demo.json，不需要数据库，方便本地试用。
 * 线上部署请使用 Supabase。
 */
interface DB {
  profile: Omit<Profile, "id" | "username">;
  entries: Record<string, { content: WordContent | null; summary: string | null }>;
  words: (UserWord & { extra_examples: ExtraExample[] })[];
  logs: { id: string; mode: ViewMode; result: ViewResult | null; at: string }[];
  memos: Memo[];
  usage: Record<string, number>;
  articles?: Article[];
}

const FILE = path.join(process.cwd(), ".data", "demo.json");
let cache: DB | null = null;
let writing: Promise<void> = Promise.resolve();

function empty(): DB {
  return {
    profile: { display_name: "演示用户", settings: DEFAULT_SETTINGS, grouping: {}, active_batch: null, batches_done: 0 },
    entries: {},
    words: [],
    logs: [],
    memos: [],
    usage: {},
  };
}

async function load(): Promise<DB> {
  if (cache) return cache;
  try {
    cache = JSON.parse(await fs.readFile(FILE, "utf8")) as DB;
  } catch {
    cache = empty();
  }
  return cache;
}

async function save() {
  const data = JSON.stringify(cache);
  writing = writing.then(async () => {
    await fs.mkdir(path.dirname(FILE), { recursive: true });
    await fs.writeFile(FILE, data);
  });
  await writing;
}

const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

export class LocalStore implements Store {
  userId = "demo";
  username = "demo";

  async getProfile(): Promise<Profile> {
    const db = await load();
    return {
      id: this.userId,
      username: this.username,
      ...db.profile,
      settings: { ...DEFAULT_SETTINGS, ...db.profile.settings },
    };
  }

  async updateProfile(patch: ProfilePatch) {
    const db = await load();
    db.profile = { ...db.profile, ...patch } as DB["profile"];
    await save();
  }

  private strip(w: DB["words"][number]): UserWord {
    const { extra_examples: _ignored, ...rest } = w;
    void _ignored;
    return rest;
  }

  async listWords(): Promise<UserWord[]> {
    const db = await load();
    return db.words.map((w) => ({ ...this.strip(w), summary: db.entries[w.term]?.summary ?? null }));
  }

  async getWords(ids: string[]): Promise<UserWordFull[]> {
    const db = await load();
    const map = new Map(db.words.map((w) => [w.id, w]));
    return ids
      .map((id) => map.get(id))
      .filter((w): w is DB["words"][number] => !!w)
      .map((w) => ({
        ...this.strip(w),
        summary: db.entries[w.term]?.summary ?? null,
        content: db.entries[w.term]?.content ?? null,
        extra_examples: w.extra_examples,
      }));
  }

  async addWords(terms: string[]) {
    const db = await load();
    const existing = new Set(db.words.map((w) => w.term));
    const added: string[] = [];
    const skipped: string[] = [];
    const base = Date.now();
    terms.forEach((term, i) => {
      if (existing.has(term)) return skipped.push(term);
      existing.add(term);
      added.push(term);
      db.entries[term] ??= { content: null, summary: null };
      db.words.push({
        id: uid(),
        term,
        status: "learning",
        seen_count: 0,
        last_seen_at: null,
        tags: [],
        created_at: new Date(base + i).toISOString(),
        summary: null,
        extra_examples: [],
      });
    });
    await save();
    return { added, skipped };
  }

  async deleteWords(ids: string[]) {
    const db = await load();
    const set = new Set(ids);
    db.words = db.words.filter((w) => !set.has(w.id));
    await save();
  }

  private async patchWord(id: string, fn: (w: DB["words"][number]) => void) {
    const db = await load();
    const w = db.words.find((x) => x.id === id);
    if (w) fn(w);
    await save();
  }

  setStatus(id: string, status: WordStatus) {
    return this.patchWord(id, (w) => (w.status = status));
  }

  setExtraExamples(id: string, list: ExtraExample[]) {
    return this.patchWord(id, (w) => (w.extra_examples = list));
  }

  async setTags(list: { id: string; tags: string[] }[]) {
    const db = await load();
    const map = new Map(list.map((x) => [x.id, x.tags]));
    for (const w of db.words) if (map.has(w.id)) w.tags = map.get(w.id)!;
    await save();
  }

  async recordView(id: string, mode: ViewMode, result: ViewResult | null) {
    const db = await load();
    const w = db.words.find((x) => x.id === id);
    if (!w) return;
    w.seen_count += 1;
    w.last_seen_at = new Date().toISOString();
    if (result === "known") w.status = "known";
    if (result === "learning" || result === "wrong") w.status = "learning";
    db.logs.push({ id, mode, result, at: w.last_seen_at });
    await save();
  }

  async saveEntry(term: string, content: WordContent, summary: string) {
    const db = await load();
    db.entries[term] = { content, summary };
    await save();
  }

  async getStats(tz: string): Promise<Stats> {
    const db = await load();
    const seen = db.words.filter((w) => w.seen_count > 0);
    const days = lastNDays(7, tz);
    const counts = new Map<string, number>();
    for (const l of db.logs) {
      const k = dayKey(new Date(l.at), tz);
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    const daily = days.map((day) => ({ day, n: counts.get(day) ?? 0 }));
    return {
      total: db.words.length,
      seen: seen.length,
      known: seen.filter((w) => w.status === "known").length,
      learning: seen.filter((w) => w.status === "learning").length,
      unseen: db.words.length - seen.length,
      today: daily[daily.length - 1].n,
      daily,
      hardest: seen
        .filter((w) => w.status === "learning")
        .sort((a, b) => b.seen_count - a.seen_count)
        .slice(0, 8)
        .map((w) => ({ id: w.id, term: w.term, summary: db.entries[w.term]?.summary ?? null, seen_count: w.seen_count })),
    };
  }

  async listMemos() {
    return (await load()).memos;
  }

  async addMemos(contents: string[]) {
    const db = await load();
    const base = Date.now();
    const items = contents.map((content, i) => ({
      id: uid(),
      content,
      done: false,
      created_at: new Date(base + i).toISOString(),
    }));
    db.memos.push(...items);
    await save();
    return items;
  }

  async updateMemo(id: string, patch: { content?: string; done?: boolean }) {
    const db = await load();
    const m = db.memos.find((x) => x.id === id);
    if (m) Object.assign(m, patch);
    await save();
  }

  async deleteMemo(id: string) {
    const db = await load();
    db.memos = db.memos.filter((m) => m.id !== id);
    await save();
  }

  async aiUsageInc() {
    const db = await load();
    const k = new Date().toISOString().slice(0, 10);
    db.usage[k] = (db.usage[k] ?? 0) + 1;
    await save();
    return db.usage[k];
  }

  async getEntries(terms: string[]) {
    const db = await load();
    return Object.fromEntries(terms.filter((t) => db.entries[t]).map((t) => [t, db.entries[t].content]));
  }

  async findWordsByTerms(terms: string[]): Promise<UserWord[]> {
    const set = new Set(terms);
    return (await this.listWords()).filter((w) => set.has(w.term));
  }

  async listArticles(): Promise<ArticleSummary[]> {
    const db = await load();
    return [...(db.articles ?? [])]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((a) => ({
        id: a.id,
        title: a.title,
        genre: a.genre,
        topic: a.topic,
        mode: a.mode,
        created_at: a.created_at,
        targetCount: a.targets.length,
      }));
  }

  async getArticle(id: string) {
    return (await load()).articles?.find((a) => a.id === id) ?? null;
  }

  async createArticle(a: Omit<Article, "id" | "created_at" | "context_notes" | "sentence_notes">) {
    const db = await load();
    const article: Article = { ...a, id: uid(), created_at: new Date().toISOString(), context_notes: {}, sentence_notes: {} };
    db.articles = [...(db.articles ?? []), article];
    await save();
    return article;
  }

  async deleteArticle(id: string) {
    const db = await load();
    db.articles = (db.articles ?? []).filter((a) => a.id !== id);
    await save();
  }

  async addArticleNote(id: string, field: "context" | "sentence", key: string, value: ContextNote | SentenceNote) {
    const db = await load();
    const a = db.articles?.find((x) => x.id === id);
    if (!a) return;
    if (field === "context") a.context_notes = { ...a.context_notes, [key]: value as ContextNote };
    else a.sentence_notes = { ...a.sentence_notes, [key]: value as SentenceNote };
    await save();
  }
}
