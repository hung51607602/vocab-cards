"use client";
import { Check, ClipboardPaste, FileUp, Loader2, Plus, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button, Card, ErrorNote, PageHeader, Segmented, cx } from "@/components/ui";
import { api, errMsg } from "@/lib/client/api";
import { parseSimpleList, readUpload } from "@/lib/client/files";
import { METHOD_LABELS, type Grouping, type UserWord } from "@/lib/types";
import { normalizeTerm, isValidTerm, uniqueTerms } from "@/lib/util";

type Step = "input" | "working" | "preview" | "importing" | "done";

export default function UploadPage() {
  const [tab, setTab] = useState<"paste" | "file">("paste");
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [step, setStep] = useState<Step>("input");
  const [progress, setProgress] = useState("");
  const [terms, setTerms] = useState<string[]>([]);
  const [existing, setExisting] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [warn, setWarn] = useState<string | null>(null);
  const [addInput, setAddInput] = useState("");
  const [result, setResult] = useState<{ added: number; skipped: number; grouping?: Grouping; mode?: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    api<{ words: UserWord[] }>("/api/words")
      .then((r) => setExisting(new Set(r.words.map((w) => w.term))))
      .catch(() => {});
  }, [step]);

  async function extractText(t: string): Promise<string[]> {
    const simple = parseSimpleList(t);
    if (simple) return simple;
    const r = await api<{ terms: string[] }>("/api/extract", { body: { text: t } });
    return r.terms;
  }

  async function recognise() {
    setError(null);
    setWarn(null);
    setStep("working");
    const found: string[] = [];
    const failed: string[] = [];
    try {
      if (tab === "paste") {
        if (!text.trim()) throw new Error("请先粘贴单词");
        setProgress("正在识别…");
        found.push(...(await extractText(text)));
      } else {
        if (!files.length) throw new Error("请先选择文件");
        for (let i = 0; i < files.length; i++) {
          const f = files[i];
          const tag = files.length > 1 ? `（${i + 1}/${files.length}）` : "";
          try {
            setProgress(`正在读取 ${f.name}${tag}`);
            const x = await readUpload(f);
            if (x.kind === "text") {
              setProgress(`正在识别 ${f.name}${tag}`);
              found.push(...(await extractText(x.text)));
            } else {
              for (let j = 0; j < x.images.length; j++) {
                setProgress(`AI 正在识别图片 ${f.name}${x.images.length > 1 ? ` 第 ${j + 1}/${x.images.length} 页` : ""}${tag}`);
                const r = await api<{ terms: string[] }>("/api/extract", { body: { images: [x.images[j]] } });
                found.push(...r.terms);
              }
            }
          } catch (e) {
            failed.push(`${f.name}：${errMsg(e)}`);
          }
        }
      }
      const list = uniqueTerms(found);
      if (failed.length) setWarn(failed.join("\n"));
      if (!list.length) throw new Error(failed.length ? "没有识别出单词" : "没有识别出英文单词，请检查内容");
      setTerms(list);
      setStep("preview");
    } catch (e) {
      setError(errMsg(e));
      setStep("input");
    }
  }

  const fresh = terms.filter((t) => !existing.has(t));

  async function doImport() {
    setStep("importing");
    setError(null);
    try {
      setProgress("正在保存单词…");
      const r = await api<{ added: string[]; skipped: string[] }>("/api/words", { body: { terms: fresh } });
      setProgress("AI 正在按情景给单词分组…");
      let g: { grouping?: Grouping; mode?: string } = {};
      try {
        g = await api<{ grouping: Grouping; mode: string }>("/api/group", { body: {} });
      } catch (e) {
        setWarn(`单词已保存，但分组失败：${errMsg(e)}。可以稍后在「设置」里点「立即重新分组」。`);
      }
      setResult({ added: r.added.length, skipped: r.skipped.length, ...g });
      setStep("done");
    } catch (e) {
      setError(errMsg(e));
      setStep("preview");
    }
  }

  function addTerm() {
    const parts = addInput
      .split(/[,，;；\n]/)
      .map(normalizeTerm)
      .filter((t) => t && isValidTerm(t));
    if (!parts.length) return;
    setTerms((ts) => uniqueTerms([...ts, ...parts]));
    setAddInput("");
  }

  function reset() {
    setStep("input");
    setText("");
    setFiles([]);
    setTerms([]);
    setResult(null);
    setWarn(null);
    setError(null);
  }

  return (
    <div>
      <PageHeader title="上传单词" sub="粘贴、拍照、PDF、Excel、TXT 都可以，AI 会自动识别" />

      <div className="space-y-4">
        {error && <ErrorNote msg={error} />}
        {warn && <p className="whitespace-pre-line text-[13px] text-again bg-again-soft rounded-xl px-4 py-3">{warn}</p>}

        {(step === "input" || step === "working") && (
          <Card className="p-5 space-y-4">
            <Segmented
              value={tab}
              onChange={setTab}
              options={[
                {
                  value: "paste",
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <ClipboardPaste className="size-4" />
                      粘贴文字
                    </span>
                  ),
                },
                {
                  value: "file",
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <FileUp className="size-4" />
                      上传文件
                    </span>
                  ),
                },
              ]}
            />

            {tab === "paste" ? (
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={"每行一个词，或直接粘贴课堂笔记、单词表…\n\nabandon\nallocate\ntake into account"}
                rows={9}
                className="input resize-y leading-relaxed min-h-[200px]"
              />
            ) : (
              <div>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                    const dropped = Array.from(e.dataTransfer.files);
                    setFiles((f) => [...f, ...dropped]);
                  }}
                  className={cx(
                    "w-full rounded-2xl border-2 border-dashed py-10 flex flex-col items-center gap-2 transition",
                    dragOver ? "border-accent bg-accent-soft" : "border-line hover:border-ink-3",
                  )}
                >
                  <FileUp className="size-7 text-ink-3" />
                  <span className="font-medium">点击选择文件或拍照</span>
                  <span className="text-[12px] text-ink-3">图片 · PDF · Excel (.xlsx) · CSV · TXT，可多选</span>
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  multiple
                  accept="image/*,.pdf,.xlsx,.csv,.tsv,.txt,.md,text/plain"
                  className="hidden"
                  onChange={(e) => {
                    const picked = Array.from(e.target.files ?? []); // 先取出来，再清空 input
                    setFiles((f) => [...f, ...picked]);
                    e.target.value = "";
                  }}
                />
                {files.length > 0 && (
                  <ul className="mt-3 space-y-1.5">
                    {files.map((f, i) => (
                      <li key={i} className="flex items-center justify-between gap-2 text-sm bg-surface-2 rounded-lg px-3 h-9">
                        <span className="truncate">{f.name}</span>
                        <button
                          aria-label="移除"
                          onClick={() => setFiles((fs) => fs.filter((_, j) => j !== i))}
                          className="text-ink-3 hover:text-ink"
                        >
                          <X className="size-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <Button
              className="w-full"
              onClick={recognise}
              loading={step === "working"}
              disabled={tab === "paste" ? !text.trim() : !files.length}
            >
              {step === "working" ? (
                progress
              ) : (
                <>
                  <Sparkles className="size-4" /> 识别单词
                </>
              )}
            </Button>
            <p className="text-[12px] text-ink-3 text-center">每行一个英文词的简单清单会直接导入，不消耗 AI 次数</p>
          </Card>
        )}

        {(step === "preview" || step === "importing") && (
          <Card className="p-5 space-y-4">
            <div className="flex items-baseline justify-between">
              <p className="font-medium">识别到 {terms.length} 个</p>
              <p className="text-[13px] text-ink-3">
                新词 <span className="text-accent font-medium">{fresh.length}</span>
                {terms.length - fresh.length > 0 && ` · 已在词库 ${terms.length - fresh.length}`}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-[45dvh] overflow-y-auto thin-scroll">
              {terms.map((t) => {
                const dup = existing.has(t);
                return (
                  <span
                    key={t}
                    className={cx(
                      "inline-flex items-center gap-1 rounded-lg pl-2.5 pr-1 h-8 text-[14px] border",
                      dup ? "border-line text-ink-3 bg-surface-2 line-through" : "border-line bg-surface",
                    )}
                    title={dup ? "已在词库，不会重复导入" : undefined}
                  >
                    {t}
                    <button
                      aria-label={`移除 ${t}`}
                      onClick={() => setTerms((ts) => ts.filter((x) => x !== t))}
                      className="size-6 rounded-md flex items-center justify-center text-ink-3 hover:bg-surface-2 hover:text-ink"
                    >
                      <X className="size-3.5" />
                    </button>
                  </span>
                );
              })}
            </div>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                addTerm();
              }}
            >
              <input
                value={addInput}
                onChange={(e) => setAddInput(e.target.value)}
                placeholder="漏了？手动补充"
                className="input h-11"
                autoCapitalize="none"
              />
              <Button type="submit" variant="secondary" className="shrink-0 w-11 px-0" aria-label="添加">
                <Plus className="size-5" strokeWidth={2.4} />
              </Button>
            </form>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={reset} disabled={step === "importing"}>
                重新上传
              </Button>
              <Button className="flex-1" onClick={doImport} loading={step === "importing"} disabled={!fresh.length}>
                {step === "importing" ? progress : `导入 ${fresh.length} 个新词`}
              </Button>
            </div>
          </Card>
        )}

        {step === "done" && result && (
          <Card className="p-6 text-center fade-up">
            <div className="size-14 rounded-full bg-good-soft text-good flex items-center justify-center mx-auto">
              <Check className="size-7" />
            </div>
            <p className="text-xl font-semibold mt-4">导入了 {result.added} 个新词</p>
            {result.grouping?.method && (
              <p className="text-sm text-ink-3 mt-1.5">
                {result.mode === "full" ? "AI 重新整理了全部分组" : "AI 已把新词放进合适的分组"}（{METHOD_LABELS[result.grouping.method]}
                ，共 {result.grouping.groups?.length ?? 0} 组）
              </p>
            )}
            <div className="flex flex-col gap-2.5 mt-6 max-w-xs mx-auto">
              <Link href="/learn" className="h-11 rounded-xl bg-accent text-on-accent font-medium inline-flex items-center justify-center">
                开始背
              </Link>
              <Button variant="ghost" onClick={reset}>
                继续上传
              </Button>
            </div>
          </Card>
        )}

        {step === "working" && (
          <p className="text-center text-[13px] text-ink-3 flex items-center justify-center gap-2">
            <Loader2 className="size-4 animate-spin" /> 图片和 PDF 需要 AI 识别，可能要十几秒
          </p>
        )}
      </div>
    </div>
  );
}
