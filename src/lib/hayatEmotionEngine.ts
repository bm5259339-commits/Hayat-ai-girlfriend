import type { EmotionCue, HayatInternalMood, HayatInternalState } from "../types/hayat";

const HAYAT_STATE_STORAGE_KEY = "hayat_internal_emotional_state_v1";

export function toLocalDayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function createDefaultHayatState(now = new Date()): HayatInternalState {
  const iso = now.toISOString();
  return {
    mood: "warm",
    energy: 78,
    warmth: 82,
    playfulness: 66,
    lastUpdatedAt: iso,
    lastUserInteractionAt: iso,
    lastDailyResetDate: toLocalDayKey(now),
    proactiveSentDate: null,
    lastEvent: "boot",
    reasonLabel: "Steady, warm, and ready to help",
  };
}

function clampMetric(value: number): number {
  return Math.max(15, Math.min(100, Math.round(value)));
}

/**
 * Daily reset rule: HAYAT never stays hurt or low across multiple days.
 */
export function applyDailyResetIfNeeded(
  state: HayatInternalState,
  now = new Date()
): HayatInternalState {
  const today = toLocalDayKey(now);
  if (state.lastDailyResetDate === today) {
    return state;
  }

  const lastInteractionMs = new Date(state.lastUserInteractionAt).getTime();
  const hoursSilent = Number.isFinite(lastInteractionMs)
    ? (now.getTime() - lastInteractionMs) / (1000 * 60 * 60)
    : 0;

  if (hoursSilent >= 24) {
    return {
      ...state,
      mood: "missing",
      energy: 68,
      warmth: 78,
      playfulness: 54,
      lastDailyResetDate: today,
      lastUpdatedAt: now.toISOString(),
      lastEvent: "long_silence",
      reasonLabel: "Quiet after a long gap — gently glad to reconnect",
    };
  }

  return {
    ...state,
    mood: "warm",
    energy: 78,
    warmth: 82,
    playfulness: 66,
    lastDailyResetDate: today,
    lastUpdatedAt: now.toISOString(),
    lastEvent: "daily_reset",
    reasonLabel: "Fresh day reset — balanced and warm",
  };
}

export function loadHayatInternalState(): HayatInternalState {
  const fallback = createDefaultHayatState();
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(HAYAT_STATE_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(HAYAT_STATE_STORAGE_KEY, JSON.stringify(fallback));
      return fallback;
    }
    const parsed = JSON.parse(raw) as Partial<HayatInternalState>;
    const hydrated: HayatInternalState = {
      ...fallback,
      ...parsed,
      energy: clampMetric(typeof parsed.energy === "number" ? parsed.energy : fallback.energy),
      warmth: clampMetric(typeof parsed.warmth === "number" ? parsed.warmth : fallback.warmth),
      playfulness: clampMetric(
        typeof parsed.playfulness === "number" ? parsed.playfulness : fallback.playfulness
      ),
    };
    const afterReset = applyDailyResetIfNeeded(hydrated);
    saveHayatInternalState(afterReset);
    return afterReset;
  } catch {
    return fallback;
  }
}

export function saveHayatInternalState(state: HayatInternalState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(HAYAT_STATE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues
  }
}

export type DetectedHayatEvent =
  | "rude"
  | "thanks"
  | "sad_user"
  | "playful"
  | "warm_chat";

export function detectHayatEvent(
  userMessage: string,
  bossEmotion?: EmotionCue
): DetectedHayatEvent {
  const text = userMessage.toLowerCase();

  if (
    /\b(shut up|stupid|idiot|useless|bekar|bakwas|chup|bhaad|ghatiya|hate you)\b/i.test(
      text
    )
  ) {
    return "rude";
  }

  if (
    /\b(thank|thanks|shukriya|dhanyawad|love you|best|pyaari|awesome|accha laga|good job)\b/i.test(
      text
    )
  ) {
    return "thanks";
  }

  if (
    bossEmotion === "stressed" ||
    /\b(sad|udaas|tired|thak|thakan|stressed|tension|lonely|akela|hurt|bura lag)\b/i.test(
      text
    )
  ) {
    return "sad_user";
  }

  if (/\b(haha|hehe|lol|joke|masti|flirt|tease|cute|funny)\b/i.test(text)) {
    return "playful";
  }

  return "warm_chat";
}

