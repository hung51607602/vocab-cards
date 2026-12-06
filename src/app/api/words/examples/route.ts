import { aiGuard, aiJson } from "@/lib/ai/provider";
import { mockExamples } from "@/lib/ai/mock";
import { examplesPrompt, sceneText } from "@/lib/ai/prompts";
import { getStore, handle, HttpError, readJson } from "@/lib/store";
import type { ExtraExample } from "@/lib/types";

export const maxDuration = 60;

/** 换一批例句：按用户设置的场景生成新的例句，并保存到该用户的单词上 */
export const POST = handle(async (req: Request) => {
  const store = await getStore();
  const body = await readJson<{ id?: string; sense?: number }>(req);
  const sense = Number(body.sense ?? 0);
  const [word] = await store.getWords(body.id ? [body.id] : []);
  if (!word?.content) throw new HttpError(404, "找不到这个单词");
  const s = word.content.senses[sense];
  if (!s) throw new HttpError(400, "找不到这个意思");
  const profile = await store.getProfile();
  await aiGuard(store);
  const previous = [...s.examples.map((e) => e.en), ...word.extra_examples.filter((e) => e.sense === sense).map((e) => e.en)].slice(-12);
  const res = await aiJson(profile.settings.aiProvider, examplesPrompt(word.term, s, previous, sceneText(profile.settings)), () =>
    mockExamples(word.term),
  );
  const batch = Math.max(0, ...word.extra_examples.filter((e) => e.sense === sense).map((e) => e.batch)) + 1;
  const fresh: ExtraExample[] = (Array.isArray(res.examples) ? res.examples : [])
    .map((e) => ({ en: String(e?.en ?? "").trim(), zh: String(e?.zh ?? "").trim(), sense, batch }))
    .filter((e) => e.en)
    .slice(0, 3);
  if (!fresh.length) throw new Error("AI 没有生成例句，请重试");
  // 每个意思只保留最近 5 批，避免无限增长
  const keep = word.extra_examples.filter((e) => e.sense !== sense || e.batch > batch - 5);
  const list = [...keep, ...fresh];
  await store.setExtraExamples(word.id, list);
  return Response.json({ extra_examples: list });
});
