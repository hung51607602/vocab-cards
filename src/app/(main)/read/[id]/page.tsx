"use client";
import { ArrowLeft, Sparkles } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ReadingWordCard, ReadingWordFooter, SentenceCard } from "@/components/ReadingCard";
import { Button, ErrorNote, Segmented, Sheet, Spinner, cx } from "@/components/ui";
import { api, errMsg } from "@/lib/client/api";
import {
  GENRE_LABELS,
  type Article,
  type ContextNote,
  type SentenceNote,
  type UserWord,
  type WordContent,
  type WordStatus,
} from "@/lib/types";

type Mode = "word" | "phrase" | "sentence";
type Pop =
  | { type: "word" | "phrase"; surface: string; p: number; s: number; phraseWords: string[] | null }
  | { type: "sentence"; p: number; s: number };

const WORD_RE = /([A-Za-z]+(?:['’-][A-Za-z]+)*)/;
const plain = (s: string) => s.replace(/\{\{|\}\}/g, "");
const noteKey = (type: string, p: number, s: number, text: string) => `${type}:${p}.${s}:${text.toLowerCase()}`;

/** 把句子拆成「普通文字」和「词组」两种片段 */
function segments(sentence: string) {
  return sentence
    .split(/(\{\{[^}]+\}\})/)
    .filter(Boolean)
    .map((x) => (x.startsWith("{{") ? { phrase: true, text: x.slice(2, -2) } : { phrase: false, text: x }));
}

const MODE_HINT: Record<Mode, string> = {
  word: "点任意单词，查它在文中的意思",
  phrase: "高亮的是文中的词组，点一下查看",
  sentence: "点任意句子，看翻译和语法解析",
};

/** 点到的词在屏幕下半部分时，把它滚到上方，避免被弹出的卡片挡住 */
function revealAbove(el: Element | null) {
  if (!el || typeof window === "undefined") return;
  const r = el.getBoundingClientRect();
  if (window.innerWidth >= 768) return; // 电脑上卡片在右侧，不会挡住
  const limit = window.innerHeight * 0.28;
  if (r.top > limit) window.scrollBy({ top: r.top - window.innerHeight * 0.16, behavior: "smooth" });
}

export default function ReaderPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [article, setArticle] = useState<Article | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("word");
  const [selected, setSelected] = useState<string | null>(null);
  const [pop, setPop] = useState<Pop | null>(null);

  const [notes, setNotes] = useState<Record<string, ContextNote>>({});
  const [noteErrors, setNoteErrors] = useState<Record<string, string>>({});
  const [library, setLibrary] = useState<Record<string, UserWord | null>>({});
  const [entries, setEntries] = useState<Record<string, WordContent | null>>({});
  const [entryErrors, setEntryErrors] = useState<Record<string, string>>({});
  const [entryLoading, setEntryLoading] = useState<Record<string, boolean>>({});
  const [sentenceNotes, setSentenceNotes] = useState<Record<string, SentenceNote>>({});
  const [sentenceErrors, setSentenceErrors] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | undefined>();
  const [prefetch, setPrefetch] = useState<{ done: number; total: number } | null>(null);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const requested = useRef(new Set<string>());

  const load = useCallback(async () => {
    try {
      const r = await api<{ article: Article; library: UserWord[] }>(`/api/reading/${id}`);
      setArticle(r.article);
      setSentenceNotes(r.article.sentence_notes ?? {});
      setLibrary(Object.fromEntries(r.library.map((w) => [w.term, w])));
      setError(null);
    } catch (e) {
      setError(errMsg(e));
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  // ===== 卡片内容（全站共享，缺的即时生成） =====
  const ensureEntries = useCallback(async (terms: string[]) => {
    const todo = terms.filter((t) => t && !requested.current.has(t));
    if (!todo.length) return;
    todo.forEach((t) => requested.current.add(t));
    setEntryLoading((l) => ({ ...l, ...Object.fromEntries(todo.map((t) => [t, true])) }));
    try {
      const r = await api<{ contents: Record<string, WordContent | null>; errors: Record<string, string> }>("/api/entries", {
        body: { terms: todo },
      });
      setEntries((e) => ({ ...e, ...r.contents }));
      const errs = Object.fromEntries(todo.filter((t) => !r.contents[t]).map((t) => [t, r.errors[t] ?? "生成失败"]));
      setEntryErrors((e) => ({ ...e, ...errs }));
      Object.keys(errs).forEach((t) => requested.current.delete(t));
    } catch (e) {
      setEntryErrors((x) => ({ ...x, ...Object.fromEntries(todo.map((t) => [t, errMsg(e)])) }));
      todo.forEach((t) => requested.current.delete(t));
    } finally {
      setEntryLoading((l) => {
        const n = { ...l };
        todo.forEach((t) => delete n[t]);
        return n;
      });
    }
  }, []);

  // 文章打开后，在后台把较难的词和词组的完整卡片先生成好
  useEffect(() => {
    if (!article) return;
    const terms = [...new Set([...article.body.hard_words.map((h) => h.lemma), ...article.body.phrases.map((p) => p.lemma)])];
    if (!terms.length) return;
    let cancelled = false;
    (async () => {
      const parts: string[][] = [];
      for (let i = 0; i < terms.length; i += 3) parts.push(terms.slice(i, i + 3));
      let done = 0;
      setPrefetch({ done, total: terms.length });
      const run = async () => {
        while (parts.length && !cancelled) {
          const part = parts.shift()!;
          await ensureEntries(part);
          done += part.length;
          if (!cancelled) setPrefetch({ done, total: terms.length });
        }
      };
      await Promise.all([run(), run()]);
    })();
    return () => {
      cancelled = true;
    };
  }, [article, ensureEntries]);

  // ===== 点词 / 词组 =====
  const lookup = useCallback(
    async (type: "word" | "phrase", surface: string, p: number, s: number) => {
      if (!article) return;
      const key = noteKey(type, p, s, surface);
      const lower = surface.toLowerCase();
      const pre =
        (type === "phrase"
          ? article.body.phrases.find((x) => x.text.toLowerCase() === lower)
          : article.body.hard_words.find((x) => x.word === lower)) ?? article.context_notes[`${p}.${s}:${lower}`];
      if (pre) {
        setNotes((n) => ({ ...n, [key]: pre }));
        ensureEntries([pre.lemma]);
      }
      setNoteErrors((e) => {
        const n = { ...e };
        delete n[key];
        return n;
      });
      try {
        const r = await api<{ note: ContextNote; inLibrary: UserWord | null }>(`/api/reading/${id}/lookup`, {
          body: { text: surface, kind: type, p, s },
        });
        setNotes((n) => ({ ...n, [key]: r.note }));
        setLibrary((l) => ({ ...l, [r.note.lemma]: r.inLibrary }));
        ensureEntries([r.note.lemma]);
      } catch (e) {
        if (!pre) setNoteErrors((x) => ({ ...x, [key]: errMsg(e) }));
      }
    },
    [article, id, ensureEntries],
  );

  const openWord = (
    type: "word" | "phrase",
    surface: string,
    p: number,
    s: number,
    sel: string,
    phraseWords: string[] | null = null,
    el: Element | null = null,
  ) => {
    revealAbove(el);
    setSelected(sel);
    setAddError(undefined);
    setPop({ type, surface, p, s, phraseWords });
    lookup(type, surface, p, s);
  };

  // ===== 点句子 =====
  const loadSentence = useCallback(
    async (p: number, s: number) => {
      const key = `${p}.${s}`;
      setSentenceErrors((e) => {
        const n = { ...e };
        delete n[key];
        return n;
      });
      try {
        const r = await api<{ note: SentenceNote }>(`/api/reading/${id}/sentence`, { body: { p, s } });
        setSentenceNotes((n) => ({ ...n, [key]: r.note }));
      } catch (e) {
        setSentenceErrors((x) => ({ ...x, [key]: errMsg(e) }));
      }
    },
    [id],
  );

  const openSentence = (p: number, s: number, el: Element | null = null) => {
    revealAbove(el);
    setSelected(`s:${p}.${s}`);
    setPop({ type: "sentence", p, s });
    if (!sentenceNotes[`${p}.${s}`]) loadSentence(p, s);
  };

  const usedForms = useMemo(() => new Set(article?.body.used.flatMap((u) => u.forms.map((f) => f.toLowerCase())) ?? []), [article]);

  const closePop = () => {
    setPop(null);
    setSelected(null);
  };

  if (error)
    return (
      <div className="max-w-md mx-auto p-6 pt-24 space-y-3">
        <ErrorNote msg={error} onRetry={load} />
        <Button variant="secondary" className="w-full" onClick={() => router.push("/read")}>
          返回
        </Button>
      </div>
    );
  if (!article) return <Spinner className="h-dvh" label="正在打开文章…" />;

  const wordCount = plain(article.body.paragraphs.flat().join(" ")).split(/\s+/).length;

  /** 渲染一段普通文字里的单词（词模式下可以点） */
  const renderWords = (text: string, p: number, s: number, base: string, tappable: boolean) =>
    text.split(WORD_RE).map((piece, i) => {
      if (i % 2 === 0) return <Fragment key={i}>{piece}</Fragment>;
      const sel = `w:${p}.${s}.${base}.${i}`;
      const learned = usedForms.has(piece.toLowerCase());
      if (!tappable)
        return (
          <span
            key={i}
            className={cx(learned && mode !== "sentence" && "underline decoration-accent/40 decoration-[1.5px] underline-offset-4")}
          >
            {piece}
          </span>
        );
      return (
        <span
          key={i}
          onClick={(e) => {
            e.stopPropagation();
            openWord("word", piece, p, s, sel, null, e.currentTarget);
          }}
          className={cx(
            "cursor-pointer rounded-[4px] transition-colors",
            selected === sel ? "bg-accent text-on-accent" : "active:bg-accent-soft hover:bg-surface-2",
            learned && selected !== sel && "underline decoration-accent/40 decoration-[1.5px] underline-offset-4",
          )}
        >
          {piece}
        </span>
      );
    });

  const popSentence = pop && pop.type !== "sentence" ? plain(article.body.paragraphs[pop.p]?.[pop.s] ?? "") : null;
  const popNoteKey = pop && pop.type !== "sentence" ? noteKey(pop.type, pop.p, pop.s, pop.surface) : "";
  const popNote = popNoteKey ? (notes[popNoteKey] ?? null) : null;
  const popLemma = popNote?.lemma ?? "";

  const addToLibrary = async () => {
    if (!popLemma) return;
    setAdding(true);
    setAddError(undefined);
    try {
      const r = await api<{ word: UserWord }>("/api/reading/add", { body: { term: popLemma } });
      setLibrary((l) => ({ ...l, [popLemma]: r.word }));
    } catch (e) {
      setAddError(errMsg(e));
    } finally {
      setAdding(false);
    }
  };

  const changeStatus = async (status: WordStatus) => {
    const w = library[popLemma];
    if (!w) return;
    setLibrary((l) => ({ ...l, [popLemma]: { ...w, status } }));
    try {
      await api(`/api/words/${w.id}`, { method: "PATCH", body: { status } });
    } catch (e) {
      setAddError(errMsg(e));
      setLibrary((l) => ({ ...l, [popLemma]: w }));
    }
  };

  return (
    <div className={cx("min-h-dvh transition-[padding] duration-300", pop ? "pb-[64dvh] md:pb-16 md:pr-[440px]" : "pb-16")}>
      {/* 顶部：返回 + 模式切换 */}
      <div className="sticky top-0 z-30 bg-bg/90 backdrop-blur-xl border-b border-line">
        <div className="max-w-2xl mx-auto px-4 pt-[max(10px,env(safe-area-inset-top))] pb-2.5 flex items-center gap-3">
          <button
            onClick={() => router.push("/read")}
            aria-label="返回"
            className="size-10 -ml-2 rounded-full flex items-center justify-center text-ink-2 hover:bg-surface-2"
          >
            <ArrowLeft className="size-5" />
          </button>
          <div className="flex-1" />
          <Segmented
            value={mode}
            onChange={(m) => {
              setMode(m);
              setSelected(null);
            }}
            options={[
              { value: "word", label: "词" },
              { value: "phrase", label: "词组" },
              { value: "sentence", label: "句" },
            ]}
          />
        </div>
      </div>

      <article className="max-w-2xl mx-auto px-5 pt-6" onClick={() => pop && closePop()}>
        <p className="text-[12px] text-ink-3 tracking-wide">
          {GENRE_LABELS[article.genre] ?? article.genre}
          {article.topic ? ` · ${article.topic}` : ""} · DSE Part B2 · {wordCount} 词
        </p>
        <h1 className="font-word text-[28px] leading-tight font-semibold mt-2">{article.title}</h1>
        <p className="text-[12px] text-ink-3 mt-3 flex items-center gap-2 flex-wrap">
          <span>{MODE_HINT[mode]}</span>
          {prefetch && prefetch.done < prefetch.total && (
            <span className="text-ink-3/80">
              · 生词卡准备中 {prefetch.done}/{prefetch.total}
            </span>
          )}
        </p>

        <div className="mt-6 space-y-5 font-word text-[19px] leading-[1.85] text-ink">
          {article.body.paragraphs.map((sents, p) => (
            <p key={p}>
              {sents.map((sentence, s) => {
                const sKey = `s:${p}.${s}`;
                return (
                  <Fragment key={s}>
                    <span
                      onClick={
                        mode === "sentence"
                          ? (e) => {
                              e.stopPropagation();
                              openSentence(p, s, e.currentTarget);
                            }
                          : undefined
                      }
                      className={cx(
                        mode === "sentence" && "cursor-pointer rounded-md transition-colors box-decoration-clone",
                        mode === "sentence" && (selected === sKey ? "bg-accent-soft" : "hover:bg-surface-2"),
                      )}
                    >
                      {segments(sentence).map((seg, k) => {
                        if (!seg.phrase) return <Fragment key={k}>{renderWords(seg.text, p, s, `${k}`, mode === "word")}</Fragment>;
                        if (mode !== "phrase") return <Fragment key={k}>{renderWords(seg.text, p, s, `${k}`, mode === "word")}</Fragment>;
                        const sel = `ph:${p}.${s}.${k}`;
                        return (
                          <span
                            key={k}
                            onClick={(e) => {
                              e.stopPropagation();
                              openWord("phrase", seg.text, p, s, sel, seg.text.match(new RegExp(WORD_RE, "g")) ?? [], e.currentTarget);
                            }}
                            className={cx(
                              "cursor-pointer rounded-[5px] px-0.5 box-decoration-clone transition-colors",
                              selected === sel ? "bg-accent text-on-accent" : "bg-accent-soft hover:brightness-95",
                            )}
                          >
                            {seg.text}
                          </span>
                        );
                      })}
                    </span>
                    {s < sents.length - 1 ? " " : ""}
                  </Fragment>
                );
              })}
            </p>
          ))}
        </div>

        {/* 本篇用到的学过的词 */}
        {article.body.used.length > 0 && (
          <section className="mt-10 border-t border-line pt-5">
            <p className="text-[12px] text-ink-3 mb-2.5">本篇用到你学过的词 · {article.body.used.length} 个</p>
            <div className="flex flex-wrap gap-1.5">
              {article.body.used.map((u) => (
                <button
                  key={u.term}
                  onClick={(e) => {
                    e.stopPropagation();
                    // 找到它第一次出现的句子，按「词」查文中意思
                    for (let p = 0; p < article.body.paragraphs.length; p++)
                      for (let s = 0; s < article.body.paragraphs[p].length; s++) {
                        const text = plain(article.body.paragraphs[p][s]);
                        const m = u.forms
                          .map((f) => text.match(new RegExp(`\\b${f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i")))
                          .find(Boolean);
                        if (m) return openWord(u.term.includes(" ") ? "phrase" : "word", m[0], p, s, `u:${u.term}`);
                      }
                  }}
                  className="h-8 px-3 rounded-full border border-line text-[14px] font-word text-ink-2 hover:border-accent hover:text-accent"
                >
                  {u.term}
                </button>
              ))}
            </div>
          </section>
        )}

        <div className="mt-10 space-y-2.5">
          {genError && <ErrorNote msg={genError} />}
          <Button
            className="w-full"
            loading={generating}
            onClick={async () => {
              setGenerating(true);
              setGenError(null);
              try {
                const r = await api<{ id: string }>("/api/reading", { body: { mode: "ai" } });
                router.push(`/read/${r.id}`);
              } catch (e) {
                setGenError(errMsg(e));
                setGenerating(false);
              }
            }}
          >
            {generating ? (
              "AI 正在写文章，大约 20–40 秒…"
            ) : (
              <>
                <Sparkles className="size-4" /> 用学过的词再写一篇
              </>
            )}
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => router.push("/read")}>
            返回文章列表
          </Button>
        </div>
      </article>

      <Sheet
        peek
        open={!!pop}
        onClose={closePop}
        title={null}
        footer={
          pop && pop.type !== "sentence" ? (
            <ReadingWordFooter
              ready={!!popNote}
              inLibrary={popLemma ? (library[popLemma] ?? null) : null}
              adding={adding}
              addError={addError}
              onAdd={addToLibrary}
              onStatus={changeStatus}
            />
          ) : null
        }
      >
        {pop?.type === "sentence" ? (
          <SentenceCard
            sentence={plain(article.body.paragraphs[pop.p][pop.s])}
            note={sentenceNotes[`${pop.p}.${pop.s}`] ?? null}
            error={sentenceErrors[`${pop.p}.${pop.s}`]}
            onRetry={() => loadSentence(pop.p, pop.s)}
          />
        ) : pop ? (
          <ReadingWordCard
            key={popNoteKey}
            surface={pop.surface}
            sentence={popSentence}
            note={popNote}
            noteError={noteErrors[popNoteKey]}
            content={popLemma ? (entries[popLemma] ?? null) : null}
            contentLoading={!!popLemma && (!!entryLoading[popLemma] || !(popLemma in entries))}
            contentError={popLemma ? entryErrors[popLemma] : undefined}
            phraseWords={pop.phraseWords}
            onRetry={() => {
              if (!popNote) lookup(pop.type, pop.surface, pop.p, pop.s);
              else {
                requested.current.delete(popLemma);
                setEntryErrors((e) => {
                  const n = { ...e };
                  delete n[popLemma];
                  return n;
                });
                ensureEntries([popLemma]);
              }
            }}
            onLookupWord={(w) => openWord("word", w, pop.p, pop.s, `pw:${pop.p}.${pop.s}.${w}`)}
          />
        ) : null}
      </Sheet>
    </div>
  );
}
