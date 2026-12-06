import type { WordContent } from "./types";

/** 统一单词格式：去掉多余空格、编号、标点；保留大小写的专有名词交给 AI 判断，这里只做小写化 */
export function normalizeTerm(raw: string): string {
  return raw
    .replace(/[‘’]/g, "'")
    .replace(/^[\s\d.)(\-、*•·]+/, "")
    .replace(/\s+(n|v|vt|vi|adj|adv|prep|conj|pron|phr)\.?$/i, "") // 去掉结尾的词性标记，如 "abandon v."
    .replace(/[\s,;，；。.!?:：]+$/, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function isValidTerm(t: string): boolean {
  return /^[a-z][a-z' \-.]*[a-z.]$|^[a-z]$/.test(t) && t.length <= 60 && t.split(" ").length <= 6;
}

export function uniqueTerms(list: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const t = normalizeTerm(raw);
    if (!t || !isValidTerm(t) || seen.has(t)) continue;
    seen.add(t);
    out.push(t);
  }
  return out;
}

/** 卡片列表里显示的一行简介，例如 "v. 放弃；抛弃" */
export function summarize(c: WordContent): string {
  const s = c.senses[0];
  if (!s) return "";
  const more = c.senses.length > 1 ? ` (+${c.senses.length - 1})` : "";
  return `${s.pos} ${s.zh}${more}`.trim();
}

export function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 校验并整理 AI 返回的卡片内容，避免缺字段导致页面出错 */
export function sanitizeContent(term: string, raw: unknown): WordContent | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const arr = (v: unknown) => (Array.isArray(v) ? v : []);
  const ph = (r.phonetic ?? {}) as Record<string, unknown>;
  const senses = arr(r.senses)
    .map((s) => {
      const o = (s ?? {}) as Record<string, unknown>;
      return {
        pos: str(o.pos),
        zh: str(o.zh),
        en: str(o.en),
        examples: arr(o.examples)
          .map((e) => {
            const x = (e ?? {}) as Record<string, unknown>;
            return { en: str(x.en), zh: str(x.zh) };
          })
          .filter((e) => e.en),
      };
    })
    .filter((s) => s.zh || s.en)
    .slice(0, 5);
  if (!senses.length) return null;
  return {
    term,
    phonetic: { uk: str(ph.uk) || undefined, us: str(ph.us) || undefined },
    senses,
    collocations: arr(r.collocations)
      .map((c) => {
        const o = (c ?? {}) as Record<string, unknown>;
        return { phrase: str(o.phrase), zh: str(o.zh) };
      })
      .filter((c) => c.phrase)
      .slice(0, 5),
    usage: str(r.usage),
    synonyms: arr(r.synonyms)
      .map((c) => {
        const o = (c ?? {}) as Record<string, unknown>;
        return { word: str(o.word), diff: str(o.diff) };
      })
      .filter((c) => c.word)
      .slice(0, 3),
  };
}

/** 把日期格式化为 YYYY-MM-DD（指定时区） */
export function dayKey(d: Date, tz: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

export function lastNDays(n: number, tz: string): string[] {
  const out: string[] = [];
  const now = Date.now();
  for (let i = n - 1; i >= 0; i--) out.push(dayKey(new Date(now - i * 86400000), tz));
  return out;
}
