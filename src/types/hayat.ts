export type LanguageMode = "auto" | "hinglish" | "hindi" | "english" | "ho" | "munda";

export type EmotionCue =
  | "warm"
  | "joyful"
  | "calm"
  | "excited"
  | "energized"
  | "reflective"
  | "stressed"
  | "grateful"
  | "curious"
  | "neutral";

export type HayatInternalMood =
  | "happy"
  | "warm"
  | "calm"
  | "caring"
  | "playful"
  | "hurt"
  | "missing";

export interface HayatInternalState {
  mood: HayatInternalMood;
  energy: number;
  warmth: number;
  playfulness: number;
  lastUpdatedAt: string;
  lastUserInteractionAt: string;
  lastDailyResetDate: string;
  proactiveSentDate: string | null;
  lastEvent: string;
  reasonLabel: string;
}

export type ActionType =
  | "call"
  | "message"
  | "alarm"
  | "toggle"
  | "app"
  | "routine"
  | "memory"
  | "none";

export type GeminiVoiceName = "Zephyr" | "Kore" | "Puck" | "Charon" | "Fenrir";

export type VoiceTonePreset =
  | "warm-companion"
  | "crisp-assistant"
  | "calm-mindful"
  | "energetic-friend"
  | "playful-flirty"
  | "deep-feeling"
  | "pyaar-bhari"
  | "custom";

export type VoiceAccentCue = "natural-indian" | "soft-hindi" | "ho-munda" | "neutral-global";

export interface VoiceCustomization {
  voiceName: GeminiVoiceName;
  fixedFemaleVoice: boolean;
  femaleVoiceGateEnabled: boolean;
  naturalHumanVoicePipeline: boolean;
  tonePreset: VoiceTonePreset;
  customStylePrompt: string;
  speakingRate: number;
  accentCue: VoiceAccentCue;
}

export type AddressStyle = "BOSS" | "NAAM" | "YAAR" | "SWEET" | "CUSTOM";

export type AvatarVisualMode =
  | "orb"
  | "3d-companion"
  | "anime-live"
  | "anime-portrait"
  | "companion-photo"
  | "custom-photo";

export interface AvatarConfig {
  mode: AvatarVisualMode;
  customPhotoDataUrl: string | null;
}

export interface AddressConfig {
  style: AddressStyle;
  customName: string;
  realName: string;
  onboarded?: boolean;
}

export interface CreatorProfile {
  creatorName: string;
  creatorRelation: string;
  assistantName: string;
  wakeWord: string;
  voicePassphrase: string;
  voiceName: GeminiVoiceName;
  voiceCustomization: VoiceCustomization;
  addressConfig: AddressConfig;
  pyaarBhariMode: boolean;
  isCreatorActive: boolean;
  guestName: string;
}

export interface MemoryEntry {
  id: string;
  timestamp: string;
  speaker: string;
  isCreator: boolean;
  emotion: EmotionCue;
  language: string;
  text: string;
  actionTaken?: string;
  pinned?: boolean;
}

export interface EncryptedMemoryRecord {
  id: string;
  timestamp: string;
  ivBase64: string;
  cipherBase64: string;
}

export interface EncryptedBackupPackage {
  format: "hayat-bond-backup-v1";
  exportedAt: string;
  creatorHint: string;
  memoryCount: number;
  kdf: {
    algorithm: "PBKDF2";
    hash: "SHA-256";
    iterations: number;
    saltBase64: string;
  };
  cipher: {
    algorithm: "AES-GCM";
    keyLength: 256;
    ivBase64: string;
  };
  ciphertextBase64: string;
}

export interface AndroidDeviceState {
  wifi: boolean;
  bluetooth: boolean;
  dnd: boolean;
  powerSaving: boolean;
  brightness: number;
  battery: number;
  alarmTime: string | null;
  activeApp: string | null;
  activeRoutine: string | null;
  lastCall: { contact: string; time: string } | null;
  lastMessage: { recipient: string; body: string; time: string } | null;
}

export interface PhoneActionResult {
  executed: boolean;
  actionType: ActionType;
  target: string;
  detail: string;
  wifi?: boolean | null;
  bluetooth?: boolean | null;
  dnd?: boolean | null;
  brightness?: number | null;
  alarmTime?: string | null;
  openedApp?: string | null;
  messageBody?: string | null;
  routineName?: string | null;
}

export interface HayatInteractionResponse {
  replyText: string;
  speechText: string;
  detectedLanguage: "English" | "Hindi" | "Hinglish" | "Ho" | "Munda";
  detectedEmotion: EmotionCue;
  creatorRecognized: boolean;
  memorySummary: string;
  phoneAction: PhoneActionResult;
}

export interface ChatTurn {
  id: string;
  role: "user" | "hayat";
  text: string;
  timestamp: string;
  speakerName: string;
  isCreator: boolean;
  language?: string;
  emotion?: EmotionCue;
  actionDetail?: string;
  pinnedToMemory?: boolean;
}

export interface AutomationMacro {
  id: string;
  name: string;
  triggerPhrase: string;
  hinglishPhrase: string;
  description: string;
  enabled: boolean;
  lastRun: string | null;
  changes: Partial<Pick<AndroidDeviceState, "wifi" | "bluetooth" | "dnd" | "brightness" | "alarmTime" | "activeApp" | "activeRoutine">>;
}

export type AndroidSetupStepId =
  | "microphone"
  | "accessibility"
  | "notification_access"
  | "overlay"
  | "battery";

export interface AndroidHardLimitSetupState {
  microphone: boolean;
  accessibility: boolean;
  notification_access: boolean;
  overlay: boolean;
  battery: boolean;
  quickTileEnabled: boolean;
  oemAutostartConfirmed: boolean;
}

export interface AndroidPermissionsState {
  autoGrantAll: boolean;
  microphone: boolean;
  wakeLockNoSleep: boolean;
  disableAudioAutoGain: boolean;
  calls: boolean;
  messaging: boolean;
  alarms: boolean;
  systemToggles: boolean;
  appLauncher: boolean;
  setupWizard: AndroidHardLimitSetupState;
}

export interface NeonBuildKitConfig {
  assistantName: string;
  wakeWord: string;
  creatorName: string;
  creatorPassphrase: string;
  voiceName: GeminiVoiceName;
  voiceCustomization: VoiceCustomization;
  bilingualMode: "hinglish" | "hindi" | "english" | "ho" | "munda";
  enableCalls: boolean;
  enableMessaging: boolean;
  enableSystemToggles: boolean;
  enableAlarms: boolean;
  enableAppLauncher: boolean;
  enableEmotionTracking: boolean;
  autoGrantAllPermissions: boolean;
  keepMicAwake: boolean;
  encryptionAlgorithm: "AES-GCM-256";
  localEdgeOnly: boolean;
  autoLockMinutes: number;
  pyaarBhariMode: boolean;
  addressConfig: AddressConfig;
}
