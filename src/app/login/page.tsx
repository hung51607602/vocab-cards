"use client";
import { useEffect, useState } from "react";
import { Button, ErrorNote, Segmented } from "@/components/ui";
import { PASSWORD_MIN, USERNAME_RULE, validateUsername } from "@/lib/account";
import { api, errMsg } from "@/lib/client/api";
import { IS_DEMO } from "@/lib/config";

export default function LoginPage() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (IS_DEMO) window.location.href = "/";
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "signup") {
        const bad = validateUsername(username);
        if (bad) throw new Error(bad);
      }
      await api(mode === "signup" ? "/api/auth/signup" : "/api/auth/login", { body: { username, password } });
      window.location.href = "/";
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  }

  return (
    <div className="min-h-dvh flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <span className="inline-flex size-14 rounded-2xl bg-accent text-on-accent items-center justify-center font-word font-bold text-xl shadow-card">
            Aa
          </span>
          <h1 className="text-2xl font-semibold mt-4">背单词</h1>
          <p className="text-sm text-ink-3 mt-1">AI 帮你分组、生成例句的单词卡</p>
        </div>

        <div className="rounded-3xl bg-surface border border-line shadow-card p-6">
          <Segmented
            full
            className="mb-5"
            value={mode}
            onChange={(m) => {
              setMode(m);
              setError(null);
            }}
            options={[
              { value: "login", label: "登录" },
              { value: "signup", label: "注册" },
            ]}
          />
          <form onSubmit={submit} className="space-y-3">
            <input
              required
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="用户名"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="input h-12"
            />
            <input
              type="password"
              required
              minLength={PASSWORD_MIN}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              placeholder={mode === "login" ? "密码" : `设置密码（至少 ${PASSWORD_MIN} 位）`}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input h-12"
            />
            {mode === "signup" && <p className="text-[12px] text-ink-3 px-1">{USERNAME_RULE}</p>}
            {error && <ErrorNote msg={error} />}
            <Button type="submit" className="w-full h-12" loading={busy}>
              {mode === "login" ? "登录" : "注册并登录"}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
