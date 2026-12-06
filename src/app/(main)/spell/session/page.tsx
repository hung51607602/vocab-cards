"use client";
import { Check, Eye, Lightbulb, Volume2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useMe } from "@/components/MeProvider";
import { Button, ErrorNote, Spinner, cx } from "@/components/ui";
import { api, errMsg } from "@/lib/client/api";
import { loadIds, saveIds } from "@/lib/client/session";
import { speak, stopSpeaking } from "@/lib/client/tts";
import type { UserWordFull } from "@/lib/types";

const norm = (s: string) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();

type Phase = "answer" | "right" | "wrong";

/** 逐个字母对比，拼错的字母标成橙色 */
function Diff({ answer, input }: { answer: string; input: string }) {
  return (
    <span className="font-word tracking-wide">
      {answer.split("").map((ch, i) => (
        <span key={i} className={norm(input[i] ?? "") === norm(ch) ? "text-ink" : "text-again font-semibold"}>
          {ch}
        </span>
      ))}
    </span>
  );
}

export default function SpellSessionPage() {
  const router = useRouter();
  const { settings } = useMe();
  const [ids, setIds] = useState<string[]>([]);
  const [words, setWords] = useState<Record<string, UserWordFull>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [input, setInput] = useState("");
  const [phase, setPhase] = useState<Phase>("answer");
  const [hintLevel, setHintLevel] = useState(0);
  const [results, setResults] = useState<Record<string, boolean>>({});
  const [shake, setShake] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async (list: string[]) => {
    setLoadError(null);
    try {
      const r = await api<{ words: UserWordFull[] }>("/api/words/content", { body: { ids: list, generate: false } });
      setWords(Object.fromEntries(r.words.map((w) => [w.id, w])));
      setIds(list.filter((id) => r.words.some((w) => w.id === id)));
    } catch (e) {
      setLoadError(errMsg(e));
    }
  }, []);

  useEffect(() => {
    const list = loadIds("spellSession");
    if (!list.length) router.replace("/spell");
    else load(list);
  }, [router, load]);

  // 没有释义的词（很少见）在后台补生成，作为拼写提示
  const generating = useRef(new Set<string>());
  useEffect(() => {
    const need = ids.slice(index, index + 3).filter((id) => words[id] && !words[id].content && !generating.current.has(id));
    if (!need.length) return;
    need.forEach((id) => generating.current.add(id));
    api<{ words: UserWordFull[] }>("/api/words/content", { body: { ids: need } })
      .then((r) => setWords((s) => ({ ...s, ...Object.fromEntries(r.words.map((w) => [w.id, w])) })))
      .catch(() => {});
  }, [ids, index, words]);

  const done = ids.length > 0 && index >= ids.length;
  const word = ids[index] ? words[ids[index]] : undefined;
  const term = word?.term ?? "";
  const sense = word?.content?.senses[0];
  const meaning = sense ? `${sense.pos} ${sense.zh}` : (word?.summary ?? "");

  const play = useCallback(() => {
    if (term) speak(term, settings.accent, settings.speechRate * 0.95);
  }, [term, settings.accent, settings.speechRate]);

  useEffect(() => {
    if (!term) return;
    const t = setTimeout(play, 250);
    inputRef.current?.focus();
    return () => clearTimeout(t);
  }, [term, play]);
  useEffect(() => () => stopSpeaking(), []);

  function record(ok: boolean) {
    if (!word || word.id in results) return;
    setResults((r) => ({ ...r, [word.id]: ok }));
    api("/api/words/view", { body: { id: word.id, mode: "spell", result: ok ? "correct" : "wrong" } }).catch(() => {});
  }

  function submit() {
    if (!word || phase !== "answer") return;
    if (!input.trim()) {
      inputRef.current?.focus();
      return;
    }
    if (norm(input) === norm(term)) {
      record(hintLevel < 2);
      setPhase("right");
    } else {
      record(false);
      setPhase("wrong");
      setShake(true);
      setTimeout(() => setShake(false), 400);
    }
  }

  function next() {
    setIndex((i) => i + 1);
    setInput("");
    setPhase("answer");
    setHintLevel(0);
  }

  // 答对后自动下一题
  useEffect(() => {
    if (phase !== "right") return;
    const t = setTimeout(next, 900);
    return () => clearTimeout(t);
  }, [phase]);

  const hint =
    hintLevel === 0
      ? null
      : term
          .split("")
          .map((ch, i) => (ch === " " ? "  " : i < hintLevel ? ch : "_"))
          .join(" ");

  if (loadError)
    return (
      <div className="max-w-md mx-auto p-6 pt-24">
        <ErrorNote msg={loadError} onRetry={() => load(loadIds("spellSession"))} />
      </div>
    );
  if (!ids.length) return <Spinner className="h-dvh" />;

  const right = Object.values(results).filter(Boolean).length;
  const wrongIds = ids.filter((id) => results[id] === false);

  return (
    <div className="h-dvh flex flex-col max-w-xl mx-auto px-4 safe-bottom">
      <div className="flex items-center gap-3 pt-[max(12px,env(safe-area-inset-top))] pb-3">
        <button
          onClick={() => router.push("/spell")}
          aria-label="退出"
          className="size-10 -ml-2 rounded-full flex items-center justify-center text-ink-2 hover:bg-surface-2"
        >
          <X className="size-5" />
        </button>
        <div className="flex-1">
          <div className="flex justify-between text-[13px] mb-1.5">
            <span className="text-ink-2">拼写练习</span>
            <span className="text-ink-3 tabular-nums">
              {Math.min(index + (done ? 0 : 1), ids.length)} / {ids.length}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-surface-2 overflow-hidden">
            <div
              className="h-full bg-accent rounded-full transition-all"
              style={{ width: `${(Math.min(index, ids.length) / ids.length) * 100}%` }}
            />
          </div>
        </div>
      </div>

      {done ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center gap-6 pb-10 fade-up">
          <div className="size-16 rounded-full bg-good-soft text-good flex items-center justify-center">
            <Check className="size-8" />
          </div>
          <div>
            <p className="text-2xl font-semibold">
              拼对 {right} / {ids.length}
            </p>
            {wrongIds.length > 0 && (
              <p className="text-ink-3 mt-3 text-[15px] max-w-sm leading-relaxed">
                拼错：
                {wrongIds.map((id, i) => (
                  <span key={id} className="font-word text-again">
                    {i ? "，" : ""}
                    {words[id]?.term}
                  </span>
                ))}
              </p>
            )}
          </div>
          <div className="w-full max-w-xs flex flex-col gap-2.5">
            {wrongIds.length > 0 && (
              <Button
                onClick={() => {
                  saveIds("spellSession", wrongIds);
                  setIds(wrongIds);
                  setResults({});
                  setIndex(0);
                  setInput("");
                  setPhase("answer");
                }}
              >
                把拼错的再练一遍
              </Button>
            )}
            <Button variant={wrongIds.length ? "secondary" : "primary"} onClick={() => router.push("/spell")}>
              再练一组
            </Button>
            <Button variant="ghost" onClick={() => router.push("/")}>
              回首页
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col">
          <div className="flex-1 flex flex-col items-center justify-center gap-5 text-center">
            <button
              onClick={play}
              className="size-24 rounded-full bg-accent-soft text-accent flex items-center justify-center active:scale-95 transition"
              aria-label="再听一次"
            >
              <Volume2 className="size-10" />
            </button>
            <p className="text-[13px] text-ink-3">点击再听一次</p>
            {meaning && <p className="text-[17px] text-ink-2 max-w-sm">{meaning}</p>}
            <p className="text-[13px] text-ink-3">
              {term.includes(" ") ? `${term.split(" ").length} 个词，` : ""}共 {term.replace(/\s/g, "").length} 个字母
            </p>
            {hint && <p className="font-mono text-lg tracking-wider text-ink-2">{hint}</p>}

            {phase === "wrong" && (
              <div className="fade-up rounded-2xl bg-again-soft px-5 py-3">
                <p className="text-[12px] text-again mb-1">正确拼写</p>
                <p className="text-2xl">
                  <Diff answer={term} input={input} />
                </p>
              </div>
            )}
            {phase === "right" && (
              <div className="fade-up flex items-center gap-2 text-good text-xl font-word font-semibold">
                <Check className="size-6" /> {term}
              </div>
            )}
          </div>

          <form
            className="pb-4 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (phase === "wrong") next();
              else submit();
            }}
          >
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              readOnly={phase !== "answer"}
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint={phase === "wrong" ? "next" : "done"}
              placeholder="输入你听到的单词"
              className={cx(
                "input h-14 text-center text-xl font-word",
                shake && "shake",
                phase === "right" && "border-good",
                phase === "wrong" && "border-again",
              )}
            />
            {phase === "wrong" ? (
              <Button type="submit" className="w-full h-12">
                下一个
              </Button>
            ) : (
              <div className="grid grid-cols-[auto_auto_1fr] gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  className="h-12"
                  disabled={phase !== "answer" || hintLevel >= term.length - 1}
                  onClick={() => {
                    setHintLevel((h) => h + 1);
                    inputRef.current?.focus();
                  }}
                >
                  <Lightbulb className="size-4" /> 提示
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  className="h-12"
                  disabled={phase !== "answer"}
                  onClick={() => {
                    record(false);
                    setPhase("wrong");
                  }}
                >
                  <Eye className="size-4" /> 不会
                </Button>
                <Button type="submit" className="h-12" disabled={phase !== "answer"}>
                  确定
                </Button>
              </div>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
