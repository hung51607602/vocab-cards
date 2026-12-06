/**
 * 账号：只用「用户名 + 密码」。
 * Supabase 的登录系统要求每个账号有一个邮箱，所以服务端把用户名转成一个内部用的邮箱
 * （不会发任何邮件，用户也看不到）。用户名支持中文、英文、数字，不区分大小写。
 */
export const USERNAME_RULE = "用户名可用中文、英文、数字、_ 或 -，英文 2–20 个字符或中文最多 10 个字";
export const PASSWORD_MIN = 6;

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateUsername(raw: string): string | null {
  const u = normalizeUsername(raw);
  const bytes = new TextEncoder().encode(u).length;
  if ([...u].length < 2 || [...u].length > 20 || bytes > 30) return USERNAME_RULE;
  if (!/^[\p{L}\p{N}_-]+$/u.test(u)) return USERNAME_RULE;
  return null;
}

/** 用户名 → 内部邮箱（转成十六进制，中文也能用；只在服务端调用） */
/** 把 Supabase 的错误转成中文提示 */
export function authErrorMessage(message: string): string {
  if (/fetch|network|timeout/i.test(message)) return "连不上数据库，请稍后再试（或检查 Supabase 设置）";
  if (/invalid login|invalid credentials/i.test(message)) return "用户名或密码不正确";
  return message;
}

export function usernameToEmail(raw: string, domain: string): string {
  const bytes = new TextEncoder().encode(normalizeUsername(raw));
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `u${hex}@${domain}`;
}
