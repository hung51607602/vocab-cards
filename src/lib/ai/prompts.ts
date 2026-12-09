import type { Genre, GroupMethod, Scene, Settings, Sense } from "../types";
import { SCENE_LABELS } from "../types";

const SYSTEM =
  "You are an expert English vocabulary teacher for Chinese-speaking students preparing for exams. " +
  "You always reply with one valid JSON object only, no markdown.";

export function sceneText(s: Pick<Settings, "scene" | "customScene">): string {
  if (s.scene === "custom" && s.customScene.trim()) return s.customScene.trim();
  const map: Record<Scene, string> = {
    exam: "exam-style sentences (like reading passages in English exams)",
    academic: "academic and university settings",
    daily: "everyday life and conversation",
    work: "workplace and business",
    news: "news reports and current affairs",
    custom: "exam-style sentences",
  };
  return `${map[s.scene]}（${SCENE_LABELS[s.scene]}）`;
}

// ============ 1. 从上传内容里识别单词 ============
export function extractPrompt(text: string | null) {
  return {
    system: SYSTEM,
    user: `Extract the English vocabulary items a student wants to memorise from the ${text === null ? "image(s)" : "text below"}.
Rules:
- Return single words and multi-word phrases/expressions (e.g. "take into account"). Treat a phrase as one item.
- Ignore numbering, Chinese translations, part-of-speech labels, phonetic symbols, page headers, example sentences and other noise.
- Keep the dictionary form as written (do not invent words). Lowercase unless it is a proper noun.
- Remove duplicates. Keep the original order.
Return JSON: {"terms": ["word1", "phrase two", ...]}
${text === null ? "" : `\nTEXT:\n"""\n${text.slice(0, 20000)}\n"""`}`,
  };
}

// ============ 2. 生成单词卡内容 ============
export function contentPrompt(term: string) {
  return {
    system: SYSTEM,
    user: `Create a flashcard for the English term "${term}" for a Chinese-speaking student preparing for exams.

Return JSON exactly in this shape:
{
  "phonetic": {"uk": "/IPA/", "us": "/IPA/"},
  "senses": [
    {"pos": "v.", "zh": "中文意思", "en": "short English definition", "examples": [{"en": "...", "zh": "..."}]}
  ],
  "collocations": [{"phrase": "...", "zh": "..."}],
  "usage": "中文用法说明",
  "synonyms": [{"word": "...", "diff": "中文辨析"}]
}

Rules (very important):
- senses: ordered by how common they are; the FIRST must be the most common meaning. Only include genuinely common meanings (1–4). Rare senses must be left out.
- pos: abbreviation only: n. v. adj. adv. prep. conj. pron. num. int. phr. (use "phr." for phrases).
- zh: concise Chinese meaning, at most ~8 characters; separate close meanings with "；".
- en: simple, precise English definition, at most 12 words, using easy words.
- examples: the first sense gets 2 examples, other senses 1 example each. Natural, realistic sentences (≤ 20 words) a native speaker would really say or write, exam-level (B2–C1). Give a natural Chinese translation in "zh".
- collocations: 2–4 high-frequency collocations or expressions with short Chinese.
- usage: in Chinese, at most 45 characters. State precisely when/how it is used: register (正式/口语/书面), typical structure (e.g. abandon sth. to sb.), common mistakes.
- synonyms: 0–2 close synonyms that students confuse, each with a Chinese difference of at most 25 characters.
- Phonetic: standard IPA with slashes. For phrases, give the IPA of the whole phrase.`,
    maxTokens: 1800,
  };
}

// ============ 3. 换一批例句 ============
export function examplesPrompt(term: string, sense: Sense, previous: string[], scene: string) {
  return {
    system: SYSTEM,
    user: `Write 2 NEW natural English example sentences for "${term}" in this meaning: (${sense.pos}) ${sense.zh} — ${sense.en}.
Setting: ${scene}.
Requirements: realistic sentences a native speaker would actually use, ≤ 22 words, exam level (B2–C1), different structures from each other.
Do NOT repeat or closely paraphrase these existing examples:
${previous.map((p) => `- ${p}`).join("\n") || "- (none)"}
Return JSON: {"examples": [{"en": "...", "zh": "自然的中文翻译"}, {"en": "...", "zh": "..."}]}`,
    temperature: 1.0,
    maxTokens: 600,
  };
}

