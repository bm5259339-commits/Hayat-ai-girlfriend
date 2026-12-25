import { motion } from "motion/react";
import { getActiveEmotionTheme } from "../lib/emotionTheme";
import { getHayatMoodAccent } from "../lib/hayatEmotionEngine";
import type { EmotionCue, HayatInternalMood } from "../types/hayat";

interface VoiceOrbProps {
  phase: "idle" | "listening" | "thinking" | "speaking";
  emotion: EmotionCue;
  isCreator: boolean;
  pyaarBhariMode?: boolean;
  hayatMood?: HayatInternalMood;
}

export function VoiceOrb({
  phase,
  emotion,
  isCreator,
  pyaarBhariMode = false,
  hayatMood,
}: VoiceOrbProps) {
  const moodAccent = hayatMood ? getHayatMoodAccent(hayatMood) : null;
  const accent = isCreator
    ? pyaarBhariMode
      ? getActiveEmotionTheme(emotion, true).hex
      : moodAccent
      ? moodAccent.hex
      : getActiveEmotionTheme(emotion, false).hex
    : "#94A3B8";
  const isActive = phase !== "idle";
  const breathDuration = moodAccent?.breathingSeconds ?? 3.4;

  return (
    <div className="relative flex items-center justify-center w-28 h-28 mx-auto select-none">
      {/* Outer harmonic ring with mood-adaptive breathing cycle */}
      <motion.svg
        viewBox="0 0 120 120"
        animate={
          (pyaarBhariMode || Boolean(hayatMood)) && phase === "idle"
            ? { scale: [1, 1.05, 1] }
            : phase === "listening"
            ? { scale: 1.1 }
            : phase === "speaking"
            ? { scale: 1.05 }
            : phase === "thinking"
            ? { scale: 0.95 }
            : { scale: 1 }
        }
        transition={
          (pyaarBhariMode || Boolean(hayatMood)) && phase === "idle"
            ? { duration: breathDuration, repeat: Infinity, ease: "easeInOut" }
            : { duration: 0.3, ease: "easeOut" }
        }
        className="w-full h-full"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="hayatOrbCore" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={accent} stopOpacity="0.45" />
            <stop offset="65%" stopColor={accent} stopOpacity="0.12" />
            <stop offset="100%" stopColor={accent} stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx="60" cy="60" r="54" fill="url(#hayatOrbCore)" />

        <circle
          cx="60"
          cy="60"
          r="42"
          fill="none"
          stroke={accent}
          strokeOpacity={isActive ? "0.6" : pyaarBhariMode ? "0.42" : "0.28"}
          strokeWidth="1.25"
          strokeDasharray={phase === "thinking" ? "6 6" : "none"}
          className={phase === "thinking" ? "origin-center animate-spin" : ""}
          style={{ animationDuration: "5s" }}
        />

        <circle
          cx="60"
          cy="60"
          r="30"
          fill="none"
          stroke={accent}
          strokeOpacity={isActive ? "0.85" : pyaarBhariMode ? "0.6" : "0.45"}
          strokeWidth="1.5"
        />

        {/* Harmonic waveform arcs */}
        <path
          d={
            phase === "speaking" || phase === "listening"
              ? "M 36 60 Q 48 42, 60 60 T 84 60"
              : "M 40 60 Q 50 56, 60 60 T 80 60"
          }
          fill="none"
          stroke={accent}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d={
            phase === "speaking" || phase === "listening"
              ? "M 36 60 Q 48 78, 60 60 T 84 60"
              : "M 42 60 Q 51 64, 60 60 T 78 60"
          }
          fill="none"
          stroke={accent}
          strokeOpacity="0.55"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </motion.svg>
    </div>
  );
}
