import { authErrorMessage, usernameToEmail, validateUsername } from "@/lib/account";
import { serverConfig } from "@/lib/config";
import { handle, HttpError, readJson } from "@/lib/http";
import { supabaseServer } from "@/lib/supabase/server";

/** 登录：用户名 + 密码。登录状态保存在 cookie 里 */
export const POST = handle(async (req: Request) => {
  const { username, password } = await readJson<{ username?: string; password?: string }>(req);
  const name = String(username ?? "");
  if (validateUsername(name) || !password) throw new HttpError(400, "用户名或密码不正确");
  const db = await supabaseServer();
  const { error } = await db.auth.signInWithPassword({
    email: usernameToEmail(name, serverConfig().authEmailDomain),
    password: String(password),
  });
  if (error) throw new HttpError(400, authErrorMessage(error.message));
  return Response.json({ ok: true });
});
