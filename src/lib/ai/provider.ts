import "server-only";
import { IS_DEMO, serverConfig } from "../config";
import { HttpError } from "../http";
import type { Store } from "../store/types";
import type { AIProvider } from "../types";

export interface AIRequest {
  system: string;
  user: string;
  images?: string[]; // data URL: data:image/jpeg;base64,...
  maxTokens?: number;
  temperature?: number;
}

export function availableProviders(): Record<AIProvider, boolean> {
  const c = serverConfig();
  return { deepseek: !!c.deepseekKey, claude: !!c.claudeKey };
}

/** 选出实际要用的服务商：优先用户设置，不可用时自动换另一个 */
export function pickProvider(preferred: AIProvider): AIProvider | null {
  const av = availableProviders();
  if (av[preferred]) return preferred;
  if (av.deepseek) return "deepseek";
  if (av.claude) return "claude";
  return null;
}

/** 每人每天的 AI 调用上限（管理员不限） */
export async function aiGuard(store: Store) {
  if (IS_DEMO) return;
  const c = serverConfig();
  const n = await store.aiUsageInc();
  const admin = store.email && c.adminEmails.includes(store.email.toLowerCase());
  if (!admin && n > c.aiDailyLimit) throw new HttpError(429, `今天的 AI 使用次数已达上限（${c.aiDailyLimit} 次），明天再来吧`);
}

function parseJson<T>(text: string): T {
  let t = text.trim();
  t = t.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  try {
    return JSON.parse(t) as T;
  } catch {
    const s = t.indexOf("{");
    const e = t.lastIndexOf("}");
    if (s >= 0 && e > s) return JSON.parse(t.slice(s, e + 1)) as T;
    throw new Error("AI 返回的内容无法解析，请重试");
  }
}

async function callDeepSeek(req: AIRequest): Promise<string> {
  const c = serverConfig();
  const content = req.images?.length
    ? [{ type: "text", text: req.user }, ...req.images.map((url) => ({ type: "image_url", image_url: { url } }))]
    : req.user;
  const res = await fetch(`${c.deepseekBase}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${c.deepseekKey}` },
    body: JSON.stringify({
      model: c.deepseekModel,
      messages: [
        { role: "system", content: req.system },
        { role: "user", content },
      ],
      // 纯文字请求使用 JSON 模式；带图片时只靠提示词要求 JSON，兼容性更好
      ...(req.images?.length ? {} : { response_format: { type: "json_object" } }),
      thinking: { type: "disabled" },
      max_tokens: req.maxTokens ?? 4000,
      temperature: req.temperature ?? 0.7,
    }),
    signal: AbortSignal.timeout(55_000),
  });
  if (!res.ok) throw new Error(`DeepSeek 出错（${res.status}）：${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  return data.choices?.[0]?.message?.content ?? "";
}

async function callClaude(req: AIRequest): Promise<string> {
  const c = serverConfig();
  const images = (req.images ?? []).map((url) => {
    const m = /^data:(image\/[a-z+]+);base64,(.*)$/i.exec(url);
    if (!m) throw new HttpError(400, "图片格式不正确");
    return { type: "image", source: { type: "base64", media_type: m[1], data: m[2] } };
  });
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": c.claudeKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: c.claudeModel,
      max_tokens: req.maxTokens ?? 4000,
      temperature: req.temperature ?? 0.7,
      system: req.system,
      messages: [{ role: "user", content: [...images, { type: "text", text: req.user }] }],
    }),
    signal: AbortSignal.timeout(55_000),
  });
  if (!res.ok) throw new Error(`Claude 出错（${res.status}）：${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  return (data.content ?? [])
    .filter((b: { type: string }) => b.type === "text")
    .map((b: { text: string }) => b.text)
    .join("");
}

/**
 * 调用 AI 并解析 JSON。演示模式下使用 mock 函数，不会真的请求 AI。
 */
export async function aiJson<T>(preferred: AIProvider, req: AIRequest, mock: () => T): Promise<T> {
  if (IS_DEMO && !availableProviders().deepseek && !availableProviders().claude) {
    await new Promise((r) => setTimeout(r, 400));
    return mock();
  }
  const provider = pickProvider(preferred);
  if (!provider) throw new HttpError(503, "还没有配置 AI 接口（DEEPSEEK_API_KEY 或 ANTHROPIC_API_KEY）");
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const text = provider === "claude" ? await callClaude(req) : await callDeepSeek(req);
      if (!text.trim()) throw new Error("AI 返回了空内容");
      return parseJson<T>(text);
    } catch (e) {
      lastErr = e;
      if (e instanceof HttpError) throw e;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("AI 调用失败");
}
