import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Sparkles } from "lucide-react";
import { ANIME_AVATAR_IMAGE, COMPANION_PORTRAIT_IMAGE } from "../lib/avatarConfig";
import { getActiveEmotionTheme } from "../lib/emotionTheme";
import { getHayatMoodAccent } from "../lib/hayatEmotionEngine";
import type { AvatarConfig, EmotionCue, HayatInternalMood } from "../types/hayat";
import { Hayat3DMiniAvatar } from "./Hayat3DMiniAvatar";
import { VoiceOrb } from "./VoiceOrb";

interface TalkingAvatarStageProps {
  avatarConfig: AvatarConfig;
  phase: "idle" | "listening" | "thinking" | "speaking";
  emotion: EmotionCue;
  isCreator: boolean;
  pyaarBhariMode: boolean;
  hayatMood: HayatInternalMood;
}

export function TalkingAvatarStage({
  avatarConfig,
  phase,
  emotion,
  isCreator,
  pyaarBhariMode,
  hayatMood,
}: TalkingAvatarStageProps) {
  const [mouthFrame, setMouthFrame] = useState(0);
  const [isBlinking, setIsBlinking] = useState(false);
  const [imageError, setImageError] = useState(false);

  const moodAccent = getHayatMoodAccent(hayatMood);
  const accent = isCreator
    ? pyaarBhariMode
      ? getActiveEmotionTheme(emotion, true).hex
      : moodAccent.hex
    : "#94A3B8";

  // Syllable cadence lip-sync animation while HAYAT is speaking
  useEffect(() => {
    if (phase !== "speaking") {
      setMouthFrame(0);
      return;
    }
    const sequence = [1, 3, 2, 4, 1, 3, 0, 2, 4, 2];
    let idx = 0;
    const timer = window.setInterval(() => {
      idx = (idx + 1) % sequence.length;
      setMouthFrame(sequence[idx]);
    }, 115);
    return () => window.clearInterval(timer);
  }, [phase]);

  // Natural eye blink timer (~every 3.5s)
  useEffect(() => {
    const interval = window.setInterval(() => {
      setIsBlinking(true);
      window.setTimeout(() => setIsBlinking(false), 140);
    }, 3500);
    return () => window.clearInterval(interval);
  }, []);

  // Reset image error state whenever user changes avatar source
  useEffect(() => {
    setImageError(false);
  }, [avatarConfig.mode, avatarConfig.customPhotoDataUrl]);

  if (avatarConfig.mode === "orb") {
    return (
      <VoiceOrb
        phase={phase}
        emotion={emotion}
        isCreator={isCreator}
        pyaarBhariMode={pyaarBhariMode}
        hayatMood={hayatMood}
      />
    );
  }

  if (avatarConfig.mode === "3d-companion") {
    return (
      <Hayat3DMiniAvatar
        phase={phase}
        accentHex={accent}
        breathingSeconds={moodAccent.breathingSeconds}
      />
    );
  }

  // Live2D-style Interactive Anime Character with real blinking, mood brows, & lip-sync mouth
  if (avatarConfig.mode === "anime-live") {
    const isSoftMood =
      emotion === "stressed" ||
      emotion === "reflective" ||
      hayatMood === "caring" ||
      hayatMood === "hurt";
    const isHappyMood =
      pyaarBhariMode ||
      emotion === "warm" ||
      emotion === "joyful" ||
      hayatMood === "happy" ||
      hayatMood === "playful";

    const mouthPath =
      mouthFrame === 0
        ? isHappyMood
          ? "M 51 77 Q 60 82 69 77"
          : "M 52 78 Q 60 80 68 78"
        : mouthFrame === 1
        ? "M 52 77 Q 60 83 68 77 Q 60 79 52 77 Z"
        : mouthFrame === 2
        ? "M 51 76 Q 60 86 69 76 Q 60 79 51 76 Z"
        : mouthFrame === 3
        ? "M 54 76 Q 60 85 66 76 Q 60 74 54 76 Z"
        : "M 50 75 Q 60 88 70 75 Q 60 78 50 75 Z";

    return (
      <div className="relative flex items-center justify-center w-32 h-32 mx-auto select-none">
        <motion.div
          animate={
            phase === "speaking"
              ? { scale: [1, 1.03, 1], y: [0, -1.5, 0] }
              : phase === "listening"
              ? { scale: 1.03, y: -1 }
              : { scale: [1, 1.018, 1], y: [0, -0.8, 0] }
          }
          transition={
            phase === "speaking"
              ? { duration: 0.45, repeat: Infinity, ease: "easeInOut" }
              : phase === "listening"
              ? { duration: 0.25 }
              : { duration: moodAccent.breathingSeconds, repeat: Infinity, ease: "easeInOut" }
          }
          className="relative w-28 h-28 rounded-full p-1 border transition-colors duration-300"
          style={{
            borderColor: `${accent}88`,
            boxShadow:
              phase === "speaking" || phase === "listening"
                ? `0 0 24px ${accent}40`
                : `0 0 12px ${accent}22`,
            background: `radial-gradient(circle at 50% 35%, ${accent}26, #0B111E 75%)`,
          }}
        >
          <svg
            viewBox="0 0 120 120"
            className="w-full h-full rounded-full overflow-hidden"
            aria-label="HAYAT Live Anime Avatar"
          >
            {/* Back hair */}
            <path
              d="M 22 60 C 20 26, 40 16, 60 16 C 80 16, 100 26, 98 60 L 103 108 L 17 108 Z"
              fill="#1E2542"
            />
            {/* Shoulders & tech collar */}
            <path d="M 26 116 C 32 95, 45 92, 60 92 C 75 92, 88 95, 94 116 Z" fill="#1F2937" />
            <path
              d="M 42 96 L 60 107 L 78 96"
              fill="none"
              stroke={accent}
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            {/* Neck */}
            <rect x="53" y="83" width="14" height="14" rx="5" fill="#F1C6AA" />
            {/* Face silhouette */}
            <path
              d="M 34 52 C 34 32, 86 32, 86 52 C 86 73, 73 88, 60 88 C 47 88, 34 73, 34 52 Z"
              fill="#FAD5BC"
            />
            {/* Soft cheek blush */}
            <ellipse
              cx="42"
              cy="67"
              rx="6"
              ry="3.2"
              fill={pyaarBhariMode ? "#F472B6" : "#FB7185"}
              fillOpacity={pyaarBhariMode ? "0.42" : "0.26"}
            />
            <ellipse
              cx="78"
              cy="67"
              rx="6"
              ry="3.2"
              fill={pyaarBhariMode ? "#F472B6" : "#FB7185"}
              fillOpacity={pyaarBhariMode ? "0.42" : "0.26"}
            />
            {/* Eyebrows */}
            <path
              d={isSoftMood ? "M 39 51 Q 45 48 51 50" : "M 39 49 Q 45 46 51 49"}
              fill="none"
              stroke="#1E2542"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d={isSoftMood ? "M 69 50 Q 75 48 81 51" : "M 69 49 Q 75 46 81 49"}
              fill="none"
              stroke="#1E2542"
              strokeWidth="2"
              strokeLinecap="round"
            />
            {/* Eyes (Blink aware) */}
            {isBlinking ? (
              <>
                <path
                  d="M 40 58 Q 45 61 50 58"
                  fill="none"
                  stroke="#1E2542"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <path
                  d="M 70 58 Q 75 61 80 58"
                  fill="none"
                  stroke="#1E2542"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </>
            ) : (
              <>
                <ellipse cx="45" cy="58" rx="5.2" ry="6" fill="#FFFFFF" />
                <circle cx="45.5" cy="58.5" r="3.6" fill="#2A244A" />
                <circle cx="45.5" cy="58.5" r="1.8" fill={accent} fillOpacity="0.45" />
                <circle cx="47" cy="56.5" r="1.3" fill="#FFFFFF" />
                <path d="M 39 55 Q 45 50 51 55" fill="none" stroke="#1E2542" strokeWidth="2.1" strokeLinecap="round" />

                <ellipse cx="75" cy="58" rx="5.2" ry="6" fill="#FFFFFF" />
                <circle cx="74.5" cy="58.5" r="3.6" fill="#2A244A" />
                <circle cx="74.5" cy="58.5" r="1.8" fill={accent} fillOpacity="0.45" />
                <circle cx="76" cy="56.5" r="1.3" fill="#FFFFFF" />
                <path d="M 69 55 Q 75 50 81 55" fill="none" stroke="#1E2542" strokeWidth="2.1" strokeLinecap="round" />
              </>
            )}
            {/* Nose */}
            <path d="M 59 64 L 60 67 L 61.5 67" fill="none" stroke="#D99B78" strokeWidth="1.3" strokeLinecap="round" />
            {/* Lip-sync mouth */}
            <path
              d={mouthPath}
              fill={mouthFrame > 0 ? "#9F1239" : "none"}
              stroke="#9F1239"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Front bangs & hairpin */}
            <path
              d="M 28 50 C 31 24, 52 17, 62 19 C 76 20, 90 29, 91 50 C 83 36, 72 34, 65 44 C 60 34, 49 32, 41 44 C 37 38, 32 42, 28 50 Z"
              fill="#263156"
            />
            <rect
              x="74"
              y="32"
              width="10"
              height="2.6"
              rx="1.3"
              transform="rotate(24 74 32)"
              fill={accent}
            />
          </svg>
        </motion.div>
      </div>
    );
  }

  // Talking Portrait / Custom Photo Animator Stage
  const imgSrc =
    avatarConfig.mode === "anime-portrait"
      ? ANIME_AVATAR_IMAGE
      : avatarConfig.mode === "custom-photo" && avatarConfig.customPhotoDataUrl
      ? avatarConfig.customPhotoDataUrl
      : COMPANION_PORTRAIT_IMAGE;

  const lipBarHeights = [
    mouthFrame === 0 ? 3 : 4 + mouthFrame * 2,
    mouthFrame === 0 ? 3 : 6 + ((mouthFrame + 1) % 4) * 3,
    mouthFrame === 0 ? 3 : 8 + mouthFrame * 2.5,
    mouthFrame === 0 ? 3 : 5 + ((mouthFrame + 2) % 4) * 3,
    mouthFrame === 0 ? 3 : 4 + mouthFrame * 1.8,
  ];

  return (
    <div className="relative flex items-center justify-center w-32 h-32 mx-auto select-none">
      <motion.div
        animate={
          phase === "speaking"
            ? { scale: [1, 1.035, 1.01, 1.03, 1], y: [0, -1.5, 0, -1, 0] }
            : phase === "listening"
            ? { scale: 1.04 }
            : { scale: [1, 1.016, 1] }
        }
        transition={
          phase === "speaking"
            ? { duration: 0.55, repeat: Infinity, ease: "easeInOut" }
            : phase === "listening"
            ? { duration: 0.25 }
            : { duration: moodAccent.breathingSeconds, repeat: Infinity, ease: "easeInOut" }
        }
        className="relative w-28 h-28 rounded-full p-1 border transition-colors duration-300"
        style={{
          borderColor: phase === "speaking" || phase === "listening" ? accent : `${accent}66`,
          boxShadow:
            phase === "speaking"
              ? `0 0 26px ${accent}52`
              : phase === "listening"
              ? `0 0 18px ${accent}38`
              : `0 0 10px ${accent}20`,
        }}
      >
        <div className="relative w-full h-full rounded-full overflow-hidden bg-[#0E1525]">
          {!imageError ? (
            <img
              src={imgSrc}
              alt="HAYAT Talking Avatar"
              referrerPolicy="no-referrer"
              onError={() => setImageError(true)}
              className="w-full h-full object-cover"
              style={{
                transform:
                  phase === "speaking"
                    ? `scale(${1 + mouthFrame * 0.008})`
                    : "scale(1)",
                transition: "transform 110ms ease-out",
              }}
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-[#131B29] text-slate-300">
              <Sparkles className="w-6 h-6" style={{ color: accent }} />
              <span className="text-[10px] mt-1 font-medium">HAYAT</span>
            </div>
          )}

          {/* Subtle speaking lip-sync cadence bar overlay at bottom edge of avatar */}
          {phase === "speaking" && (
            <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-black/80 via-black/35 to-transparent flex items-end justify-center gap-1 pb-1.5">
              {lipBarHeights.map((h, i) => (
                <span
                  key={i}
                  className="w-1 rounded-full transition-all duration-100"
                  style={{
                    height: `${Math.min(18, Math.round(h))}px`,
                    backgroundColor: accent,
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
