"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "@/lib/client/api";
import { DEFAULT_SETTINGS, type AIProvider, type Profile, type Settings } from "@/lib/types";

interface MeState {
  profile: Profile | null;
  settings: Settings;
  providers: Record<AIProvider, boolean>;
  demo: boolean;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
}

const Ctx = createContext<MeState | null>(null);

export function MeProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [providers, setProviders] = useState<Record<AIProvider, boolean>>({ deepseek: false, claude: false });
  const [demo, setDemo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const r = await api<{ profile: Profile; providers: Record<AIProvider, boolean>; demo: boolean }>("/api/me");
      setProfile(r.profile);
      setProviders(r.providers);
      setDemo(r.demo);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const updateSettings = useCallback(async (patch: Partial<Settings>) => {
    setProfile((p) => (p ? { ...p, settings: { ...p.settings, ...patch } } : p));
    const r = await api<{ settings: Settings }>("/api/me", { method: "PATCH", body: { settings: patch } });
    setProfile((p) => (p ? { ...p, settings: r.settings } : p));
  }, []);

  return (
    <Ctx.Provider
      value={{
        profile,
        settings: profile?.settings ?? DEFAULT_SETTINGS,
        providers,
        demo,
        loading,
        error,
        refresh,
        updateSettings,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useMe() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useMe 必须在 MeProvider 里使用");
  return v;
}
