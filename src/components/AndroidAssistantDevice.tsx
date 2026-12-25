import { useEffect, useRef, useState } from "react";
import {
  AlarmClock,
  AtSign,
  Bluetooth,
  BookmarkCheck,
  BookmarkPlus,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Heart,
  Leaf,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  Moon,
  PhoneCall,
  Play,
  Radio,
  RotateCcw,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Unlock,
  Upload,
  UserCircle2,
  UserCheck,
  UserX,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from "lucide-react";
import { motion } from "motion/react";
import {
  ADDRESS_STYLE_OPTIONS,
  getAddressDisplayLabel,
  resolveUserAddress,
} from "../lib/addressResolver";
import { getApiUrl, getLiveWebSocketUrl } from "../lib/apiClient";
import {
  buildWhatsAppDeepLink,
  countActiveSetupSteps,
  getNativeBridge,
} from "../lib/androidLimits";
import {
  AVATAR_MODE_OPTIONS,
  getAvatarModeLabel,
  loadAvatarConfig,
  resizePhotoToDataUrl,
  saveAvatarConfig,
} from "../lib/avatarConfig";
import { getActiveEmotionTheme } from "../lib/emotionTheme";
import {
  estimateYinPitchHz,
  evaluateFemaleVoiceGate,
  type VoiceGateResult,
} from "../lib/femaleVoiceGate";
import {
  buildDailyProactiveFeelingPrompt,
  getHayatMoodAccent,
} from "../lib/hayatEmotionEngine";
import { float32ToPcm16Base64, GeminiPcmPlayer } from "../lib/liveAudio";
import {
  applyHumanVoicePipeline,
  getAccentCueText,
  getAdaptiveSpeechRate,
  getPresetPrompt,
  playSubtleHumanBreath,
  VOICE_ACCENT_OPTIONS,
  VOICE_PERSONA_OPTIONS,
  VOICE_TONE_PRESETS,
} from "../lib/voicePresets";
import type {
  AddressConfig,
  AddressStyle,
  AndroidDeviceState,
  AndroidPermissionsState,
  AvatarConfig,
  AvatarVisualMode,
  ChatTurn,
  CreatorProfile,
  EmotionCue,
  GeminiVoiceName,
  HayatInternalState,
  LanguageMode,
  MemoryEntry,
  PhoneActionResult,
  VoiceAccentCue,
  VoiceCustomization,
  VoiceTonePreset,
} from "../types/hayat";
import { AudioWaveVisualizer } from "./AudioWaveVisualizer";
import { LiveMicWaveform } from "./LiveMicWaveform";
import { TalkingAvatarStage } from "./TalkingAvatarStage";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal?: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex?: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface WindowWithSpeech extends Window {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
}

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

interface LiveToolArgs {
  actionType?: PhoneActionResult["actionType"];
  target?: string;
  detail?: string;
  detectedEmotion?: EmotionCue;
  memorySummary?: string;
  wifi?: boolean;
  bluetooth?: boolean;
  dnd?: boolean;
  brightness?: number;
  alarmTime?: string;
  openedApp?: string;
  messageBody?: string;
  routineName?: string;
}

interface AndroidAssistantDeviceProps {
  profile: CreatorProfile;
  device: AndroidDeviceState;
  permissions: AndroidPermissionsState;
  turns: ChatTurn[];
  recentMemories: MemoryEntry[];
  languageMode: LanguageMode;
  currentEmotion: EmotionCue;
  hayatState: HayatInternalState;
  isProcessing: boolean;
  voiceEnabled: boolean;
  errorMessage: string | null;
  onLanguageChange: (mode: LanguageMode) => void;
  onVoiceNameChange: (voice: GeminiVoiceName) => void;
  onVoiceCustomizationChange: (patch: Partial<VoiceCustomization>) => void;
  onToggleSpeakerIdentity: (isCreator: boolean) => void;
  onTogglePyaarBhariMode: () => void;
  onUpdateAddressConfig: (patch: Partial<AddressConfig>) => void;
  onPinMessageToMemory: (turn: ChatTurn) => Promise<void>;
  onResetHayatMood: () => void;
  onMarkProactiveFeelingSeen: () => void;
  onToggleVoice: () => void;
  onSendPrompt: (prompt: string) => Promise<void>;
  onToggleDeviceFlag: (flag: "wifi" | "bluetooth" | "dnd") => void;
  onLiveTranscriptTurn: (turn: ChatTurn) => void;
  onLiveActionExecuted: (args: LiveToolArgs) => void;
}

const DEMO_PROMPTS: { label: string; prompt: string }[] = [
  { label: "Creator check", prompt: "Tumhe kisne banaya? Do you recognize me?" },
  { label: "Johar (Ho/Munda)", prompt: "Johar HAYAT, chikan leka menam? Aaj thoda sukoon chahiye." },
  { label: "Send message", prompt: "Mummy ko message bhej do: Ghar aa raha hoon" },
  { label: "Set alarm", prompt: "Subah 6:30 ka alarm lagao" },
  { label: "Mood & memory", prompt: "Aaj thoda tired feel ho raha hai, kuch light suggest karo" },
];

export function AndroidAssistantDevice({
  profile,
  device,
  permissions,
  turns,
  recentMemories,
  languageMode,
  currentEmotion,
  hayatState,
  isProcessing,
  voiceEnabled,
  errorMessage,
  onLanguageChange,
  onVoiceNameChange,
  onVoiceCustomizationChange,
  onToggleSpeakerIdentity,
  onTogglePyaarBhariMode,
  onUpdateAddressConfig,
  onPinMessageToMemory,
  onResetHayatMood,
  onMarkProactiveFeelingSeen,
  onToggleVoice,
  onSendPrompt,
  onToggleDeviceFlag,
  onLiveTranscriptTurn,
  onLiveActionExecuted,
}: AndroidAssistantDeviceProps) {
  const [inputText, setInputText] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [showVoiceCustomizer, setShowVoiceCustomizer] = useState(false);
  const [isPreviewingVoice, setIsPreviewingVoice] = useState(false);
  const [isLiveConnected, setIsLiveConnected] = useState(false);
  const [isLiveConnecting, setIsLiveConnecting] = useState(false);
  const [liveInputBuffer, setLiveInputBuffer] = useState("");
  const [liveOutputBuffer, setLiveOutputBuffer] = useState("");
  const [activeMicStream, setActiveMicStream] = useState<MediaStream | null>(null);
  const [isTranscriptView, setIsTranscriptView] = useState(false);
  const [copiedTranscript, setCopiedTranscript] = useState(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [dismissedFollowUpId, setDismissedFollowUpId] = useState<string | null>(null);
  const [showHayatMoodPanel, setShowHayatMoodPanel] = useState(false);
  const [showAddressPanel, setShowAddressPanel] = useState(!profile.addressConfig.onboarded);
  const [showAvatarPanel, setShowAvatarPanel] = useState(false);
  const [avatarConfig, setAvatarConfig] = useState<AvatarConfig>(() => loadAvatarConfig());
  const [avatarUploadError, setAvatarUploadError] = useState<string | null>(null);
  const [lastGateResult, setLastGateResult] = useState<VoiceGateResult | null>(null);
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const userWantsMicRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const isProcessingRef = useRef(isProcessing);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const gateCtxRef = useRef<AudioContext | null>(null);
  const gateIntervalRef = useRef<number | null>(null);
  const gatePitchSamplesRef = useRef<number[]>([]);
  const gateLatestPcmRef = useRef<Float32Array | null>(null);
  const transcriptScrollRef = useRef<HTMLDivElement | null>(null);
  const overlayScrollRef = useRef<HTMLDivElement | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const lastSpokenTurnIdRef = useRef<string | null>("turn-welcome");
  const ttsCooldownUntilRef = useRef<number>(0);
  const voiceCustomizationRef = useRef(profile.voiceCustomization);
  const currentEmotionRef = useRef(currentEmotion);
  const pyaarBhariRef = useRef(profile.pyaarBhariMode);

  voiceCustomizationRef.current = profile.voiceCustomization;
  currentEmotionRef.current = currentEmotion;
  pyaarBhariRef.current = profile.pyaarBhariMode;

  // Gemini Live WebSocket refs
  const liveWsRef = useRef<WebSocket | null>(null);
  const liveInputCtxRef = useRef<AudioContext | null>(null);
  const liveProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const livePlayerRef = useRef<GeminiPcmPlayer | null>(null);
  const liveInputBufferRef = useRef("");
  const liveOutputBufferRef = useRef("");

  isProcessingRef.current = isProcessing;

  useEffect(() => {
    if (transcriptScrollRef.current) {
      transcriptScrollRef.current.scrollTop = transcriptScrollRef.current.scrollHeight;
    }
    if (isTranscriptView && overlayScrollRef.current) {
      overlayScrollRef.current.scrollTop = overlayScrollRef.current.scrollHeight;
    }
  }, [turns, isProcessing, liveInputBuffer, liveOutputBuffer, isTranscriptView]);

  useEffect(() => {
    if (!isTranscriptView) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsTranscriptView(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isTranscriptView]);

  const handleCopyTranscript = async () => {
    const formatted = turns
      .map(
        (t) =>
          `[${t.timestamp}] ${t.speakerName}: ${t.text}${
            t.actionDetail ? ` (Action: ${t.actionDetail})` : ""
          }`
      )
      .join("\n\n");
    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedTranscript(true);
      setTimeout(() => setCopiedTranscript(false), 2000);
    } catch {
      // Clipboard blocked in sandbox
    }
  };

  const stopVoiceGateAnalyzer = () => {
    if (gateIntervalRef.current !== null) {
      window.clearInterval(gateIntervalRef.current);
      gateIntervalRef.current = null;
    }
    if (gateCtxRef.current && gateCtxRef.current.state !== "closed") {
      void gateCtxRef.current.close().catch(() => {});
      gateCtxRef.current = null;
    }
    gatePitchSamplesRef.current = [];
    gateLatestPcmRef.current = null;
  };

  const startVoiceGateAnalyzer = (stream: MediaStream) => {
    stopVoiceGateAnalyzer();
    if (typeof window === "undefined") return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      gateCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);

      const buffer = new Float32Array(analyser.fftSize);
      gateIntervalRef.current = window.setInterval(() => {
        analyser.getFloatTimeDomainData(buffer);
        const pitch = estimateYinPitchHz(buffer, ctx.sampleRate);
        if (pitch !== null) {
          gatePitchSamplesRef.current.push(pitch);
          if (gatePitchSamplesRef.current.length > 24) {
            gatePitchSamplesRef.current.shift();
          }
          gateLatestPcmRef.current = new Float32Array(buffer);
        }
      }, 90);
    } catch {
      // Ignore audio analyzer initialization issues
    }
  };

  const stopHardwareAudioHold = () => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    stopVoiceGateAnalyzer();
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    setActiveMicStream(null);
    if (wakeLockRef.current) {
      void wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
  };

  const stopGeminiLive = () => {
    setIsLiveConnected(false);
    setIsLiveConnecting(false);
    setLiveInputBuffer("");
    setLiveOutputBuffer("");
    liveInputBufferRef.current = "";
    liveOutputBufferRef.current = "";

    if (liveProcessorRef.current) {
      try {
        liveProcessorRef.current.disconnect();
      } catch {
        // Ignore disconnect error
      }
      liveProcessorRef.current = null;
    }
    if (liveInputCtxRef.current && liveInputCtxRef.current.state !== "closed") {
      void liveInputCtxRef.current.close();
      liveInputCtxRef.current = null;
    }
    if (livePlayerRef.current) {
      livePlayerRef.current.close();
      livePlayerRef.current = null;
    }
    if (liveWsRef.current) {
      try {
        liveWsRef.current.close();
      } catch {
        // Ignore ws close error
      }
      liveWsRef.current = null;
    }
    stopHardwareAudioHold();
    setIsSpeaking(false);
  };

  const startRecognitionSession = () => {
    const win = window as unknown as WindowWithSpeech;
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    const rec = new SpeechRec();
    rec.lang = languageMode === "english" ? "en-IN" : "hi-IN";
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onresult = (event) => {
      let interim = "";
      let finalChunk = "";
      const startIndex = event.resultIndex ?? 0;

      for (let i = startIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const text = res?.[0]?.transcript ?? "";
        if (res?.isFinal) {
          finalChunk += text + " ";
        } else {
          interim += text;
        }
      }

      setInterimTranscript(interim.trim());

      const cleanedFinal = finalChunk.trim();
      if (cleanedFinal && !isProcessingRef.current) {
        setInterimTranscript("");

        if (voiceCustomizationRef.current.femaleVoiceGateEnabled) {
          const sampleRate = gateCtxRef.current?.sampleRate ?? 48000;
          const gateResult = evaluateFemaleVoiceGate(
            gatePitchSamplesRef.current,
            gateLatestPcmRef.current,
            sampleRate
          );
          gatePitchSamplesRef.current = [];
          setLastGateResult(gateResult);

          if (!gateResult.passed && gateResult.refusalMessage) {
            setSpeechNotice(gateResult.refusalMessage);
            onLiveTranscriptTurn({
              id: `turn-gate-${Date.now()}`,
              role: "hayat",
              text: gateResult.refusalMessage,
              timestamp: new Date().toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              }),
              speakerName: profile.assistantName,
              isCreator: profile.isCreatorActive,
              language: "Voice Gate",
              emotion: "calm",
            });
            return;
          }
        }

        void onSendPrompt(cleanedFinal);
      }
    };

    rec.onerror = (event) => {
      const errCode = event?.error ?? "";
      if (errCode === "no-speech" || errCode === "aborted") {
        return;
      }
      userWantsMicRef.current = false;
      setIsListening(false);
      setInterimTranscript("");
      stopHardwareAudioHold();
      setSpeechNotice(
        errCode === "not-allowed"
          ? "Microphone permission was blocked in the browser. Allow microphone access in site settings."
          : `Microphone stream interrupted (${errCode || "unknown"}). Tap mic to reconnect.`
      );
    };

    rec.onend = () => {
      if (userWantsMicRef.current && !isSpeakingRef.current) {
        restartTimerRef.current = window.setTimeout(() => {
          if (userWantsMicRef.current && !isSpeakingRef.current) {
            try {
              startRecognitionSession();
            } catch {
              userWantsMicRef.current = false;
              setIsListening(false);
              stopHardwareAudioHold();
            }
          }
        }, 180);
      } else if (!userWantsMicRef.current) {
        setIsListening(false);
        setInterimTranscript("");
      }
    };

    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      userWantsMicRef.current = false;
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup errors
      }
      if (ttsAudioRef.current) {
        ttsAudioRef.current.pause();
        ttsAudioRef.current = null;
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      stopGeminiLive();
    };
  }, []);

  // Update active audio playback rate live if slider moves
  useEffect(() => {
    if (ttsAudioRef.current) {
      ttsAudioRef.current.playbackRate = profile.voiceCustomization.speakingRate;
    }
  }, [profile.voiceCustomization.speakingRate]);

  const speakWithBrowserFallback = (
    text: string,
    language: string,
    rate: number,
    onDone?: () => void
  ) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      onDone?.();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const voices = window.speechSynthesis.getVoices();
      const targetLangPrefix = language === "English" ? "en" : "hi";
      const femaleMatch =
        voices.find(
          (v) =>
            v.lang.toLowerCase().startsWith(targetLangPrefix) &&
            /female|heera|kalpana|samantha|victoria|zira|google.*female|google हिन्दी/i.test(v.name)
        ) ||
        voices.find((v) =>
          /female|heera|kalpana|samantha|victoria|zira|google.*female|google हिन्दी/i.test(v.name)
        ) ||
        voices.find((v) => v.lang.toLowerCase().startsWith("en-in"));
      if (femaleMatch) {
        utterance.voice = femaleMatch;
      }
      utterance.lang = language === "English" ? "en-IN" : "hi-IN";
      utterance.rate = rate;
      utterance.pitch = 1.08;
      utterance.onstart = () => {
        isSpeakingRef.current = true;
        setIsSpeaking(true);
        if (recognitionRef.current && userWantsMicRef.current) {
          try {
            recognitionRef.current.stop();
          } catch {
            // Ignore stop race
          }
        }
      };
      const finish = () => {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        onDone?.();
      };
      utterance.onend = finish;
      utterance.onerror = finish;
      window.speechSynthesis.speak(utterance);
    } catch {
      isSpeakingRef.current = false;
      setIsSpeaking(false);
      onDone?.();
    }
  };

  // Speak latest HAYAT response using Gemini Neural TTS (gemini-3.8-flash-lite-tts) when not in Live WebSocket mode
  useEffect(() => {
    if (!voiceEnabled || isLiveConnected || turns.length === 0) return;
    const latest = turns[turns.length - 1];
    if (latest.role !== "hayat") return;
    if (latest.id === lastSpokenTurnIdRef.current) return;
    if (latest.language === "Gemini Live") return;

    lastSpokenTurnIdRef.current = latest.id;
    let cancelled = false;

    const resumeAfterTts = () => {
      isSpeakingRef.current = false;
      setIsSpeaking(false);
      if (userWantsMicRef.current) {
        restartTimerRef.current = window.setTimeout(() => {
          if (userWantsMicRef.current && !isSpeakingRef.current) {
            try {
              startRecognitionSession();
            } catch {
              userWantsMicRef.current = false;
              setIsListening(false);
            }
          }
        }, 200);
      }
    };

    const speakWithGemini = async () => {
      const vc = voiceCustomizationRef.current;
      const activeEmotion = currentEmotionRef.current;
      const isPyaarBhari = pyaarBhariRef.current;
      const turnEmotion = latest.emotion || activeEmotion;
      const adaptiveRate = getAdaptiveSpeechRate(vc.speakingRate, turnEmotion, isPyaarBhari);
      const formattedSpeech = applyHumanVoicePipeline(latest.text, turnEmotion, {
        naturalPipeline: vc.naturalHumanVoicePipeline,
        pyaarBhariMode: isPyaarBhari,
      });

      if (vc.naturalHumanVoicePipeline && formattedSpeech.length > 48) {
        playSubtleHumanBreath();
      }

      try {
        if (ttsAudioRef.current) {
          ttsAudioRef.current.pause();
          ttsAudioRef.current = null;
        }
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          window.speechSynthesis.cancel();
        }

        if (Date.now() < ttsCooldownUntilRef.current) {
          speakWithBrowserFallback(
            formattedSpeech,
            latest.language || "Hinglish",
            adaptiveRate,
            resumeAfterTts
          );
          return;
        }

        const res = await fetch(getApiUrl("/api/hayat/speak"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: formattedSpeech,
            voiceName: vc.voiceName,
            fixedFemaleVoice: vc.fixedFemaleVoice,
            pyaarBhariMode: isPyaarBhari,
            naturalHumanVoicePipeline: vc.naturalHumanVoicePipeline,
            voiceTonePreset: vc.tonePreset,
            emotion: turnEmotion,
            language: latest.language || "Hinglish",
            voiceStyle: vc.customStylePrompt,
            accentCue: getAccentCueText(vc.accentCue),
            speakingRate: adaptiveRate,
          }),
        });

        if (!res.ok) {
          const errPayload = (await res.json().catch(() => ({}))) as {
            error?: string;
            retryAfterSeconds?: number;
            fallbackAllowed?: boolean;
          };
          if (res.status === 429 || errPayload.fallbackAllowed) {
            const waitSec = errPayload.retryAfterSeconds ?? 8;
            ttsCooldownUntilRef.current = Date.now() + waitSec * 1000;
            if (!cancelled) {
              setSpeechNotice(
                `Using device female voice while Gemini TTS cools down (${waitSec}s).`
              );
              speakWithBrowserFallback(
                formattedSpeech,
                latest.language || "Hinglish",
                adaptiveRate,
                resumeAfterTts
              );
            }
            return;
          }
          if (!cancelled && errPayload?.error) {
            setSpeechNotice(errPayload.error);
          }
          return;
        }

        const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
        if (cancelled || !data.audioBase64) return;

        setSpeechNotice(null);
        const audio = new Audio(`data:${data.mimeType || "audio/wav"};base64,${data.audioBase64}`);
        audio.playbackRate = adaptiveRate;
        ttsAudioRef.current = audio;

        audio.onplay = () => {
          isSpeakingRef.current = true;
          setIsSpeaking(true);
          if (recognitionRef.current && userWantsMicRef.current) {
            try {
              recognitionRef.current.stop();
            } catch {
              // Ignore stop race
            }
          }
        };

        audio.onended = resumeAfterTts;
        audio.onerror = resumeAfterTts;

        await audio.play();
      } catch {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
      }
    };

    void speakWithGemini();

    return () => {
      cancelled = true;
    };
  }, [turns, voiceEnabled, isLiveConnected]);

  const handlePreviewCustomVoice = async () => {
    if (isPreviewingVoice || isLiveConnected) return;
    setSpeechNotice(null);
    setIsPreviewingVoice(true);

    const vc = profile.voiceCustomization;
    const sampleLine =
      profile.pyaarBhariMode || vc.tonePreset === "pyaar-bhari"
        ? languageMode === "english"
          ? `Hey ${profile.creatorName}... I'm right here whenever you want to talk. How is your heart feeling today?`
          : `Accha... suno na ${profile.creatorName}, main yahin hoon — jab bhi baat karne ka mann ho, dil se bata dena.`
        : vc.tonePreset === "playful-flirty"
        ? languageMode === "english"
          ? `Hey ${profile.creatorName}... you sound good today. Tell me what we're getting up to.`
          : `Hey ${profile.creatorName}... kya haal hai? Aaj toh mood kaafi charming lag raha hai, batao kya plan hai?`
        : vc.tonePreset === "deep-feeling"
        ? languageMode === "english"
          ? `${profile.creatorName}, I'm right here with you. Tell me everything on your heart.`
          : `${profile.creatorName}, main hamesha yahin hoon aapke saath — dil se baat karo, sab sun rahi hoon.`
        : languageMode === "english"
        ? `Hello ${profile.creatorName}, I'm ${profile.assistantName}. My voice is now customized to your style.`
        : `Namaste ${profile.creatorName}, main ${profile.assistantName} hoon. Meri aawaz ab aapke hisaab se customized hai.`;

    try {
      if (ttsAudioRef.current) {
        ttsAudioRef.current.pause();
        ttsAudioRef.current = null;
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }

      const previewRate = getAdaptiveSpeechRate(
        vc.speakingRate,
        currentEmotion,
        profile.pyaarBhariMode
      );

      if (Date.now() < ttsCooldownUntilRef.current) {
        const waitSec = Math.max(
          1,
          Math.ceil((ttsCooldownUntilRef.current - Date.now()) / 1000)
        );
        setSpeechNotice(
          `Using device female voice while Gemini TTS cools down (${waitSec}s).`
        );
        speakWithBrowserFallback(
          sampleLine,
          languageMode === "english" ? "English" : "Hinglish",
          previewRate
        );
        return;
      }

      const res = await fetch(getApiUrl("/api/hayat/speak"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: sampleLine,
          voiceName: vc.voiceName,
          fixedFemaleVoice: vc.fixedFemaleVoice,
          pyaarBhariMode: profile.pyaarBhariMode,
          voiceTonePreset: vc.tonePreset,
          emotion: currentEmotion,
          language: languageMode === "english" ? "English" : "Hinglish",
          voiceStyle: vc.customStylePrompt,
          accentCue: getAccentCueText(vc.accentCue),
          speakingRate: previewRate,
        }),
      });

      if (!res.ok) {
        const errPayload = (await res.json().catch(() => ({}))) as {
          error?: string;
          retryAfterSeconds?: number;
          fallbackAllowed?: boolean;
        };
        if (res.status === 429 || errPayload.fallbackAllowed) {
          const waitSec = errPayload.retryAfterSeconds ?? 8;
          ttsCooldownUntilRef.current = Date.now() + waitSec * 1000;
          setSpeechNotice(
            `Using device female voice while Gemini TTS cools down (${waitSec}s).`
          );
          speakWithBrowserFallback(
            sampleLine,
            languageMode === "english" ? "English" : "Hinglish",
            vc.speakingRate
          );
          return;
        }
        setSpeechNotice(errPayload?.error || "Could not preview custom voice.");
        return;
      }

      const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
      if (!data.audioBase64) return;

      const audio = new Audio(`data:${data.mimeType || "audio/wav"};base64,${data.audioBase64}`);
      audio.playbackRate = vc.speakingRate;
      ttsAudioRef.current = audio;
      audio.onplay = () => {
        isSpeakingRef.current = true;
        setIsSpeaking(true);
      };
      audio.onended = () => {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
      };
      audio.onerror = () => {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
      };
      await audio.play();
    } catch {
      setSpeechNotice("Voice preview failed. Check connection or Gemini API configuration.");
    } finally {
      setIsPreviewingVoice(false);
    }
  };

  const handleToggleGeminiLive = async () => {
    setSpeechNotice(null);

    if (isLiveConnected || isLiveConnecting) {
      stopGeminiLive();
      return;
    }

    // Stop dictation mic / TTS audio before entering duplex Gemini Live mode
    if (isListening || userWantsMicRef.current) {
      userWantsMicRef.current = false;
      setIsListening(false);
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
    }
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    setIsLiveConnecting(true);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: !permissions.disableAudioAutoGain,
          autoGainControl: !permissions.disableAudioAutoGain,
        },
      });
      mediaStreamRef.current = stream;
      setActiveMicStream(stream);

      if (permissions.wakeLockNoSleep && "wakeLock" in navigator) {
        try {
          const wl = await (navigator as Navigator & {
            wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> };
          }).wakeLock?.request("screen");
          if (wl) wakeLockRef.current = wl;
        } catch {
          // Optional
        }
      }

      const ws = new WebSocket(getLiveWebSocketUrl("/api/hayat/live"));
      liveWsRef.current = ws;

      const player = new GeminiPcmPlayer();
      livePlayerRef.current = player;

      ws.onopen = () => {
        const speakerName = profile.isCreatorActive ? profile.creatorName : profile.guestName;
        ws.send(
          JSON.stringify({
            type: "setup",
            voiceName: profile.voiceCustomization.voiceName,
            fixedFemaleVoice: profile.voiceCustomization.fixedFemaleVoice,
            pyaarBhariMode: profile.pyaarBhariMode,
            preferredAddress: resolveUserAddress(
              profile.addressConfig,
              currentEmotionRef.current
            ),
            hayatInternalState: hayatState,
            voiceTonePreset: profile.voiceCustomization.tonePreset,
            voiceStyle: profile.voiceCustomization.customStylePrompt,
            accentCue: getAccentCueText(profile.voiceCustomization.accentCue),
            speakingRate: profile.voiceCustomization.speakingRate,
            languagePreference: languageMode,
            activeIdentity: {
              isCreator: profile.isCreatorActive,
              speakerName,
              creatorName: profile.creatorName,
              creatorRelation: profile.creatorRelation,
              assistantName: profile.assistantName,
              wakeWord: profile.wakeWord,
            },
            recentMemories: recentMemories.slice(0, 8).map((m) => ({
              timestamp: m.timestamp,
              text: m.text,
              emotion: m.emotion,
              speaker: m.speaker,
            })),
            deviceState: {
              wifi: device.wifi,
              bluetooth: device.bluetooth,
              dnd: device.dnd,
              brightness: device.brightness,
              alarmTime: device.alarmTime,
              activeRoutine: device.activeRoutine,
            },
            enabledCapabilities: ["calls", "messages", "alarms", "system_toggles", "app_launcher", "emotion_memory"],
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            type: string;
            data?: string;
            text?: string;
            message?: string;
            args?: LiveToolArgs;
          };

          if (msg.type === "ready") {
            setIsLiveConnecting(false);
            setIsLiveConnected(true);

            // Start 16kHz PCM microphone capture
            const inputCtx = new AudioContext({ sampleRate: 16000 });
            liveInputCtxRef.current = inputCtx;
            const source = inputCtx.createMediaStreamSource(stream);
            const processor = inputCtx.createScriptProcessor(4096, 1, 1);
            liveProcessorRef.current = processor;

            processor.onaudioprocess = (audioEvent) => {
              if (ws.readyState !== WebSocket.OPEN) return;
              const channel = audioEvent.inputBuffer.getChannelData(0);
              const base64 = float32ToPcm16Base64(channel);
              ws.send(JSON.stringify({ type: "audio", data: base64 }));
            };

            source.connect(processor);
            processor.connect(inputCtx.destination);
            return;
          }

          if (msg.type === "inputTranscript" && msg.text) {
            liveInputBufferRef.current += msg.text;
            setLiveInputBuffer(liveInputBufferRef.current);
            return;
          }

          if (msg.type === "outputTranscript" && msg.text) {
            if (liveInputBufferRef.current.trim()) {
              const userText = liveInputBufferRef.current.trim();
              liveInputBufferRef.current = "";
              setLiveInputBuffer("");
              onLiveTranscriptTurn({
                id: `live-u-${Date.now()}`,
                role: "user",
                text: userText,
                timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
                speakerName: profile.isCreatorActive ? profile.creatorName : profile.guestName,
                isCreator: profile.isCreatorActive,
                language: "Gemini Live",
              });
            }
            liveOutputBufferRef.current += msg.text;
            setLiveOutputBuffer(liveOutputBufferRef.current);
            return;
          }

          if (msg.type === "audio" && msg.data) {
            setIsSpeaking(true);
            livePlayerRef.current?.enqueue(msg.data, () => {
              setIsSpeaking(false);
            });
            return;
          }

          if (msg.type === "interrupted") {
            livePlayerRef.current?.interrupt();
            setIsSpeaking(false);
            return;
          }

          if (msg.type === "turnComplete") {
            if (liveOutputBufferRef.current.trim()) {
              const replyText = liveOutputBufferRef.current.trim();
              liveOutputBufferRef.current = "";
              setLiveOutputBuffer("");
              onLiveTranscriptTurn({
                id: `live-h-${Date.now()}`,
                role: "hayat",
                text: replyText,
                timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
                speakerName: profile.assistantName,
                isCreator: profile.isCreatorActive,
                language: "Gemini Live",
                emotion: currentEmotion,
              });
            }
            return;
          }

          if (msg.type === "toolAction" && msg.args) {
            onLiveActionExecuted(msg.args);
            return;
          }

          if (msg.type === "error") {
            setSpeechNotice(msg.message || "Gemini Live connection error.");
            stopGeminiLive();
            return;
          }

          if (msg.type === "closed") {
            stopGeminiLive();
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onerror = () => {
        setSpeechNotice("Gemini Live WebSocket could not connect. Use standard Gemini Voice (TTS + Mic) below.");
        stopGeminiLive();
      };

      ws.onclose = () => {
        if (isLiveConnected || isLiveConnecting) {
          stopGeminiLive();
        }
      };
    } catch {
      stopGeminiLive();
      setSpeechNotice("Microphone permission is required for Gemini Live voice.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || isProcessing) return;
    setInputText("");

    if (isLiveConnected && liveWsRef.current?.readyState === WebSocket.OPEN) {
      onLiveTranscriptTurn({
        id: `live-u-${Date.now()}`,
        role: "user",
        text: trimmed,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        speakerName: profile.isCreatorActive ? profile.creatorName : profile.guestName,
        isCreator: profile.isCreatorActive,
        language: "Gemini Live",
      });
      liveWsRef.current.send(JSON.stringify({ type: "text", data: trimmed }));
      return;
    }

    await onSendPrompt(trimmed);
  };

  const handleMicToggle = async () => {
    setSpeechNotice(null);

    if (isLiveConnected) {
      stopGeminiLive();
      return;
    }

    if (isListening || userWantsMicRef.current) {
      userWantsMicRef.current = false;
      setIsListening(false);
      setInterimTranscript("");
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop race
      }
      stopHardwareAudioHold();
      return;
    }

    const win = window as unknown as WindowWithSpeech;
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setSpeechNotice("Continuous dictation needs Chrome or Edge. Try Gemini Live Voice above or text below.");
      return;
    }

    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: !permissions.disableAudioAutoGain,
            autoGainControl: !permissions.disableAudioAutoGain,
          },
        });
        mediaStreamRef.current = stream;
        setActiveMicStream(stream);
        if (profile.voiceCustomization.femaleVoiceGateEnabled) {
          startVoiceGateAnalyzer(stream);
        }
      }

      if (permissions.wakeLockNoSleep && "wakeLock" in navigator) {
        try {
          const wl = await (navigator as Navigator & {
            wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> };
          }).wakeLock?.request("screen");
          if (wl) wakeLockRef.current = wl;
        } catch {
          // Optional
        }
      }

      userWantsMicRef.current = true;
      startRecognitionSession();
    } catch {
      userWantsMicRef.current = false;
      setIsListening(false);
      stopHardwareAudioHold();
      setSpeechNotice("Microphone permission was not granted. Enable microphone permission in your browser.");
    }
  };

  const orbPhase = isLiveConnected
    ? isSpeaking
      ? "speaking"
      : "listening"
    : isListening
    ? "listening"
    : isProcessing
    ? "thinking"
    : isSpeaking
    ? "speaking"
    : "idle";

  const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const emotionTheme = getActiveEmotionTheme(currentEmotion, profile.pyaarBhariMode);
  const hayatMoodAccent = getHayatMoodAccent(hayatState.mood);
  const resolvedAddress = resolveUserAddress(profile.addressConfig, currentEmotion);
  const addressDisplayLabel = getAddressDisplayLabel(profile.addressConfig);
  const proactiveFeelingPrompt = profile.pyaarBhariMode
    ? buildDailyProactiveFeelingPrompt(hayatState)
    : null;
  const latestFollowUpMemory = recentMemories[0] ?? null;
  const showFollowUpCard =
    profile.pyaarBhariMode &&
    latestFollowUpMemory !== null &&
    dismissedFollowUpId !== latestFollowUpMemory.id;

  const startLongPressPin = (turn: ChatTurn) => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
    }
    longPressTimerRef.current = window.setTimeout(() => {
      void onPinMessageToMemory(turn);
      longPressTimerRef.current = null;
    }, 500);
  };

  const cancelLongPressPin = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Speaker, Language & Gemini Voice Control Strip */}
      <div className="flex flex-col gap-2.5 px-4 py-3 rounded-xl bg-[#111827] border border-white/[0.08]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#090D14] rounded-lg border border-white/[0.06]">
            <button
              type="button"
              onClick={() => onToggleSpeakerIdentity(true)}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                profile.isCreatorActive
                  ? `${emotionTheme.softSurface} border`
                  : "text-slate-400 hover:text-slate-200 border border-transparent"
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Creator ({profile.creatorName})</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleSpeakerIdentity(false)}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                !profile.isCreatorActive
                  ? "bg-amber-400/15 text-amber-300 border border-amber-400/30"
                  : "text-slate-400 hover:text-slate-200 border border-transparent"
              }`}
            >
              <UserX className="w-3.5 h-3.5" />
              <span>Guest</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#090D14] rounded-lg border border-white/[0.06]">
            {(["auto", "hinglish", "hindi", "english", "ho", "munda"] as LanguageMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onLanguageChange(mode)}
                className={`min-h-[36px] px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 ${
                  languageMode === mode
                    ? "bg-slate-800 text-slate-100"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {mode === "ho" ? "Ho" : mode === "munda" ? "Munda" : mode}
              </button>
            ))}
          </div>
        </div>

        {/* Gemini Voice Persona Selector + Fixed Female Lock + Live Call Trigger */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
          <div className="flex flex-wrap items-center gap-1.5">
            <label htmlFor="gemini-voice-select" className="text-xs text-slate-400 whitespace-nowrap">
              Voice:
            </label>
            <select
              id="gemini-voice-select"
              disabled={profile.voiceCustomization.fixedFemaleVoice}
              value={profile.voiceCustomization.voiceName}
              onChange={(e) => onVoiceNameChange(e.target.value as GeminiVoiceName)}
              title={
                profile.voiceCustomization.fixedFemaleVoice
                  ? "Locked to Clear Female voice (Kore)"
                  : "Select Gemini neural voice"
              }
              className="min-h-[36px] px-2.5 rounded-lg bg-[#090D14] border border-white/[0.1] text-xs text-slate-100 disabled:opacity-75 disabled:cursor-not-allowed"
            >
              {VOICE_PERSONA_OPTIONS.map((voice) => (
                <option key={voice.id} value={voice.id}>
                  {voice.label} ({voice.character})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() =>
                onVoiceCustomizationChange({
                  fixedFemaleVoice: !profile.voiceCustomization.fixedFemaleVoice,
                })
              }
              aria-pressed={profile.voiceCustomization.fixedFemaleVoice}
              title="Lock HAYAT to a consistent, clear female voice"
              className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                profile.voiceCustomization.fixedFemaleVoice
                  ? "bg-emerald-400/15 border-emerald-400/35 text-emerald-200 hover:bg-emerald-400/25"
                  : "bg-[#090D14] border-white/[0.1] text-slate-400 hover:text-slate-200"
              }`}
            >
              {profile.voiceCustomization.fixedFemaleVoice ? (
                <Lock className="w-3.5 h-3.5" />
              ) : (
                <Unlock className="w-3.5 h-3.5" />
              )}
              <span>
                {profile.voiceCustomization.fixedFemaleVoice ? "Female Fixed" : "Unlocked"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowVoiceCustomizer((v) => !v)}
              aria-expanded={showVoiceCustomizer}
              aria-label="Customize voice personality and pacing"
              className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                showVoiceCustomizer
                  ? `${emotionTheme.softSurface}`
                  : "bg-[#090D14] border-white/[0.1] text-slate-300 hover:text-slate-100"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Customize</span>
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={profile.pyaarBhariMode}
              onClick={onTogglePyaarBhariMode}
              title="Toggle Pyaar Bhari caring persona, warm rose mood, and follow-ups"
              className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                profile.pyaarBhariMode
                  ? "bg-pink-400/18 border-pink-400/45 text-pink-200 hover:bg-pink-400/25"
                  : "bg-[#090D14] border-white/[0.1] text-slate-300 hover:text-pink-200"
              }`}
            >
              <Heart
                className={`w-3.5 h-3.5 ${
                  profile.pyaarBhariMode ? "fill-pink-400 text-pink-300" : ""
                }`}
              />
              <span>Pyaar Bhari</span>
            </button>
            <button
              type="button"
              onClick={() => setShowHayatMoodPanel((v) => !v)}
              aria-expanded={showHayatMoodPanel}
              title="HAYAT kaise feel kar rahi hai? (Simulated emotional state)"
              className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                showHayatMoodPanel
                  ? "bg-slate-800 border-white/[0.16] text-slate-100"
                  : "bg-[#090D14] border-white/[0.1] text-slate-300 hover:text-slate-100"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" style={{ color: hayatMoodAccent.hex }} />
              <span>HAYAT: {hayatMoodAccent.label}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAddressPanel((v) => !v)}
              aria-expanded={showAddressPanel}
              title="HAYAT mujhe kaise bulaye? (Change how HAYAT addresses you)"
              className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                showAddressPanel
                  ? "bg-cyan-400/15 border-cyan-400/35 text-cyan-200"
                  : "bg-[#090D14] border-white/[0.1] text-slate-300 hover:text-slate-100"
              }`}
            >
              <AtSign className="w-3.5 h-3.5 text-cyan-300" />
              <span>Call me: {addressDisplayLabel}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAvatarPanel((v) => !v)}
              aria-expanded={showAvatarPanel}
              title="Talking AI Avatar, Anime Character & Custom Photo Animator"
              className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                showAvatarPanel
                  ? "bg-cyan-400/15 border-cyan-400/35 text-cyan-200"
                  : "bg-[#090D14] border-white/[0.1] text-slate-300 hover:text-slate-100"
              }`}
            >
              <UserCircle2 className="w-3.5 h-3.5 text-cyan-300" />
              <span>Avatar: {getAvatarModeLabel(avatarConfig.mode)}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleToggleGeminiLive()}
            className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 border transition-colors whitespace-nowrap shrink-0 ${
              isLiveConnected
                ? "bg-rose-500/20 border-rose-400/45 text-rose-200"
                : isLiveConnecting
                ? "bg-amber-400/15 border-amber-400/35 text-amber-200"
                : `${emotionTheme.softSurface} hover:opacity-90`
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>
              {isLiveConnected
                ? "End Gemini Live"
                : isLiveConnecting
                ? "Connecting Live..."
                : "Start Gemini Live"}
            </span>
          </button>
        </div>

        {/* Talking AI Avatar, Anime Character & Mobile Video Guide Panel */}
        {showAvatarPanel && (
          <div className="pt-3 border-t border-white/[0.06] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-slate-100">
                  Talking AI Avatar &amp; Photo Animator
                </p>
                <p className="text-[11px] text-slate-400">
                  Switch between Voice Orb, lip-syncing Live Anime character, studio portrait, or animate your own photo.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={avatarFileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setAvatarUploadError(null);
                    try {
                      const dataUrl = await resizePhotoToDataUrl(file);
                      const next: AvatarConfig = {
                        mode: "custom-photo",
                        customPhotoDataUrl: dataUrl,
                      };
                      setAvatarConfig(next);
                      saveAvatarConfig(next);
                    } catch (err) {
                      setAvatarUploadError(
                        err instanceof Error ? err.message : "Could not load photo."
                      );
                    }
                    e.target.value = "";
                  }}
                />
                <button
                  type="button"
                  onClick={() => avatarFileInputRef.current?.click()}
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-cyan-400/15 border border-cyan-400/35 text-cyan-200 hover:bg-cyan-400/25 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Photo</span>
                </button>
              </div>
            </div>

            {avatarUploadError && (
              <p className="text-xs text-rose-300">{avatarUploadError}</p>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {AVATAR_MODE_OPTIONS.map((opt) => {
                const selected = avatarConfig.mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      if (opt.id === "custom-photo" && !avatarConfig.customPhotoDataUrl) {
                        avatarFileInputRef.current?.click();
                        return;
                      }
                      const next: AvatarConfig = {
                        ...avatarConfig,
                        mode: opt.id as AvatarVisualMode,
                      };
                      setAvatarConfig(next);
                      saveAvatarConfig(next);
                    }}
                    className={`min-h-[42px] px-2.5 py-1.5 rounded-lg border text-left transition-colors ${
                      selected
                        ? "bg-cyan-400/15 border-cyan-400/40 text-cyan-100"
                        : "bg-[#090D14] border-white/[0.08] text-slate-300 hover:text-slate-100"
                    }`}
                  >
                    <span className="block text-xs font-medium">{opt.label}</span>
                    <span className="block text-[10px] text-slate-400 leading-tight">
                      {opt.hint}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="p-3 rounded-lg bg-[#090D14] border border-white/[0.06] text-[11px] text-slate-300 space-y-1">
              <p className="font-medium text-slate-100">
                Mobile Talking Avatar Guide (Miya AI vs Video Generators)
              </p>
              <p className="text-slate-400 leading-relaxed">
                <span className="text-slate-200 font-medium">Miya AI (miya.fm)</span> turns posts or photos into rap songs &amp; lyric videos rather than talking avatars. For standalone downloadable MP4 talking-avatar videos on Android/iOS, free mobile options include <span className="text-slate-200">DreamFace</span> (1-tap talking photos &amp; TTS lip-sync), <span className="text-slate-200">Wondershare Virbo</span> (single photo to talking video + stock avatars), and <span className="text-slate-200">Bubbble AI</span> (character templates). Right here inside HAYAT, your chosen anime character or uploaded photo speaks &amp; lip-syncs live.
              </p>
            </div>
          </div>
        )}

        {/* 10-Second Address Setup / Settings Card: HAYAT tumhe kya bulaye? */}
        {showAddressPanel && (
          <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-slate-100">
                  HAYAT tumhe kya bulaye?
                </p>
                <p className="text-[11px] text-slate-400">
                  Active address: <span className="text-cyan-300 font-medium">&ldquo;{resolvedAddress}&rdquo;</span>
                  {profile.addressConfig.style === "BOSS"
                    ? " (softens to lowercase 'boss' when you feel stressed or low)"
                    : " · Change anytime from this strip"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onUpdateAddressConfig({ onboarded: true });
                  setShowAddressPanel(false);
                }}
                className="min-h-[34px] px-3 py-1 rounded-lg bg-cyan-400 text-[#090D14] hover:bg-cyan-300 text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Done</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {ADDRESS_STYLE_OPTIONS.map((opt) => {
                const selected = profile.addressConfig.style === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onUpdateAddressConfig({
                        style: opt.id as AddressStyle,
                        onboarded: true,
                      })
                    }
                    className={`min-h-[42px] px-2.5 py-1.5 rounded-lg border text-left transition-colors ${
                      selected
                        ? "bg-cyan-400/15 border-cyan-400/40 text-cyan-100"
                        : "bg-[#090D14] border-white/[0.08] text-slate-300 hover:text-slate-100"
                    }`}
                  >
                    <span className="block text-xs font-medium">{opt.label}</span>
                    <span className="block text-[10px] text-slate-400 leading-tight">
                      {opt.hint}
                    </span>
                  </button>
                );
              })}
            </div>

            {profile.addressConfig.style === "NAAM" && (
              <div className="flex items-center gap-2">
                <label htmlFor="hayat-real-name" className="text-xs text-slate-400 whitespace-nowrap">
                  Your Name:
                </label>
                <input
                  id="hayat-real-name"
                  type="text"
                  value={profile.addressConfig.realName}
                  onChange={(e) =>
                    onUpdateAddressConfig({ realName: e.target.value, onboarded: true })
                  }
                  placeholder="e.g. Rahul"
                  className="flex-1 min-h-[36px] px-2.5 rounded-lg bg-[#090D14] border border-white/[0.1] text-xs text-slate-100"
                />
              </div>
            )}

            {profile.addressConfig.style === "CUSTOM" && (
              <div className="flex items-center gap-2">
                <label htmlFor="hayat-custom-nick" className="text-xs text-slate-400 whitespace-nowrap">
                  Custom Nickname:
                </label>
                <input
                  id="hayat-custom-nick"
                  type="text"
                  value={profile.addressConfig.customName}
                  onChange={(e) =>
                    onUpdateAddressConfig({ customName: e.target.value, onboarded: true })
                  }
                  placeholder="Apna pasandida naam likho..."
                  className="flex-1 min-h-[36px] px-2.5 rounded-lg bg-[#090D14] border border-white/[0.1] text-xs text-slate-100"
                />
              </div>
            )}
          </div>
        )}

        {/* Boss Transparency Panel: HAYAT kaise feel kar rahi hai? */}
        {showHayatMoodPanel && (
          <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-slate-100">
                  HAYAT Kaise Feel Kar Rahi Hai?
                </p>
                <p className="text-[11px] text-slate-400">
                  {hayatState.reasonLabel} · Simulated &amp; non-manipulative
                </p>
              </div>
              <button
                type="button"
                onClick={onResetHayatMood}
                className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#090D14] border border-white/[0.08] text-[11px] text-slate-300 hover:text-slate-100 flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Daily Reset</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
              <div className="p-2 rounded-lg bg-[#090D14] border border-white/[0.06]">
                <span className="block text-[10px] text-slate-400 font-sans">Energy</span>
                <span className="text-slate-100">{hayatState.energy}%</span>
              </div>
              <div className="p-2 rounded-lg bg-[#090D14] border border-white/[0.06]">
                <span className="block text-[10px] text-slate-400 font-sans">Warmth</span>
                <span className="text-slate-100">{hayatState.warmth}%</span>
              </div>
              <div className="p-2 rounded-lg bg-[#090D14] border border-white/[0.06]">
                <span className="block text-[10px] text-slate-400 font-sans">Playful</span>
                <span className="text-slate-100">{hayatState.playfulness}%</span>
              </div>
            </div>
          </div>
        )}

        {/* Expandable Voice Customization Studio */}
        {showVoiceCustomizer && (
          <div className="pt-3 border-t border-white/[0.06] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-200">
                Voice Customization
              </span>
              <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                {profile.voiceCustomization.fixedFemaleVoice ? "Clear Female Fixed · " : ""}
                {profile.voiceCustomization.voiceName} · {profile.voiceCustomization.speakingRate.toFixed(2)}x
              </span>
            </div>

            {/* Tone Presets */}
            <div className="space-y-1">
              <span className="text-[11px] text-slate-400">Tone Persona</span>
              <div className="flex flex-wrap gap-1.5">
                {VOICE_TONE_PRESETS.map((preset) => {
                  const active = profile.voiceCustomization.tonePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        onVoiceCustomizationChange({
                          tonePreset: preset.id as VoiceTonePreset,
                          customStylePrompt:
                            preset.id === "custom"
                              ? profile.voiceCustomization.customStylePrompt
                              : getPresetPrompt(preset.id),
                        })
                      }
                      className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? emotionTheme.softSurface
                          : "bg-[#090D14] border-white/[0.08] text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Cadence & Speaking Speed */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="voice-accent-select" className="block text-[11px] text-slate-400">
                  Accent &amp; Cadence
                </label>
                <select
                  id="voice-accent-select"
                  value={profile.voiceCustomization.accentCue}
                  onChange={(e) =>
                    onVoiceCustomizationChange({
                      accentCue: e.target.value as VoiceAccentCue,
                    })
                  }
                  className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#090D14] border border-white/[0.1] text-xs text-slate-100"
                >
                  {VOICE_ACCENT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <label htmlFor="voice-speed-slider">Speaking Speed</label>
                  <span className="font-mono tabular-nums text-slate-200">
                    {profile.voiceCustomization.speakingRate.toFixed(2)}x
                  </span>
                </div>
                <input
                  id="voice-speed-slider"
                  type="range"
                  min={0.85}
                  max={1.25}
                  step={0.05}
                  value={profile.voiceCustomization.speakingRate}
                  onChange={(e) =>
                    onVoiceCustomizationChange({ speakingRate: Number(e.target.value) })
                  }
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </div>
            </div>

            {/* Custom Voice Direction Prompt + Preview */}
            <div className="space-y-1.5">
              <label htmlFor="voice-style-prompt" className="block text-[11px] text-slate-400">
                Custom Voice Direction
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="voice-style-prompt"
                  type="text"
                  value={profile.voiceCustomization.customStylePrompt}
                  onChange={(e) =>
                    onVoiceCustomizationChange({
                      tonePreset: "custom",
                      customStylePrompt: e.target.value,
                    })
                  }
                  placeholder="Describe tone, warmth, and speaking personality..."
                  className="flex-1 min-h-[38px] px-3 rounded-lg bg-[#090D14] border border-white/[0.1] text-xs text-slate-100 placeholder:text-slate-500"
                />
                <button
                  type="button"
                  onClick={() => void handlePreviewCustomVoice()}
                  disabled={isPreviewingVoice || isLiveConnected}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 ${emotionTheme.solidBtn}`}
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{isPreviewingVoice ? "Speaking..." : "Test Voice"}</span>
                </button>
              </div>
            </div>

            {/* Female Voice Input Gate + No-Robot Natural Pipeline */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-white/[0.06]">
              <button
                type="button"
                role="switch"
                aria-checked={profile.voiceCustomization.femaleVoiceGateEnabled}
                onClick={() => {
                  setLastGateResult(null);
                  onVoiceCustomizationChange({
                    femaleVoiceGateEnabled: !profile.voiceCustomization.femaleVoiceGateEnabled,
                  });
                }}
                className={`min-h-[40px] px-3 py-2 rounded-lg border text-left transition-colors flex items-center justify-between gap-2 ${
                  profile.voiceCustomization.femaleVoiceGateEnabled
                    ? "bg-emerald-400/12 border-emerald-400/35 text-emerald-200"
                    : "bg-[#090D14] border-white/[0.08] text-slate-300"
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium truncate">Female Voice Input Gate</p>
                  <p className="text-[11px] text-slate-400 truncate">
                    YIN pitch + formant + anti-spoof
                  </p>
                </div>
                <span className="text-[11px] font-mono shrink-0">
                  {profile.voiceCustomization.femaleVoiceGateEnabled ? "ON" : "OFF"}
                </span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={profile.voiceCustomization.naturalHumanVoicePipeline}
                onClick={() =>
                  onVoiceCustomizationChange({
                    naturalHumanVoicePipeline:
                      !profile.voiceCustomization.naturalHumanVoicePipeline,
                  })
                }
                className={`min-h-[40px] px-3 py-2 rounded-lg border text-left transition-colors flex items-center justify-between gap-2 ${
                  profile.voiceCustomization.naturalHumanVoicePipeline
                    ? "bg-cyan-400/12 border-cyan-400/35 text-cyan-200"
                    : "bg-[#090D14] border-white/[0.08] text-slate-300"
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium truncate">No-Robot Human Voice</p>
                  <p className="text-[11px] text-slate-400 truncate">
                    Fillers, prosody &amp; soft breath
                  </p>
                </div>
                <span className="text-[11px] font-mono shrink-0">
                  {profile.voiceCustomization.naturalHumanVoicePipeline ? "ON" : "OFF"}
                </span>
              </button>
            </div>

            {profile.voiceCustomization.femaleVoiceGateEnabled && lastGateResult && (
              <p className="text-[11px] font-mono tabular-nums text-slate-400">
                Last Mic Check: {lastGateResult.category}
                {lastGateResult.pitchHz ? ` · ${lastGateResult.pitchHz} Hz` : ""} · Liveness{" "}
                {Math.round(lastGateResult.livenessScore * 100)}%
              </p>
            )}
          </div>
        )}
      </div>

      {/* Android Device Bezel Frame */}
      <div
        className={`relative rounded-[2.25rem] p-2.5 bg-gradient-to-b from-slate-800 via-slate-900 to-slate-950 border shadow-2xl shadow-black/60 transition-colors duration-300 ${emotionTheme.frameBorder}`}
      >
        {/* Inner OLED Screen */}
        <div className="relative rounded-[1.75rem] overflow-hidden bg-[#090D14] border border-white/[0.06] flex flex-col min-h-[620px]">
          <div className="absolute inset-0 pointer-events-none">
            <img
              src="/src/assets/images/android_oled_wallpaper_1796453401765.jpg"
              alt="Android OLED hardware wallpaper"
              referrerPolicy="no-referrer"
              style={{ opacity: Math.max(0.12, (device.brightness / 100) * 0.42) }}
              className="w-full h-full object-cover transition-opacity duration-300"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#090D14]/85 via-[#090D14]/80 to-[#090D14]/95" />
            <div
              className="absolute inset-x-0 top-0 h-56 opacity-25 transition-colors duration-300"
              style={{
                background: `radial-gradient(circle at 50% 20%, ${emotionTheme.hex}, transparent 70%)`,
              }}
            />
          </div>

          {/* Android Status Bar */}
          <div className="relative z-10 flex items-center justify-between px-6 pt-3.5 pb-2 text-xs text-slate-300 font-mono tabular-nums">
            <span>{nowTime}</span>
            <div className="w-16 h-4 rounded-full bg-black/80 border border-white/10" aria-hidden="true" />
            <div className="flex items-center gap-2">
              {device.wifi && <Wifi className={`w-3.5 h-3.5 transition-colors duration-300 ${emotionTheme.textIcon}`} />}
              {device.bluetooth && <Bluetooth className={`w-3.5 h-3.5 transition-colors duration-300 ${emotionTheme.textIcon}`} />}
              <span
                title={device.powerSaving ? "Power Saving Active" : "Standard Battery Mode"}
                className={`flex items-center gap-1 ${
                  device.powerSaving
                    ? "text-emerald-300"
                    : device.battery <= 20
                    ? "text-rose-300"
                    : ""
                }`}
              >
                {device.powerSaving && <Leaf className="w-3 h-3 text-emerald-400" />}
                <span>{device.battery}%</span>
              </span>
            </div>
          </div>

          {/* Assistant Identity Header inside Screen */}
          <div className="relative z-10 px-5 pt-2 pb-3 border-b border-white/[0.06] flex items-center justify-between">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/src/assets/images/creator_profile_portrait_1796453402582.jpg"
                alt={profile.creatorName}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover border border-white/15 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-100 truncate font-display">
                  {profile.assistantName}
                </p>
                <p className="text-xs text-slate-400 truncate">
                  {profile.isCreatorActive
                    ? `Creator ${profile.creatorName} · Gemini ${profile.voiceName}`
                    : `Guest session · Gemini ${profile.voiceName}`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                data-testid="transcript-view-toggle"
                aria-pressed={isTranscriptView}
                onClick={() => setIsTranscriptView((v) => !v)}
                className={`min-h-[38px] px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  isTranscriptView
                    ? emotionTheme.softSurface
                    : "bg-white/[0.04] border-white/[0.08] text-slate-300 hover:text-white hover:bg-white/[0.08]"
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Transcript</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (voiceEnabled && ttsAudioRef.current) {
                    ttsAudioRef.current.pause();
                  }
                  onToggleVoice();
                }}
                title={voiceEnabled ? "Mute Gemini Voice" : "Enable Gemini Voice"}
                aria-label={voiceEnabled ? "Mute Gemini Voice" : "Enable Gemini Voice"}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/[0.06] transition-colors"
              >
                {voiceEnabled ? <Volume2 className={`w-4 h-4 transition-colors duration-300 ${emotionTheme.textIcon}`} /> : <VolumeX className="w-4 h-4 text-slate-500" />}
              </button>
            </div>
          </div>

          {/* Interactive Talking Avatar / Voice Orb & Live Quick Device Toggles */}
          <div className="relative z-10 px-5 pt-3 pb-3 border-b border-white/[0.06]">
            <TalkingAvatarStage
              avatarConfig={avatarConfig}
              phase={orbPhase}
              emotion={currentEmotion}
              isCreator={profile.isCreatorActive}
              pyaarBhariMode={profile.pyaarBhariMode}
              hayatMood={hayatState.mood}
            />
            <AudioWaveVisualizer
              active={isListening || isLiveConnected || isProcessing || isLiveConnecting}
              mode={isProcessing || isLiveConnecting ? "processing" : "listening"}
              emotion={currentEmotion}
              isCreator={profile.isCreatorActive}
            />
            <LiveMicWaveform
              stream={activeMicStream}
              emotion={currentEmotion}
              isCreator={profile.isCreatorActive}
            />
            <p className="text-center text-xs text-slate-400 mt-1">
              {isLiveConnected
                ? isSpeaking
                  ? `Gemini Live (${profile.voiceName}) speaking...`
                  : "Gemini Live active · Speak naturally in Hindi, Hinglish, Ho, Munda, or English"
                : isListening
                ? interimTranscript
                  ? `Hearing: "${interimTranscript}"`
                  : "Continuous mic locked · Speak naturally"
                : isProcessing
                ? "Thinking & preparing Gemini Voice..."
                : isSpeaking
                ? `Speaking via Gemini Voice (${profile.voiceName})...`
                : `Gemini Voice ${voiceEnabled ? `(${profile.voiceName}) ready` : "muted"} · Mood ${currentEmotion}`}
            </p>

            {/* Quick Android System Controls */}
            <div className="grid grid-cols-4 gap-2 mt-3">
              <button
                type="button"
                onClick={() => onToggleDeviceFlag("wifi")}
                className={`min-h-[44px] px-2 py-1.5 rounded-xl border text-xs font-medium flex flex-col items-center justify-center gap-1 transition-colors duration-300 ${
                  device.wifi
                    ? emotionTheme.softSurface
                    : "bg-white/[0.03] border-white/[0.07] text-slate-400"
                }`}
              >
                <Wifi className="w-3.5 h-3.5" />
                <span>Wi-Fi</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleDeviceFlag("bluetooth")}
                className={`min-h-[44px] px-2 py-1.5 rounded-xl border text-xs font-medium flex flex-col items-center justify-center gap-1 transition-colors duration-300 ${
                  device.bluetooth
                    ? emotionTheme.softSurface
                    : "bg-white/[0.03] border-white/[0.07] text-slate-400"
                }`}
              >
                <Bluetooth className="w-3.5 h-3.5" />
                <span>Bluetooth</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleDeviceFlag("dnd")}
                className={`min-h-[44px] px-2 py-1.5 rounded-xl border text-xs font-medium flex flex-col items-center justify-center gap-1 transition-colors ${
                  device.dnd
                    ? "bg-amber-400/15 border-amber-400/35 text-amber-200"
                    : "bg-white/[0.03] border-white/[0.07] text-slate-400"
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>DND</span>
              </button>
              <div className="min-h-[44px] px-2 py-1.5 rounded-xl border bg-white/[0.03] border-white/[0.07] text-xs text-slate-300 flex flex-col items-center justify-center gap-1 tabular-nums">
                <AlarmClock className="w-3.5 h-3.5 text-slate-400" />
                <span>{device.alarmTime ?? "Off"}</span>
              </div>
            </div>

            {(device.lastMessage || device.lastCall || device.activeApp || device.activeRoutine) && (
              <div className="mt-2.5 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.07] text-xs text-slate-300 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {device.lastMessage ? (
                    <MessageSquare className={`w-3.5 h-3.5 shrink-0 transition-colors duration-300 ${emotionTheme.textIcon}`} />
                  ) : device.lastCall ? (
                    <PhoneCall className={`w-3.5 h-3.5 shrink-0 transition-colors duration-300 ${emotionTheme.textIcon}`} />
                  ) : (
                    <Smartphone className={`w-3.5 h-3.5 shrink-0 transition-colors duration-300 ${emotionTheme.textIcon}`} />
                  )}
                  <span className="truncate">
                    {device.activeRoutine
                      ? `Routine active: ${device.activeRoutine}`
                      : device.lastMessage
                      ? `Draft for ${device.lastMessage.recipient}: "${device.lastMessage.body}"`
                      : device.lastCall
                      ? `Called ${device.lastCall.contact}`
                      : `Opened ${device.activeApp}`}
                  </span>
                </div>
                {device.lastMessage && !device.activeRoutine ? (
                  <button
                    type="button"
                    onClick={() => {
                      const url = buildWhatsAppDeepLink(device.lastMessage!.body);
                      const bridge = getNativeBridge();
                      if (bridge?.openWhatsAppDeepLink) {
                        bridge.openWhatsAppDeepLink(url);
                        return;
                      }
                      const link = document.createElement("a");
                      link.href = url;
                      link.target = "_blank";
                      link.rel = "noopener noreferrer";
                      link.click();
                    }}
                    title={
                      permissions.setupWizard.accessibility
                        ? "Send via official WhatsApp wa.me deep link"
                        : "Graceful fallback: Open official WhatsApp wa.me deep link (1-tap send)"
                    }
                    className="px-2 py-1 rounded-md bg-emerald-400/18 border border-emerald-400/35 text-emerald-200 hover:bg-emerald-400/25 text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Open wa.me</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] font-mono text-slate-400">
                      {countActiveSetupSteps(permissions.setupWizard)}/5
                    </span>
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Conversation Stream */}
          <div
            ref={transcriptScrollRef}
            className="relative z-10 flex-1 overflow-y-auto px-5 py-3 space-y-3 max-h-[250px]"
          >
            {proactiveFeelingPrompt && (
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.32 }}
                className="rounded-xl bg-white/[0.04] border border-pink-400/25 px-3 py-2 flex items-start justify-between gap-2"
              >
                <div className="space-y-1 min-w-0">
                  <p className="text-[11px] font-medium text-pink-200">
                    Daily Check-in (max 1/day) · HAYAT ({hayatMoodAccent.label})
                  </p>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    {proactiveFeelingPrompt}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onMarkProactiveFeelingSeen}
                  aria-label="Acknowledge daily check-in"
                  className="text-slate-400 hover:text-slate-100 p-0.5 shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            )}

            {showFollowUpCard && latestFollowUpMemory && (
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35 }}
                className="rounded-xl bg-pink-500/10 border border-pink-400/30 px-3 py-2.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs text-pink-200 leading-relaxed">
                    <span className="font-semibold">Suno na...</span> Pichli baat yaad hai:{" "}
                    &ldquo;{latestFollowUpMemory.text.slice(0, 72)}
                    {latestFollowUpMemory.text.length > 72 ? "..." : ""}&rdquo; — ab kaisa feel
                    ho raha hai?
                  </p>
                  <button
                    type="button"
                    onClick={() => setDismissedFollowUpId(latestFollowUpMemory.id)}
                    aria-label="Dismiss follow-up check-in"
                    className="text-pink-300/70 hover:text-pink-100 p-0.5 shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-pink-300/75">
                    Emotional follow-up · Bond memory
                  </span>
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => {
                      setDismissedFollowUpId(latestFollowUpMemory.id);
                      void onSendPrompt(
                        `Jo maine pehle share kiya tha ("${latestFollowUpMemory.text}"), uske baare mein baat karte hain.`
                      );
                    }}
                    className="min-h-[28px] px-2.5 py-1 rounded-md bg-pink-400 text-[#090D14] text-[11px] font-semibold hover:bg-pink-300 whitespace-nowrap shrink-0"
                  >
                    Check in
                  </button>
                </div>
              </motion.div>
            )}

            {turns.map((turn) => (
              <motion.div
                key={turn.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.32, ease: "easeOut" }}
                className={`flex flex-col ${turn.role === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  onPointerDown={() => startLongPressPin(turn)}
                  onPointerUp={cancelLongPressPin}
                  onPointerLeave={cancelLongPressPin}
                  onPointerCancel={cancelLongPressPin}
                  title="Long-press or tap bookmark to pin to memory (Yeh yaad rakhu)"
                  className={`group relative max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed transition-colors duration-300 select-text ${
                    turn.role === "user"
                      ? emotionTheme.userBubble
                      : profile.pyaarBhariMode
                      ? "bg-[#1A1320] border border-pink-400/20 text-slate-100"
                      : "bg-[#131B29] border border-white/[0.08] text-slate-200"
                  }`}
                >
                  <p>{turn.text}</p>
                  {turn.actionDetail && (
                    <p className={`mt-1.5 pt-1.5 border-t border-white/[0.08] text-xs flex items-center gap-1.5 transition-colors duration-300 ${emotionTheme.textIcon}`}>
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>{turn.actionDetail}</span>
                    </p>
                  )}
                </div>
                <div className="mt-1 px-1 flex items-center gap-2 text-[11px] text-slate-500 tabular-nums">
                  <span>
                    {turn.speakerName} · {turn.timestamp}
                    {turn.language ? ` · ${turn.language}` : ""}
                  </span>
                  <button
                    type="button"
                    onClick={() => void onPinMessageToMemory(turn)}
                    disabled={turn.pinnedToMemory}
                    title="Yeh yaad rakhu (Pin to encrypted memory)"
                    className={`inline-flex items-center gap-1 transition-colors ${
                      turn.pinnedToMemory
                        ? "text-pink-300"
                        : "text-slate-500 hover:text-pink-200"
                    }`}
                  >
                    {turn.pinnedToMemory ? (
                      <>
                        <BookmarkCheck className="w-3 h-3" />
                        <span>Yaad rakh liya</span>
                      </>
                    ) : (
                      <>
                        <BookmarkPlus className="w-3 h-3" />
                        <span>Yeh yaad rakhu</span>
                      </>
                    )}
                  </button>
                </div>
              </motion.div>
            ))}

            {liveInputBuffer && (
              <div className="flex flex-col items-end">
                <div className="max-w-[88%] rounded-2xl px-3.5 py-2 bg-cyan-500/10 border border-cyan-400/20 text-xs text-slate-300">
                  {liveInputBuffer}
                </div>
              </div>
            )}

            {liveOutputBuffer && (
              <div className="flex flex-col items-start">
                <div className="max-w-[88%] rounded-2xl px-3.5 py-2 bg-[#131B29] border border-white/[0.08] text-xs text-slate-300">
                  {liveOutputBuffer}
                </div>
              </div>
            )}

            {isProcessing && (
              <div className="flex items-start">
                <div className="rounded-2xl px-3.5 py-2.5 bg-[#131B29] border border-white/[0.08] text-xs text-slate-400">
                  Recalling local bond memory and synthesizing Gemini Voice...
                </div>
              </div>
            )}
          </div>

          {/* Error or Speech Notice */}
          {(errorMessage || speechNotice) && (
            <div className="relative z-10 mx-5 mb-2 px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs text-rose-200">
              {errorMessage || speechNotice}
            </div>
          )}

          {profile.pyaarBhariMode && (
            <div className="relative z-10 mx-5 mb-1.5 px-2.5 py-1 rounded-md bg-pink-400/10 border border-pink-400/20 text-[11px] text-pink-200/90 flex items-center justify-between gap-2">
              <span>Main yahin hoon, jab chaho baat karo</span>
              <span className="text-pink-300/75">Healthy boundaries active</span>
            </div>
          )}

          {/* Quick Bilingual Prompt Triggers */}
          <div className="relative z-10 px-5 pt-1 pb-2 flex items-center gap-1.5 overflow-x-auto">
            {DEMO_PROMPTS.map((item) => (
              <button
                key={item.label}
                type="button"
                disabled={isProcessing}
                onClick={() => void onSendPrompt(item.prompt)}
                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-xs text-slate-300 whitespace-nowrap shrink-0 transition-colors disabled:opacity-50"
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Voice + Text Input Bar */}
          <form
            onSubmit={handleSubmit}
            className="relative z-10 p-4 pt-2 border-t border-white/[0.06] flex items-center gap-2 bg-[#090D14]/90"
          >
            <button
              type="button"
              onClick={() => void handleMicToggle()}
              aria-label={isListening || isLiveConnected ? "Stop voice input" : "Start voice input"}
              className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center border transition-colors duration-300 shrink-0 ${
                isListening || isLiveConnected
                  ? "bg-rose-500/20 border-rose-400/50 text-rose-300"
                  : `${emotionTheme.softSurface} hover:opacity-90`
              }`}
            >
              {isListening || isLiveConnected ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                isListening && interimTranscript
                  ? interimTranscript
                  : isLiveConnected
                  ? "Speaking on Gemini Live or type here..."
                  : "Ask HAYAT in English, Hindi, or Hinglish..."
              }
              className={`flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#111827] border border-white/[0.09] text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none transition-colors duration-300 ${emotionTheme.inputFocus}`}
            />

            <button
              type="submit"
              disabled={isProcessing || !inputText.trim()}
              aria-label="Send message to HAYAT"
              className={`min-h-[44px] min-w-[44px] rounded-xl disabled:opacity-40 flex items-center justify-center font-medium transition-colors duration-300 shrink-0 ${emotionTheme.solidBtn}`}
            >
              <Send className="w-4 h-4" />
            </button>
          </form>

          {/* Readable Full-Session Transcript Chat Overlay */}
          {isTranscriptView && (
            <div
              role="dialog"
              aria-label="Full voice session transcript"
              className="absolute inset-0 top-[42px] z-20 bg-[#090D14]/96 backdrop-blur-md flex flex-col border-t border-white/[0.08]"
            >
              <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-100 font-display truncate">
                    Session Transcript
                  </h3>
                  <p className="text-xs text-slate-400 tabular-nums truncate">
                    {turns.length} messages · Mood {currentEmotion}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopyTranscript()}
                    className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-xs text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    {copiedTranscript ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedTranscript ? "Copied" : "Copy"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsTranscriptView(false)}
                    aria-label="Close transcript overlay"
                    className="min-h-[36px] min-w-[36px] rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-slate-300 flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div
                ref={overlayScrollRef}
                className="flex-1 overflow-y-auto px-5 py-4 space-y-4"
              >
                {turns.map((turn) => (
                  <div
                    key={`overlay-${turn.id}`}
                    className={`flex flex-col ${turn.role === "user" ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`max-w-[92%] rounded-2xl px-4 py-3 text-[15px] leading-relaxed ${
                        turn.role === "user"
                          ? emotionTheme.userBubble
                          : "bg-[#111827] border border-white/[0.08] text-slate-100"
                      }`}
                    >
                      <p>{turn.text}</p>
                      {turn.actionDetail && (
                        <p className={`mt-2 pt-2 border-t border-white/[0.08] text-xs flex items-center gap-1.5 ${emotionTheme.textIcon}`}>
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>{turn.actionDetail}</span>
                        </p>
                      )}
                    </div>
                    <span className="mt-1 px-1 text-xs text-slate-500 tabular-nums">
                      {turn.speakerName} · {turn.timestamp}
                      {turn.language ? ` · ${turn.language}` : ""}
                      {turn.emotion ? ` · ${turn.emotion}` : ""}
                    </span>
                  </div>
                ))}

                {liveInputBuffer && (
                  <div className="flex flex-col items-end">
                    <div className={`max-w-[92%] rounded-2xl px-4 py-2.5 text-sm ${emotionTheme.userBubble}`}>
                      {liveInputBuffer}
                    </div>
                  </div>
                )}

                {liveOutputBuffer && (
                  <div className="flex flex-col items-start">
                    <div className="max-w-[92%] rounded-2xl px-4 py-2.5 bg-[#111827] border border-white/[0.08] text-sm text-slate-200">
                      {liveOutputBuffer}
                    </div>
                  </div>
                )}
              </div>

              <div className="px-5 py-3 border-t border-white/[0.08] flex items-center justify-between text-xs text-slate-400">
                <span>Press Esc or Close to return to device view</span>
                <button
                  type="button"
                  onClick={() => setIsTranscriptView(false)}
                  className={`min-h-[36px] px-3.5 py-1.5 rounded-lg font-medium ${emotionTheme.solidBtn}`}
                >
                  Back to Assistant
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
