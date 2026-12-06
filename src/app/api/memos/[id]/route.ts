import { getStore, handle, readJson } from "@/lib/store";

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/memos/[id]">) => {
  const { id } = await ctx.params;
  const store = await getStore();
  const body = await readJson<{ content?: string; done?: boolean }>(req);
  const patch: { content?: string; done?: boolean } = {};
  if (typeof body.content === "string" && body.content.trim()) patch.content = body.content.trim().slice(0, 2000);
  if (typeof body.done === "boolean") patch.done = body.done;
  await store.updateMemo(id, patch);
  return Response.json({ ok: true });
});

export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/memos/[id]">) => {
  const { id } = await ctx.params;
  const store = await getStore();
  await store.deleteMemo(id);
  return Response.json({ ok: true });
});
