import { serverConfig } from "@/lib/config";
import { handle, HttpError, readJson } from "@/lib/http";
import { supabaseAdmin } from "@/lib/supabase/server";

/** 登录页用来判断注册时要不要填邀请码 */
export const GET = handle(async () => {
  return Response.json({ inviteRequired: serverConfig().inviteCodes.length > 0 });
});

/**
 * 注册（注册后不需要邮件验证，可以直接登录）
 * - 没有设置 INVITE_CODES：开放注册，任何人都可以注册
 * - 设置了 INVITE_CODES：需要填写其中一个邀请码
 */
export const POST = handle(async (req: Request) => {
  const { email, password, invite } = await readJson<{ email?: string; password?: string; invite?: string }>(req);
  const { inviteCodes } = serverConfig();
  if (inviteCodes.length && (!invite || !inviteCodes.includes(invite.trim()))) throw new HttpError(403, "邀请码不正确");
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
