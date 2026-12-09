// ===== 单词卡内容（AI 生成，全站共享缓存） =====
export interface Example {
  en: string;
  zh: string;
}

export interface Sense {
  pos: string; // 词性缩写：n. v. adj. adv. phr. ...
  zh: string; // 简短中文意思
  en: string; // 简短英文释义
  examples: Example[];
}

export interface WordContent {
  term: string;
  phonetic: { uk?: string; us?: string };
  senses: Sense[]; // 第一个是最常用的意思
  collocations: { phrase: string; zh: string }[];
  usage: string; // 中文用法说明（简短）
  synonyms: { word: string; diff: string }[];
}

// ===== 用户的单词 =====
export type WordStatus = "learning" | "known"; // 还要背 / 记住了

export interface ExtraExample extends Example {
  sense: number;
  batch: number; // 第几次「换一批」
}

export interface UserWord {
  id: string;
  term: string;
  status: WordStatus;
  seen_count: number;
  last_seen_at: string | null;
  tags: string[]; // 分组标签，第一个是主分组
  created_at: string;
  summary: string | null; // 例如 "v. 放弃；抛弃"
}

export interface UserWordFull extends UserWord {
  content: WordContent | null;
  extra_examples: ExtraExample[];
}

// ===== 用户设置 =====
export type Accent = "us" | "uk";
export type Scene = "exam" | "academic" | "daily" | "work" | "news" | "custom";
export type AIProvider = "deepseek" | "claude";

export interface Settings {
  batchSize: number;
  accent: Accent;
  scene: Scene;
  customScene: string;
  aiProvider: AIProvider;
  tts: "browser" | "ai";
  autoPlay: boolean;
  showExampleZh: boolean;
  speechRate: number;
  memoSeeded?: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  batchSize: 30,
  accent: "us",
  scene: "exam",
  customScene: "",
  aiProvider: "deepseek",
  tts: "browser",
  autoPlay: true,
  showExampleZh: true,
  speechRate: 0.9,
};

export const SCENE_LABELS: Record<Scene, string> = {
  exam: "考试",
  academic: "学术",
  daily: "日常",
  work: "职场",
  news: "新闻",
  custom: "自定义",
};

// ===== 分组 =====
export type GroupMethod = "scene" | "theme" | "synonym" | "function";

export const METHOD_LABELS: Record<GroupMethod, string> = {
  scene: "按情景",
  theme: "按主题",
  synonym: "按近义/反义",
  function: "按功能用法",
};

export interface Grouping {
  method?: GroupMethod;
  groups?: string[]; // 分组顺序
  at?: string; // 上次全量分组时间
  countAt?: number; // 上次全量分组时的词数
  history?: GroupMethod[];
}

export interface ActiveBatch {
  ids: string[];
  position: number;
  created_at: string;
  groups: string[];
  number: number; // 第几个 batch
}

export interface Profile {
  id: string;
  username: string | null;
  display_name: string | null;
  settings: Settings;
  grouping: Grouping;
  active_batch: ActiveBatch | null;
  batches_done: number;
}

// ===== 备忘录 =====
export interface Memo {
  id: string;
  content: string;
  done: boolean;
  created_at: string;
}

// ===== 统计 =====
export interface Stats {
  total: number;
  seen: number;
  known: number;
  learning: number;
  unseen: number;
  today: number;
  daily: { day: string; n: number }[]; // 最近 7 天
  hardest: { id: string; term: string; summary: string | null; seen_count: number }[];
}

export type ViewMode = "learn" | "review" | "spell";
export type ViewResult = "known" | "learning" | "correct" | "wrong";

// ===== 阅读 =====
export type Genre = "news" | "feature" | "blog" | "opinion" | "interview" | "letter" | "story";

export const GENRE_LABELS: Record<Genre, string> = {
  news: "新闻报道",
  feature: "杂志专题",
  blog: "网志",
  opinion: "评论文章",
  interview: "访问",
  letter: "书信",
  story: "短篇故事",
};

/** 文中意思（某个词/词组在这篇文章里的意思） */
export interface ContextNote {
  lemma: string; // 原形 / 词组的词典形式，用来查卡片、加入词库
  pos: string;
  zh: string;
  en: string;
}

export interface SentenceNote {
  translation: string;
  main: string; // 句子主干
  parts: { text: string; note: string }[]; // 从句、特殊结构
  points: { title: string; explain: string }[]; // 值得学的句式 / 语法点
}

export interface ArticleBody {
  paragraphs: string[][]; // 段落 → 句子；词组用 {{ }} 标出
  used: { term: string; forms: string[] }[]; // 用到的学过的词及其在文中的形式
  hard_words: (ContextNote & { word: string })[]; // 较难的词（预先生成文中意思）
  phrases: (ContextNote & { text: string })[]; // 文中标出的词组
}

export interface Article {
  id: string;
  title: string;
  genre: Genre;
  topic: string | null;
  mode: "ai" | "custom";
  targets: { id: string; term: string }[];
  body: ArticleBody;
  context_notes: Record<string, ContextNote>; // 点词时即时生成的文中意思（缓存）
  sentence_notes: Record<string, SentenceNote>; // 句子解析（缓存），键为 "段落.句子"
  created_at: string;
}

export type ArticleSummary = Pick<Article, "id" | "title" | "genre" | "topic" | "mode" | "created_at"> & { targetCount: number };
