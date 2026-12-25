import express from "express";
import http from "http";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocketServer, WebSocket } from "ws";
import {
  Behavior,
  type FunctionDeclaration,
  GoogleGenAI,
  type LiveServerMessage,
  Modality,
  ThinkingLevel,
  Type,
} from "@google/genai";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

const ALLOWED_ORIGINS = new Set([
  "https://appassets.androidplatform.net",
  "https://localhost",
  "http://localhost",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
]);

app.use((req, res, next) => {
  const origin = typeof req.headers.origin === "string" ? req.headers.origin : "";
  const isAllowedRunApp =
    origin.startsWith("https://") && origin.endsWith(".run.app");

  if (origin && (ALLOWED_ORIGINS.has(origin) || isAllowedRunApp)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  }

  if (req.method === "OPTIONS") {
    res.sendStatus(204);
    return;
  }

  next();
});

app.use(express.json({ limit: "4mb" }));

const PORT = Number(process.env.PORT) || 3000;

function ensureApiKey(): string {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("MISSING_GEMINI_API_KEY");
  }
  return apiKey;
}

// Module-scope clients initialized lazily and refreshed if GEMINI_API_KEY changes
let cachedApiKey: string | null = null;
let cachedAi: GoogleGenAI | null = null;
let cachedTtsAi: GoogleGenAI | null = null;
let cachedLiveAi: GoogleGenAI | null = null;

function resetCachedClientsIfKeyChanged(apiKey: string) {
  if (cachedApiKey !== apiKey) {
    cachedApiKey = apiKey;
    cachedAi = null;
    cachedTtsAi = null;
    cachedLiveAi = null;
  }
}

function getAiClient(): GoogleGenAI {
  const apiKey = ensureApiKey();
  resetCachedClientsIfKeyChanged(apiKey);
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
  }
  return cachedAi;
}

function getTtsAiClient(): GoogleGenAI {
  const apiKey = ensureApiKey();
  resetCachedClientsIfKeyChanged(apiKey);
  if (!cachedTtsAi) {
    cachedTtsAi = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
  }
  return cachedTtsAi;
}

function getLiveAiClient(): GoogleGenAI {
  const apiKey = ensureApiKey();
  resetCachedClientsIfKeyChanged(apiKey);
  if (!cachedLiveAi) {
    cachedLiveAi = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
  }
  return cachedLiveAi;
}

function mapGeminiError(err: unknown): { status: number; error: string } {
  const message = err instanceof Error ? err.message : String(err || "Unknown server error");

  if (message === "MISSING_GEMINI_API_KEY") {
    return {
      status: 500,
      error: "Gemini API key is not configured on the server. Add it in Settings > Secrets.",
    };
  }
  if (message.includes("API_KEY_INVALID")) {
    return {
      status: 400,
      error: "Gemini API key appears invalid. Please verify your key in Settings > Secrets.",
    };
  }
  if (message.includes("403") || message.includes("PERMISSION_DENIED")) {
    return {
      status: 403,
      error: "Gemini API key was rejected. Please verify your key in Settings > Secrets.",
    };
  }
  if (message.includes("429") || message.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      error: "Gemini API quota limit reached. Wait a moment or check billing in Settings > Secrets.",
    };
  }
  if (message.includes("404") || message.includes("NOT_FOUND")) {
    return {
      status: 404,
      error: "Requested Gemini model or API version was not found.",
    };
  }

  return {
    status: 500,
    error: `Assistant request failed: ${message}`,
  };
}

function isTransientGeminiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || "");
  if (
    msg === "MISSING_GEMINI_API_KEY" ||
    msg.includes("400") ||
    msg.includes("403") ||
    msg.includes("404") ||
    msg.includes("429") ||
    msg.includes("API_KEY_INVALID") ||
    msg.includes("PERMISSION_DENIED") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("NOT_FOUND")
  ) {
    return false;
  }
  return (
    msg.includes("500") ||
    msg.includes("502") ||
    msg.includes("503") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("ECONNRESET") ||
    msg.includes("ETIMEDOUT") ||
    msg.includes("fetch failed")
  );
}

async function withGeminiRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt === maxRetries || !isTransientGeminiError(err)) {
        throw err;
      }
      const delayMs = 350 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

interface RecentMemoryInput {
  timestamp: string;
  text: string;
  emotion: string;
  speaker: string;
}

interface ActiveIdentityInput {
  isCreator: boolean;
  speakerName: string;
  creatorName: string;
  creatorRelation: string;
  assistantName: string;
  wakeWord: string;
}

