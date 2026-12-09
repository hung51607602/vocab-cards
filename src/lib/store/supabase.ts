import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "../supabase/server";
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
import { chunk, lastNDays } from "../util";
import type { ProfilePatch, Store } from "./types";

const WORD_COLS = "id,term,status,seen_count,last_seen_at,tags,created_at";

type Row = Record<string, unknown>;

function toWord(r: Row): UserWord {
  const entry = (r.entry ?? null) as { summary?: string | null } | null;
  return {
    id: r.id as string,
    term: r.term as string,
    status: r.status as WordStatus,
    seen_count: (r.seen_count as number) ?? 0,
    last_seen_at: (r.last_seen_at as string) ?? null,
    tags: (r.tags as string[]) ?? [],
    created_at: r.created_at as string,
    summary: entry?.summary ?? null,
  };
}

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

export class SupabaseStore implements Store {
  constructor(
    private db: SupabaseClient,
    public userId: string,
    public username: string | null,
  ) {}

  async getProfile(): Promise<Profile> {
    let row = check(await this.db.from("profiles").select("*").eq("id", this.userId).maybeSingle()) as Row | null;
    if (!row) {
      row = check(await this.db.from("profiles").upsert({ id: this.userId, display_name: this.username }).select("*").single()) as Row;
    }
    return {
      id: this.userId,
      username: this.username,
      display_name: (row.display_name as string) ?? null,
      settings: { ...DEFAULT_SETTINGS, ...((row.settings as object) ?? {}) },
      grouping: (row.grouping as Profile["grouping"]) ?? {},
      active_batch: (row.active_batch as Profile["active_batch"]) ?? null,
      batches_done: (row.batches_done as number) ?? 0,
    };
  }

  async updateProfile(patch: ProfilePatch) {
    check(await this.db.from("profiles").update(patch).eq("id", this.userId));
  }

  async listWords(): Promise<UserWord[]> {
    const out: UserWord[] = [];
    const page = 1000;
    for (let from = 0; ; from += page) {
      const rows = check(
        await this.db
          .from("user_words")
          .select(`${WORD_COLS},entry:word_entries(summary)`)
          .order("created_at", { ascending: true })
          .order("id")
          .range(from, from + page - 1),
      ) as Row[];
      out.push(...rows.map(toWord));
      if (rows.length < page) break;
    }
    return out;
  }

  async getWords(ids: string[]): Promise<UserWordFull[]> {
    if (!ids.length) return [];
    const out: UserWordFull[] = [];
    for (const part of chunk(ids, 100)) {
      const rows = check(
        await this.db.from("user_words").select(`${WORD_COLS},extra_examples,entry:word_entries(summary,content)`).in("id", part),
      ) as Row[];
      for (const r of rows) {
        const entry = (r.entry ?? null) as { content?: WordContent | null } | null;
        out.push({
          ...toWord(r),
          content: entry?.content ?? null,
          extra_examples: (r.extra_examples as ExtraExample[]) ?? [],
        });
      }
    }
    const order = new Map(ids.map((id, i) => [id, i]));
    return out.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  }

  async addWords(terms: string[]) {
    const existing = new Set((await this.listWords()).map((w) => w.term));
    const fresh = terms.filter((t) => !existing.has(t));
    const skipped = terms.filter((t) => existing.has(t));
    if (fresh.length) {
      const admin = supabaseAdmin();
      for (const part of chunk(fresh, 500)) {
        check(
          await admin.from("word_entries").upsert(
            part.map((term) => ({ term })),
            { onConflict: "term", ignoreDuplicates: true },
          ),
        );
        check(
          await this.db.from("user_words").upsert(
            part.map((term) => ({ term, user_id: this.userId })),
            {
              onConflict: "user_id,term",
              ignoreDuplicates: true,
            },
          ),
        );
      }
    }
    return { added: fresh, skipped };
  }

  async deleteWords(ids: string[]) {
    for (const part of chunk(ids, 200)) check(await this.db.from("user_words").delete().in("id", part));
  }

  async setStatus(id: string, status: WordStatus) {
    check(await this.db.from("user_words").update({ status }).eq("id", id));
  }

  async setExtraExamples(id: string, list: ExtraExample[]) {
    check(await this.db.from("user_words").update({ extra_examples: list }).eq("id", id));
  }

  async setTags(list: { id: string; tags: string[] }[]) {
    for (const part of chunk(list, 500)) check(await this.db.rpc("set_word_tags", { p: part }));
  }

