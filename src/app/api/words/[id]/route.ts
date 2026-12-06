import { getStore, handle, HttpError, readJson } from "@/lib/store";

/** 修改标记：还要背 / 记住了 */
export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/words/[id]">) => {
  const { id } = await ctx.params;
  const store = await getStore();
  const body = await readJson<{ status?: string }>(req);
  if (body.status !== "learning" && body.status !== "known") throw new HttpError(400, "标记不正确");
  await store.setStatus(id, body.status);
  return Response.json({ ok: true });
});
