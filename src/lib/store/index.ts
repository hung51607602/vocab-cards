import "server-only";
import { IS_DEMO } from "../config";
import { supabaseServer } from "../supabase/server";
import { LocalStore } from "./local";
import { SupabaseStore } from "./supabase";
import type { Store } from "./types";
import { HttpError } from "../http";
export { HttpError, handle, readJson } from "../http";

/** 取得当前用户的数据访问对象；未登录则抛出 401 */
export async function getStore(): Promise<Store> {
  if (IS_DEMO) return new LocalStore();
  const db = await supabaseServer();
  const { data, error } = await db.auth.getUser();
  if (error || !data.user) throw new HttpError(401, "请先登录");
  const username = (data.user.user_metadata?.username as string | undefined) ?? data.user.email?.split("@")[0] ?? null;
  return new SupabaseStore(db, data.user.id, username);
}
