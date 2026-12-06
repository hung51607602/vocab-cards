import { getStore, handle, HttpError, readJson } from "@/lib/store";
import { ensureContent } from "@/lib/server/logic";

export const maxDuration = 60;

/** 取得单词的完整卡片内容；还没有内容的会即时调用 AI 生成（每次最多 6 个） */
export const POST = handle(async (req: Request) => {
  const store = await getStore();
  const body = await readJson<{ ids?: string[]; generate?: boolean }>(req);
  const ids = (body.ids ?? []).filter((x) => typeof x === "string").slice(0, 50);
  if (!ids.length) throw new HttpError(400, "缺少单词");
  const words = await store.getWords(ids);
  let errors: Record<string, string> = {};
  if (body.generate !== false) {
    const missing = words.filter((w) => !w.content).slice(0, 6);
    if (missing.length) errors = await ensureContent(store, await store.getProfile(), missing);
  }
  return Response.json({ words, errors });
});
