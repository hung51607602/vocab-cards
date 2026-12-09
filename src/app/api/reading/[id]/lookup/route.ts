import { aiGuard, aiJson } from "@/lib/ai/provider";
import { mockContext } from "@/lib/ai/mock";
import { contextPrompt } from "@/lib/ai/prompts";
import { getStore, handle, HttpError, readJson } from "@/lib/store";
import { contextKey, plain, sanitizeNote } from "@/lib/server/reading";
import type { ContextNote } from "@/lib/types";

export const maxDuration = 60;

/**
 * 点词 / 点词组：返回「文中意思」和它在词库里的状态。
 * 生成文章时已经准备好的（较难词、词组）或之前点过的，直接返回，不花 AI 调用。
 */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/reading/[id]/lookup">) => {
  const { id } = await ctx.params;
  const body = await readJson<{ text?: string; kind?: "word" | "phrase"; p?: number; s?: number }>(req);
  const text = String(body.text ?? "").trim();
  const p = Number(body.p);
  const s = Number(body.s);
  if (!text || text.length > 80) throw new HttpError(400, "参数不正确");
  const store = await getStore();
  const article = await store.getArticle(id);
  if (!article) throw new HttpError(404, "找不到这篇文章");
  const sentence = article.body.paragraphs[p]?.[s];
  if (sentence === undefined) throw new HttpError(400, "找不到这句话");

  const lower = text.toLowerCase();
  const key = contextKey(p, s, lower);
  let note: ContextNote | undefined =
    body.kind === "phrase"
      ? article.body.phrases.find((x) => x.text.toLowerCase() === lower)
      : article.body.hard_words.find((x) => x.word === lower);
  note ??= article.context_notes[key];

  if (!note) {
    const profile = await store.getProfile();
    await aiGuard(store);
    const raw = await aiJson(profile.settings.aiProvider, contextPrompt(text, plain(sentence)), () => mockContext(text));
    note = sanitizeNote(raw, lower);
    await store.addArticleNote(id, "context", key, note);
  }
  const { lemma, pos, zh, en } = note;
  const [inLibrary] = await store.findWordsByTerms([lemma]);
  return Response.json({ note: { lemma, pos, zh, en }, inLibrary: inLibrary ?? null });
});
