import { aiGuard, aiJson } from "@/lib/ai/provider";
import { mockExtract } from "@/lib/ai/mock";
import { extractPrompt } from "@/lib/ai/prompts";
import { getStore, handle, HttpError, readJson } from "@/lib/store";
import { uniqueTerms } from "@/lib/util";

export const maxDuration = 60;

/** 用 AI 从文字或图片中识别出要背的单词 */
export const POST = handle(async (req: Request) => {
  const store = await getStore();
  const body = await readJson<{ text?: string; images?: string[] }>(req);
  const images = (body.images ?? []).filter((x) => typeof x === "string" && x.startsWith("data:image/")).slice(0, 4);
  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!images.length && !text) throw new HttpError(400, "没有可识别的内容");
  const profile = await store.getProfile();
  await aiGuard(store);
  const p = extractPrompt(images.length ? null : text);
  const res = await aiJson(profile.settings.aiProvider, { ...p, images, maxTokens: 6000, temperature: 0.1 }, () =>
    mockExtract(images.length ? null : text),
  );
  const terms = uniqueTerms(Array.isArray(res.terms) ? res.terms.map(String) : []);
  return Response.json({ terms });
});
