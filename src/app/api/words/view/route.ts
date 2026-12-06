import { getStore, handle, HttpError, readJson } from "@/lib/store";
import type { ViewMode, ViewResult } from "@/lib/types";

const MODES: ViewMode[] = ["learn", "review", "spell"];
const RESULTS: ViewResult[] = ["known", "learning", "correct", "wrong"];

/** 记录一次出现：次数 +1、更新标记；背新词时同时保存 batch 进度 */
export const POST = handle(async (req: Request) => {
  const store = await getStore();
  const body = await readJson<{ id?: string; mode?: ViewMode; result?: ViewResult; batchPosition?: number }>(req);
  if (!body.id || !MODES.includes(body.mode as ViewMode)) throw new HttpError(400, "参数不正确");
  const result = RESULTS.includes(body.result as ViewResult) ? (body.result as ViewResult) : null;
  await store.recordView(body.id, body.mode as ViewMode, result);
  if (body.mode === "learn" && typeof body.batchPosition === "number") {
    const profile = await store.getProfile();
    const b = profile.active_batch;
    if (b && b.ids.includes(body.id)) {
      await store.updateProfile({ active_batch: { ...b, position: Math.max(b.position, body.batchPosition) } });
    }
  }
  return Response.json({ ok: true });
});
