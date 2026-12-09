// 服务端与客户端共用的环境配置
export const IS_DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === "1";

/** 只保留 https://xxx.supabase.co 这一部分（容错：去掉多复制的 /rest/v1/ 等路径、空格和结尾斜杠） */
export function cleanSupabaseUrl(raw: string | undefined): string {
  const v = (raw ?? "").trim();
  if (!v) return "";
  try {
    return new URL(v.startsWith("http") ? v : `https://${v}`).origin;
  } catch {
    return v.replace(/\/+$/, "");
  }
}

export const SUPABASE_URL = cleanSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
export const SUPABASE_PUBLIC_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

// ===== 仅服务端 =====
export function serverConfig() {
  return {
    supabaseSecret: (process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim(),
    deepseekKey: (process.env.DEEPSEEK_API_KEY ?? "").trim(),
    deepseekModel: process.env.DEEPSEEK_MODEL || "deepseek-flash",
    deepseekBase: process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com",
    claudeKey: (process.env.ANTHROPIC_API_KEY ?? "").trim(),
    claudeModel: process.env.CLAUDE_MODEL || "claude-sonnet-5-5",
    // 每人每天 AI 调用上限；不设置（或设为 0）= 不限制
    aiDailyLimit: Math.max(0, Number(process.env.AI_DAILY_LIMIT) || 0),
    // 用户名转换成内部邮箱时用的域名（不会真的发邮件）。上线后不要再改，否则旧账号会登录不了
    authEmailDomain: process.env.AUTH_EMAIL_DOMAIN || "users.vocab-cards.app",
  };
}
