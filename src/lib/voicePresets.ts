import type {
  GeminiVoiceName,
  VoiceAccentCue,
  VoiceCustomization,
  VoiceTonePreset,
} from "../types/hayat";

export const FIXED_FEMALE_VOICE_NAME: GeminiVoiceName = "Kore";

export const FIXED_FEMALE_VOICE_STYLE =
  "Clear, crisp, natural female voice with clean vocal articulation and warm clarity";

export const VOICE_PERSONA_OPTIONS: {
  id: GeminiVoiceName;
  label: string;
  character: string;
}[] = [
  { id: "Kore", label: "Kore", character: "Clear Female" },
  { id: "Zephyr", label: "Zephyr", character: "Warm & Balanced" },
  { id: "Puck", label: "Puck", character: "Energetic & Crisp" },
  { id: "Charon", label: "Charon", character: "Deep & Grounded" },
  { id: "Fenrir", label: "Fenrir", character: "Bold & Authoritative" },
];

export const VOICE_TONE_PRESETS: {
  id: VoiceTonePreset;
  label: string;
  stylePrompt: string;
}[] = [
  {
    id: "crisp-assistant",
    label: "Clear Female",
    stylePrompt:
      "Clear, crisp, natural female voice with clean vocal articulation and warm clarity",
  },
  {
    id: "warm-companion",
    label: "Warm Companion",
    stylePrompt:
      "Warm, empathetic personal female Android companion with gentle conversational ease",
  },
  {
    id: "calm-mindful",
    label: "Calm & Mindful",
    stylePrompt:
      "Soft-spoken, reassuring female confidant with clean, unhurried pronunciation",
  },
  {
    id: "energetic-friend",
    label: "Energetic",
    stylePrompt:
      "Bright, upbeat, expressive female voice with crisp conversational energy",
  },
  {
    id: "playful-flirty",
    label: "Playful & Flirty",
    stylePrompt:
      "Charming, lightly teasing, affectionate female voice with a warm smile and soft conversational allure",
  },
  {
    id: "deep-feeling",
    label: "Deep Feeling",
    stylePrompt:
      "Deeply heartfelt, tender, soulful female voice with genuine emotional warmth and empathy",
  },
  {
    id: "pyaar-bhari",
    label: "Pyaar Bhari",
    stylePrompt:
      "Soft, affectionate, gentle female voice with warm empathy pauses after Accha, Hmm, and Suno na",
  },
  {
    id: "custom",
    label: "Custom",
    stylePrompt: "",
  },
];

export const VOICE_ACCENT_OPTIONS: {
  id: VoiceAccentCue;
  label: string;
  cueText: string;
}[] = [
  {
    id: "natural-indian",
    label: "Indian Hinglish",
    cueText: "clear Indian English and Hinglish cadence",
  },
  {
    id: "soft-hindi",
    label: "Soft Hindi",
    cueText: "clear Hindi-first pronunciation with gentle conversational inflection",
  },
  {
    id: "ho-munda",
    label: "Ho / Munda",
    cueText: "warm Jharkhand Ho and Mundari cadence with clear, natural tribal pronunciation",
  },
  {
    id: "neutral-global",
    label: "Neutral Global",
    cueText: "clear, neutral international pronunciation",
  },
];

export const DEFAULT_VOICE_CUSTOMIZATION: VoiceCustomization = {
  voiceName: FIXED_FEMALE_VOICE_NAME,
  fixedFemaleVoice: true,
  femaleVoiceGateEnabled: false,
  naturalHumanVoicePipeline: true,
  tonePreset: "crisp-assistant",
  customStylePrompt: FIXED_FEMALE_VOICE_STYLE,
  speakingRate: 1.0,
  accentCue: "natural-indian",
};

export function getPresetPrompt(preset: VoiceTonePreset): string {
  return (
    VOICE_TONE_PRESETS.find((item) => item.id === preset)?.stylePrompt ??
    DEFAULT_VOICE_CUSTOMIZATION.customStylePrompt
  );
}

export function getAccentCueText(accent: VoiceAccentCue): string {
  return (
    VOICE_ACCENT_OPTIONS.find((item) => item.id === accent)?.cueText ??
    VOICE_ACCENT_OPTIONS[0].cueText
  );
}

/**
 * Adds gentle conversational pauses after empathetic Hinglish fillers
 * so TTS naturally inserts a 300-500ms breath in Pyaar Bhari mode.
 */
export function formatPyaarBhariSpeechText(text: string): string {
  return text.replace(
    /\b(Accha|Achha|Hmm+|Suno na|Arre|Haan na|Sahi mein\??|Johar|Heye|Bugin ge)\b(?![.…])/gi,
    "$1..."
  );
}

/**
 * Slows delivery gently when the speaker feels stressed or reflective,
 * keeping Pyaar Bhari replies soothing and unhurried.
 */
export function getAdaptiveSpeechRate(
  baseRate: number,
  emotion: string,
  pyaarBhariMode: boolean
): number {
  if (!pyaarBhariMode) {
    if (emotion === "stressed") {
      return Number(Math.max(0.88, baseRate - 0.04).toFixed(2));
    }
    return baseRate;
  }
  if (emotion === "stressed" || emotion === "reflective") {
    return Number(Math.max(0.85, baseRate - 0.08).toFixed(2));
  }
  if (emotion === "calm" || emotion === "warm") {
    return Number(Math.max(0.85, baseRate - 0.04).toFixed(2));
  }
  return baseRate;
}

/**
 * Full Output Anti-Robot Pipeline:
 * Injects subtle natural human fillers & breathing micro-pauses so replies
 * never sound flat or synthetic.
 */
export function applyHumanVoicePipeline(
  text: string,
  emotion: string,
  options: {
    naturalPipeline: boolean;
    pyaarBhariMode: boolean;
  }
): string {
  const trimmed = text.trim();
  if (!trimmed || !options.naturalPipeline) return trimmed;

  let enriched = formatPyaarBhariSpeechText(trimmed);

  // Add subtle natural conversational opening filler if none exists on emotional turns
  const hasOpeningFiller = /^(accha|achha|hmm|arre|suno|haan|dekho|hey|namaste|johar|heye|oh)\b/i.test(
    enriched
  );
  if (!hasOpeningFiller && enriched.length > 28) {
    if (options.pyaarBhariMode) {
      enriched =
        emotion === "stressed" || emotion === "reflective"
          ? `Hmm... ${enriched}`
          : `Accha... ${enriched}`;
    } else if (emotion === "warm" || emotion === "grateful") {
      enriched = `Haan... ${enriched}`;
    }
  }

  // Add subtle natural ~250ms pause after address nicknames ("Haan Boss... batao?")
  enriched = enriched.replace(
    /\b(Boss|boss|Yaar|yaar|Jaan|jaan)(?:,)?\s+/g,
    "$1... "
  );

  // Insert gentle pause after comma transitions for natural breath cadence
  return enriched.replace(/,\s+/g, ", ");
}

/**
 * Subtle organic breath sound (~160ms soft filtered breath) played quietly
 * before long empathetic responses so speech sounds naturally human.
 */
export function playSubtleHumanBreath(): void {
  if (typeof window === "undefined") return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const durationSec = 0.16;
    const bufferSize = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < bufferSize; i++) {
      const env = Math.sin((i / bufferSize) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.045;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1150;
    filter.Q.value = 0.85;

    const gain = ctx.createGain();
    gain.gain.value = 0.18;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.onended = () => {
      void ctx.close().catch(() => {});
    };
    source.start();
  } catch {
    // Ignore autoplay restriction errors
  }
}
