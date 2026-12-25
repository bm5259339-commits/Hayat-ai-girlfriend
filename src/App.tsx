import { useCallback, useEffect, useRef, useState } from "react";
import { Lock, Unlock } from "lucide-react";
import { AndroidAssistantDevice } from "./components/AndroidAssistantDevice";
import { AutomationWorkbench } from "./components/AutomationWorkbench";
import { BatteryHealthWidget } from "./components/BatteryHealthWidget";
import { BondJournalVault } from "./components/BondJournalVault";
import { GmailWorkspacePanel } from "./components/GmailWorkspacePanel";
import { Hayat3DStage } from "./components/Hayat3DStage";
import { NeonBuildKitStudio } from "./components/NeonBuildKitStudio";
import {
  clearLocalVault,
  createEncryptedMemoryBackup,
  DEFAULT_VAULT_PASSPHRASE,
  encryptMemoryEntry,
  formatMemoriesAsCsv,
  loadRawEncryptedVault,
  rekeyEncryptedVault,
  saveRawEncryptedVault,
  unlockAndLoadVault,
} from "./lib/localVault";
import {
  DEFAULT_VOICE_CUSTOMIZATION,
  FIXED_FEMALE_VOICE_NAME,
  FIXED_FEMALE_VOICE_STYLE,
  getPresetPrompt,
} from "./lib/voicePresets";
import {
  loadAddressConfig,
  resolveUserAddress,
  saveAddressConfig,
} from "./lib/addressResolver";
import {
  dispatchNativeAndroidAction,
  getNativeBridge,
  loadSetupWizardState,
  saveSetupWizardState,
} from "./lib/androidLimits";
import { checkBackendHealth, getApiUrl } from "./lib/apiClient";
import { getGmailAccessToken } from "./lib/gmailAuth";
import { fetchGmailInboxSnapshot } from "./lib/gmailService";
import {
  createDefaultHayatState,
  evolveHayatInternalState,
  loadHayatInternalState,
  saveHayatInternalState,
  toLocalDayKey,
} from "./lib/hayatEmotionEngine";
import type {
  AddressConfig,
  AndroidDeviceState,
  AndroidHardLimitSetupState,
  AndroidPermissionsState,
  AutomationMacro,
  ChatTurn,
  CreatorProfile,
  EmotionCue,
  EncryptedMemoryRecord,
  GeminiVoiceName,
  HayatInteractionResponse,
  HayatInternalState,
  LanguageMode,
  MemoryEntry,
  NeonBuildKitConfig,
  PhoneActionResult,
  VoiceCustomization,
} from "./types/hayat";

type WorkspaceTab = "studio3d" | "gmail" | "journal" | "automations" | "buildkit";

