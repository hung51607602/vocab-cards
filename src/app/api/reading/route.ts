import { aiGuard, aiJson } from "@/lib/ai/provider";
import { mockArticle } from "@/lib/ai/mock";
import { articlePrompt } from "@/lib/ai/prompts";
import { getStore, handle, HttpError, readJson } from "@/lib/store";
import { pickGenre, pickTargets, sanitizeArticle } from "@/lib/server/reading";

export const maxDuration = 120;

/** 最近的文章 */
export const GET = handle(async () => {
  const store = await getStore();
  return Response.json({ articles: await store.listArticles() });
});

/**
 * 生成文章
 * - mode = ai：AI 选词（以「还要背」为主，混入学过的词）
 * - mode = custom：用 ids 指定的词（词库里任何词，包括未学的）
 */
export const POST = handle(async (req: Request) => {
  const store = await getStore();
  const body = await readJson<{ mode?: string; ids?: string[] }>(req);
  const words = await store.listWords();
  const mode = body.mode === "custom" ? "custom" : "ai";

  let targets;
  if (mode === "custom") {
    const set = new Set((body.ids ?? []).filter((x) => typeof x === "string"));
    targets = words.filter((w) => set.has(w.id));
    if (!targets.length) throw new HttpError(400, "请先选择要用的词");
    if (targets.length > 15) throw new HttpError(400, "自选的词最多 15 个");
  } else {
    if (words.filter((w) => w.seen_count > 0).length < 3) throw new HttpError(400, "至少要背过 3 个词才能生成文章，先去背一组吧");
    targets = pickTargets(words);
  }

  const [profile, articles] = await Promise.all([store.getProfile(), store.listArticles()]);
  const genre = pickGenre(articles);
  const terms = targets.map((w) => w.term);
  await aiGuard(store);
  const raw = await aiJson(profile.settings.aiProvider, articlePrompt(terms, genre), () => mockArticle(terms));
  const a = sanitizeArticle(raw, terms);
  const article = await store.createArticle({
    title: a.title,
    topic: a.topic || null,
    genre,
    mode,
    targets: targets.map((w) => ({ id: w.id, term: w.term })),
    body: { paragraphs: a.paragraphs, used: a.used, hard_words: a.hard_words, phrases: a.phrases },
  });
  return Response.json({ id: article.id });
});
