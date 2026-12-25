import type { EmotionCue } from "../types/hayat";

export interface EmotionTheme {
  hex: string;
  barBg: string;
  textAccent: string;
  textIcon: string;
  softSurface: string;
  userBubble: string;
  solidBtn: string;
  inputFocus: string;
  frameBorder: string;
  statusSurface: string;
}

const ORANGE_WARM_THEME: EmotionTheme = {
  hex: "#FB923C",
  barBg: "bg-orange-400",
  textAccent: "text-orange-200",
  textIcon: "text-orange-300",
  softSurface: "bg-orange-400/12 border-orange-400/35 text-orange-200",
  userBubble: "bg-orange-500/15 border border-orange-400/30 text-slate-100",
  solidBtn: "bg-orange-400 text-[#090D14] hover:bg-orange-300",
  inputFocus: "focus:border-orange-400/50",
  frameBorder: "border-orange-400/25",
  statusSurface: "bg-orange-400/10 border-orange-400/35",
};

const RED_STRESSED_THEME: EmotionTheme = {
  hex: "#F87171",
  barBg: "bg-rose-400",
  textAccent: "text-rose-200",
  textIcon: "text-rose-300",
  softSurface: "bg-rose-400/12 border-rose-400/35 text-rose-200",
  userBubble: "bg-rose-500/15 border border-rose-400/30 text-slate-100",
  solidBtn: "bg-rose-400 text-[#090D14] hover:bg-rose-300",
  inputFocus: "focus:border-rose-400/50",
  frameBorder: "border-rose-400/25",
  statusSurface: "bg-rose-400/10 border-rose-400/35",
};

const BLUE_CALM_THEME: EmotionTheme = {
  hex: "#22D3EE",
  barBg: "bg-cyan-400",
  textAccent: "text-cyan-200",
  textIcon: "text-cyan-300",
  softSurface: "bg-cyan-400/12 border-cyan-400/35 text-cyan-200",
  userBubble: "bg-cyan-500/15 border border-cyan-400/25 text-slate-100",
  solidBtn: "bg-cyan-400 text-[#090D14] hover:bg-cyan-300",
  inputFocus: "focus:border-cyan-400/50",
  frameBorder: "border-cyan-400/20",
  statusSurface: "bg-cyan-400/10 border-cyan-400/35",
};

const PURPLE_EXCITED_THEME: EmotionTheme = {
  hex: "#C084FC",
  barBg: "bg-purple-400",
  textAccent: "text-purple-200",
  textIcon: "text-purple-300",
  softSurface: "bg-purple-400/15 border-purple-400/40 text-purple-200",
  userBubble: "bg-purple-500/15 border border-purple-400/30 text-slate-100",
  solidBtn: "bg-purple-400 text-[#090D14] hover:bg-purple-300",
  inputFocus: "focus:border-purple-400/50",
  frameBorder: "border-purple-400/25",
  statusSurface: "bg-purple-400/12 border-purple-400/40",
};

const AMBER_JOYFUL_THEME: EmotionTheme = {
  hex: "#FBBF24",
  barBg: "bg-amber-400",
  textAccent: "text-amber-200",
  textIcon: "text-amber-300",
  softSurface: "bg-amber-400/12 border-amber-400/35 text-amber-200",
  userBubble: "bg-amber-500/15 border border-amber-400/30 text-slate-100",
  solidBtn: "bg-amber-400 text-[#090D14] hover:bg-amber-300",
  inputFocus: "focus:border-amber-400/50",
  frameBorder: "border-amber-400/25",
  statusSurface: "bg-amber-400/10 border-amber-400/35",
};

const PYAAR_BHARI_THEME: EmotionTheme = {
  hex: "#F472B6",
  barBg: "bg-pink-400",
  textAccent: "text-pink-200",
  textIcon: "text-pink-300",
  softSurface: "bg-pink-400/14 border-pink-400/40 text-pink-200",
  userBubble: "bg-pink-500/16 border border-pink-400/35 text-slate-100",
  solidBtn: "bg-pink-400 text-[#090D14] hover:bg-pink-300",
  inputFocus: "focus:border-pink-400/55",
  frameBorder: "border-pink-400/35",
  statusSurface: "bg-pink-400/12 border-pink-400/35",
};

const EMOTION_THEMES: Record<EmotionCue, EmotionTheme> = {
  warm: ORANGE_WARM_THEME,
  joyful: AMBER_JOYFUL_THEME,
  grateful: ORANGE_WARM_THEME,
  stressed: RED_STRESSED_THEME,
  calm: BLUE_CALM_THEME,
  reflective: BLUE_CALM_THEME,
  neutral: BLUE_CALM_THEME,
  excited: PURPLE_EXCITED_THEME,
  energized: PURPLE_EXCITED_THEME,
  curious: PURPLE_EXCITED_THEME,
};

export function getEmotionTheme(emotion: EmotionCue): EmotionTheme {
  return EMOTION_THEMES[emotion] ?? BLUE_CALM_THEME;
}

export function getActiveEmotionTheme(
  emotion: EmotionCue,
  pyaarBhariMode = false
): EmotionTheme {
  if (pyaarBhariMode) {
    return PYAAR_BHARI_THEME;
  }
  return getEmotionTheme(emotion);
}