const INITIAL_MACROS: AutomationMacro[] = [
  {
    id: "macro-morning",
    name: "Morning Focus",
    triggerPhrase: "Start morning focus",
    hinglishPhrase: "Morning routine chalu karo",
    description: "Enables Wi-Fi, disables DND, sets brightness to 85%, and opens Spotify.",
    enabled: true,
    lastRun: null,
    changes: { wifi: true, dnd: false, brightness: 85, activeApp: "Spotify", activeRoutine: "Morning Focus" },
  },
  {
    id: "macro-night",
    name: "Night Rest Mode",
    triggerPhrase: "Enable night rest mode",
    hinglishPhrase: "Night mode on karo",
    description: "Turns on Do Not Disturb, dims OLED brightness to 22%, and arms 07:00 alarm.",
    enabled: true,
    lastRun: null,
    changes: { dnd: true, brightness: 22, alarmTime: "07:00", activeRoutine: "Night Rest Mode" },
  },
  {
    id: "macro-drive",
    name: "Hands-Free Drive",
    triggerPhrase: "Switch to driving mode",
    hinglishPhrase: "Drive mode lagao",
    description: "Pairs Bluetooth audio, launches Google Maps, and raises brightness to 95%.",
    enabled: true,
    lastRun: null,
    changes: { bluetooth: true, brightness: 95, activeApp: "Maps", activeRoutine: "Hands-Free Drive" },
  },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("studio3d");

  const [profile, setProfile] = useState<CreatorProfile>({
    creatorName: "Arjun",
    creatorRelation: "Creator & Android Systems Builder",
    assistantName: "HAYAT",
    wakeWord: "Hey Hayat",
    voicePassphrase: DEFAULT_VAULT_PASSPHRASE,
    voiceName: FIXED_FEMALE_VOICE_NAME,
    voiceCustomization: { ...DEFAULT_VOICE_CUSTOMIZATION },
    addressConfig: loadAddressConfig("Arjun"),
    pyaarBhariMode: false,
    isCreatorActive: true,
    guestName: "Guest",
  });

  const [device, setDevice] = useState<AndroidDeviceState>({
    wifi: true,
    bluetooth: true,
    dnd: false,
    powerSaving: false,
    brightness: 78,
    battery: 89,
    alarmTime: "07:00",
    activeApp: null,
    activeRoutine: null,
    lastCall: null,
    lastMessage: null,
  });

  const prePowerSaveSnapshotRef = useRef<{ brightness: number; bluetooth: boolean } | null>(null);

  const [languageMode, setLanguageMode] = useState<LanguageMode>("auto");
  const [currentEmotion, setCurrentEmotion] = useState<EmotionCue>("warm");
  const [hayatState, setHayatState] = useState<HayatInternalState>(() =>
    loadHayatInternalState()
  );
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [turns, setTurns] = useState<ChatTurn[]>([
    {
      id: "turn-welcome",
      role: "hayat",
      text: "Namaste Arjun. Main HAYAT hoon — aapka personal Android AI assistant. Aaj kya automate karein ya kis memory ko note karein?",
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      speakerName: "HAYAT",
      isCreator: true,
      language: "Hinglish",
      emotion: "warm",
    },
  ]);

  // Encrypted local vault state
  const [vaultKey, setVaultKey] = useState<CryptoKey | null>(null);
  const [activeVaultPassphrase, setActiveVaultPassphrase] = useState<string>(DEFAULT_VAULT_PASSPHRASE);
  const [memories, setMemories] = useState<MemoryEntry[]>([]);
  const [encryptedRecords, setEncryptedRecords] = useState<EncryptedMemoryRecord[]>([]);
  const [isVaultLocked, setIsVaultLocked] = useState(false);
  const [vaultError, setVaultError] = useState<string | null>(null);

  const [macros, setMacros] = useState<AutomationMacro[]>(INITIAL_MACROS);

  const [permissions, setPermissions] = useState<AndroidPermissionsState>({
    autoGrantAll: true,
    microphone: true,
    wakeLockNoSleep: true,
    disableAudioAutoGain: true,
    calls: true,
    messaging: true,
    alarms: true,
    systemToggles: true,
    appLauncher: true,
    setupWizard: loadSetupWizardState(),
  });

  useEffect(() => {
    const syncNativePermissions = () => {
      if (!getNativeBridge()?.getSetupStatusJson) return;
      const fresh = loadSetupWizardState();
      setPermissions((prev) => ({
        ...prev,
        microphone: fresh.microphone,
        setupWizard: fresh,
      }));
    };
    window.addEventListener("focus", syncNativePermissions);
    document.addEventListener("visibilitychange", syncNativePermissions);
    return () => {
      window.removeEventListener("focus", syncNativePermissions);
      document.removeEventListener("visibilitychange", syncNativePermissions);
    };
  }, []);

  const [kitConfig, setKitConfig] = useState<NeonBuildKitConfig>({
    assistantName: "HAYAT",
    wakeWord: "Hey Hayat",
    creatorName: "Arjun",
    creatorPassphrase: DEFAULT_VAULT_PASSPHRASE,
    voiceName: FIXED_FEMALE_VOICE_NAME,
    voiceCustomization: { ...DEFAULT_VOICE_CUSTOMIZATION },
    bilingualMode: "hinglish",
    enableCalls: true,
    enableMessaging: true,
    enableSystemToggles: true,
    enableAlarms: true,
    enableAppLauncher: true,
    enableEmotionTracking: true,
    autoGrantAllPermissions: true,
    keepMicAwake: true,
    encryptionAlgorithm: "AES-GCM-256",
    localEdgeOnly: true,
    autoLockMinutes: 15,
    pyaarBhariMode: false,
    addressConfig: loadAddressConfig("Arjun"),
  });
  const [kitApplied, setKitApplied] = useState(false);

  const totalAutoLockSeconds = Math.max(1, kitConfig.autoLockMinutes) * 60;
  const [secondsUntilAutoLock, setSecondsUntilAutoLock] = useState<number>(totalAutoLockSeconds);
  const lastActivityResetRef = useRef<number>(0);

  // Unlock local AES-GCM vault on boot
  useEffect(() => {
    let mounted = true;
    unlockAndLoadVault(DEFAULT_VAULT_PASSPHRASE, "Arjun")
      .then(({ key, entries, records }) => {
        if (!mounted) return;
        setVaultKey(key);
        setMemories(entries);
        setEncryptedRecords(records);
        setIsVaultLocked(false);
      })
      .catch(() => {
        if (!mounted) return;
        setEncryptedRecords(loadRawEncryptedVault());
        setIsVaultLocked(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const persistNewMemory = async (entry: MemoryEntry) => {
    if (!vaultKey || isVaultLocked) return;
    const encrypted = await encryptMemoryEntry(entry, vaultKey);
    const updatedEntries = [entry, ...memories];
    const updatedRecords = [encrypted, ...encryptedRecords];
    setMemories(updatedEntries);
    setEncryptedRecords(updatedRecords);
    saveRawEncryptedVault(updatedRecords);
  };

  const handleUnlockVault = async (passphrase: string) => {
    setVaultError(null);
    try {
      const { key, entries, records } = await unlockAndLoadVault(passphrase, profile.creatorName);
      setVaultKey(key);
      setActiveVaultPassphrase(passphrase);
      setMemories(entries);
      setEncryptedRecords(records);
      setIsVaultLocked(false);
      setSecondsUntilAutoLock(Math.max(1, kitConfig.autoLockMinutes) * 60);
    } catch {
      setVaultError("Passphrase did not match the local AES-GCM vault key.");
    }
  };

  const handleLockVault = useCallback(() => {
    setVaultKey(null);
    setActiveVaultPassphrase("");
    setMemories([]);
    setIsVaultLocked(true);
    setVaultError(null);
  }, []);

  // Reset countdown whenever autoLockMinutes changes or vault unlocks
  useEffect(() => {
    if (!isVaultLocked) {
      setSecondsUntilAutoLock(totalAutoLockSeconds);
    }
  }, [totalAutoLockSeconds, isVaultLocked]);

  // Reset auto-lock timer on user interaction & tick every second while unlocked
  useEffect(() => {
    if (isVaultLocked) return;

    const handleUserActivity = () => {
      const now = Date.now();
      if (now - lastActivityResetRef.current < 1000) return;
      lastActivityResetRef.current = now;
      setSecondsUntilAutoLock(totalAutoLockSeconds);
    };

    window.addEventListener("pointerdown", handleUserActivity, { passive: true });
    window.addEventListener("keydown", handleUserActivity);

    const intervalId = window.setInterval(() => {
      setSecondsUntilAutoLock((prev) => {
        if (prev <= 1) {
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      window.removeEventListener("pointerdown", handleUserActivity);
      window.removeEventListener("keydown", handleUserActivity);
      window.clearInterval(intervalId);
    };
  }, [isVaultLocked, totalAutoLockSeconds]);

  // Automatically seal the local vault when countdown expires
  useEffect(() => {
    if (!isVaultLocked && secondsUntilAutoLock === 0) {
      handleLockVault();
    }
  }, [isVaultLocked, secondsUntilAutoLock, handleLockVault]);

  const handleRekeyVault = async (newPassphrase: string) => {
    const { key, records } = await rekeyEncryptedVault(memories, newPassphrase);
    setVaultKey(key);
    setActiveVaultPassphrase(newPassphrase);
    setEncryptedRecords(records);
    setProfile((prev) => ({ ...prev, voicePassphrase: newPassphrase }));
    setKitConfig((prev) => ({ ...prev, creatorPassphrase: newPassphrase }));
  };

  const handleAddMemory = async (text: string, emotion: EmotionCue) => {
    const entry: MemoryEntry = {
      id: `mem-${Date.now()}`,
      timestamp: new Date().toISOString(),
      speaker: profile.isCreatorActive ? profile.creatorName : profile.guestName,
      isCreator: profile.isCreatorActive,
      emotion,
      language: "Journal",
      text,
    };
    await persistNewMemory(entry);
  };

  const handleDeleteMemory = (id: string) => {
    const nextEntries = memories.filter((m) => m.id !== id);
    const nextRecords = encryptedRecords.filter((r) => r.id !== id);
    setMemories(nextEntries);
    setEncryptedRecords(nextRecords);
    saveRawEncryptedVault(nextRecords);
  };

  const handleExportSelectedMemories = async (
    selectedEntries: MemoryEntry[],
    customPassphrase?: string
  ) => {
    if (selectedEntries.length === 0) return;
    const passphrase =
      (customPassphrase && customPassphrase.trim()) ||
      activeVaultPassphrase ||
      profile.voicePassphrase ||
      DEFAULT_VAULT_PASSPHRASE;
    const backup = await createEncryptedMemoryBackup(
      selectedEntries,
      passphrase,
      profile.creatorName
    );
    const dateStamp = new Date().toISOString().slice(0, 10);
    const blob = new Blob([JSON.stringify(backup, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `hayat-bond-backup-${dateStamp}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportSelectedCsv = (selectedEntries: MemoryEntry[]) => {
    if (selectedEntries.length === 0) return;
    const csvContent = formatMemoriesAsCsv(selectedEntries);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const blob = new Blob([csvContent], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `hayat-memories-${dateStamp}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportFullVaultJson = () => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    const payload = {
      exportedAt: new Date().toISOString(),
      encryption: "AES-GCM-256 · PBKDF2-SHA256",
      storageScope: "on-device-only",
      recordCount: encryptedRecords.length,
      records: encryptedRecords,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `hayat-encrypted-bond-vault-${dateStamp}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleWipeVault = async () => {
    clearLocalVault();
    const { key, entries, records } = await unlockAndLoadVault(
      DEFAULT_VAULT_PASSPHRASE,
      profile.creatorName
    );
    setVaultKey(key);
    setActiveVaultPassphrase(DEFAULT_VAULT_PASSPHRASE);
    setMemories(entries);
    setEncryptedRecords(records);
    setIsVaultLocked(false);
  };

  const handleSendPrompt = async (prompt: string) => {
    setErrorMessage(null);
    const speakerName = profile.isCreatorActive ? profile.creatorName : profile.guestName;
    const nowLabel = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    const userTurn: ChatTurn = {
      id: `turn-u-${Date.now()}`,
      role: "user",
      text: prompt,
      timestamp: nowLabel,
      speakerName,
      isCreator: profile.isCreatorActive,
    };

    setTurns((prev) => [...prev, userTurn]);
    setIsProcessing(true);

    // Local-first Gmail Privacy Guard intercept (never send raw email content to cloud LLM)
    const lowerPrompt = prompt.trim().toLowerCase();
    const wantsOpenGmail = /\b(gmail kholo|open gmail|launch gmail)\b/i.test(lowerPrompt);
    const wantsCheckGmail =
      /\b(email check|check email|unread email|latest.*email|gmail check|emails batao|inbox check)\b/i.test(
        lowerPrompt
      );

    if (wantsOpenGmail) {
      dispatchNativeAndroidAction({
        actionType: "app",
        openedApp: "Gmail",
        target: "Gmail",
      });
      setDevice((prev) => ({ ...prev, activeApp: "Gmail" }));
      setActiveTab("gmail");
      const preferred = resolveUserAddress(profile.addressConfig, currentEmotion);
      setTurns((prev) => [
        ...prev,
        {
          id: `turn-h-${Date.now()}`,
          role: "hayat",
          text: `${preferred}, Gmail khol rahi hoon — aap apna inbox aur Privacy Guard yahan dekh sakte hain.`,
          timestamp: nowLabel,
          speakerName: profile.assistantName,
          isCreator: true,
          language: "Hinglish",
          emotion: "warm",
          actionDetail: "Opened Gmail",
        },
      ]);
      setIsProcessing(false);
      return;
    }

    if (wantsCheckGmail) {
      const preferred = resolveUserAddress(profile.addressConfig, currentEmotion);
      const token = getGmailAccessToken();
      setActiveTab("gmail");

      if (!token) {
        setTurns((prev) => [
          ...prev,
          {
            id: `turn-h-${Date.now()}`,
            role: "hayat",
            text: `${preferred}, Gmail abhi connected nahi hai. Gmail panel mein "Sign in with Google" par click karo, main sirf safe emails padhke bata doongi.`,
            timestamp: nowLabel,
            speakerName: profile.assistantName,
            isCreator: true,
            language: "Hinglish",
            emotion: "warm",
          },
        ]);
        setIsProcessing(false);
        return;
      }

      try {
        const snapshot = await fetchGmailInboxSnapshot(token, {
          maxResults: 5,
          query: "is:unread",
        });
        const readable = snapshot.messages.filter((m) => !m.isSensitive);
        const topSubjects =
          readable.length > 0
            ? readable
                .slice(0, 3)
                .map((m) => `${m.from.split("<")[0].trim()}: "${m.subject}"`)
                .join(" · ")
            : "koi non-sensitive unread email nahi mila";
        const skippedNote =
          snapshot.skippedSensitiveCount > 0
            ? ` (${snapshot.skippedSensitiveCount} sensitive OTP/banking email Privacy Guard ne skip kiye)`
            : "";

        setTurns((prev) => [
          ...prev,
          {
            id: `turn-h-${Date.now()}`,
            role: "hayat",
            text: `${preferred}, ${snapshot.unreadCount} unread emails hain — ${topSubjects}${skippedNote}.`,
            timestamp: nowLabel,
            speakerName: profile.assistantName,
            isCreator: true,
            language: "Hinglish",
            emotion: "warm",
            actionDetail: `Checked Gmail (${snapshot.unreadCount} unread)`,
          },
        ]);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Gmail check failed.";
        setErrorMessage(msg);
      } finally {
        setIsProcessing(false);
      }
      return;
    }

    try {
      const enabledCaps: string[] = [];
      if (kitConfig.enableCalls) enabledCaps.push("calls");
      if (kitConfig.enableMessaging) enabledCaps.push("messages");
      if (kitConfig.enableSystemToggles) enabledCaps.push("system_toggles");
      if (kitConfig.enableAlarms) enabledCaps.push("alarms");
      if (kitConfig.enableAppLauncher) enabledCaps.push("app_launcher");
      if (kitConfig.enableEmotionTracking) enabledCaps.push("emotion_memory");

      const evolvedHayatState = evolveHayatInternalState(
        hayatState,
        prompt,
        currentEmotion
      );
      setHayatState(evolvedHayatState);

      const res = await fetch(getApiUrl("/api/hayat/interact"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userMessage: prompt,
          languagePreference: languageMode,
          pyaarBhariMode: profile.pyaarBhariMode,
          preferredAddress: resolveUserAddress(profile.addressConfig, currentEmotion),
          hayatInternalState: evolvedHayatState,
          voiceTonePreset: profile.voiceCustomization.tonePreset,
          voiceStyle: profile.voiceCustomization.customStylePrompt,
          activeIdentity: {
            isCreator: profile.isCreatorActive,
            speakerName,
            creatorName: profile.creatorName,
            creatorRelation: profile.creatorRelation,
            assistantName: profile.assistantName,
            wakeWord: profile.wakeWord,
          },
          recentMemories: isVaultLocked
            ? []
            : memories.slice(0, 8).map((m) => ({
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
          enabledCapabilities: enabledCaps,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to reach HAYAT server.");
      }

      const hayat = data as HayatInteractionResponse;
      setCurrentEmotion(hayat.detectedEmotion || "neutral");

      // Apply phone actions to live Android simulator & native APK bridge
      if (hayat.phoneAction?.executed) {
        const act = hayat.phoneAction;
        dispatchNativeAndroidAction({
          actionType: act.actionType,
          target: act.target,
          openedApp: act.openedApp,
          alarmTime: act.alarmTime,
        });
        setDevice((prev) => ({
          ...prev,
          wifi: typeof act.wifi === "boolean" ? act.wifi : prev.wifi,
          bluetooth: typeof act.bluetooth === "boolean" ? act.bluetooth : prev.bluetooth,
          dnd: typeof act.dnd === "boolean" ? act.dnd : prev.dnd,
          brightness: typeof act.brightness === "number" ? act.brightness : prev.brightness,
          alarmTime: act.alarmTime ? act.alarmTime : prev.alarmTime,
          activeApp: act.openedApp ? act.openedApp : prev.activeApp,
          activeRoutine: act.routineName ? act.routineName : prev.activeRoutine,
          lastCall:
            act.actionType === "call"
              ? { contact: act.target, time: nowLabel }
              : prev.lastCall,
          lastMessage:
            act.actionType === "message"
              ? {
                  recipient: act.target,
                  body: act.messageBody || act.detail,
                  time: nowLabel,
                }
              : prev.lastMessage,
        }));
      }

      const hayatTurn: ChatTurn = {
        id: `turn-h-${Date.now()}`,
        role: "hayat",
        text: hayat.replyText,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        speakerName: profile.assistantName,
        isCreator: hayat.creatorRecognized,
        language: hayat.detectedLanguage,
        emotion: hayat.detectedEmotion,
        actionDetail: hayat.phoneAction?.executed ? hayat.phoneAction.detail : undefined,
      };

      setTurns((prev) => [...prev, hayatTurn]);

      // Encrypt and store chronological memory locally if meaningful & vault unlocked
      if (kitConfig.enableEmotionTracking && hayat.memorySummary && !isVaultLocked) {
        await persistNewMemory({
          id: `mem-${Date.now()}`,
          timestamp: new Date().toISOString(),
          speaker: speakerName,
          isCreator: profile.isCreatorActive,
          emotion: hayat.detectedEmotion || "neutral",
          language: hayat.detectedLanguage || "Hinglish",
          text: hayat.memorySummary,
          actionTaken: hayat.phoneAction?.executed ? hayat.phoneAction.detail : undefined,
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not reach HAYAT backend.";
      if (msg.toLowerCase().includes("fetch") || msg.toLowerCase().includes("network") || msg.toLowerCase().includes("backend")) {
        const health = await checkBackendHealth();
        if (!health.ok) {
          setErrorMessage(`Could not reach HAYAT Gemini backend (${health.endpoint}). Check your internet connection.`);
        } else if (!health.geminiConfigured) {
          setErrorMessage("Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.");
        } else {
          setErrorMessage(msg);
        }
      } else {
        setErrorMessage(msg);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleToggleDeviceFlag = (flag: "wifi" | "bluetooth" | "dnd") => {
    setDevice((prev) => ({ ...prev, [flag]: !prev[flag] }));
  };

  const handleTogglePowerSaving = () => {
    setDevice((prev) => {
      if (!prev.powerSaving) {
        prePowerSaveSnapshotRef.current = {
          brightness: prev.brightness,
          bluetooth: prev.bluetooth,
        };
        return {
          ...prev,
          powerSaving: true,
          brightness: Math.min(prev.brightness, 45),
          bluetooth: false,
        };
      }
      const snapshot = prePowerSaveSnapshotRef.current;
      prePowerSaveSnapshotRef.current = null;
      return {
        ...prev,
        powerSaving: false,
        brightness: snapshot ? snapshot.brightness : 78,
        bluetooth: snapshot ? snapshot.bluetooth : true,
      };
    });
  };

  const handleRunMacro = (macro: AutomationMacro) => {
    const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    setDevice((prev) => ({
      ...prev,
      ...macro.changes,
    }));
    setMacros((prev) =>
      prev.map((m) => (m.id === macro.id ? { ...m, lastRun: timeStr } : m))
    );
    setTurns((prev) => [
      ...prev,
      {
        id: `turn-macro-${Date.now()}`,
        role: "hayat",
        text: `${macro.name} routine executed on Android device.`,
        timestamp: timeStr,
        speakerName: profile.assistantName,
        isCreator: profile.isCreatorActive,
        language: "System",
        actionDetail: macro.description,
      },
    ]);
  };

  const handleVoiceCustomizationChange = (patch: Partial<VoiceCustomization>) => {
    const mergeVoice = (prevConfig: VoiceCustomization): VoiceCustomization => {
      const next: VoiceCustomization = {
        ...prevConfig,
        ...patch,
      };
      if (next.fixedFemaleVoice) {
        next.voiceName = FIXED_FEMALE_VOICE_NAME;
        if (patch.fixedFemaleVoice === true && !next.customStylePrompt.toLowerCase().includes("female")) {
          next.customStylePrompt = FIXED_FEMALE_VOICE_STYLE;
        }
      }
      return next;
    };

    setProfile((prev) => {
      const nextVoiceConfig = mergeVoice(prev.voiceCustomization);
      return {
        ...prev,
        voiceName: nextVoiceConfig.voiceName,
        voiceCustomization: nextVoiceConfig,
      };
    });
    setKitConfig((prev) => {
      const nextVoiceConfig = mergeVoice(prev.voiceCustomization);
      return {
        ...prev,
        voiceName: nextVoiceConfig.voiceName,
        voiceCustomization: nextVoiceConfig,
      };
    });
  };

  const handleTogglePyaarBhariMode = () => {
    const nextEnabled = !profile.pyaarBhariMode;
    setProfile((prev) => {
      const nextPreset = nextEnabled
        ? "pyaar-bhari"
        : prev.voiceCustomization.tonePreset === "pyaar-bhari"
        ? "crisp-assistant"
        : prev.voiceCustomization.tonePreset;
      return {
        ...prev,
        pyaarBhariMode: nextEnabled,
        voiceCustomization: {
          ...prev.voiceCustomization,
          tonePreset: nextPreset,
          customStylePrompt: getPresetPrompt(nextPreset),
        },
      };
    });
    setKitConfig((prev) => {
      const nextPreset = nextEnabled
        ? "pyaar-bhari"
        : prev.voiceCustomization.tonePreset === "pyaar-bhari"
        ? "crisp-assistant"
        : prev.voiceCustomization.tonePreset;
      return {
        ...prev,
        pyaarBhariMode: nextEnabled,
        voiceCustomization: {
          ...prev.voiceCustomization,
          tonePreset: nextPreset,
          customStylePrompt: getPresetPrompt(nextPreset),
        },
      };
    });
  };

  const handlePinMessageToMemory = async (turn: ChatTurn) => {
    if (turn.pinnedToMemory) return;
    if (!vaultKey || isVaultLocked) {
      setErrorMessage("Unlock the local Bond Vault to pin messages to encrypted memory.");
      return;
    }

    const entry: MemoryEntry = {
      id: `mem-pin-${Date.now()}`,
      timestamp: new Date().toISOString(),
      speaker: turn.speakerName,
      isCreator: turn.isCreator,
      emotion: turn.emotion || currentEmotion || "warm",
      language: turn.language || "Hinglish",
      text: turn.text,
      actionTaken: "Pinned from chat (Yeh yaad rakhu)",
      pinned: true,
    };

    await persistNewMemory(entry);
    setTurns((prev) =>
      prev.map((item) =>
        item.id === turn.id ? { ...item, pinnedToMemory: true } : item
      )
    );
  };

  const handleResetHayatMood = () => {
    const fresh = createDefaultHayatState();
    saveHayatInternalState(fresh);
    setHayatState(fresh);
  };

  const handleMarkProactiveFeelingSeen = () => {
    const next: HayatInternalState = {
      ...hayatState,
      proactiveSentDate: toLocalDayKey(),
    };
    saveHayatInternalState(next);
    setHayatState(next);
  };

  const handleUpdateAddressConfig = (patch: Partial<AddressConfig>) => {
    setProfile((prev) => {
      const nextAddress: AddressConfig = {
        ...prev.addressConfig,
        ...patch,
      };
      saveAddressConfig(nextAddress);
      return { ...prev, addressConfig: nextAddress };
    });
    setKitConfig((prev) => ({
      ...prev,
      addressConfig: {
        ...prev.addressConfig,
        ...patch,
      },
    }));
  };

  const handleApplyKitToLive = () => {
    const nextVoiceName = kitConfig.voiceCustomization.fixedFemaleVoice
      ? FIXED_FEMALE_VOICE_NAME
      : kitConfig.voiceName;
    saveAddressConfig(kitConfig.addressConfig);
    setProfile((prev) => ({
      ...prev,
      assistantName: kitConfig.assistantName.trim() || "HAYAT",
      wakeWord: kitConfig.wakeWord.trim() || "Hey Hayat",
      creatorName: kitConfig.creatorName.trim() || "Arjun",
      voicePassphrase: kitConfig.creatorPassphrase,
      pyaarBhariMode: kitConfig.pyaarBhariMode,
      addressConfig: { ...kitConfig.addressConfig },
      voiceName: nextVoiceName,
      voiceCustomization: { ...kitConfig.voiceCustomization, voiceName: nextVoiceName },
    }));
    setLanguageMode(kitConfig.bilingualMode);
    setKitApplied(true);
    setTimeout(() => setKitApplied(false), 2500);
  };

  const handleLiveActionExecuted = (args: {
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
  }) => {
    const nowLabel = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    if (args.detectedEmotion) {
      setCurrentEmotion(args.detectedEmotion);
    }
    dispatchNativeAndroidAction({
      actionType: args.actionType,
      target: args.target,
      openedApp: args.openedApp,
      alarmTime: args.alarmTime,
    });
    setDevice((prev) => ({
      ...prev,
      wifi: typeof args.wifi === "boolean" ? args.wifi : prev.wifi,
      bluetooth: typeof args.bluetooth === "boolean" ? args.bluetooth : prev.bluetooth,
      dnd: typeof args.dnd === "boolean" ? args.dnd : prev.dnd,
      brightness: typeof args.brightness === "number" ? args.brightness : prev.brightness,
      alarmTime: args.alarmTime || prev.alarmTime,
      activeApp: args.openedApp || prev.activeApp,
      activeRoutine: args.routineName || prev.activeRoutine,
      lastCall:
        args.actionType === "call" && args.target
          ? { contact: args.target, time: nowLabel }
          : prev.lastCall,
      lastMessage:
        args.actionType === "message" && args.target
          ? { recipient: args.target, body: args.messageBody || args.detail || "", time: nowLabel }
          : prev.lastMessage,
    }));

    if (args.memorySummary && !isVaultLocked) {
      void persistNewMemory({
        id: `mem-live-${Date.now()}`,
        timestamp: new Date().toISOString(),
        speaker: profile.isCreatorActive ? profile.creatorName : profile.guestName,
        isCreator: profile.isCreatorActive,
        emotion: args.detectedEmotion || currentEmotion,
        language: "Gemini Live",
        text: args.memorySummary,
        actionTaken: args.detail,
      });
    }
  };

  const navigateToPanel = (tab: WorkspaceTab) => {
    setActiveTab(tab);
    const el = document.getElementById("workspace-panel");
    if (el && window.innerWidth < 1024) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <div className="min-h-screen bg-[#090D14] text-[#F1F5F9] flex flex-col">
      {/* Top Bar Contract: Zone 1 Wordmark — Zone 2 Nav Links — Zone 3 Primary Action */}
      <header className="sticky top-0 z-30 bg-[#090D14]/90 backdrop-blur-md border-b border-white/[0.08]">
        <div className="max-w-[1380px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#assistant-studio"
            className="text-xl font-bold tracking-tight text-slate-100 font-display whitespace-nowrap shrink-0"
          >
            HAYAT
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-400">
            <button
              type="button"
              onClick={() => navigateToPanel("studio3d")}
              className={`hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === "studio3d" ? "text-cyan-300" : ""
              }`}
            >
              3D Studio
            </button>
            <button
              type="button"
              onClick={() => navigateToPanel("gmail")}
              className={`hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === "gmail" ? "text-cyan-300" : ""
              }`}
            >
              Gmail
            </button>
            <button
              type="button"
              onClick={() => navigateToPanel("journal")}
              className={`hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === "journal" ? "text-cyan-300" : ""
              }`}
            >
              Memory Vault
            </button>
            <button
              type="button"
              onClick={() => navigateToPanel("automations")}
              className={`hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === "automations" ? "text-cyan-300" : ""
              }`}
            >
              Automations
            </button>
            <button
              type="button"
              onClick={() => navigateToPanel("buildkit")}
              className={`hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === "buildkit" ? "text-cyan-300" : ""
              }`}
            >
              NEON Build Kit
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            {(() => {
              const clampedSeconds = Math.max(0, secondsUntilAutoLock);
              const mins = Math.floor(clampedSeconds / 60);
              const secs = clampedSeconds % 60;
              const formattedTimer = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
              const progressRatio = isVaultLocked
                ? 0
                : Math.min(1, Math.max(0, clampedSeconds / totalAutoLockSeconds));
              const ringRadius = 7;
              const ringCircumference = 2 * Math.PI * ringRadius;
              const ringOffset = ringCircumference * (1 - progressRatio);
              const isExpiringSoon = !isVaultLocked && clampedSeconds <= 60;

              return (
                <div
                  title={
                    isVaultLocked
                      ? "Bond Vault is sealed locally"
                      : `Vault automatically locks after ${kitConfig.autoLockMinutes}m of inactivity`
                  }
                  aria-label={
                    isVaultLocked
                      ? "Vault locked"
                      : `Auto-lock countdown ${formattedTimer}`
                  }
                  className={`min-h-[40px] px-3 py-1.5 rounded-xl border flex items-center gap-2 text-xs whitespace-nowrap shrink-0 ${
                    isVaultLocked
                      ? "bg-[#111827] border-white/[0.08] text-slate-400"
                      : isExpiringSoon
                      ? "bg-amber-400/10 border-amber-400/35 text-amber-200"
                      : "bg-[#111827] border-white/[0.08] text-slate-200"
                  }`}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 18 18"
                    className="-rotate-90 shrink-0"
                    aria-hidden="true"
                  >
                    <circle
                      cx="9"
                      cy="9"
                      r={ringRadius}
                      fill="none"
                      stroke="rgba(255, 255, 255, 0.12)"
                      strokeWidth="2"
                    />
                    <circle
                      cx="9"
                      cy="9"
                      r={ringRadius}
                      fill="none"
                      stroke={
                        isVaultLocked
                          ? "#64748B"
                          : isExpiringSoon
                          ? "#FBBF24"
                          : "#22D3EE"
                      }
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                    />
                  </svg>
                  <span className="hidden sm:inline text-slate-400">
                    {isVaultLocked ? "Vault Sealed" : "Auto-lock"}
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    {isVaultLocked ? "00:00" : formattedTimer}
                  </span>
                </div>
              );
            })()}

            <button
              type="button"
              onClick={() => {
                if (isVaultLocked) {
                  navigateToPanel("journal");
                } else {
                  handleLockVault();
                }
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-cyan-400 text-[#090D14] hover:bg-cyan-300 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              {isVaultLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              <span>{isVaultLocked ? "Unlock Vault" : "Lock Vault"}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Studio Workspace */}
      <main id="assistant-studio" className="flex-1 max-w-[1380px] w-full mx-auto px-6 py-8">
        {/* Editorial Intro Strip */}
        <section className="pb-8 border-b border-white/[0.08] flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-3xl">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-100 font-display text-balance">
              Personal Android AI with Creator Recognition and Encrypted Edge Memory
            </h1>
            <p className="mt-2.5 text-base text-slate-400 leading-relaxed max-w-2xl">
              Speak to {profile.assistantName} in Hindi, Hinglish, or English to run Android phone actions, verify its creator, and log timestamped emotional memories sealed locally with AES-GCM encryption.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400 font-mono tabular-nums shrink-0">
            <span>Local AES-GCM-256 Vault</span>
            <span aria-hidden="true">·</span>
            <span>Hindi &amp; Hinglish Voice</span>
            <span aria-hidden="true">·</span>
            <span>{encryptedRecords.length} Sealed Memories</span>
          </div>
        </section>

        {/* Two-Column Studio Grid: Android Simulator + Contextual Workbench */}
        <div className="mt-8 grid lg:grid-cols-[440px_1fr] gap-8 items-start">
          {/* Left Focal Anchor: Interactive Android Device Simulator */}
          <section aria-label="Interactive Android Assistant Simulator" className="space-y-6">
            <AndroidAssistantDevice
              profile={profile}
              device={device}
              permissions={permissions}
              turns={turns}
              recentMemories={memories}
              languageMode={languageMode}
              currentEmotion={currentEmotion}
              hayatState={hayatState}
              isProcessing={isProcessing}
              voiceEnabled={voiceEnabled}
              errorMessage={errorMessage}
              onLanguageChange={setLanguageMode}
              onVoiceNameChange={(voiceName: GeminiVoiceName) => {
                handleVoiceCustomizationChange({ voiceName });
              }}
              onVoiceCustomizationChange={handleVoiceCustomizationChange}
              onToggleSpeakerIdentity={(isCreator) =>
                setProfile((prev) => ({ ...prev, isCreatorActive: isCreator }))
              }
              onTogglePyaarBhariMode={handleTogglePyaarBhariMode}
              onPinMessageToMemory={handlePinMessageToMemory}
              onResetHayatMood={handleResetHayatMood}
              onMarkProactiveFeelingSeen={handleMarkProactiveFeelingSeen}
              onUpdateAddressConfig={handleUpdateAddressConfig}
              onToggleVoice={() => setVoiceEnabled((v) => !v)}
              onSendPrompt={handleSendPrompt}
              onToggleDeviceFlag={handleToggleDeviceFlag}
              onLiveTranscriptTurn={(turn) => setTurns((prev) => [...prev, turn])}
              onLiveActionExecuted={handleLiveActionExecuted}
            />

            <BatteryHealthWidget
              battery={device.battery}
              powerSaving={device.powerSaving}
              brightness={device.brightness}
              bluetooth={device.bluetooth}
              onTogglePowerSaving={handleTogglePowerSaving}
              onBatteryChange={(battery) =>
                setDevice((prev) => ({ ...prev, battery }))
              }
            />
          </section>

          {/* Right Studio Column: Segmented Tabs & Active Module */}
          <section id="workspace-panel" className="space-y-5 min-w-0">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#111827] rounded-xl border border-white/[0.08] w-fit">
              <button
                type="button"
                onClick={() => setActiveTab("studio3d")}
                className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === "studio3d"
                    ? "bg-cyan-400/15 text-cyan-200 border border-cyan-400/30"
                    : "text-slate-400 hover:text-slate-200 border border-transparent"
                }`}
              >
                3D Companion Studio
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("gmail")}
                className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === "gmail"
                    ? "bg-cyan-400/15 text-cyan-200 border border-cyan-400/30"
                    : "text-slate-400 hover:text-slate-200 border border-transparent"
                }`}
              >
                Gmail
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("journal")}
                className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === "journal"
                    ? "bg-cyan-400/15 text-cyan-200 border border-cyan-400/30"
                    : "text-slate-400 hover:text-slate-200 border border-transparent"
                }`}
              >
                Bond Journal &amp; Creator
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("automations")}
                className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === "automations"
                    ? "bg-cyan-400/15 text-cyan-200 border border-cyan-400/30"
                    : "text-slate-400 hover:text-slate-200 border border-transparent"
                }`}
              >
                Phone Automations
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("buildkit")}
                className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === "buildkit"
                    ? "bg-cyan-400/15 text-cyan-200 border border-cyan-400/30"
                    : "text-slate-400 hover:text-slate-200 border border-transparent"
                }`}
              >
                NEON AI Build Kit
              </button>
            </div>

            {activeTab === "studio3d" && (
              <Hayat3DStage
                assistantName={profile.assistantName}
                phase={isProcessing ? "thinking" : "idle"}
                emotion={currentEmotion}
                hayatMood={hayatState.mood}
                pyaarBhariMode={profile.pyaarBhariMode}
                isCreator={profile.isCreatorActive}
                device={device}
              />
            )}

            {activeTab === "gmail" && (
              <GmailWorkspacePanel
                assistantName={profile.assistantName}
                preferredAddress={resolveUserAddress(profile.addressConfig, currentEmotion)}
                onSpeakLocalSummary={(summaryText) => {
                  const now = new Date().toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  });
                  setTurns((prev) => [
                    ...prev,
                    {
                      id: `turn-h-${Date.now()}`,
                      role: "hayat",
                      text: summaryText,
                      timestamp: now,
                      speakerName: profile.assistantName,
                      isCreator: true,
                      language: "Hinglish",
                      emotion: "warm",
                      actionDetail: "Gmail Summary Readout",
                    },
                  ]);
                }}
              />
            )}

            {activeTab === "journal" && (
              <BondJournalVault
                profile={profile}
                entries={memories}
                encryptedRecords={encryptedRecords}
                isLocked={isVaultLocked}
                vaultError={vaultError}
                onUnlockVault={handleUnlockVault}
                onLockVault={handleLockVault}
                onRekeyVault={handleRekeyVault}
                onAddMemory={handleAddMemory}
                onDeleteMemory={handleDeleteMemory}
                onExportSelectedMemories={handleExportSelectedMemories}
                onExportSelectedCsv={handleExportSelectedCsv}
                onExportFullVaultJson={handleExportFullVaultJson}
                onWipeVault={handleWipeVault}
                onUpdateCreatorProfile={(patch) =>
                  setProfile((prev) => ({ ...prev, ...patch }))
                }
              />
            )}

            {activeTab === "automations" && (
              <AutomationWorkbench
                device={device}
                permissions={permissions}
                macros={macros}
                onRunMacro={handleRunMacro}
                onTogglePowerSaving={handleTogglePowerSaving}
                onBrightnessChange={(value) =>
                  setDevice((prev) => ({ ...prev, brightness: value }))
                }
                onAlarmChange={(time) =>
                  setDevice((prev) => ({ ...prev, alarmTime: time }))
                }
                onLaunchApp={(appName) => {
                  dispatchNativeAndroidAction({ actionType: "app", openedApp: appName, target: appName });
                  setDevice((prev) => ({ ...prev, activeApp: appName }));
                }}
                onUpdatePermissions={(patch) =>
                  setPermissions((prev) => ({ ...prev, ...patch }))
                }
                onUpdateSetupWizard={(patch: Partial<AndroidHardLimitSetupState>) =>
                  setPermissions((prev) => {
                    const nextWizard: AndroidHardLimitSetupState = {
                      ...prev.setupWizard,
                      ...patch,
                    };
                    saveSetupWizardState(nextWizard);
                    return {
                      ...prev,
                      microphone: nextWizard.microphone,
                      setupWizard: nextWizard,
                    };
                  })
                }
                onEnableAllPermissions={() =>
                  setPermissions((prev) => ({
                    ...prev,
                    autoGrantAll: true,
                    microphone: true,
                    wakeLockNoSleep: true,
                    disableAudioAutoGain: true,
                    calls: true,
                    messaging: true,
                    alarms: true,
                    systemToggles: true,
                    appLauncher: true,
                    setupWizard: {
                      ...prev.setupWizard,
                      microphone: true,
                    },
                  }))
                }
              />
            )}

            {activeTab === "buildkit" && (
              <NeonBuildKitStudio
                config={kitConfig}
                onChangeConfig={(patch) =>
                  setKitConfig((prev) => ({ ...prev, ...patch }))
                }
                onApplyToLiveAssistant={handleApplyKitToLive}
                appliedSuccess={kitApplied}
              />
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
