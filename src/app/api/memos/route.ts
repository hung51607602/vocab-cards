import { DEFAULT_MEMOS } from "@/lib/memo-defaults";
import { getStore, handle, HttpError, readJson } from "@/lib/store";

export const GET = handle(async () => {
  const store = await getStore();
  let memos = await store.listMemos();
  const profile = await store.getProfile();
  if (!profile.settings.memoSeeded) {
    if (!memos.length) memos = await store.addMemos(DEFAULT_MEMOS);
    await store.updateProfile({ settings: { ...profile.settings, memoSeeded: true } });
  }
  return Response.json({ memos });
});

export const POST = handle(async (req: Request) => {
  const store = await getStore();
  const { content } = await readJson<{ content?: string }>(req);
  const text = String(content ?? "").trim();
  if (!text) throw new HttpError(400, "内容不能为空");
  const [memo] = await store.addMemos([text.slice(0, 2000)]);
  return Response.json({ memo });
});