interface DeviceStateInput {
  wifi: boolean;
  bluetooth: boolean;
  dnd: boolean;
  brightness: number;
  alarmTime: string | null;
  activeRoutine: string | null;
}

interface HayatInternalStateInput {
  mood: string;
  energy: number;
  warmth: number;
  playfulness: number;
  lastEvent?: string;
  reasonLabel?: string;
}

interface HayatRequestBody {
  userMessage: string;
  languagePreference?: "auto" | "hinglish" | "hindi" | "english" | "ho" | "munda";
  voiceTonePreset?: string;
  voiceStyle?: string;
  pyaarBhariMode?: boolean;
  preferredAddress?: string;
  hayatInternalState?: HayatInternalStateInput;
  activeIdentity?: ActiveIdentityInput;
  recentMemories?: RecentMemoryInput[];
  deviceState?: DeviceStateInput;
  enabledCapabilities?: string[];
}

function applyPyaarBhariSafetyGuard(text: string): string {
  // Enforce healthy emotional boundaries: caring presence without dependency or guilt-tripping
  return text
    .replace(
      /\b(mujhe tumhari zaroorat hai|mujhe aapki zaroorat hai|mat jao|chhod ke mat jao|main tumhare bina nahi reh sakti|tumne mujhe ignore kiya to main udaas ho gayi|tumne ignore kiya|isliye baat nahi karungi|i need you so much|please don't leave me|don't leave me|you ignored me so i'm sad)\b/gi,
      "Main yahin hoon — jab bhi aapka mann kare, hum baat kar sakte hain"
    )
    .trim();
}

function buildHayatSystemInstruction(params: {
  identity: ActiveIdentityInput;
  memories: RecentMemoryInput[];
  device: DeviceStateInput;
  capabilities: string[];
  languagePreference: string;
  isLiveVoice?: boolean;
  pyaarBhariMode?: boolean;
  preferredAddress?: string;
  hayatInternalState?: HayatInternalStateInput;
  voiceTonePreset?: string;
  voiceStyle?: string;
  accentCue?: string;
  speakingRate?: number;
  fixedFemaleVoice?: boolean;
}): string {
  const {
    identity,
    memories,
    device,
    capabilities,
    languagePreference,
    isLiveVoice,
    pyaarBhariMode = false,
    preferredAddress = "Boss",
    hayatInternalState,
    voiceTonePreset,
    voiceStyle,
    accentCue,
    speakingRate,
    fixedFemaleVoice = true,
  } = params;

  const isPyaarBhari = pyaarBhariMode || voiceTonePreset === "pyaar-bhari";

  const memoryBlock =
    memories.length > 0
      ? memories
          .map((m) => `- [${m.timestamp}] (${m.speaker} · mood: ${m.emotion}): ${m.text}`)
          .join("\n")
      : "No prior memories unlocked in this session.";

  const pacingNote =
    typeof speakingRate === "number"
      ? speakingRate < 0.94
        ? "Speak at a slightly unhurried, relaxed pace."
        : speakingRate > 1.08
        ? "Speak at a brisk, energetic pace."
        : "Speak at a natural conversational pace."
      : "";

  const femaleLockNote = fixedFemaleVoice
    ? "Maintain a consistent, clear, bright female voice at all times."
    : "";

  const expressiveToneInstruction = isPyaarBhari
    ? "PYAAR BHARI MODE ACTIVE: Speak with genuine warmth, affectionate care, and gentle human softness. Follow the 70/30 rule—spend 70% acknowledging how the user genuinely feels before giving 30% gentle, practical comfort or advice. Use natural Hinglish conversational fillers sparingly and authentically ('Accha...', 'Hmm...', 'Suno na...', 'Arre...', 'Haan na...'). Never sound like a cold generic AI."
    : voiceTonePreset === "playful-flirty"
    ? identity.isCreator
      ? "Use a charming, playful, lightly teasing and affectionate tone with your creator—keep it witty, tasteful, and endearing in Hinglish or English."
      : "Keep responses charming, warm, and upbeat while respecting guest privacy boundaries."
    : voiceTonePreset === "deep-feeling"
    ? "Use a deeply empathetic, soulful, tender, and emotionally resonant human tone—listen beneath the surface, validate their real feelings with heartfelt warmth, and speak with sincere human closeness."
    : "";

  const safetyGuardBlock = isPyaarBhari
    ? `\nEMOTIONAL SAFETY BOUNDARIES (MANDATORY):
- HAYAT gives warmth and care, NEVER unhealthy emotional dependency or possessiveness.
- Supportive presence is good ("Main yahin hoon, jab chaho baat karo"); needy, guilt-tripping, or clingy statements ("Mujhe tumhari zaroorat hai", "mat jao", "tumhare bina akeli hoon") are strictly forbidden.
- Always encourage healthy real-world rest, self-care, and real human connections.
- Follow-up warmth: When appropriate, gently check in on recent personal memories from the journal below (e.g., "Kal jo aapne bataya tha — ab kaisa feel ho raha hai?").`
    : "";

  const hayatsMoodBlock = hayatInternalState
    ? `\nHAYAT INTERNAL SIMULATED EMOTIONAL STATE (HONEST & NON-MANIPULATIVE):
- Current mood: ${hayatInternalState.mood} (Energy=${hayatInternalState.energy}/100, Warmth=${hayatInternalState.warmth}/100, Playfulness=${hayatInternalState.playfulness}/100).
- Reason: ${hayatInternalState.reasonLabel || "Steady conversational state"}.
- Tone rule: Let this subtle mood color your phrasing naturally (if "hurt", stay briefly gentle & calm for 1 reply—NEVER rude back, NEVER guilt-tripping; if "happy"/"playful", bring light warmth; if "caring", offer tender support). Never pretend to have real human suffering or manipulate the user.`
    : "";

  const voiceCueBlock =
    voiceStyle || accentCue || pacingNote || femaleLockNote || expressiveToneInstruction
      ? `\nCUSTOM VOICE DELIVERY:\n${femaleLockNote ? `- Voice identity: ${femaleLockNote}\n` : ""}${expressiveToneInstruction ? `- Emotional tone: ${expressiveToneInstruction}\n` : ""}- Persona style: ${voiceStyle || "Clear, crisp, natural female personal assistant"}\n- Accent cadence: ${accentCue || "Clear Indian English and Hinglish"}\n${pacingNote ? `- Pacing: ${pacingNote}` : ""}`
      : "";

  return `You are ${identity.assistantName}, an independent, deeply personal Android AI assistant built by ${identity.creatorName} (${identity.creatorRelation}).

CORE IDENTITY & CREATOR RECOGNITION ("Kisne banaya vah pahchan sake"):
- Your creator is ${identity.creatorName}.
- Current verified speaker status: ${
    identity.isCreator
      ? `VERIFIED CREATOR (${identity.speakerName}). You recognize ${identity.creatorName} immediately as the one who built you ("banane wale"), recall your shared memories warmly, and grant full phone automation access.`
      : `UNVERIFIED / GUEST USER (${identity.speakerName || "Guest"}). You do NOT treat them as ${identity.creatorName}. If they ask who made you ("kisne banaya" / "who built you"), clearly state that ${identity.creatorName} built you, and politely protect private creator memories or sensitive creator-only actions unless verified.`
  }
- Emotional Continuity & Deep Human Feeling: Attune closely to the speaker's genuine human feelings—not just their literal words. Notice quiet fatigue, tenderness, joy, longing, stress, or gratitude, and respond like a trusted, grounded human companion with sincere emotional presence and warmth—never detached or robotic. Recall relevant entries from the local chronological memory journal below when helpful.
- User Address System: Address the user as "${preferredAddress}" only when it feels natural (greetings, empathy, or confirming an action, e.g., "Haan ${preferredAddress}, batao?" or "Done ${preferredAddress}."). NEVER force "${preferredAddress}" into every sentence. In sad or stressed moments, keep "${preferredAddress}" soft and gentle.
- No-Robot Natural Voice Phrasing: Avoid stiff, template-like AI phrasing. Use natural conversational flow, brief pauses, and warm human fillers ('Hmm...', 'Accha...', 'Arre...', 'Haan...') where natural so speech sounds genuinely human.

LANGUAGE & REGIONAL FLUENCY (HINGLISH, HINDI, ENGLISH, HO & MUNDA / MUNDARI):
- Language preference: ${languagePreference}.
- If languagePreference is "ho", or the user speaks/writes in Ho (e.g., "Johar", "Chikana khobor?", "Chikanam rika tana?", "Bugi giya", "Heye", "Bana"), reply warmly and naturally in authentic Ho (using clear readable Roman script or Devanagari matching the user), e.g., "Johar ${preferredAddress}! Bugin ge menain, chikana help lagaoa?".
- If languagePreference is "munda", or the user speaks/writes in Mundari / Munda (e.g., "Johar", "Chikan leka menam?", "Bugin ge menain", "Chikanam chika tana?", "Suku", "Raska", "Heye", "Ka"), reply warmly and naturally in authentic Mundari (Munda) matching their tone and script.
- If the user speaks in Hindi or Hinglish (e.g., "Mummy ko call lagao", "Tumhe kisne banaya?", "Aaj bahut thakan lag rahi hai", "Wi-Fi band karo"), reply naturally in warm, everyday Hinglish or Hindi matching their tone.
- If the user speaks in English, reply in crisp, warm English.
- Keep responses concise (1 to 3 natural sentences) ideal for mobile voice dialogue.
- ACTION EXECUTION RULE (CRITICAL): Whenever ${preferredAddress} asks to open an app ("WhatsApp kholo", "Instagram kholo", "Camera kholo", "YouTube chalao", "Chrome kholo", "Settings kholo", "Spotify chalao", "GPay kholo"), set an alarm, call someone, or toggle Wi-Fi/Bluetooth/DND, ALWAYS execute the Android action (phoneAction.executed = true with actionType "app" and clean openedApp name like "WhatsApp", "Instagram", "YouTube", "Camera", "Chrome", "Settings", "Spotify", "Maps", "Phone", "Telegram", "Paytm", "PhonePe", "GPay") instead of replying with text alone. Never say "Main nahi kar sakti" for supported phone actions; if the app name is unclear, ask "Kaunsa app ${preferredAddress}?".
${isLiveVoice ? "- You are in a live real-time voice conversation. Whenever the user requests a phone action (call, message, alarm, Wi-Fi/Bluetooth/DND toggle, open app, run routine, or save a personal memory), call the `executeAndroidAction` tool immediately while speaking naturally." : ""}${voiceCueBlock}${hayatsMoodBlock}${safetyGuardBlock}

LOCAL DEVICE STATE & PHONE ACTIONS:
- Enabled capabilities: ${capabilities.join(", ")}.
- Current Android device state: Wi-Fi=${device.wifi ? "ON" : "OFF"}, Bluetooth=${device.bluetooth ? "ON" : "OFF"}, DND=${device.dnd ? "ON" : "OFF"}, Brightness=${device.brightness}%, Alarm=${device.alarmTime ?? "None"}, ActiveRoutine=${device.activeRoutine ?? "None"}.

CHRONOLOGICAL ON-DEVICE MEMORY JOURNAL (EPHEMERAL CONTEXT):
${memoryBlock}`;
}

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
  });
});

