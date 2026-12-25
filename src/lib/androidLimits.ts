import type { AndroidHardLimitSetupState, AndroidSetupStepId } from "../types/hayat";

export interface AndroidSetupStepSpec {
  id: AndroidSetupStepId;
  title: string;
  permissionLabel: string;
  settingsAction: string;
  whyManual: string;
  whatItUnlocks: string;
  gracefulFallback: string;
}

export const ANDROID_SETUP_STEPS: AndroidSetupStepSpec[] = [
  {
    id: "microphone",
    title: "Microphone",
    permissionLabel: "RECORD_AUDIO",
    settingsAction: "Settings.ACTION_APPLICATION_DETAILS_SETTINGS",
    whyManual: "Runtime user consent required by Android security model; cannot auto-grant.",
    whatItUnlocks: "Wake word foreground listening & STT → LLM → TTS loop.",
    gracefulFallback: "Text input chat remains active if mic is denied.",
  },
  {
    id: "accessibility",
    title: "Accessibility Service",
    permissionLabel: "BIND_ACCESSIBILITY_SERVICE",
    settingsAction: "Settings.ACTION_ACCESSIBILITY_SETTINGS",
    whyManual: "Highest-sensitivity Android permission; user must manually toggle in Settings.",
    whatItUnlocks: "Optional UI automation taps inside third-party apps.",
    gracefulFallback: "Gracefully degrades to Intent-based dial/alarm & wa.me deep links (zero crash).",
  },
  {
    id: "notification_access",
    title: "Notification Access",
    permissionLabel: "BIND_NOTIFICATION_LISTENER_SERVICE",
    settingsAction: "Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS",
    whyManual: "Privacy boundary prevents apps from silently reading other apps' messages.",
    whatItUnlocks: "Reads incoming WhatsApp/SMS notifications hands-free via NotificationListener.",
    gracefulFallback: "HAYAT skips unread notification readout and relies on direct voice queries.",
  },
  {
    id: "overlay",
    title: "Overlay (Display Over Apps)",
    permissionLabel: "SYSTEM_ALERT_WINDOW",
    settingsAction: "Settings.ACTION_MANAGE_OVERLAY_PERMISSION",
    whyManual: "Tapjacking prevention blocks silent drawing over other applications.",
    whatItUnlocks: "Floating HAYAT orb above other apps while multitasking.",
    gracefulFallback: "Orb stays inside the HAYAT app window and persistent notification.",
  },
  {
    id: "battery",
    title: "Unrestricted Battery",
    permissionLabel: "IGNORE_BATTERY_OPTIMIZATIONS",
    settingsAction: "Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS",
    whyManual: "Doze mode & OEM battery savers require explicit user exemption.",
    whatItUnlocks: "Prevents Xiaomi/Realme/Oppo/Vivo from killing wake-word foreground service.",
    gracefulFallback: "Uses WorkManager + AlarmManager.setExactAndAllowWhileIdle() for critical alerts.",
  },
];

export interface HardLimitRow {
  feature: string;
  reason: string;
  category: "blocked_by_design" | "allowed_after_opt_in";
}

