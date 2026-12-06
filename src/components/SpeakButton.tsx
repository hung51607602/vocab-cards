"use client";
import { Volume2 } from "lucide-react";
import { speak } from "@/lib/client/tts";
import { cx } from "./ui";
import { useMe } from "./MeProvider";

export function SpeakButton({ text, size = "md", className }: { text: string; size?: "sm" | "md" | "lg"; className?: string }) {
  const { settings } = useMe();
  const dims = { sm: "size-7", md: "size-9", lg: "size-12" }[size];
  const icon = { sm: "size-3.5", md: "size-[18px]", lg: "size-6" }[size];
  return (
    <button
      type="button"
      data-no-flip
      aria-label={`朗读 ${text}`}
      onClick={(e) => {
        e.stopPropagation();
        speak(text, settings.accent, settings.speechRate);
      }}
      className={cx(
        dims,
        "shrink-0 rounded-full flex items-center justify-center text-ink-3 hover:text-accent hover:bg-accent-soft active:scale-95 transition",
        className,
      )}
    >
      <Volume2 className={icon} />
    </button>
  );
}