  async recordView(id: string, mode: ViewMode, result: ViewResult | null) {
    check(await this.db.rpc("record_view", { p_id: id, p_mode: mode, p_result: result }));
  }

  async saveEntry(term: string, content: WordContent, summary: string) {
    const admin = supabaseAdmin();
    check(
      await admin.from("word_entries").upsert({ term, content, summary, updated_at: new Date().toISOString() }, { onConflict: "term" }),
    );
  }

  async getStats(tz: string): Promise<Stats> {
    const s = check(await this.db.rpc("word_stats")) as Omit<Stats, "today" | "daily" | "hardest">;
    const daily = (check(await this.db.rpc("daily_counts", { p_tz: tz, p_days: 7 })) as { day: string; n: number }[]) ?? [];
    const map = new Map(daily.map((d) => [String(d.day).slice(0, 10), Number(d.n)]));
    const days = lastNDays(7, tz).map((day) => ({ day, n: map.get(day) ?? 0 }));
    const hardestRows = check(
      await this.db
        .from("user_words")
        .select(`${WORD_COLS},entry:word_entries(summary)`)
        .eq("status", "learning")
        .gt("seen_count", 0)
        .order("seen_count", { ascending: false })
        .limit(8),
    ) as Row[];
    return {
      ...s,
      today: days[days.length - 1]?.n ?? 0,
      daily: days,
      hardest: hardestRows.map(toWord).map((w) => ({ id: w.id, term: w.term, summary: w.summary, seen_count: w.seen_count })),
    };
  }

  async listMemos(): Promise<Memo[]> {
    return check(await this.db.from("memos").select("id,content,done,created_at").order("created_at")) as Memo[];
  }

  async addMemos(contents: string[]): Promise<Memo[]> {
    const base = Date.now();
    return check(
      await this.db
        .from("memos")
        .insert(contents.map((content, i) => ({ content, created_at: new Date(base + i).toISOString() })))
        .select("id,content,done,created_at"),
    ) as Memo[];
  }

  async updateMemo(id: string, patch: { content?: string; done?: boolean }) {
    check(await this.db.from("memos").update(patch).eq("id", id));
  }

  async deleteMemo(id: string) {
    check(await this.db.from("memos").delete().eq("id", id));
  }

  async aiUsageInc(): Promise<number> {
    return Number(check(await this.db.rpc("ai_usage_inc")));
  }

  // ===== 共享词条 =====
  async getEntries(terms: string[]) {
    const out: Record<string, WordContent | null> = {};
    for (const part of chunk([...new Set(terms)], 100)) {
      const rows = check(await this.db.from("word_entries").select("term,content").in("term", part)) as Row[];
      for (const r of rows) out[r.term as string] = (r.content as WordContent) ?? null;
    }
    return out;
  }

  async findWordsByTerms(terms: string[]): Promise<UserWord[]> {
    const out: UserWord[] = [];
    for (const part of chunk([...new Set(terms)], 100)) {
      const rows = check(await this.db.from("user_words").select(`${WORD_COLS},entry:word_entries(summary)`).in("term", part)) as Row[];
      out.push(...rows.map(toWord));
    }
    return out;
  }

  // ===== 阅读 =====
  async listArticles(): Promise<ArticleSummary[]> {
    const rows = check(
      await this.db
        .from("articles")
        .select("id,title,genre,topic,mode,created_at,targets")
        .order("created_at", { ascending: false })
        .limit(200),
    ) as Row[];
    return rows.map((r) => ({
      id: r.id as string,
      title: r.title as string,
      genre: r.genre as Article["genre"],
      topic: (r.topic as string) ?? null,
      mode: r.mode as Article["mode"],
      created_at: r.created_at as string,
      targetCount: Array.isArray(r.targets) ? r.targets.length : 0,
    }));
  }

  async getArticle(id: string): Promise<Article | null> {
    return (check(await this.db.from("articles").select("*").eq("id", id).maybeSingle()) as Article | null) ?? null;
  }

  async createArticle(a: Omit<Article, "id" | "created_at" | "context_notes" | "sentence_notes">): Promise<Article> {
    return check(
      await this.db
        .from("articles")
        .insert({ ...a, user_id: this.userId })
        .select("*")
        .single(),
    ) as Article;
  }

  async deleteArticle(id: string) {
    check(await this.db.from("articles").delete().eq("id", id));
  }

  async addArticleNote(id: string, field: "context" | "sentence", key: string, value: ContextNote | SentenceNote) {
    check(await this.db.rpc("article_add_note", { p_id: id, p_field: field, p_key: key, p_value: value }));
  }
}
