import { getStore, handle, HttpError, readJson } from "@/lib/store";
import { uniqueTerms } from "@/lib/util";

export const maxDuration = 60;

/** 单词表 */
export const GET = handle(async () => {
  const store = await getStore();
  const words = await store.listWords();
  return Response.json({ words });
});

/** 导入单词 */
export const POST = handle(async (req: Request) => {
  const store = await getStore();
  const body = await readJson<{ terms?: string[] }>(req);
  const terms = uniqueTerms(Array.isArray(body.terms) ? body.terms.map(String) : []);
  if (!terms.length) throw new HttpError(400, "没有有效的单词");
  if (terms.length > 2000) throw new HttpError(400, "一次最多导入 2000 个词");
  const res = await store.addWords(terms);
  return Response.json(res);
});

/** 删除单词 */
export const DELETE = handle(async (req: Request) => {
  const store = await getStore();
  const body = await readJson<{ ids?: string[] }>(req);
  const ids = (body.ids ?? []).filter((x) => typeof x === "string");
  if (!ids.length) throw new HttpError(400, "没有选择单词");
  await store.deleteWords(ids);
  return Response.json({ ok: true });
});
