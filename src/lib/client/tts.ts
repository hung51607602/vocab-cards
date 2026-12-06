"use client";
import type { Accent } from "../types";

/**
 * 发音：默认使用浏览器自带的朗读（免费）。
 * 预留了 AI 语音的位置：之后在设置里选「AI 语音」时，改为请求 /api/tts 播放音频即可。
 */
let voices: SpeechSynthesisVoice[] = [];

function loadVoices() {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  voices = window.speechSynthesis.getVoices();
}

if (typeof window !== "undefined" && "speechSynthesis" in window) {
  loadVoices();
  window.speechSynthesis.addEventListener?.("voiceschanged", loadVoices);
}

const PREFERRED = [
  "Google",
  "Samantha",
  "Daniel",
  "Karen",
  "Serena",
  "Ava",
  "Allison",
  "Microsoft Aria",
  "Microsoft Jenny",
  "Microsoft Sonia",
  "Microsoft Libby",
];

function pickVoice(accent: Accent): SpeechSynthesisVoice | undefined {
  const lang = accent === "uk" ? "en-GB" : "en-US";
  const match = voices.filter((v) => v.lang.replace("_", "-").toLowerCase() === lang.toLowerCase());
  const pool = match.length ? match : voices.filter((v) => v.lang.toLowerCase().startsWith("en"));
  for (const name of PREFERRED) {
    const v = pool.find((x) => x.name.includes(name));
    if (v) return v;
  }
  return pool.find((v) => v.localService) ?? pool[0];
}

export function canSpeak() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function speak(text: string, accent: Accent = "us", rate = 0.9) {
  if (!canSpeak() || !text) return;
  if (!voices.length) loadVoices();
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = accent === "uk" ? "en-GB" : "en-US";
  const v = pickVoice(accent);
  if (v) u.voice = v;
  u.rate = rate;
  synth.speak(u);
}

export function stopSpeaking() {
  if (canSpeak()) window.speechSynthesis.cancel();
}
