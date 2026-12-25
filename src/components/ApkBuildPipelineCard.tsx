import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { Check, Copy, Loader2, Play, RotateCcw, Square, Terminal } from "lucide-react";

interface PipelineStage {
  id: string;
  label: string;
  command: string;
  durationMs: number;
  logs: string[];
}

interface TerminalLogLine {
  id: string;
  timestamp: string;
  stageLabel: string;
  text: string;
  tone: "cmd" | "info" | "success";
}

interface ApkBuildPipelineCardProps {
  assistantName: string;
  gitPushCommands: string;
  copiedGitCmds: boolean;
  onCopyGitCommands: () => void;
}

function buildPipelineStages(assistantName: string): PipelineStage[] {
  const safeSlug = assistantName.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "hayat";
  return [
    {
      id: "checkout",
      label: "Checkout & Node 22",
      command: "actions/checkout@v4 && actions/setup-node@v4 (node 22)",
      durationMs: 750,
      logs: [
        "$ actions/checkout@v4 --fetch-depth=1",
        "Checked out branch main with android/ & .github/workflows/build-android-apk.yml",
        "Configured Node.js v22.x runtime and npm cache",
      ],
    },
    {
      id: "web-bundle",
      label: "Build Web Bundle",
      command: "npm ci --legacy-peer-deps && npm run build",
      durationMs: 950,
      logs: [
        "$ npm ci --legacy-peer-deps && npm run build",
        "vite v8.4.1 building client environment for production...",
        "Transformed Three.js 3D companion, voice pipeline, and AES-GCM vault modules",
        "✓ dist/index.html & dist/assets/ built cleanly",
      ],
    },
    {
      id: "sync-assets",
      label: "Sync Android Assets",
      command: "cp -r dist/. android/app/src/main/assets/",
      durationMs: 650,
      logs: [
        "$ mkdir -p android/app/src/main/assets && cp -r dist/. android/app/src/main/assets/",
        "Bundled web runtime & 3D assets for WebViewAssetLoader (appassets.androidplatform.net)",
      ],
    },
    {
      id: "gradle-setup",
      label: "Java 17 & Gradle 8.11",
      command: "setup-java@v4 (temurin 17) && setup-gradle@v4 (8.11.1)",
      durationMs: 800,
      logs: [
        "$ gradle --version",
        "Gradle 8.11.1 · Temurin JDK 17 · Android SDK API 35",
        "AndroidManifest.xml <queries> & HayatActionEngine.kt verified",
      ],
    },
    {
      id: "compile-apk",
      label: "Compile & Package APK",
      command: "gradle -p android assembleDebug --no-daemon",
      durationMs: 1150,
      logs: [
        "$ gradle -p android assembleDebug --no-daemon",
        "> Task :app:compileDebugKotlin",
        "> Task :app:mergeDebugAssets",
        "> Task :app:packageDebug",
        `Packaged ${safeSlug}-assistant-latest.apk`,
      ],
    },
    {
      id: "upload-artifact",
      label: "Publish Public Release",
      command: "upload-artifact@v4 + softprops/action-gh-release@v2",
      durationMs: 700,
      logs: [
        "$ sha256sum build-artifacts/*.apk > build-artifacts/SHA256SUMS.txt",
        `build-artifacts/${safeSlug}-assistant-latest.apk (ready for public download)`,
        "✓ Uploaded artifact 'hayat-android-apk' & published public GitHub Release",
      ],
    },
  ];
}

function formatLogTime(): string {
  const now = new Date();
  return now.toTimeString().slice(0, 8);
}