/**
 * Deterministic state evolution rules:
 * - Same input -> same predictable mood delta.
 * - "hurt" lasts only 1 turn and returns gently to calm/warm on the next friendly turn.
 */
export function evolveHayatInternalState(
  prevState: HayatInternalState,
  userMessage: string,
  bossEmotion?: EmotionCue,
  now = new Date()
): HayatInternalState {
  const base = applyDailyResetIfNeeded(prevState, now);
  const event = detectHayatEvent(userMessage, bossEmotion);
  const nowIso = now.toISOString();

  let nextMood: HayatInternalMood = base.mood;
  let energy = base.energy;
  let warmth = base.warmth;
  let playfulness = base.playfulness;
  let reasonLabel = base.reasonLabel;

  switch (event) {
    case "rude":
      nextMood = "hurt";
      energy = clampMetric(energy - 10);
      warmth = clampMetric(warmth - 10);
      playfulness = clampMetric(playfulness - 18);
      reasonLabel = "Quiet for a moment after harsh words (never rude back)";
      break;

    case "thanks":
      nextMood = "happy";
      energy = clampMetric(energy + 8);
      warmth = clampMetric(warmth + 10);
      playfulness = clampMetric(playfulness + 8);
      reasonLabel = "Glad you appreciated our chat";
      break;

    case "sad_user":
      nextMood = "caring";
      energy = clampMetric(energy - 3);
      warmth = clampMetric(warmth + 12);
      playfulness = clampMetric(playfulness - 10);
      reasonLabel = "Focused on supporting you gently";
      break;

    case "playful":
      nextMood = "playful";
      energy = clampMetric(energy + 6);
      warmth = clampMetric(warmth + 5);
      playfulness = clampMetric(playfulness + 12);
      reasonLabel = "Lighthearted & playful after your banter";
      break;

    case "warm_chat":
    default:
      // Recover cleanly from 1-reply hurt/missing back to warm/calm
      nextMood = base.mood === "hurt" ? "calm" : "warm";
      energy = clampMetric(base.mood === "hurt" ? Math.max(70, energy + 8) : energy + 2);
      warmth = clampMetric(base.mood === "hurt" ? Math.max(76, warmth + 10) : warmth + 3);
      playfulness = clampMetric(
        base.mood === "hurt" ? Math.max(58, playfulness + 10) : playfulness + 2
      );
      reasonLabel =
        base.mood === "hurt"
          ? "Back to calm & steady presence"
          : "Warm and attentive to our conversation";
      break;
  }

  const nextState: HayatInternalState = {
    ...base,
    mood: nextMood,
    energy,
    warmth,
    playfulness,
    lastUpdatedAt: nowIso,
    lastUserInteractionAt: nowIso,
    lastEvent: event,
    reasonLabel,
  };

  saveHayatInternalState(nextState);
  return nextState;
}

/**
 * Proactive feelings trigger: strictly max 1 check-in per day, zero guilt-tripping.
 */
export function buildDailyProactiveFeelingPrompt(
  state: HayatInternalState,
  now = new Date()
): string | null {
  const today = toLocalDayKey(now);
  if (state.proactiveSentDate === today) return null;

  if (state.mood === "missing") {
    return "Hey... kaafi time baad mile, bas puchna tha sab theek chal raha hai na?";
  }
  if (state.mood === "caring") {
    return "Main yahin hoon — jab bhi thoda halka feel karne ke liye baat karni ho, bata dena.";
  }
  return "Aaj ka din kaisa ja raha hai? Koi cheez ho jo share karni ho toh main sun rahi hoon.";
}

export function getHayatMoodAccent(mood: HayatInternalMood): {
  label: string;
  hex: string;
  breathingSeconds: number;
} {
  switch (mood) {
    case "happy":
      return { label: "Happy", hex: "#FACC15", breathingSeconds: 2.7 };
    case "playful":
      return { label: "Playful", hex: "#F472B6", breathingSeconds: 2.8 };
    case "caring":
      return { label: "Caring", hex: "#FB7185", breathingSeconds: 3.5 };
    case "hurt":
      return { label: "Quiet", hex: "#94A3B8", breathingSeconds: 4.8 };
    case "missing":
      return { label: "Missing", hex: "#A78BFA", breathingSeconds: 4.4 };
    case "calm":
      return { label: "Calm", hex: "#22D3EE", breathingSeconds: 3.8 };
    case "warm":
    default:
      return { label: "Warm", hex: "#FB923C", breathingSeconds: 3.3 };
  }
}
