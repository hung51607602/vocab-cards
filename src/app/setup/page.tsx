export default function SetupPage() {
  return (
    <div className="min-h-dvh flex items-center justify-center p-6">
      <div className="max-w-md rounded-3xl bg-surface border border-line shadow-card p-6 space-y-3">
        <h1 className="text-xl font-semibold">还差一步：连接数据库</h1>
        <p className="text-[15px] text-ink-2 leading-relaxed">
          网站还没有读到 Supabase 的设置。请在 Vercel 项目的 Settings → Environment Variables 里填好以下变量，然后重新部署：
        </p>
        <ul className="text-[14px] font-mono bg-surface-2 rounded-xl p-4 space-y-1">
          <li>NEXT_PUBLIC_SUPABASE_URL</li>
          <li>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</li>
          <li>SUPABASE_SECRET_KEY</li>
          <li>DEEPSEEK_API_KEY</li>
          <li>INVITE_CODES</li>
        </ul>
        <p className="text-[13px] text-ink-3">详细步骤见项目 README 的「部署」一节。只想在本机试用？运行 npm run demo。</p>
      </div>
    </div>
  );
}
