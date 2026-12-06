import { getStore, handle, readJson } from "@/lib/store";
import { runGrouping } from "@/lib/server/logic";

export const maxDuration = 300;

/** AI 分组：新词归入已有分组；词量增加 100 或每两周自动换一种分组方式；force=true 立即重新分组 */
export const POST = handle(async (req: Request) => {
  const store = await getStore();
  const body = await readJson<{ force?: boolean }>(req).catch(() => ({ force: false }));
  const res = await runGrouping(store, { force: !!body.force });
  return Response.json(res);
});