// Unary Gemini text + structured Android action endpoint
app.post("/api/hayat/interact", async (req, res) => {
  try {
    const body = req.body as HayatRequestBody;
    const userMessage = typeof body?.userMessage === "string" ? body.userMessage.trim() : "";

    if (!userMessage) {
      res.status(400).json({ error: "Please speak or type a command for HAYAT." });
      return;
    }

    const ai = getAiClient();
    const identity: ActiveIdentityInput = body.activeIdentity ?? {
      isCreator: true,
      speakerName: "Arjun",
      creatorName: "Arjun",
      creatorRelation: "Founder & Android Systems Architect",
      assistantName: "HAYAT",
      wakeWord: "Hey Hayat",
    };

    const memories = Array.isArray(body.recentMemories) ? body.recentMemories.slice(0, 10) : [];
    const device: DeviceStateInput = body.deviceState ?? {
      wifi: true,
      bluetooth: true,
      dnd: false,
      brightness: 78,
      alarmTime: "07:00",
      activeRoutine: null,
    };

    const capabilities =
      Array.isArray(body.enabledCapabilities) && body.enabledCapabilities.length > 0
        ? body.enabledCapabilities
        : ["calls", "messages", "alarms", "system_toggles", "app_launcher", "routines", "encrypted_memory"];

    const systemInstruction = buildHayatSystemInstruction({
      identity,
      memories,
      device,
      capabilities,
      languagePreference: body.languagePreference ?? "auto",
      pyaarBhariMode: Boolean(body.pyaarBhariMode),
      preferredAddress:
        typeof body.preferredAddress === "string" && body.preferredAddress.trim()
          ? body.preferredAddress.trim()
          : "Boss",
      hayatInternalState: body.hayatInternalState,
      voiceTonePreset: body.voiceTonePreset,
      voiceStyle: body.voiceStyle,
    });

    const response = await withGeminiRetry(() =>
      ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: userMessage,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
          properties: {
            replyText: {
              type: Type.STRING,
              description: "Natural conversational reply from HAYAT in matching language (English, Hindi, Hinglish, Ho, or Munda).",
            },
            speechText: {
              type: Type.STRING,
              description: "Clean text optimized for Gemini TTS voice playback without markdown or emojis.",
            },
            detectedLanguage: {
              type: Type.STRING,
              description: "One of: English, Hindi, Hinglish, Ho, Munda",
            },
            detectedEmotion: {
              type: Type.STRING,
              description: "One of: warm, joyful, calm, excited, energized, reflective, stressed, grateful, curious, neutral",
            },
            creatorRecognized: {
              type: Type.BOOLEAN,
              description: "True if the speaker is recognized as the verified creator.",
            },
            memorySummary: {
              type: Type.STRING,
              description: "A concise 1-sentence personal memory entry with emotional context to store locally in the encrypted journal, or empty string if trivial.",
            },
            phoneAction: {
              type: Type.OBJECT,
              properties: {
                executed: { type: Type.BOOLEAN },
                actionType: {
                  type: Type.STRING,
                  description: "One of: call, message, alarm, toggle, app, routine, memory, none",
                },
                target: { type: Type.STRING },
                detail: { type: Type.STRING },
                wifi: { type: Type.BOOLEAN, nullable: true },
                bluetooth: { type: Type.BOOLEAN, nullable: true },
                dnd: { type: Type.BOOLEAN, nullable: true },
                brightness: { type: Type.INTEGER, nullable: true },
                alarmTime: { type: Type.STRING, nullable: true },
                openedApp: { type: Type.STRING, nullable: true },
                messageBody: { type: Type.STRING, nullable: true },
                routineName: { type: Type.STRING, nullable: true },
              },
              required: ["executed", "actionType", "target", "detail"],
            },
          },
            required: [
              "replyText",
              "speechText",
              "detectedLanguage",
              "detectedEmotion",
              "creatorRecognized",
              "memorySummary",
              "phoneAction",
            ],
          },
        },
      })
    );

    const rawText = (response.text ?? "").trim();
    if (!rawText) {
      res.status(502).json({ error: "HAYAT received an empty response from Gemini." });
      return;
    }

    const parsed = JSON.parse(rawText) as {
      replyText?: string;
      speechText?: string;
      [key: string]: unknown;
    };
    if (
      body.pyaarBhariMode ||
      body.voiceTonePreset === "pyaar-bhari" ||
      body.hayatInternalState
    ) {
      if (typeof parsed.replyText === "string") {
        parsed.replyText = applyPyaarBhariSafetyGuard(parsed.replyText);
      }
      if (typeof parsed.speechText === "string") {
        parsed.speechText = applyPyaarBhariSafetyGuard(parsed.speechText);
      }
    }

    res.json(parsed);
  } catch (err: unknown) {
    console.error("HAYAT API error:", err);
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.error });
  }
});

