import { getStore, handle, HttpError, readJson } from "@/lib/store";
import { ensureEntries } from "@/lib/server/logic";
import { uniqueTerms } from "@/lib/util";

export const maxDuration = 60;

/** 按词条取卡片内容（不要求在词库里），缺的即时生成。阅读时查词、后台预先生成都用它 */
export const POST = handle(async (req: Request) => {
  const body = await readJson<{ terms?: string[]; generate?: boolean }>(req);
  const terms = uniqueTerms((body.terms ?? []).map(String)).slice(0, 6);
  if (!terms.length) throw new HttpError(400, "缺少单词");
  const store = await getStore();
  const profile = await store.getProfile();
  const { contents, errors } = await ensureEntries(store, profile, terms, body.generate !== false);
  return Response.json({ contents, errors });
});
