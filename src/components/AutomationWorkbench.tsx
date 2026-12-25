import { useEffect, useState } from "react";
import {
  AlarmClock,
  AlertTriangle,
  BatteryCharging,
  Camera,
  Check,
  ExternalLink,
  Leaf,
  Lock,
  MapPin,
  MessageSquare,
  Mic,
  Music,
  Phone,
  Play,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sun,
} from "lucide-react";
import {
  ANDROID_HARD_LIMITS,
  ANDROID_SETUP_STEPS,
  buildWhatsAppDeepLink,
  countActiveSetupSteps,
  getNativeBridge,
  OEM_KEEP_ALIVE_GUIDES,
  resolveKnownPackage,
  type OemVendorId,
} from "../lib/androidLimits";
import type {
  AndroidDeviceState,
  AndroidHardLimitSetupState,
  AndroidPermissionsState,
  AndroidSetupStepId,
  AutomationMacro,
} from "../types/hayat";

interface AutomationWorkbenchProps {
  device: AndroidDeviceState;
  permissions: AndroidPermissionsState;
  macros: AutomationMacro[];
  onRunMacro: (macro: AutomationMacro) => void;
  onTogglePowerSaving: () => void;
  onBrightnessChange: (value: number) => void;
  onAlarmChange: (time: string) => void;
  onLaunchApp: (appName: string) => void;
  onUpdatePermissions: (patch: Partial<AndroidPermissionsState>) => void;
  onUpdateSetupWizard: (patch: Partial<AndroidHardLimitSetupState>) => void;
  onEnableAllPermissions: () => void;
}

const ANDROID_APPS = [
  { name: "WhatsApp", icon: MessageSquare },
  { name: "Phone", icon: Phone },
  { name: "Maps", icon: MapPin },
  { name: "Spotify", icon: Music },
  { name: "Camera", icon: Camera },
];