export const ANDROID_HARD_LIMITS: HardLimitRow[] = [
  {
    feature: "Auto-grant Permissions / Accessibility / Notification Access",
    reason: "Android security model & privacy sandbox — bypassing triggers Play Store rejection / malware flags.",
    category: "blocked_by_design",
  },
  {
    feature: "Silent Overlay, Boot Auto-Start, or Battery Exemption",
    reason: "Tapjacking prevention, Doze protection, and Xiaomi/Realme/Oppo/Vivo OEM background locks.",
    category: "blocked_by_design",
  },
  {
    feature: "Force Default SMS/Dialer, DND Admin, or Android 10+ Call Recording",
    reason: "RoleManager & system-level restrictions block background capture without explicit user role selection.",
    category: "blocked_by_design",
  },
  {
    feature: "Silent WhatsApp/Instagram Background Sending",
    reason: "WhatsApp UI changes break Accessibility; reliable policy-safe route is wa.me deep link (1-tap user send).",
    category: "blocked_by_design",
  },
  {
    feature: "Wake Word + STT → LLM → TTS Loop (Foreground Mic)",
    reason: "Runs continuously once RECORD_AUDIO + Foreground Service notification are approved.",
    category: "allowed_after_opt_in",
  },
  {
    feature: "Intent Actions (ACTION_DIAL, SET_ALARM, Open App, wa.me Deep Links)",
    reason: "Works reliably even WITHOUT Accessibility Service enabled (graceful degradation).",
    category: "allowed_after_opt_in",
  },
  {
    feature: "NotificationListener Readout, AES-GCM Memory Vault & Boot/WorkManager",
    reason: "Fully automatic once Notification Access & RECEIVE_BOOT_COMPLETED / Autostart are enabled once.",
    category: "allowed_after_opt_in",
  },
];

export type OemVendorId = "xiaomi" | "realme" | "oppo" | "vivo" | "stock";

export interface OemKeepAliveGuide {
  id: OemVendorId;
  label: string;
  autostartPath: string;
  batteryPath: string;
  extraTip: string;
}

export const OEM_KEEP_ALIVE_GUIDES: OemKeepAliveGuide[] = [
  {
    id: "xiaomi",
    label: "Xiaomi / MIUI / HyperOS",
    autostartPath: "Security → Permissions → Background Autostart → Enable HAYAT",
    batteryPath: "App Info → Battery Saver → Select 'No restrictions'",
    extraTip: "Recents screen mein HAYAT card ko long-press karke Lock icon tap karo.",
  },
  {
    id: "realme",
    label: "Realme / realme UI",
    autostartPath: "App Management → HAYAT → Battery Usage → Allow Auto-launch",
    batteryPath: "Enable 'Allow background activity' & disable 'Optimize battery use'",
    extraTip: "Recents menu mein three-dots → Lock tap karo taaki OS kill na kare.",
  },
  {
    id: "oppo",
    label: "Oppo / ColorOS",
    autostartPath: "Settings → Apps → App Management → HAYAT → Allow Auto-launch",
    batteryPath: "Battery Usage → Enable 'Allow background activity' + 'Allow foreground activity'",
    extraTip: "Phone Manager → Privacy Permissions → Startup Manager ON rakho.",
  },
  {
    id: "vivo",
    label: "Vivo / FuntouchOS",
    autostartPath: "iManager → App Manager → Autostart → Enable HAYAT",
    batteryPath: "Settings → Battery → Background Power Consumption → 'High background power usage'",
    extraTip: "Recents drawer mein neeche swipe ya lock icon se pin karo.",
  },
  {
    id: "stock",
    label: "Pixel / Stock Android",
    autostartPath: "RECEIVE_BOOT_COMPLETED works automatically once app is opened once",
    batteryPath: "App Info → App battery usage → Unrestricted",
    extraTip: "Quick Settings Tile add karke 1 tap se HAYAT toggle kar sakte ho.",
  },
];

export const DEFAULT_SETUP_WIZARD_STATE: AndroidHardLimitSetupState = {
  microphone: true,
  accessibility: false,
  notification_access: false,
  overlay: false,
  battery: true,
  quickTileEnabled: true,
  oemAutostartConfirmed: false,
};

const SETUP_STORAGE_KEY = "hayat_android_setup_wizard_v1";