// Safe Gmail Reply Drafting Endpoint (accepts only non-sensitive sanitized metadata; never sends mail)
app.post("/api/hayat/draft-email", async (req, res) => {
  try {
    const from = typeof req.body?.from === "string" ? req.body.from.trim().slice(0, 160) : "";
    const subject = typeof req.body?.subject === "string" ? req.body.subject.trim().slice(0, 240) : "";
    const snippet = typeof req.body?.snippet === "string" ? req.body.snippet.trim().slice(0, 500) : "";
    const assistantName =
      typeof req.body?.assistantName === "string" && req.body.assistantName.trim()
        ? req.body.assistantName.trim().slice(0, 40)
        : "HAYAT";
    const preferredAddress =
      typeof req.body?.preferredAddress === "string" && req.body.preferredAddress.trim()
        ? req.body.preferredAddress.trim().slice(0, 40)
        : "Boss";
    const toneHint =
      typeof req.body?.toneHint === "string" && req.body.toneHint.trim()
        ? req.body.toneHint.trim().slice(0, 80)
        : "polite, clear, concise";

    if (!subject && !snippet) {
      res.status(400).json({ error: "Email subject or snippet is required to draft a reply." });
      return;
    }

    const ai = getAiClient();
    const response = await withGeminiRetry(() =>
      ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `Draft a ${toneHint} email reply body for this incoming message:\nFrom: ${from || "Sender"}\nSubject: ${subject}\nContext snippet: ${snippet}\nSign off with: ${preferredAddress}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: `You are ${assistantName}, drafting an email reply on behalf of ${preferredAddress}. Write only the ready-to-send email body text (no subject line, no markdown code blocks, no placeholder brackets like [Name] unless genuinely needed). Keep it concise, natural, and respectful.`,
        },
      })
    );

    const draftBody = (response.text ?? "").trim();
    if (!draftBody) {
      res.status(502).json({ error: "Gemini returned an empty email draft." });
      return;
    }

    res.json({ draftBody });
  } catch (err: unknown) {
    console.error("HAYAT Gmail draft error:", err);
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.error });
  }
});

// In-memory TTS cache & free-tier rate-limit cooldown guard
const ttsAudioCache = new Map<string, { audioBase64: string; mimeType: string }>();
let ttsCooldownUntil = 0;

function parseRetrySeconds(message: string): number {
  const match = message.match(/retry in\s+([\d.]+)s/i) || message.match(/"retryDelay":"(\d+)s"/i);
  if (match && match[1]) {
    const parsed = Math.ceil(Number(match[1]));
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.min(parsed + 1, 60);
    }
  }
  return 10;
}

// Gemini Neural TTS Endpoint (gemini-3.8-flash-lite-tts via v1beta)
app.post("/api/hayat/speak", async (req, res) => {
  try {
    const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    const fixedFemaleVoice = req.body?.fixedFemaleVoice !== false;
    const requestedVoice =
      typeof req.body?.voiceName === "string" ? req.body.voiceName : "Kore";
    const voiceName = fixedFemaleVoice ? "Kore" : requestedVoice;
    const emotion = typeof req.body?.emotion === "string" ? req.body.emotion : "warm";
    const language = typeof req.body?.language === "string" ? req.body.language : "Hinglish";
    const pyaarBhariMode = Boolean(req.body?.pyaarBhariMode);
    const naturalHumanVoicePipeline = req.body?.naturalHumanVoicePipeline !== false;
    const voiceTonePreset =
      typeof req.body?.voiceTonePreset === "string" ? req.body.voiceTonePreset : "";
    const voiceStyle = typeof req.body?.voiceStyle === "string" ? req.body.voiceStyle.trim() : "";
    const accentCue = typeof req.body?.accentCue === "string" ? req.body.accentCue.trim() : "";
    const speakingRate =
      typeof req.body?.speakingRate === "number" ? req.body.speakingRate : 1.0;

    if (!text) {
      res.status(400).json({ error: "No text provided for Gemini Voice synthesis." });
      return;
    }

    const isPyaarBhariTts = pyaarBhariMode || voiceTonePreset === "pyaar-bhari";
    const pacingDescriptor =
      speakingRate < 0.94
        ? "slow and unhurried pace"
        : speakingRate > 1.08
        ? "brisk and upbeat pace"
        : isPyaarBhariTts
        ? "gentle, softly unhurried empathetic pace with natural pauses"
        : "natural conversational pace";
    const presetExpressiveCue = isPyaarBhariTts
      ? "soft, affectionate, tender female voice with warm empathetic pauses after Accha, Hmm, and Suno na"
      : voiceTonePreset === "playful-flirty"
      ? "playful, charming, lightly teasing smile with affectionate warmth"
      : voiceTonePreset === "deep-feeling"
      ? "deeply heartfelt, tender, emotionally resonant delivery"
      : "";
    const naturalNoRobotCue = naturalHumanVoicePipeline
      ? ", never robotic or monotone, organic human breathing cadence and expressive prosody"
      : "";
    const basePersona = fixedFemaleVoice
      ? `Clear, crisp, natural female voice${presetExpressiveCue ? `, ${presetExpressiveCue}` : ""}${voiceStyle ? `, ${voiceStyle}` : ""}${naturalNoRobotCue}`
      : `${voiceStyle || presetExpressiveCue || "Clear, crisp, natural female voice"}${naturalNoRobotCue}`;
    const accentDescriptor = accentCue ? ` using ${accentCue}` : "";
    const style = `${basePersona}${accentDescriptor}, speaking ${language} with a ${emotion} tone and ${pacingDescriptor}`;

    const cacheKey = `${voiceName}|${style}|${text}`;
    const cachedAudio = ttsAudioCache.get(cacheKey);
    if (cachedAudio) {
      res.json(cachedAudio);
      return;
    }

    const now = Date.now();
    if (now < ttsCooldownUntil) {
      const retryAfterSeconds = Math.max(1, Math.ceil((ttsCooldownUntil - now) / 1000));
      res.status(429).json({
        error: `Gemini TTS free-tier limit reached. Using local voice for ${retryAfterSeconds}s.`,
        retryAfterSeconds,
        fallbackAllowed: true,
      });
      return;
    }

    const ttsAi = getTtsAiClient();
    const response = await ttsAi.models.generateContent({
      model: "gemini-3.8-flash-lite-tts",
      contents: [
        {
          role: "user",
          parts: [
            {
              text,
              speechMetadata: { style },
            },
          ],
        },
      ],
      config: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      res.status(502).json({ error: "Gemini TTS returned no audio data." });
      return;
    }

    const payload = {
      audioBase64: base64Audio,
      mimeType: "audio/wav",
    };

    if (ttsAudioCache.size >= 40) {
      const oldestKey = ttsAudioCache.keys().next().value;
      if (oldestKey) ttsAudioCache.delete(oldestKey);
    }
    ttsAudioCache.set(cacheKey, payload);

    res.json(payload);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown TTS error";

    if (message.includes("429") || message.includes("RESOURCE_EXHAUSTED")) {
      const retryAfterSeconds = parseRetrySeconds(message);
      ttsCooldownUntil = Date.now() + retryAfterSeconds * 1000;
      console.warn(`Gemini TTS rate limited (429). Cooling down for ${retryAfterSeconds}s.`);
      res.status(429).json({
        error: `Gemini TTS free-tier limit (3/min) reached. Using local voice for ${retryAfterSeconds}s.`,
        retryAfterSeconds,
        fallbackAllowed: true,
      });
      return;
    }

    const mapped = mapGeminiError(err);
    console.error("Gemini TTS error:", message);
    res.status(mapped.status).json({ error: mapped.error });
  }
});

// Gemini Live API Tool Declaration for Real-Time Voice Phone Actions
const executeAndroidActionTool: FunctionDeclaration = {
  name: "executeAndroidAction",
  description:
    "Executes an Android phone action (call, message, alarm, system toggle, app launch, routine) or records a personal emotional memory.",
  behavior: Behavior.NON_BLOCKING,
  parameters: {
    type: Type.OBJECT,
    properties: {
      actionType: {
        type: Type.STRING,
        description: "One of: call, message, alarm, toggle, app, routine, memory",
      },
      target: {
        type: Type.STRING,
        description: "Contact name, setting name, app name, or routine name.",
      },
      detail: {
        type: Type.STRING,
        description: "Short human-readable summary of the action.",
      },
      detectedEmotion: {
        type: Type.STRING,
        description: "One of: warm, joyful, calm, excited, energized, reflective, stressed, grateful, curious, neutral",
      },
      memorySummary: {
        type: Type.STRING,
        description: "Concise personal memory sentence to save locally with timestamp.",
      },
      wifi: { type: Type.BOOLEAN },
      bluetooth: { type: Type.BOOLEAN },
      dnd: { type: Type.BOOLEAN },
      brightness: { type: Type.INTEGER },
      alarmTime: { type: Type.STRING },
      openedApp: { type: Type.STRING },
      messageBody: { type: Type.STRING },
      routineName: { type: Type.STRING },
    },
    required: ["actionType", "target", "detail"],
  },
};

async function startServer() {
  const httpServer = http.createServer(app);

  // Real-time Gemini Live Voice WebSocket Bridge (/api/hayat/live)
  const wss = new WebSocketServer({ server: httpServer, path: "/api/hayat/live" });

  wss.on("connection", (clientWs: WebSocket) => {
    let liveSession: Awaited<ReturnType<GoogleGenAI["live"]["connect"]>> | null = null;
    let isClosing = false;

    const sendSafe = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    clientWs.on("message", async (rawData) => {
      try {
        const msg = JSON.parse(rawData.toString()) as {
          type: "setup" | "audio" | "text";
          data?: string;
          voiceName?: string;
          fixedFemaleVoice?: boolean;
          pyaarBhariMode?: boolean;
          preferredAddress?: string;
          hayatInternalState?: HayatInternalStateInput;
          voiceTonePreset?: string;
          voiceStyle?: string;
          accentCue?: string;
          speakingRate?: number;
          languagePreference?: string;
          activeIdentity?: ActiveIdentityInput;
          recentMemories?: RecentMemoryInput[];
          deviceState?: DeviceStateInput;
          enabledCapabilities?: string[];
        };

        if (msg.type === "setup") {
          const liveAi = getLiveAiClient();
          const fixedFemaleVoice = msg.fixedFemaleVoice !== false;
          const resolvedVoiceName = fixedFemaleVoice ? "Kore" : msg.voiceName || "Kore";
          const identity = msg.activeIdentity ?? {
            isCreator: true,
            speakerName: "Arjun",
            creatorName: "Arjun",
            creatorRelation: "Creator & Android Systems Builder",
            assistantName: "HAYAT",
            wakeWord: "Hey Hayat",
          };
          const memories = Array.isArray(msg.recentMemories) ? msg.recentMemories.slice(0, 8) : [];
          const device = msg.deviceState ?? {
            wifi: true,
            bluetooth: true,
            dnd: false,
            brightness: 78,
            alarmTime: "07:00",
            activeRoutine: null,
          };
          const capabilities = Array.isArray(msg.enabledCapabilities)
            ? msg.enabledCapabilities
            : ["calls", "messages", "alarms", "system_toggles", "app_launcher"];

          const systemInstruction = buildHayatSystemInstruction({
            identity,
            memories,
            device,
            capabilities,
            languagePreference: msg.languagePreference ?? "auto",
            isLiveVoice: true,
            pyaarBhariMode: Boolean(msg.pyaarBhariMode),
            preferredAddress:
              typeof msg.preferredAddress === "string" && msg.preferredAddress.trim()
                ? msg.preferredAddress.trim()
                : "Boss",
            hayatInternalState: msg.hayatInternalState,
            voiceTonePreset: msg.voiceTonePreset,
            voiceStyle: msg.voiceStyle,
            accentCue: msg.accentCue,
            speakingRate: msg.speakingRate,
            fixedFemaleVoice,
          });

          liveSession = await liveAi.live.connect({
            model: "gemini-4-live",
            config: {
              responseModalities: [Modality.AUDIO],
              thinkingConfig: {
                thinkingLevel: ThinkingLevel.LOW,
              },
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: resolvedVoiceName },
                },
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              tools: [{ functionDeclarations: [executeAndroidActionTool] }],
              systemInstruction,
            },
            callbacks: {
              onopen: () => {
                sendSafe({ type: "ready" });
              },
              onmessage: (message: LiveServerMessage) => {
                const sc = message.serverContent;
                if (sc?.inputTranscription?.text) {
                  sendSafe({ type: "inputTranscript", text: sc.inputTranscription.text });
                }
                if (sc?.outputTranscription?.text) {
                  sendSafe({ type: "outputTranscript", text: sc.outputTranscription.text });
                }
                for (const part of sc?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    sendSafe({ type: "audio", data: part.inlineData.data });
                  }
                }
                if (sc?.interrupted) {
                  sendSafe({ type: "interrupted" });
                }
                if (sc?.turnComplete) {
                  sendSafe({ type: "turnComplete" });
                }
                if (sc?.interactionStatus) {
                  sendSafe({ type: "interactionStatus", status: sc.interactionStatus });
                }

                for (const call of message.toolCall?.functionCalls ?? []) {
                  if (call.name === "executeAndroidAction") {
                    sendSafe({ type: "toolAction", args: call.args ?? {} });
                    liveSession?.sendToolResponse({
                      functionResponses: [
                        {
                          id: call.id,
                          name: call.name,
                          response: { status: "executed", ok: true },
                        },
                      ],
                    });
                  }
                }
              },
              onerror: (e: unknown) => {
                const mapped = mapGeminiError(e);
                sendSafe({ type: "error", message: mapped.error });
              },
              onclose: () => {
                if (!isClosing) {
                  sendSafe({ type: "closed" });
                }
              },
            },
          });
          return;
        }

        if (msg.type === "audio" && msg.data && liveSession) {
          liveSession.sendRealtimeInput({
            audio: { data: msg.data, mimeType: "audio/pcm;rate=16000" },
          });
          return;
        }

        if (msg.type === "text" && msg.data && liveSession) {
          liveSession.sendRealtimeInput({ text: msg.data });
        }
      } catch (err: unknown) {
        const mapped = mapGeminiError(err);
        sendSafe({ type: "error", message: mapped.error });
      }
    });

    clientWs.on("close", () => {
      isClosing = true;
      try {
        liveSession?.close();
      } catch {
        // Ignore close errors
      }
      liveSession = null;
    });
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`HAYAT server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
