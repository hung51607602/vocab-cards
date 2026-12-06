// 服务端与客户端共用的环境配置
export const IS_DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === "1";

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_PUBLIC_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

// ===== 仅服务端 =====
export function serverConfig() {
  return {
    supabaseSecret: process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
    deepseekKey: process.env.DEEPSEEK_API_KEY ?? "",
    deepseekModel: process.env.DEEPSEEK_MODEL || "deepseek-flash",
    deepseekBase: process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com",
    claudeKey: process.env.ANTHROPIC_API_KEY ?? "",
    claudeModel: process.env.CLAUDE_MODEL || "claude-sonnet-5-5",
    aiDailyLimit: Number(process.env.AI_DAILY_LIMIT || 300),
    // 用户名转换成内部邮箱时用的域名（不会真的发邮件）。上线后不要再改，否则旧账号会登录不了
    authEmailDomain: process.env.AUTH_EMAIL_DOMAIN || "users.vocab-cards.app",
  };
}