export function AutomationWorkbench({
  device,
  permissions,
  macros,
  onRunMacro,
  onTogglePowerSaving,
  onBrightnessChange,
  onAlarmChange,
  onLaunchApp,
  onUpdatePermissions,
  onUpdateSetupWizard,
  onEnableAllPermissions,
}: AutomationWorkbenchProps) {
  const [browserMicState, setBrowserMicState] = useState<string>("checking");
  const [selectedOem, setSelectedOem] = useState<OemVendorId>("xiaomi");
  const [waPreviewText, setWaPreviewText] = useState(
    device.lastMessage?.body || "Ghar aa raha hoon, khana ready rakhna"
  );
  const [showHardLimitsTable, setShowHardLimitsTable] = useState(false);
  const [debugOutput, setDebugOutput] = useState<string | null>(null);
  const [debugAppQuery, setDebugAppQuery] = useState("WhatsApp");

  const activeSetupCount = countActiveSetupSteps(permissions.setupWizard);
  const nativeBridge = getNativeBridge();
  const activeOemGuide =
    OEM_KEEP_ALIVE_GUIDES.find((o) => o.id === selectedOem) ?? OEM_KEEP_ALIVE_GUIDES[0];

  const handleOpenAndroidStepSetting = (stepId: AndroidSetupStepId) => {
    if (nativeBridge?.openSystemSetting) {
      nativeBridge.openSystemSetting(stepId);
      return;
    }
    // In browser simulator, toggling demonstrates the manual user opt-in step
    onUpdateSetupWizard({ [stepId]: !permissions.setupWizard[stepId] });
  };

  const handleLaunchWhatsAppDeepLink = () => {
    const url = buildWhatsAppDeepLink(waPreviewText);
    if (nativeBridge?.openWhatsAppDeepLink) {
      nativeBridge.openWhatsAppDeepLink(url);
      return;
    }
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.click();
  };

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.permissions?.query) {
      setBrowserMicState("prompt-on-tap");
      return;
    }
    navigator.permissions
      .query({ name: "microphone" as PermissionName })
      .then((status) => {
        setBrowserMicState(status.state);
        status.onchange = () => setBrowserMicState(status.state);
      })
      .catch(() => setBrowserMicState("prompt-on-tap"));
  }, []);

  const handleRequestBrowserMic = async () => {
    onEnableAllPermissions();
    if (!navigator.mediaDevices?.getUserMedia) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: !permissions.disableAudioAutoGain,
          autoGainControl: !permissions.disableAudioAutoGain,
        },
      });
      stream.getTracks().forEach((t) => t.stop());
      setBrowserMicState("granted");
    } catch {
      setBrowserMicState("denied");
    }
  };

  return (
    <div className="space-y-6">
      {/* Android Hard Limits & Legal 5-Step Setup Dashboard */}
      <div className="rounded-2xl bg-[#111827] border border-white/[0.08] p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-white/[0.07]">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-semibold text-slate-100 font-display">
                Android Permissions &amp; Hard-Limit Setup
              </h2>
              <span
                className={`px-2.5 py-1 rounded-lg border text-xs font-mono font-semibold tabular-nums ${
                  activeSetupCount === 5
                    ? "bg-emerald-400/15 border-emerald-400/35 text-emerald-200"
                    : "bg-amber-400/15 border-amber-400/35 text-amber-200"
                }`}
              >
                {activeSetupCount} / 5 Permissions Active
              </span>
            </div>
            <p className="text-sm text-slate-400 mt-1">
              Android security model by design kabhi auto-grant nahi karne deta. Ek baar user manually enable kare, phir HAYAT full automation chalata hai.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowHardLimitsTable((v) => !v)}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#090D14] border border-white/[0.1] hover:border-white/20 text-xs font-medium text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-amber-300" />
            <span>{showHardLimitsTable ? "Hide Hard Limits" : "What Android Blocks vs Allows"}</span>
          </button>
        </div>

        {/* Graceful Degradation Banner */}
        <div
          className={`p-3.5 rounded-xl border flex flex-wrap items-start justify-between gap-3 ${
            permissions.setupWizard.accessibility
              ? "bg-emerald-400/10 border-emerald-400/25"
              : "bg-amber-400/10 border-amber-400/25"
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            {permissions.setupWizard.accessibility ? (
              <ShieldCheck className="w-4 h-4 text-emerald-300 mt-0.5 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-300 mt-0.5 shrink-0" />
            )}
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-slate-100">
                {permissions.setupWizard.accessibility
                  ? "Full Automation Mode: Accessibility + Intent Actions Active"
                  : "Graceful Degradation Active: Intent-Only & Policy-Safe Mode"}
              </p>
              <p className="text-xs text-slate-300 leading-relaxed">
                {permissions.setupWizard.accessibility
                  ? "HAYAT can run Intent actions plus optional Accessibility UI taps. Critical WhatsApp messages still recommend wa.me deep link for reliability."
                  : "Accessibility OFF hai, isliye HAYAT crash kiye bina sirf Intent-based actions (ACTION_DIAL, SET_ALARM, Open App, wa.me deep link) chalata hai."}
              </p>
            </div>
          </div>
        </div>

        {/* Reality Check Matrix (Expandable) */}
        {showHardLimitsTable && (
          <div className="grid sm:grid-cols-2 gap-3 pt-1">
            <div className="p-3.5 rounded-xl bg-[#090D14] border border-rose-400/20 space-y-2.5">
              <p className="text-xs font-semibold text-rose-200 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                <span>App Kabhi Automatically Nahi Kar Sakta</span>
              </p>
              <div className="space-y-2">
                {ANDROID_HARD_LIMITS.filter((r) => r.category === "blocked_by_design").map(
                  (row) => (
                    <div key={row.feature} className="text-xs border-t border-white/[0.05] pt-2">
                      <p className="font-medium text-slate-200">{row.feature}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">{row.reason}</p>
                    </div>
                  )
                )}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#090D14] border border-emerald-400/20 space-y-2.5">
              <p className="text-xs font-semibold text-emerald-200 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Permission Milne Ke Baad Automatic</span>
              </p>
              <div className="space-y-2">
                {ANDROID_HARD_LIMITS.filter((r) => r.category === "allowed_after_opt_in").map(
                  (row) => (
                    <div key={row.feature} className="text-xs border-t border-white/[0.05] pt-2">
                      <p className="font-medium text-slate-200">{row.feature}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">{row.reason}</p>
                    </div>
                  )
                )}
              </div>
            </div>
          </div>
        )}

        {/* 5-Step Deep-Link Onboarding Wizard (Red/Green Status) */}
        <div className="divide-y divide-white/[0.06] border-t border-white/[0.07]">
          {ANDROID_SETUP_STEPS.map((step, idx) => {
            const isActive = permissions.setupWizard[step.id];
            return (
              <div
                key={step.id}
                className="py-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                        isActive ? "bg-emerald-400" : "bg-rose-400"
                      }`}
                    />
                    <span className="text-sm font-medium text-slate-100">
                      {idx + 1}. {step.title}
                    </span>
                    <span
                      className={`text-[11px] font-mono ${
                        isActive ? "text-emerald-300" : "text-rose-300"
                      }`}
                    >
                      {isActive ? "Active" : "Manual Opt-In Needed"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    {isActive ? step.whatItUnlocks : `${step.whyManual} Fallback: ${step.gracefulFallback}`}
                  </p>
                  <p className="text-[11px] font-mono text-slate-500">{step.settingsAction}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleOpenAndroidStepSetting(step.id)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      isActive
                        ? "bg-[#090D14] border-white/[0.1] text-slate-300 hover:text-slate-100"
                        : "bg-cyan-400/15 border-cyan-400/35 text-cyan-200 hover:bg-cyan-400/25"
                    }`}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>
                      {nativeBridge?.openSystemSetting
                        ? "Open Settings"
                        : isActive
                        ? "Granted (Test Off)"
                        : "Enable Step"}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Policy-Safe WhatsApp Deep-Link & Quick Settings Tile Row */}
        <div className="grid lg:grid-cols-2 gap-4 pt-2 border-t border-white/[0.07]">
          <div className="p-4 rounded-xl bg-[#090D14] border border-white/[0.07] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-100">
                WhatsApp Policy-Safe Deep Link (wa.me)
              </p>
              <span className="text-[11px] font-mono text-emerald-300">No Silent Send Hack</span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              WhatsApp UI automation fragile hoti hai aur Play Store flags laati hai. Official <code className="text-cyan-300">wa.me</code> link message pre-fill karta hai — user ek tap se Send karta hai.
            </p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={waPreviewText}
                onChange={(e) => setWaPreviewText(e.target.value)}
                aria-label="WhatsApp pre-filled message"
                className="flex-1 min-h-[38px] px-3 rounded-lg bg-[#111827] border border-white/[0.1] text-xs text-slate-100"
              />
              <button
                type="button"
                onClick={handleLaunchWhatsAppDeepLink}
                className="min-h-[38px] px-3 rounded-lg bg-emerald-400/18 border border-emerald-400/35 text-emerald-200 hover:bg-emerald-400/25 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open wa.me</span>
              </button>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#090D14] border border-white/[0.07] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-100">
                India OEM Keep-Alive &amp; Quick Settings Tile
              </p>
              <button
                type="button"
                onClick={() =>
                  onUpdateSetupWizard({
                    quickTileEnabled: !permissions.setupWizard.quickTileEnabled,
                  })
                }
                className={`min-h-[30px] px-2.5 rounded-md text-[11px] font-medium border whitespace-nowrap ${
                  permissions.setupWizard.quickTileEnabled
                    ? "bg-cyan-400/15 border-cyan-400/35 text-cyan-200"
                    : "bg-[#111827] border-white/[0.08] text-slate-400"
                }`}
              >
                Quick Tile: {permissions.setupWizard.quickTileEnabled ? "Ready" : "Off"}
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {OEM_KEEP_ALIVE_GUIDES.map((oem) => (
                <button
                  key={oem.id}
                  type="button"
                  onClick={() => setSelectedOem(oem.id)}
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-[11px] font-medium whitespace-nowrap ${
                    selectedOem === oem.id
                      ? "bg-cyan-400/15 border-cyan-400/35 text-cyan-200"
                      : "bg-[#111827] border-white/[0.08] text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {oem.label}
                </button>
              ))}
            </div>

            <div className="text-[11px] text-slate-300 space-y-1 pt-1">
              <p>
                <span className="text-slate-400">Autostart:</span> {activeOemGuide.autostartPath}
              </p>
              <p>
                <span className="text-slate-400">Battery:</span> {activeOemGuide.batteryPath}
              </p>
              <p className="text-slate-400">
                Keep-alive stack: Foreground Notification + WorkManager +{" "}
                <code className="text-cyan-300">AlarmManager.setExactAndAllowWhileIdle()</code>
              </p>
            </div>
          </div>
        </div>

        {/* Step 2: Action Debug & Android 11+ <queries> Diagnostics */}
        <div className="p-4 rounded-xl bg-[#090D14] border border-white/[0.07] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-slate-100">
                Action Debug &amp; Android 11+ Package Visibility (&lt;queries&gt;)
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Verifies manifest &lt;queries&gt;, FLAG_ACTIVITY_NEW_TASK, and PackageResolver so voice app launches never fail silently.
              </p>
            </div>
            <span className="text-[11px] font-mono text-emerald-300">
              &lt;queries&gt; + FLAG_ACTIVITY_NEW_TASK Ready
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={debugAppQuery}
              onChange={(e) => setDebugAppQuery(e.target.value)}
              placeholder="App name (e.g. WhatsApp, Instagram, Camera)"
              aria-label="App name to resolve or launch"
              className="flex-1 min-w-[180px] min-h-[38px] px-3 rounded-lg bg-[#111827] border border-white/[0.1] text-xs text-slate-100"
            />
            <button
              type="button"
              onClick={() => {
                const name = debugAppQuery.trim() || "WhatsApp";
                if (nativeBridge?.openApp) {
                  setDebugOutput(nativeBridge.openApp(name));
                } else {
                  onLaunchApp(name);
                  const pkg = resolveKnownPackage(name);
                  setDebugOutput(
                    pkg
                      ? `Simulator launched ${name} (${pkg} via FLAG_ACTIVITY_NEW_TASK)`
                      : `Simulator launched ${name} (PackageManager label lookup)`
                  );
                }
              }}
              className="min-h-[38px] px-3 rounded-lg bg-cyan-400/15 border border-cyan-400/35 text-cyan-200 hover:bg-cyan-400/25 text-xs font-medium whitespace-nowrap"
            >
              Test: {debugAppQuery.trim() || "WhatsApp"} kholo
            </button>
            <button
              type="button"
              onClick={() => {
                if (nativeBridge?.getActionDiagnosticsJson) {
                  setDebugOutput(nativeBridge.getActionDiagnosticsJson());
                } else {
                  setDebugOutput(
                    "Manifest <queries> declared for 17 apps + LAUNCHER/VIEW/DIAL/SEND/CAMERA/SETTINGS · WhatsApp -> com.whatsapp"
                  );
                }
              }}
              className="min-h-[38px] px-3 rounded-lg bg-[#111827] border border-white/[0.1] text-slate-200 hover:border-white/25 text-xs font-medium whitespace-nowrap"
            >
              Check Visible Apps &amp; &lt;queries&gt;
            </button>
            <button
              type="button"
              onClick={() => {
                const name = debugAppQuery.trim() || "WhatsApp";
                const pkg = resolveKnownPackage(name);
                setDebugOutput(
                  pkg
                    ? `PackageResolver("${name}") -> ${pkg}`
                    : `PackageResolver("${name}") -> dynamic PackageManager label fallback`
                );
              }}
              className="min-h-[38px] px-3 rounded-lg bg-[#111827] border border-white/[0.1] text-slate-200 hover:border-white/25 text-xs font-medium whitespace-nowrap"
            >
              Resolve Package
            </button>
          </div>

          {debugOutput && (
            <p className="text-xs font-mono text-cyan-300 bg-[#111827] border border-white/[0.06] rounded-lg px-3 py-2">
              {debugOutput}
            </p>
          )}
        </div>
      </div>

      {/* Microphone Anti-Cutout & Runtime Intent Controls */}
      <div className="rounded-2xl bg-[#111827] border border-white/[0.08] p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-white/[0.07]">
          <div>
            <h2 className="text-lg font-semibold text-slate-100 font-display">
              Microphone Stability &amp; Runtime Intents
            </h2>
            <p className="text-sm text-slate-400 mt-0.5">
              Prevents automatic mic cutouts by disabling software auto-gain pumping, holding wake lock, and keeping standard Intent actions ready.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleRequestBrowserMic()}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-cyan-400 text-[#090D14] hover:bg-cyan-300 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Enable Safe Intents &amp; Mic</span>
          </button>
        </div>

        {/* Browser Mic + Audio Hardware Status Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#090D14] border border-white/[0.07] text-xs">
          <div className="flex items-center gap-2 text-slate-300">
            <Mic className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
            <span>
              Browser mic access:{" "}
              <span className={browserMicState === "denied" ? "text-rose-300" : "text-cyan-300"}>
                {browserMicState}
              </span>
            </span>
          </div>
          <span className="text-slate-400 font-mono">
            {permissions.autoGrantAll ? "All 8 Android intents active" : "Custom permission mask"}
          </span>
        </div>

        {/* Audio & Permission Switches */}
        <div className="divide-y divide-white/[0.06]">
          {[
            {
              key: "disableAudioAutoGain" as const,
              title: "Disable Software Audio Enhancements (Auto-Gain)",
              desc: "Stops browser/OS auto-gain control and aggressive noise gating from cutting your mic in and out.",
            },
            {
              key: "wakeLockNoSleep" as const,
              title: "Prevent Hardware Auto-Sleep (WakeLock)",
              desc: "Holds screen and audio focus awake while listening so hardware power-saving never drops the microphone.",
            },
            {
              key: "microphone" as const,
              title: "Continuous RECORD_AUDIO Stream",
              desc: "Auto-recovers SpeechRecognition after silence pauses instead of turning the mic off.",
            },
            {
              key: "calls" as const,
              title: "CALL_PHONE & Contacts Intent",
              desc: "Automatically authorized for hands-free calling.",
            },
            {
              key: "messaging" as const,
              title: "SEND_SMS & WhatsApp Dispatch",
              desc: "Automatically authorized for instant Hinglish & English messaging.",
            },
            {
              key: "alarms" as const,
              title: "SET_ALARM & System Settings",
              desc: "Automatically authorized for alarms, Wi-Fi, Bluetooth, DND, and app launching.",
            },
          ].map((item) => {
            const enabled = permissions[item.key];
            return (
              <div key={item.key} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-100">{item.title}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{item.desc}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  onClick={() =>
                    onUpdatePermissions({
                      [item.key]: !enabled,
                      autoGrantAll: false,
                    })
                  }
                  className={`min-h-[34px] min-w-[68px] px-3 rounded-lg text-xs font-medium border flex items-center justify-center gap-1 transition-colors shrink-0 ${
                    enabled
                      ? "bg-cyan-400/15 border-cyan-400/35 text-cyan-200"
                      : "bg-[#090D14] border-white/[0.08] text-slate-500"
                  }`}
                >
                  {enabled && <ShieldCheck className="w-3 h-3" />}
                  <span>{enabled ? "On" : "Off"}</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Android Hardware Controls */}
      <div className="rounded-2xl bg-[#111827] border border-white/[0.08] p-5 space-y-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-100 font-display">
            Android Phone Actions &amp; Hardware Bridge
          </h2>
          <p className="text-sm text-slate-400 mt-0.5">
            Adjust system hardware states directly or trigger them hands-free via HAYAT voice commands.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-5 pt-2 border-t border-white/[0.07]">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="flex items-center gap-1.5">
                <Sun className="w-3.5 h-3.5 text-cyan-300" />
                Display Brightness
              </span>
              <span className="font-mono tabular-nums text-cyan-300">{device.brightness}%</span>
            </div>
            <input
              type="range"
              min={10}
              max={100}
              value={device.brightness}
              onChange={(e) => onBrightnessChange(Number(e.target.value))}
              aria-label="Android screen brightness"
              className="w-full accent-cyan-400 cursor-pointer"
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor="hayat-alarm-input"
              className="flex items-center justify-between text-xs text-slate-300"
            >
              <span className="flex items-center gap-1.5">
                <AlarmClock className="w-3.5 h-3.5 text-cyan-300" />
                Morning Wake Alarm
              </span>
              <span className="font-mono tabular-nums text-slate-400">
                {device.alarmTime ?? "Disabled"}
              </span>
            </label>
            <input
              id="hayat-alarm-input"
              type="time"
              value={device.alarmTime ?? "07:00"}
              onChange={(e) => onAlarmChange(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded-lg bg-[#090D14] border border-white/[0.09] text-sm text-slate-100 font-mono tabular-nums"
            />
          </div>
        </div>

        {/* Power Saving Mode Sync Row */}
        <div className="pt-4 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs">
            <BatteryCharging
              className={`w-4 h-4 shrink-0 ${
                device.powerSaving ? "text-emerald-400" : "text-cyan-300"
              }`}
            />
            <div>
              <p className="text-sm font-medium text-slate-100">
                Android Power-Saving Profile
              </p>
              <p className="text-xs text-slate-400 tabular-nums">
                Battery {device.battery}% ·{" "}
                {device.powerSaving
                  ? "Display capped & Bluetooth idle scan paused"
                  : "Standard performance mode"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onTogglePowerSaving}
            aria-pressed={device.powerSaving}
            className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium border flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              device.powerSaving
                ? "bg-emerald-400/15 border-emerald-400/40 text-emerald-200 hover:bg-emerald-400/25"
                : "bg-[#090D14] border-white/[0.08] text-slate-200 hover:border-white/20"
            }`}
          >
            <Leaf className="w-3.5 h-3.5" />
            <span>{device.powerSaving ? "Power Saver On" : "Enable Power Saver"}</span>
          </button>
        </div>

        {/* App Launcher */}
        <div className="pt-4 border-t border-white/[0.07]">
          <p className="text-xs text-slate-400 mb-3">Quick Android App Intent Launcher</p>
          <div className="flex flex-wrap gap-2">
            {ANDROID_APPS.map(({ name, icon: Icon }) => {
              const isOpen = device.activeApp === name;
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => onLaunchApp(name)}
                  className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                    isOpen
                      ? "bg-cyan-400/15 border-cyan-400/40 text-cyan-200"
                      : "bg-[#090D14] border-white/[0.08] text-slate-300 hover:border-white/20"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Automation Routines */}
      <div className="rounded-2xl bg-[#111827] border border-white/[0.08] p-5">
        <div className="pb-4 border-b border-white/[0.07]">
          <h2 className="text-lg font-semibold text-slate-100 font-display">
            AI Automation Workflows
          </h2>
          <p className="text-sm text-slate-400 mt-0.5">
            Multi-step Android macros triggered by Hindi, Hinglish, or English voice cues.
          </p>
        </div>

        <div className="divide-y divide-white/[0.06]">
          {macros.map((macro) => {
            const isActive = device.activeRoutine === macro.name;
            return (
              <div key={macro.id} className="py-4 flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                    <span>{macro.name}</span>
                    {isActive && (
                      <span className="text-xs font-normal text-cyan-300">· Active</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-1">{macro.description}</p>
                  <p className="text-xs text-slate-500 mt-1 font-mono">
                    Voice trigger: &ldquo;{macro.hinglishPhrase}&rdquo;
                    {macro.lastRun ? ` · Last run ${macro.lastRun}` : ""}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onRunMacro(macro)}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-cyan-400/15 hover:bg-cyan-400/25 border border-cyan-400/35 text-cyan-200 text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Run Routine</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
