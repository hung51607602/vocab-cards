import type { Example, GroupMethod, WordContent } from "../types";

/** 演示模式用的假数据（没有配置 AI Key 时使用） */
const SAMPLES: Record<string, Omit<WordContent, "term">> = {
  abandon: {
    phonetic: { uk: "/əˈbændən/", us: "/əˈbændən/" },
    senses: [
      {
        pos: "v.",
        zh: "放弃；中止",
        en: "to stop doing something before it is finished",
        examples: [
          { en: "The match was abandoned because of heavy rain.", zh: "比赛因大雨而中止。" },
          { en: "They had to abandon their plan to expand overseas.", zh: "他们不得不放弃向海外扩张的计划。" },
        ],
      },
      {
        pos: "v.",
        zh: "抛弃；遗弃",
        en: "to leave someone or something you are responsible for",
        examples: [{ en: "The puppy had been abandoned on the roadside.", zh: "那只小狗被遗弃在路边。" }],
      },
      {
        pos: "n.",
        zh: "放纵；尽情",
        en: "a feeling of doing whatever you want",
        examples: [{ en: "The children danced with wild abandon.", zh: "孩子们尽情地跳舞。" }],
      },
    ],
    collocations: [
      { phrase: "abandon hope", zh: "放弃希望" },
      { phrase: "abandon a plan / project", zh: "放弃计划" },
      { phrase: "abandon oneself to sth.", zh: "沉溺于某事" },
    ],
    usage: "偏正式，多用于书面。常见被动 be abandoned；表示彻底放弃，语气比 give up 重。",
    synonyms: [
      { word: "give up", diff: "口语常用，语气较轻" },
      { word: "desert", diff: "强调在困难时离弃，带道德谴责" },
    ],
  },
  allocate: {
    phonetic: { uk: "/ˈæləkeɪt/", us: "/ˈæləkeɪt/" },
    senses: [
      {
        pos: "v.",
        zh: "分配；拨给",
        en: "to give something officially for a particular purpose",
        examples: [
          { en: "The government allocated extra funds to rural schools.", zh: "政府给农村学校拨了额外资金。" },
          { en: "Each student is allocated a locker for the year.", zh: "每个学生分配到一个用一年的储物柜。" },
        ],
      },
    ],
    collocations: [
      { phrase: "allocate funds / resources", zh: "分配资金/资源" },
      { phrase: "allocate sth. to / for sb.", zh: "把某物分配给某人" },
    ],
    usage: "正式用语，多见于政策、预算、管理场合。结构：allocate sth. to sb./for sth.",
    synonyms: [{ word: "assign", diff: "多指分派任务或职位" }],
  },
};

export function mockContent(term: string): WordContent {
  const s = SAMPLES[term];
  if (s) return { term, ...s };
  return {
    term,
    phonetic: { uk: `/${term}/`, us: `/${term}/` },
    senses: [
      {
        pos: term.includes(" ") ? "phr." : "v.",
        zh: "（演示）中文意思",
        en: `a short definition of "${term}"`,
        examples: [
          { en: `This is a demo sentence using ${term} in context.`, zh: "这是一个演示例句。" },
          { en: `Students often see ${term} in exam passages.`, zh: "学生经常在考试文章中见到这个词。" },
        ],
      },
    ],
    collocations: [{ phrase: `${term} sth.`, zh: "（演示）搭配" }],
    usage: "演示模式：配置 AI Key 后这里会显示真实的用法说明。",
    synonyms: [],
  };
}

export function mockExamples(term: string): { examples: Example[] } {
  const n = Math.floor(Math.random() * 1000);
  return {
    examples: [
      { en: `New example #${n}: the report suggests we ${term} the old approach.`, zh: `新例句 #${n}（演示）` },
      { en: `New example #${n + 1}: few people expected them to ${term} it so quickly.`, zh: `新例句 #${n + 1}（演示）` },
    ],
  };
}

export function mockExtract(text: string | null): { terms: string[] } {
  if (!text) return { terms: ["abandon", "allocate", "take into account"] };
  return {
    terms: text
      .split(/[\n,;，；\t]+/)
      .map((s) => s.replace(/[^A-Za-z' \-]/g, " ").trim())
      .filter((s) => s && s.split(/\s+/).length <= 4),
  };
}

const DEMO_GROUPS = ["学校与课堂", "工作与职场", "表达变化", "情绪与态度", "社会与政策"];

export function mockFullGroup(terms: string[], method: GroupMethod) {
  const groups = DEMO_GROUPS.map((name) => ({ name, words: [] as string[] }));
  terms.forEach((t, i) => groups[i % groups.length].words.push(t));
  return { method, groups: groups.filter((g) => g.words.length), also: {} as Record<string, string> };
}

export function mockAssign(terms: string[], groups: string[]) {
  const names = groups.length ? groups : DEMO_GROUPS;
  return { assign: Object.fromEntries(terms.map((t, i) => [t, names[i % names.length]])) };
}
