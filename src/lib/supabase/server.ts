import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { SUPABASE_PUBLIC_KEY, SUPABASE_URL, serverConfig } from "../config";

/** 以当前登录用户身份访问数据库（受 RLS 行级权限保护） */
export async function supabaseServer() {
  const cookieStore = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_PUBLIC_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(list) {
        try {
          list.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // 在只读上下文里调用时忽略，proxy 会负责刷新 session
        }
      },
    },
  });
}

/** 管理员权限（只在服务端使用，用于写入共享词条、注册账号） */
export function supabaseAdmin() {
  const { supabaseSecret } = serverConfig();
  if (!supabaseSecret) throw new Error("缺少 SUPABASE_SECRET_KEY 环境变量");
  if (supabaseSecret === SUPABASE_PUBLIC_KEY || supabaseSecret.startsWith("sb_publishable_") || jwtRole(supabaseSecret) === "anon") {
    throw new Error("SUPABASE_SECRET_KEY 填成了 Publishable（anon）key，请改填 Secret key（sb_secret_ 开头，或旧版的 service_role）");
  }
  return createClient(SUPABASE_URL, supabaseSecret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** 旧版 Key 是 JWT，读出里面的 role 用来检查有没有填错 */
function jwtRole(key: string): string | null {
  const part = key.split(".")[1];
  if (!part) return null;
  try {
    return JSON.parse(Buffer.from(part, "base64url").toString("utf8")).role ?? null;
  } catch {
    return null;
  }
}
