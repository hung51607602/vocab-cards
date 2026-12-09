import type {
  ActiveBatch,
  Article,
  ArticleSummary,
  ContextNote,
  SentenceNote,
  ExtraExample,
  Grouping,
  Memo,
  Profile,
  Settings,
  Stats,
  UserWord,
  UserWordFull,
  ViewMode,
  ViewResult,
  WordContent,
  WordStatus,
} from "../types";

export interface ProfilePatch {
  display_name?: string;
  settings?: Settings;
  grouping?: Grouping;
  active_batch?: ActiveBatch | null;
  batches_done?: number;
}

/** 数据访问层：Supabase（线上）与本地 JSON（演示模式）各实现一份 */
export interface Store {
  userId: string;
  username: string | null;

  getProfile(): Promise<Profile>;
  updateProfile(patch: ProfilePatch): Promise<void>;

  listWords(): Promise<UserWord[]>;
  getWords(ids: string[]): Promise<UserWordFull[]>;
  addWords(terms: string[]): Promise<{ added: string[]; skipped: string[] }>;
  deleteWords(ids: string[]): Promise<void>;
  setStatus(id: string, status: WordStatus): Promise<void>;
  setExtraExamples(id: string, list: ExtraExample[]): Promise<void>;
  setTags(list: { id: string; tags: string[] }[]): Promise<void>;
  recordView(id: string, mode: ViewMode, result: ViewResult | null): Promise<void>;

  saveEntry(term: string, content: WordContent, summary: string): Promise<void>;

  getStats(tz: string): Promise<Stats>;

  listMemos(): Promise<Memo[]>;
  addMemos(contents: string[]): Promise<Memo[]>;
  updateMemo(id: string, patch: { content?: string; done?: boolean }): Promise<void>;
  deleteMemo(id: string): Promise<void>;

  aiUsageInc(): Promise<number>;

  // ===== 共享词条（不在词库里的词也能查） =====
  getEntries(terms: string[]): Promise<Record<string, WordContent | null>>;
  findWordsByTerms(terms: string[]): Promise<UserWord[]>;

  // ===== 阅读 =====
  listArticles(): Promise<ArticleSummary[]>;
  getArticle(id: string): Promise<Article | null>;
  createArticle(a: Omit<Article, "id" | "created_at" | "context_notes" | "sentence_notes">): Promise<Article>;
  deleteArticle(id: string): Promise<void>;
  addArticleNote(id: string, field: "context", key: string, value: ContextNote): Promise<void>;
  addArticleNote(id: string, field: "sentence", key: string, value: SentenceNote): Promise<void>;
}
