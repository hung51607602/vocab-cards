import { authErrorMessage, normalizeUsername, PASSWORD_MIN, usernameToEmail, validateUsername } from "@/lib/account";
import { serverConfig } from "@/lib/config";
import { handle, HttpError, readJson } from "@/lib/http";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";

/** 注册：用户名 + 密码（至少 6 位），注册成功后直接登录 */
export const POST = handle(async (req: Request) => {
  const { username, password } = await readJson<{ username?: string; password?: string }>(req);
  const name = String(username ?? "");
  const pass = String(password ?? "");
  const bad = validateUsername(name);
  if (bad) throw new HttpError(400, bad);
  if (pass.length < PASSWORD_MIN) throw new HttpError(400, `密码至少 ${PASSWORD_MIN} 位`);

  const email = usernameToEmail(name, serverConfig().authEmailDomain);
  const { error } = await supabaseAdmin().auth.admin.createUser({
    email,
    password: pass,
    email_confirm: true,
    user_metadata: { username: normalizeUsername(name) },
  });
  if (error) {
    if (/already|registered|exists/i.test(error.message)) throw new HttpError(409, "这个用户名已经有人用了，换一个吧");
    if (/password/i.test(error.message)) throw new HttpError(400, `密码至少 ${PASSWORD_MIN} 位`);
    throw new HttpError(400, `注册失败：${authErrorMessage(error.message)}`);
  }

  const db = await supabaseServer();
  const login = await db.auth.signInWithPassword({ email, password: pass });
  if (login.error) throw new HttpError(400, `注册成功，但自动登录失败，请手动登录（${login.error.message}）`);
  return Response.json({ ok: true });
});
