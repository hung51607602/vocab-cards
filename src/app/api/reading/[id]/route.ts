import { getStore, handle, HttpError } from "@/lib/store";

export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/reading/[id]">) => {
  const { id } = await ctx.params;
  const store = await getStore();
  const article = await store.getArticle(id);
  if (!article) throw new HttpError(404, "找不到这篇文章");
  // 词库里已有的词（用来在卡片上显示状态）
  const terms = [
    ...article.targets.map((t) => t.term),
    ...article.body.hard_words.map((h) => h.lemma),
    ...article.body.phrases.map((p) => p.lemma),
  ];
  const library = await store.findWordsByTerms(terms);
  return Response.json({ article, library });
});

export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/reading/[id]">) => {
  const { id } = await ctx.params;
  const store = await getStore();
  await store.deleteArticle(id);
  return Response.json({ ok: true });
});
