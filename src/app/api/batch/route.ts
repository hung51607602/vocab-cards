import { getStore, handle, HttpError, readJson } from "@/lib/store";
import { groupsOf, nextBatchPreview, orderUnseen, validBatch } from "@/lib/server/logic";
import type { ActiveBatch } from "@/lib/types";

/** 首页需要的学习状态：进行中的 batch、下一个 batch 预览、待复习数量 */
export const GET = handle(async () => {
  const store = await getStore();
  const [profile, words] = await Promise.all([store.getProfile(), store.listWords()]);
  const active = validBatch(profile.active_batch, words);
  return Response.json({
    active,
    next: nextBatchPreview(words, profile, active),
    unseen: words.filter((w) => w.seen_count === 0).length,
    total: words.length,
    toReview: words.filter((w) => w.seen_count > 0 && w.status === "learning").length,
    seen: words.filter((w) => w.seen_count > 0).length,
    batchesDone: profile.batches_done,
    batchSize: profile.settings.batchSize,
  });
});

/**
 * action = start：继续进行中的 batch，没有的话新建一个
 * action = complete：完成当前 batch
 */
export const POST = handle(async (req: Request) => {
  const store = await getStore();
  const { action } = await readJson<{ action?: string }>(req);
  const [profile, words] = await Promise.all([store.getProfile(), store.listWords()]);

  if (action === "start") {
    const active = validBatch(profile.active_batch, words);
    if (active) {
      await store.updateProfile({ active_batch: active });
      return Response.json({ batch: active });
    }
    const list = orderUnseen(words, profile.grouping).slice(0, profile.settings.batchSize);
    if (!list.length) throw new HttpError(400, "没有新的单词了，先去上传一些吧");
    const batch: ActiveBatch = {
      ids: list.map((w) => w.id),
      position: 0,
      created_at: new Date().toISOString(),
      groups: groupsOf(list),
      number: profile.batches_done + 1,
    };
    await store.updateProfile({ active_batch: batch });
    return Response.json({ batch });
  }

  if (action === "complete") {
    if (profile.active_batch) {
      await store.updateProfile({ active_batch: null, batches_done: profile.batches_done + 1 });
    }
    return Response.json({ ok: true });
  }

  throw new HttpError(400, "未知操作");
});
