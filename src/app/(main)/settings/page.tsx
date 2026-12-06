"use client";
import { Minus, Plus, Volume2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useMe } from "@/components/MeProvider";
import { Button, Card, ErrorNote, PageHeader, Segmented, Spinner, Toggle, cx } from "@/components/ui";
import { api, errMsg } from "@/lib/client/api";
import { speak } from "@/lib/client/tts";
import { METHOD_LABELS, SCENE_LABELS, type Grouping, type Scene } from "@/lib/types";

function Row({ label, sub, children }: { label: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3.5">
      <div className="min-w-0">
        <p className="text-[15px]">{label}</p>
        {sub && <p className="text-[12px] text-ink-3 mt-0.5">{sub}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <p className="text-[13px] text-ink-3 px-1 mb-2">{title}</p>
      <Card className="divide-y divide-line">{children}</Card>
    </section>
  );
}

export default function SettingsPage() {
  const { profile, settings, providers, updateSettings, refresh, demo } = useMe();
  const [error, setError] = useState<string | null>(null);
  const [batch, setBatch] = useState(settings.batchSize);
  const [custom, setCustom] = useState(settings.customScene);
  const [regrouping, setRegrouping] = useState(false);
  const [regroupMsg, setRegroupMsg] = useState<string | null>(null);

  useEffect(() => setBatch(settings.batchSize), [settings.batchSize]);
  useEffect(() => setCustom(settings.customScene), [settings.customScene]);

  const save = (patch: Parameters<typeof updateSettings>[0]) => updateSettings(patch).catch((e) => setError(errMsg(e)));

  if (!profile) return <Spinner className="py-20" />;
  const g = profile.grouping;

  return (
    <div className="pb-10">
      <PageHeader title="设置" />
      <div className="space-y-6">
        {error && <ErrorNote msg={error} />}

        <Section title="学习">
          <Row label="每个 batch 的词数" sub="默认 30 个">
            <div className="flex items-center gap-1">
              <button
                aria-label="减少"
                onClick={() => {
                  const v = Math.max(5, batch - 5);
                  setBatch(v);
                  save({ batchSize: v });
                }}
                className="size-9 rounded-lg bg-surface-2 flex items-center justify-center"
              >
                <Minus className="size-4" />
              </button>
              <input
                type="number"
                inputMode="numeric"
                value={batch}
                min={5}
                max={200}
                onChange={(e) => setBatch(Number(e.target.value))}
                onBlur={() => save({ batchSize: Math.min(200, Math.max(5, batch || 30)) })}
                className="w-14 h-9 text-center rounded-lg bg-transparent tabular-nums text-[15px] outline-none"
                aria-label="每个 batch 的词数"
              />
              <button
                aria-label="增加"
                onClick={() => {
                  const v = Math.min(200, batch + 5);
                  setBatch(v);
                  save({ batchSize: v });
                }}
                className="size-9 rounded-lg bg-surface-2 flex items-center justify-center"
              >
                <Plus className="size-4" />
              </button>
            </div>
          </Row>
        </Section>

        <Section title="发音">
          <Row label="口音">
            <Segmented
              value={settings.accent}
              onChange={(v) => save({ accent: v })}
              options={[
                { value: "us", label: "美音" },
                { value: "uk", label: "英音" },
              ]}
            />
          </Row>
          <Row label="语速">
            <Segmented
              value={settings.speechRate}
              onChange={(v) => save({ speechRate: v })}
              options={[
                { value: 0.7, label: "慢" },
                { value: 0.9, label: "正常" },
                { value: 1.05, label: "快" },
              ]}
            />
          </Row>
          <Row label="出卡时自动朗读">
            <Toggle checked={settings.autoPlay} onChange={(v) => save({ autoPlay: v })} label="自动朗读" />
          </Row>
          <Row label="发音来源" sub="AI 语音（更自然）之后开放">
            <Segmented
              value={settings.tts}
              onChange={(v) => v === "browser" && save({ tts: v })}
              options={[
                { value: "browser", label: "浏览器" },
                { value: "ai", label: <span className="opacity-40">AI 语音</span> },
              ]}
            />
          </Row>
          <div className="px-4 py-3">
            <Button
              variant="secondary"
              className="h-9 text-sm"
              onClick={() => speak("Practice makes perfect.", settings.accent, settings.speechRate)}
            >
              <Volume2 className="size-4" /> 试听
            </Button>
          </div>
        </Section>

        <Section title="例句">
          <div className="px-4 py-3.5 space-y-3">
            <div>
              <p className="text-[15px]">例句场景</p>
              <p className="text-[12px] text-ink-3 mt-0.5">点「换一批」时，AI 会按这个场景生成新例句</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(SCENE_LABELS) as Scene[]).map((s) => (
                <button
                  key={s}
                  onClick={() => save({ scene: s })}
                  className={cx(
                    "h-8 px-3 rounded-full text-[13px] border transition",
                    settings.scene === s ? "bg-ink text-bg border-ink" : "border-line text-ink-2",
                  )}
                >
                  {SCENE_LABELS[s]}
                </button>
              ))}
            </div>
            {settings.scene === "custom" && (
              <input
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                onBlur={() => save({ customScene: custom })}
                placeholder="例如：生物课、IELTS 口语、医院"
                className="input h-10 text-[15px]"
                maxLength={80}
              />
            )}
          </div>
          <Row label="显示例句中文翻译">
            <Toggle checked={settings.showExampleZh} onChange={(v) => save({ showExampleZh: v })} label="显示例句翻译" />
          </Row>
        </Section>

        <Section title="AI">
          <Row label="使用的 AI" sub={demo ? "演示模式下使用示例数据" : "未配置的会自动换成另一个"}>
            <Segmented
              value={settings.aiProvider}
              onChange={(v) => save({ aiProvider: v })}
              options={[
                { value: "deepseek", label: `DeepSeek${providers.deepseek ? "" : "（未配置）"}` },
                { value: "claude", label: `Claude${providers.claude ? "" : "（未配置）"}` },
              ]}
            />
          </Row>
          <div className="px-4 py-3.5 space-y-3">
            <div>
              <p className="text-[15px]">单词分组</p>
              <p className="text-[12px] text-ink-3 mt-0.5 leading-relaxed">
                {g.method
                  ? `当前${METHOD_LABELS[g.method]}，共 ${g.groups?.length ?? 0} 组${g.at ? `，${new Date(g.at).toLocaleDateString()} 整理` : ""}。`
                  : "还没有分组。"}
                词量每增加 100 个或每两周，AI 会自动换一种分组方式。
              </p>
            </div>
            <Button
              variant="secondary"
              className="h-9 text-sm"
              loading={regrouping}
              onClick={async () => {
                setRegrouping(true);
                setRegroupMsg(null);
                try {
                  const r = await api<{ grouping: Grouping; mode: string }>("/api/group", { body: { force: true } });
                  setRegroupMsg(
                    r.mode === "none"
                      ? "还没有单词"
                      : `已重新分组：${METHOD_LABELS[r.grouping.method ?? "scene"]}，${r.grouping.groups?.length ?? 0} 组`,
                  );
                  refresh();
                } catch (e) {
                  setRegroupMsg(errMsg(e));
                } finally {
                  setRegrouping(false);
                }
              }}
            >
              立即重新分组
            </Button>
            {regroupMsg && <p className="text-[13px] text-ink-2">{regroupMsg}</p>}
          </div>
        </Section>

        <p className="text-center text-[12px] text-ink-3">{profile.username ? `用户名：${profile.username}` : null}</p>
      </div>
    </div>
  );
}