// ============ 4. 分组 ============
const METHOD_DESC: Record<GroupMethod, string> = {
  scene: "by real-life situation/scene where the words are used together (e.g. 机场出行, 课堂讨论, 求职面试)",
  theme: "by topic/subject (e.g. 环境, 经济, 医疗)",
  synonym: "by near-synonyms and antonyms that are easy to confuse (e.g. 表示增加, 表示批评)",
  function: "by function or usage (e.g. 表达观点的动词, 描述变化, 逻辑连接)",
};

export function fullGroupPrompt(terms: { term: string; zh?: string | null }[], allowed: GroupMethod[], previous?: GroupMethod) {
  return {
    system: SYSTEM,
    user: `Group these English vocabulary items to help a student memorise them (related words studied together are remembered better).
Choose ONE grouping method from: ${allowed.map((m) => `"${m}" = ${METHOD_DESC[m]}`).join("; ")}.
${previous ? `The previous grouping used "${previous}"; choose a different method if it fits the words reasonably.` : 'Prefer "scene" if the words allow it.'}

Rules:
- Every item must appear in exactly one group's "words" list (its main group). Do not drop or invent items; copy each item exactly.
- Aim for 5–15 items per group; avoid groups with only 1–2 items unless unavoidable.
- Group names: Chinese, short (≤ 8 characters), concrete.
- Order groups so related groups are next to each other.
- Optionally, "also" lists up to one extra group for items that clearly belong to two groups.

Items (with Chinese hints when known):
${terms.map((t) => `${t.term}${t.zh ? ` — ${t.zh}` : ""}`).join("\n")}

Return JSON: {"method": "scene", "groups": [{"name": "组名", "words": ["item", ...]}], "also": {"item": "其他组名"}}`,
    maxTokens: 8000,
    temperature: 0.4,
  };
}

export function assignGroupPrompt(terms: { term: string; zh?: string | null }[], groups: string[], method: GroupMethod) {
  return {
    system: SYSTEM,
    user: `A student's vocabulary is grouped ${METHOD_DESC[method]}.
Existing groups: ${groups.map((g) => `"${g}"`).join(", ") || "(none)"}.
Assign each NEW item below to the best existing group. If none fits, create a new short Chinese group name (≤ 8 characters); new groups should hold several items where possible.

New items:
${terms.map((t) => `${t.term}${t.zh ? ` — ${t.zh}` : ""}`).join("\n")}

Return JSON: {"assign": {"item": "组名", ...}}`,
    maxTokens: 4000,
    temperature: 0.3,
  };
}

// ============ 5. 阅读：生成文章 ============
const GENRE_DESC: Record<Genre, string> = {
  news: "a news report (headline-style title, inverted pyramid, quotes from people involved)",
  feature: "a magazine feature article (engaging opening, background, several viewpoints)",
  blog: "a personal blog post (first person, reflective, conversational but well written)",
  opinion: "an opinion piece / newspaper column (clear stance, arguments, counter-argument, conclusion)",
  interview: "an interview write-up (short introduction, then Q&A or reported speech)",
  letter: "a letter to the editor or formal letter (purpose stated, reasons, request or suggestion)",
  story: "a short story (narrative with a clear setting, tension and a reflective ending)",
};

