import "server-only";
import type { ArticleBody, ArticleSummary, ContextNote, Genre, SentenceNote, UserWord } from "../types";
import { GENRE_LABELS } from "../types";
import { normalizeTerm } from "../util";

export const READING_GROUP = "阅读生词";

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 文体平均分配：选用得最少的文体（并列时随机） */
export function pickGenre(articles: ArticleSummary[]): Genre {
  const genres = Object.keys(GENRE_LABELS) as Genre[];
  const count = new Map(genres.map((g) => [g, 0]));
  for (const a of articles) if (count.has(a.genre)) count.set(a.genre, count.get(a.genre)! + 1);
  const min = Math.min(...count.values());
  const least = genres.filter((g) => count.get(g) === min);
  return least[Math.floor(Math.random() * least.length)];
}

/** 加权随机抽样：出现次数越少，越容易被选中 */
function weightedPick(words: UserWord[], n: number): UserWord[] {
  return words
    .map((w) => ({ w, k: Math.pow(Math.random(), Math.max(1, w.seen_count)) }))
    .sort((a, b) => b.k - a.k)
    .slice(0, n)
    .map((x) => x.w);
}

/** AI 选词：以「还要背」为主（约 7 个），再混入已记住的词（约 3 个），共约 10 个 */
export function pickTargets(words: UserWord[], total = 10): UserWord[] {
  const learned = words.filter((w) => w.seen_count > 0);
  const learning = learned.filter((w) => w.status === "learning");
  const known = learned.filter((w) => w.status === "known");
  const a = weightedPick(learning, Math.min(learning.length, Math.round(total * 0.7)));
  const b = weightedPick(known, Math.min(known.length, total - a.length));
  const picked = [...a, ...b];
  if (picked.length < total) {
    const rest = learned.filter((w) => !picked.includes(w));
    picked.push(...weightedPick(rest, total - picked.length));
  }
  return picked;
}

/** 有些句子 AI 没有把 {{ }} 配对好，就把这句的标记去掉 */
function fixBraces(s: string): string {
  const open = (s.match(/\{\{/g) ?? []).length;
  const close = (s.match(/\}\}/g) ?? []).length;
  if (open === close && !/\{\{[^}]*\{\{/.test(s)) return s;
  return s.replace(/\{\{|\}\}/g, "");
}

function splitSentences(p: string): string[] {
  return (
    p
      .match(/[^.!?]+(?:[.!?]+["'’”)]*|$)/g)
      ?.map((x) => x.trim())
      .filter(Boolean) ?? []
  );
}

export const plain = (s: string) => s.replace(/\{\{|\}\}/g, "");

/** 校验 AI 生成的文章，补齐/修正不规范的地方 */
export function sanitizeArticle(raw: unknown, targets: string[]): ArticleBody & { title: string; topic: string } {
  const r = (raw ?? {}) as Record<string, unknown>;
  const paragraphs = arr(r.paragraphs)
    .map((p) => (Array.isArray(p) ? p.map(str).filter(Boolean) : splitSentences(str(p))))
    .map((sents) => sents.map(fixBraces))
    .filter((sents) => sents.length);
  if (!paragraphs.length) throw new Error("AI 生成的文章不完整，请重试");

  const fullText = paragraphs.flat().join(" ");
  const lowerText = plain(fullText).toLowerCase();
  const inText = new Set([...fullText.matchAll(/\{\{([^}]+)\}\}/g)].map((m) => m[1].trim().toLowerCase()));

  const note = (o: Record<string, unknown>, fallbackLemma: string): ContextNote => ({
    lemma: normalizeTerm(str(o.lemma) || fallbackLemma),
    pos: str(o.pos),
    zh: str(o.zh),
    en: str(o.en),
  });

  const phrases = arr(r.phrases)
    .map((x) => {
      const o = (x ?? {}) as Record<string, unknown>;
      const text = str(o.text).replace(/\{\{|\}\}/g, "");
      return { text, ...note(o, text) };
    })
    .filter((p) => p.text && p.zh && inText.has(p.text.toLowerCase()));

  const targetSet = new Set(targets.map((t) => t.toLowerCase()));
  const hard_words = arr(r.hard_words)
    .map((x) => {
      const o = (x ?? {}) as Record<string, unknown>;
      const word = str(o.word).toLowerCase();
      return { word, ...note(o, word) };
    })
    .filter((h) => h.word && h.zh && !targetSet.has(h.lemma) && new RegExp(`\\b${esc(h.word)}\\b`).test(lowerText));

  // 用到的学过的词：以 AI 的回答为准，并在原文里核对；AI 没给的话自己找
  const aiUsed = new Map(
    arr(r.used).map((x) => {
      const o = (x ?? {}) as Record<string, unknown>;
      return [
        str(o.term).toLowerCase(),
        arr(o.forms)
          .map(str)
          .map((f) => f.toLowerCase()),
      ] as const;
    }),
  );
  const used = targets
    .map((term) => {
      const forms = (aiUsed.get(term.toLowerCase()) ?? []).filter((f) => f && new RegExp(`\\b${esc(f)}\\b`).test(lowerText));
      if (!forms.length) {
        const stem = term.length > 4 ? term.replace(/(e|y)$/, "") : term;
        const m = lowerText.match(new RegExp(`\\b${esc(stem)}[a-z]*`));
        if (m && (term.includes(" ") || m[0].length - stem.length <= 4)) forms.push(m[0]);
      }
      return { term, forms: [...new Set(forms)] };
    })
    .filter((u) => u.forms.length);

  return {
    title: str(r.title) || "Untitled",
    topic: str(r.topic),
    paragraphs,
    used,
    hard_words,
    phrases,
  };
}

export function sanitizeNote(raw: unknown, fallbackLemma: string): ContextNote {
  const o = (raw ?? {}) as Record<string, unknown>;
  const zh = str(o.zh);
  if (!zh) throw new Error("AI 没有给出意思，请重试");
  return { lemma: normalizeTerm(str(o.lemma) || fallbackLemma), pos: str(o.pos), zh, en: str(o.en) };
}

export function sanitizeSentence(raw: unknown): SentenceNote {
  const o = (raw ?? {}) as Record<string, unknown>;
  const translation = str(o.translation);
  if (!translation) throw new Error("AI 没有给出解析，请重试");
  return {
    translation,
    main: str(o.main),
    parts: arr(o.parts)
      .map((x) => {
        const p = (x ?? {}) as Record<string, unknown>;
        return { text: str(p.text), note: str(p.note) };
      })
      .filter((p) => p.text && p.note)
      .slice(0, 5),
    points: arr(o.points)
      .map((x) => {
        const p = (x ?? {}) as Record<string, unknown>;
        return { title: str(p.title), explain: str(p.explain) };
      })
      .filter((p) => p.title)
      .slice(0, 4),
  };
}

export const contextKey = (p: number, s: number, text: string) => `${p}.${s}:${text.toLowerCase()}`;