export function loadSetupWizardState(): AndroidHardLimitSetupState {
  const native = getNativeBridge();
  if (native?.getSetupStatusJson) {
    try {
      const parsed = JSON.parse(native.getSetupStatusJson()) as Partial<AndroidHardLimitSetupState>;
      return { ...DEFAULT_SETUP_WIZARD_STATE, ...parsed };
    } catch {
      // Fall back to localStorage
    }
  }
  if (typeof window === "undefined") return { ...DEFAULT_SETUP_WIZARD_STATE };
  try {
    const raw = window.localStorage.getItem(SETUP_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETUP_WIZARD_STATE };
    const parsed = JSON.parse(raw) as Partial<AndroidHardLimitSetupState>;
    return { ...DEFAULT_SETUP_WIZARD_STATE, ...parsed };
  } catch {
    return { ...DEFAULT_SETUP_WIZARD_STATE };
  }
}

export function saveSetupWizardState(state: AndroidHardLimitSetupState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SETUP_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

export function countActiveSetupSteps(state: AndroidHardLimitSetupState): number {
  return ANDROID_SETUP_STEPS.filter((step) => state[step.id]).length;
}

/**
 * Policy-safe WhatsApp deep link (official wa.me format).
 * Pre-fills the message and lets the user tap Send reliably without fragile Accessibility UI hacks.
 */
export function buildWhatsAppDeepLink(message: string, phoneNumber?: string): string {
  const cleanDigits = (phoneNumber || "").replace(/[^0-9]/g, "");
  const encodedText = encodeURIComponent(message.trim());
  if (cleanDigits.length >= 7) {
    return `https://wa.me/${cleanDigits}?text=${encodedText}`;
  }
  return `https://wa.me/?text=${encodedText}`;
}

export interface HayatNativeBridge {
  getSetupStatusJson?: () => string;
  openSystemSetting?: (stepId: string) => void;
  openOemAutostart?: () => void;
  openWhatsAppDeepLink?: (url: string) => void;
  openApp?: (appName: string) => string;
  dialTarget?: (target: string) => boolean;
  setAlarm?: (alarmTime: string) => boolean;
  getActionDiagnosticsJson?: () => string;
}

export const ANDROID_KNOWN_PACKAGES: Record<string, string> = {
  whatsapp: "com.whatsapp",
  "whatsapp business": "com.whatsapp.w4b",
  instagram: "com.instagram.android",
  youtube: "com.google.android.youtube",
  chrome: "com.android.chrome",
  browser: "com.android.chrome",
  gmail: "com.google.android.gm",
  spotify: "com.spotify.music",
  maps: "com.google.android.apps.maps",
  "google maps": "com.google.android.apps.maps",
  camera: "com.android.camera",
  phone: "com.android.dialer",
  dialer: "com.android.dialer",
  settings: "com.android.settings",
  telegram: "org.telegram.messenger",
  facebook: "com.facebook.katana",
  snapchat: "com.snapchat.android",
  paytm: "net.one97.paytm",
  phonepe: "com.phonepe.app",
  "google pay": "com.google.android.apps.nbu.paisa.user",
  gpay: "com.google.android.apps.nbu.paisa.user",
};

export function resolveKnownPackage(appName: string): string | null {
  const key = appName.toLowerCase().trim();
  return ANDROID_KNOWN_PACKAGES[key] ?? null;
}

export function dispatchNativeAndroidAction(action: {
  actionType?: string;
  target?: string;
  openedApp?: string | null;
  alarmTime?: string | null;
}): void {
  const bridge = getNativeBridge();
  if (!bridge) return;

  if ((action.actionType === "app" || action.openedApp) && (action.openedApp || action.target)) {
    bridge.openApp?.(action.openedApp || action.target || "");
  } else if (action.actionType === "call" && action.target) {
    bridge.dialTarget?.(action.target);
  } else if ((action.actionType === "alarm" || action.alarmTime) && action.alarmTime) {
    bridge.setAlarm?.(action.alarmTime);
  }
}

export function getNativeBridge(): HayatNativeBridge | null {
  if (typeof window === "undefined") return null;
  const win = window as Window & { HayatNative?: HayatNativeBridge };
  return win.HayatNative ?? null;
}