export function ApkBuildPipelineCard({
  assistantName,
  gitPushCommands,
  copiedGitCmds,
  onCopyGitCommands,
}: ApkBuildPipelineCardProps) {
  const stages = useMemo(() => buildPipelineStages(assistantName), [assistantName]);

  const [runState, setRunState] = useState<"idle" | "running" | "completed">("idle");
  const [currentStageIndex, setCurrentStageIndex] = useState<number>(-1);
  const [completedCount, setCompletedCount] = useState<number>(0);
  const [logs, setLogs] = useState<TerminalLogLine[]>([
    {
      id: "init-1",
      timestamp: "Ready",
      stageLabel: "workflow",
      text: "Workflow .github/workflows/build-android-apk.yml ready. Click Preview Build Run to inspect the live Gradle & APK pipeline.",
      tone: "info",
    },
  ]);

  const logViewportRef = useRef<HTMLDivElement | null>(null);
  const timersRef = useRef<number[]>([]);

  const clearScheduledTimers = () => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  };

  useEffect(() => {
    return () => clearScheduledTimers();
  }, []);

  useEffect(() => {
    if (logViewportRef.current) {
      logViewportRef.current.scrollTop = logViewportRef.current.scrollHeight;
    }
  }, [logs]);

  const progressPercent =
    runState === "completed"
      ? 100
      : currentStageIndex < 0
      ? 0
      : Math.min(98, Math.round(((completedCount + 0.45) / stages.length) * 100));

  const startPipelinePreview = () => {
    clearScheduledTimers();
    setRunState("running");
    setCompletedCount(0);
    setCurrentStageIndex(0);
    setLogs([
      {
        id: `start-${Date.now()}`,
        timestamp: formatLogTime(),
        stageLabel: "runner",
        text: "Starting ubuntu-latest runner for Build Android APK & Release...",
        tone: "info",
      },
    ]);

    let elapsed = 120;

    stages.forEach((stage, idx) => {
      const stageStartTimer = window.setTimeout(() => {
        setCurrentStageIndex(idx);
        setLogs((prev) => [
          ...prev,
          {
            id: `cmd-${stage.id}-${Date.now()}`,
            timestamp: formatLogTime(),
            stageLabel: stage.label,
            text: `> ${stage.command}`,
            tone: "cmd",
          },
        ]);
      }, elapsed);
      timersRef.current.push(stageStartTimer);

      const perLineStep = Math.floor((stage.durationMs - 140) / Math.max(1, stage.logs.length));
      stage.logs.forEach((line, lineIdx) => {
        const lineTimer = window.setTimeout(() => {
          setLogs((prev) => [
            ...prev,
            {
              id: `log-${stage.id}-${lineIdx}-${Date.now()}`,
              timestamp: formatLogTime(),
              stageLabel: stage.label,
              text: line,
              tone: line.startsWith("✓") ? "success" : "info",
            },
          ]);
        }, elapsed + 100 + perLineStep * lineIdx);
        timersRef.current.push(lineTimer);
      });

      elapsed += stage.durationMs;

      const stageDoneTimer = window.setTimeout(() => {
        setCompletedCount(idx + 1);
        if (idx === stages.length - 1) {
          setRunState("completed");
          setCurrentStageIndex(stages.length);
        }
      }, elapsed);
      timersRef.current.push(stageDoneTimer);
    });
  };

  const stopPipelinePreview = () => {
    clearScheduledTimers();
    setRunState("idle");
    setCurrentStageIndex(-1);
    setCompletedCount(0);
    setLogs((prev) => [
      ...prev,
      {
        id: `stop-${Date.now()}`,
        timestamp: formatLogTime(),
        stageLabel: "runner",
        text: "Build preview stopped.",
        tone: "info",
      },
    ]);
  };

  return (
    <div className="p-4 rounded-xl bg-[#090D14] border border-white/[0.08] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-cyan-300 shrink-0" />
            <span className="text-xs font-semibold text-slate-100">
              Build APK on GitHub Actions
            </span>
          </div>
          <p className="text-[11px] text-slate-400">
            6 stages · Node 22 + Vite · Gradle 8.11.1 · Artifacts &amp; GitHub Releases
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {runState === "running" ? (
            <button
              type="button"
              onClick={stopPipelinePreview}
              className="min-h-[36px] px-3 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-xs font-medium text-rose-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Square className="w-3 h-3" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={startPipelinePreview}
              className="min-h-[36px] px-3 rounded-lg bg-cyan-400/15 hover:bg-cyan-400/25 border border-cyan-400/35 text-xs font-medium text-cyan-100 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {runState === "completed" ? (
                <RotateCcw className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              <span>{runState === "completed" ? "Replay Build Preview" : "Preview Build Run"}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onCopyGitCommands}
            className="min-h-[36px] px-3 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-xs text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            {copiedGitCmds ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copiedGitCmds ? "Commands Copied" : "Copy Push Commands"}</span>
          </button>
        </div>
      </div>

      {/* Animated Visual Progress Bar + Stage Stepper */}
      <div className="p-3.5 rounded-xl bg-[#111827] border border-white/[0.06] space-y-3">
        <div className="flex items-center justify-between gap-3 text-xs">
          <span className="font-medium text-slate-200">
            {runState === "completed"
              ? "APK Build Pipeline Complete"
              : runState === "running" && currentStageIndex >= 0 && stages[currentStageIndex]
              ? `Running: ${stages[currentStageIndex].label}`
              : "Pipeline Idle — Ready for GitHub Push"}
          </span>
          <span className="font-mono tabular-nums text-cyan-300 font-semibold">
            {progressPercent}%
          </span>
        </div>

        {/* Animated Progress Track */}
        <div
          role="progressbar"
          aria-valuenow={progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="APK build pipeline progress"
          className="relative h-2.5 w-full rounded-full bg-[#090D14] border border-white/[0.07] overflow-hidden"
        >
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${progressPercent}%` }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            className={`relative h-full rounded-full ${
              runState === "completed"
                ? "bg-emerald-400"
                : "bg-gradient-to-r from-cyan-500 via-sky-400 to-cyan-300"
            }`}
          >
            {runState === "running" && (
              <motion.span
                aria-hidden="true"
                initial={{ x: "-100%" }}
                animate={{ x: "220%" }}
                transition={{ duration: 1.15, repeat: Infinity, ease: "linear" }}
                className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/45 to-transparent"
              />
            )}
          </motion.div>
        </div>

        {/* 6-Stage Visual Step Indicators */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {stages.map((stage, idx) => {
            const isDone = idx < completedCount || runState === "completed";
            const isActive = runState === "running" && idx === currentStageIndex && !isDone;
            return (
              <div
                key={stage.id}
                className={`px-2.5 py-2 rounded-lg border text-xs flex items-center gap-2 transition-colors ${
                  isDone
                    ? "bg-emerald-400/10 border-emerald-400/30 text-emerald-200"
                    : isActive
                    ? "bg-cyan-400/12 border-cyan-400/40 text-cyan-100"
                    : "bg-[#090D14] border-white/[0.06] text-slate-400"
                }`}
              >
                <span className="shrink-0 flex items-center justify-center w-4 h-4">
                  {isDone ? (
                    <Check className="w-3.5 h-3.5 text-emerald-300" />
                  ) : isActive ? (
                    <Loader2 className="w-3.5 h-3.5 text-cyan-300 animate-spin" />
                  ) : (
                    <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                      0{idx + 1}
                    </span>
                  )}
                </span>
                <span className="truncate font-medium">{stage.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Terminal-Style Step Logs */}
      <div className="rounded-xl bg-[#05080E] border border-white/[0.08] overflow-hidden">
        <div className="px-3 py-2 border-b border-white/[0.06] bg-[#0B101B] flex items-center justify-between text-[11px] text-slate-400 font-mono">
          <span>Step Output Logs</span>
          <span className="tabular-nums">
            {completedCount}/{stages.length} stages
          </span>
        </div>
        <div
          ref={logViewportRef}
          aria-live="polite"
          className="h-44 overflow-y-auto p-3 font-mono text-[11px] leading-relaxed space-y-1.5"
        >
          {logs.map((entry) => (
            <div key={entry.id} className="flex items-start gap-2.5">
              <span className="text-slate-500 tabular-nums shrink-0">{entry.timestamp}</span>
              <span
                className={
                  entry.tone === "success"
                    ? "text-emerald-300"
                    : entry.tone === "cmd"
                    ? "text-cyan-300 font-medium"
                    : "text-slate-300"
                }
              >
                {entry.text}
              </span>
            </div>
          ))}
        </div>
      </div>

      <p className="text-xs text-slate-400 leading-relaxed">
        Push the <code className="text-cyan-300">android/</code> Gradle project and{" "}
        <code className="text-cyan-300">.github/workflows/build-android-apk.yml</code> to GitHub.
        Every push to <code className="text-slate-200">main</code>/<code className="text-slate-200">master</code>,
        tag (<code className="text-slate-200">v*</code>), or manual run publishes{" "}
        <code className="text-slate-200">hayat-assistant-latest.apk</code> and{" "}
        <code className="text-slate-200">SHA256SUMS.txt</code> to a public GitHub Release (no
        login needed on a public repo).
      </p>
      <pre className="p-3 rounded-lg bg-[#111827] border border-white/[0.06] text-[11px] font-mono text-slate-300 overflow-x-auto leading-relaxed">
        <code>{gitPushCommands}</code>
      </pre>
    </div>
  );
}
