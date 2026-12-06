import { getStore, handle, HttpError, readJson } from "@/lib/store";
import { shuffle } from "@/lib/util";

/**
 * 选出这次要复习的单词。
 * - 传入 ids：用户在单词表里自己勾选的范围，全部打乱顺序复习
 * - 不传 ids：自动选择。出现次数越少、标记「还要背」的词，被选中的机会越大
 */
export const POST = handle(async (req: Request) => {
  const store = await getStore();
  const body = await readJson<{ ids?: string[]; count?: number; scope?: "all" | "learning" }>(req);
  const words = await store.listWords();

  if (Array.isArray(body.ids) && body.ids.length) {
    const set = new Set(body.ids);
    const picked = words.filter((w) => set.has(w.id));
    if (!picked.length) throw new HttpError(400, "选中的单词不存在了");
    return Response.json({ ids: shuffle(picked).map((w) => w.id) });
  }

  const count = Math.min(200, Math.max(5, Number(body.count) || 20));
  let pool = words.filter((w) => w.seen_count > 0);
  if (body.scope === "learning") pool = pool.filter((w) => w.status === "learning");
  if (!pool.length) throw new HttpError(400, body.scope === "learning" ? "没有标记为「还要背」的词" : "还没有学过的词，先去背新词吧");

  // 加权随机抽样（Efraimidis–Spirakis）：权重越大越容易被抽中
  const keyed = pool.map((w) => {
    const weight = (w.status === "learning" ? 3 : 1) / Math.max(1, w.seen_count);
    return { id: w.id, k: Math.pow(Math.random(), 1 / weight) };
  });
  keyed.sort((a, b) => b.k - a.k);
  return Response.json({ ids: keyed.slice(0, count).map((x) => x.id) });
});
