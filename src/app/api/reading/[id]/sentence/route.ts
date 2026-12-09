import { aiGuard, aiJson } from "@/lib/ai/provider";
import { mockSentence } from "@/lib/ai/mock";
import { sentencePrompt } from "@/lib/ai/prompts";
import { getStore, handle, HttpError, readJson } from "@/lib/store";
import { plain, sanitizeSentence } from "@/lib/server/reading";

export const maxDuration = 60;

/** 句子解析：翻译、主干、结构、句式。生成后保存在文章里，再看不重复生成 */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/reading/[id]/sentence">) => {
  const { id } = await ctx.params;
  const body = await readJson<{ p?: number; s?: number }>(req);
  const p = Number(body.p);
  const s = Number(body.s);
  const store = await getStore();
  const article = await store.getArticle(id);
  if (!article) throw new HttpError(404, "找不到这篇文章");
  const sentence = article.body.paragraphs[p]?.[s];
  if (sentence === undefined) throw new HttpError(400, "找不到这句话");
  const key = `${p}.${s}`;
  if (article.sentence_notes[key]) return Response.json({ note: article.sentence_notes[key] });

  const profile = await store.getProfile();
  await aiGuard(store);
  const raw = await aiJson(profile.settings.aiProvider, sentencePrompt(plain(sentence), plain(article.body.paragraphs[p].join(" "))), () =>
    mockSentence(sentence),
  );
  const note = sanitizeSentence(raw);
  await store.addArticleNote(id, "sentence", key, note);
  return Response.json({ note });
});
