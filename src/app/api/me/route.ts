import { availableProviders } from "@/lib/ai/provider";
import { IS_DEMO } from "@/lib/config";
import { getStore, handle, readJson } from "@/lib/store";
import { DEFAULT_SETTINGS, type Settings } from "@/lib/types";

export const GET = handle(async () => {
  const store = await getStore();
  const profile = await store.getProfile();
  return Response.json({ profile, providers: availableProviders(), demo: IS_DEMO });
});

const clamp = (n: unknown, min: number, max: number, d: number) => {
  const v = Number(n);
  return Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v * 100) / 100)) : d;
};

export const PATCH = handle(async (req: Request) => {
  const store = await getStore();
  const body = await readJson<{ settings?: Partial<Settings>; display_name?: string }>(req);
  const profile = await store.getProfile();
  const s = { ...profile.settings, ...(body.settings ?? {}) };
  const settings: Settings = {
    ...s,
    batchSize: clamp(s.batchSize, 5, 200, DEFAULT_SETTINGS.batchSize),
    speechRate: clamp(s.speechRate, 0.5, 1.5, DEFAULT_SETTINGS.speechRate),
    accent: s.accent === "uk" ? "uk" : "us",
    aiProvider: s.aiProvider === "claude" ? "claude" : "deepseek",
    tts: "browser", // AI 语音暂未开放，先固定浏览器朗读
    customScene: String(s.customScene ?? "").slice(0, 80),
  };
  await store.updateProfile({
    settings,
    ...(typeof body.display_name === "string" ? { display_name: body.display_name.slice(0, 30) } : {}),
  });
  return Response.json({ ok: true, settings });
});
