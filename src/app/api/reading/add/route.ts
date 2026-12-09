import { getStore, handle, HttpError, readJson } from "@/lib/store";
import { READING_GROUP } from "@/lib/server/reading";
import { uniqueTerms } from "@/lib/util";

/**
 * 阅读时把词（或词组）加入词库：放进「阅读生词」分组，并把这个分组排在最前，
 * 下一个 batch 就会背到。下次全量重新分组时，会被归入其他情景分组。
 */
export const POST = handle(async (req: Request) => {
  const { term } = await readJson<{ term?: string }>(req);
  const [t] = uniqueTerms([String(term ?? "")]);
  if (!t) throw new HttpError(400, "这个词不能加入词库");
  const store = await getStore();
  const { added } = await store.addWords([t]);
  const [word] = await store.findWordsByTerms([t]);
  if (!word) throw new Error("加入失败，请重试");
  if (added.length) {
    await store.setTags([{ id: word.id, tags: [READING_GROUP] }]);
    const profile = await store.getProfile();
    const groups = [READING_GROUP, ...(profile.grouping.groups ?? []).filter((g) => g !== READING_GROUP)];
    await store.updateProfile({ grouping: { ...profile.grouping, groups } });
  }
  return Response.json({ word: { ...word, tags: added.length ? [READING_GROUP] : word.tags }, added: added.length > 0 });
});