export function articlePrompt(targets: string[], genre: Genre) {
  return {
    system: SYSTEM,
    user: `Write an ORIGINAL English reading passage in the style of the HKDSE English Language Paper 1 (Reading), Part B2 — the more difficult section, aimed at strong Hong Kong secondary students (about CEFR C1).

Requirements:
- Text type: ${GENRE_DESC[genre]}.
- Content relevant to Hong Kong (local life, youth, society, culture, technology, environment, etc.). Choose the topic yourself so that the vocabulary below fits naturally.
- Length: 250–350 words, 3–5 paragraphs, plus a title.
- Language: authentic DSE Part B2 level — varied sentence structures (relative clauses, participle phrases, inversion, conditionals), precise vocabulary and natural idiomatic expressions. It must still read smoothly; do not stuff it with rare words.
- Use SOME of these words the student has studied, where they fit naturally (inflected forms are fine). Naturalness comes first; you do not need to use all of them:
${targets.map((t) => `  - ${t}`).join("\n")}
- Mark 6–12 useful multi-word expressions (phrasal verbs, idioms, fixed collocations, linking phrases) by wrapping them EXACTLY as they appear in the text with double curly braces, e.g. "the plan was {{put on hold}}". Never wrap single words. Do not nest braces.

Return JSON:
{
  "title": "...",
  "topic": "主题（中文，≤8字）",
  "paragraphs": [["First sentence of paragraph 1.", "Second sentence."], ["Paragraph 2 sentence 1.", "..."]],
  "used": [{"term": "a word from the list above exactly as given", "forms": ["form(s) as they appear in the text"]}],
  "hard_words": [{"word": "form as it appears in the text", "lemma": "dictionary form", "pos": "v.", "zh": "在本文中的中文意思（≤10字）", "en": "meaning in this context (≤12 simple words)"}],
  "phrases": [{"text": "exactly the text inside {{ }}", "lemma": "dictionary form, e.g. put sth. on hold", "pos": "phr.", "zh": "在本文中的中文意思（≤12字）", "en": "meaning in this context (≤12 simple words)"}]
}
Rules for the lists:
- "paragraphs": each sentence is a separate string; keep punctuation and the {{ }} marks inside the sentences.
- "used": only words from the list above that you actually used.
- "hard_words": 10–18 single words in the passage that a Hong Kong secondary student is likely NOT to know (above B2), excluding words from the list above. Give the meaning IN THIS CONTEXT.
- "phrases": one entry for every {{ }} expression, in order.
- pos uses abbreviations: n. v. adj. adv. prep. conj. phr.`,
    maxTokens: 5000,
    temperature: 0.85,
  };
}

// ============ 6. 阅读：点词时的文中意思 ============
export function contextPrompt(text: string, sentence: string) {
  return {
    system: SYSTEM,
    user: `In the sentence below, what does "${text}" mean?
Sentence: """${sentence}"""
Return JSON: {"lemma": "dictionary form (base form of a word; for a multi-word expression its dictionary form, e.g. take sth. into account)", "pos": "n./v./adj./adv./prep./conj./phr. etc.", "zh": "在这句里的中文意思（≤10字）", "en": "meaning in this sentence (≤12 simple words)"}`,
    maxTokens: 300,
    temperature: 0.2,
  };
}

// ============ 7. 阅读：句子解析 ============
export function sentencePrompt(sentence: string, paragraph: string) {
  return {
    system: SYSTEM,
    user: `Help a Hong Kong secondary student understand this sentence from a DSE-level reading passage.
Sentence: """${sentence}"""
Paragraph (for context): """${paragraph}"""

Return JSON (explanations in simplified Chinese, concise):
{
  "translation": "自然通顺的中文翻译",
  "main": "句子主干，用英文原文写出（主语 + 谓语 + 宾语/表语），例如 The plan ... was put on hold",
  "parts": [{"text": "英文原文片段（从句、分词短语、插入语等）", "note": "它的语法作用与意思（≤30字）"}],
  "points": [{"title": "值得学的句式/语法点名称", "explain": "说明它的用法，可附一个简短的仿写例子（≤50字）"}]
}
"parts": 0–4 items, only the structures that make the sentence hard. "points": 0–3 items; leave empty if the sentence is simple.`,
    maxTokens: 1200,
    temperature: 0.3,
  };
}
