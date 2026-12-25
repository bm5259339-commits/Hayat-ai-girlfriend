import { getEmotionTheme } from "../lib/emotionTheme";
import type { EmotionCue } from "../types/hayat";

interface AudioWaveVisualizerProps {
  active: boolean;
  mode: "listening" | "processing";
  emotion: EmotionCue;
  isCreator: boolean;
}

const BAR_DELAYS_MS = [0, 110, 220, 90, 310, 160, 40, 260, 130, 290, 70, 190];

export function AudioWaveVisualizer({
  active,
  mode,
  emotion,
  isCreator,
}: AudioWaveVisualizerProps) {
  if (!active) {
    return null;
  }

  const theme = getEmotionTheme(emotion);
  const barColorClass = isCreator ? theme.barBg : "bg-slate-400";
  const speedClass = mode === "listening" ? "hayat-wave-fast" : "hayat-wave-steady";

  return (
    <div
      className="flex items-center justify-center gap-1 h-7 mt-1.5 select-none"
      role="status"
      aria-live="polite"
      aria-label={mode === "listening" ? "Audio input wave active" : "Processing wave active"}
    >
      {BAR_DELAYS_MS.map((delay, index) => (
        <span
          key={index}
          className={`w-1 h-6 rounded-full origin-center transition-colors duration-300 ${barColorClass} ${speedClass}`}
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </div>
  );
}
