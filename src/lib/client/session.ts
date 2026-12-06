"use client";

/** 在页面之间传递「这次要练习的单词」 */
const KEYS = {
  reviewSelection: "vc-review-selection", // 单词表里勾选的范围
  reviewSession: "vc-review-session",
  spellSession: "vc-spell-session",
} as const;

export type SessionKey = keyof typeof KEYS;

export function saveIds(key: SessionKey, ids: string[]) {
  try {
    localStorage.setItem(KEYS[key], JSON.stringify(ids));
  } catch {}
}

export function loadIds(key: SessionKey): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEYS[key]) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function clearIds(key: SessionKey) {
  try {
    localStorage.removeItem(KEYS[key]);
  } catch {}
}
