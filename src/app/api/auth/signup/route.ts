import { serverConfig } from "@/lib/config";
import { handle, HttpError, readJson } from "@/lib/http";
import { supabaseAdmin } from "@/lib/supabase/server";

/** 使用邀请码注册（注册后不需要邮件验证，可以直接登录） */
export const POST = handle(async (req: Request) => {
  const { email, password, invite } = await readJson<{ email?: string; password?: string; invite?: string }>(req);
  const { inviteCodes } = serverConfig();
  if (!inviteCodes.length) throw new HttpError(403, "注册还没有开放（管理员未设置邀请码）");
  if (!invite || !inviteCodes.includes(invite.trim())) throw new HttpError(403, "邀请码不正确");
  const mail = String(email ?? "")
    .trim()
    .toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) throw new HttpError(400, "邮箱格式不正确");
  if (String(password ?? "").length < 6) throw new HttpError(400, "密码至少 6 位");

  const { error } = await supabaseAdmin().auth.admin.createUser({
    email: mail,
    password: String(password),
    email_confirm: true,
  });
  if (error) {
    if (/already|registered|exists/i.test(error.message)) throw new HttpError(409, "这个邮箱已经注册过了，请直接登录");
    throw new HttpError(400, error.message);
  }
  return Response.json({ ok: true });
});
