import { useEffect, useRef, useState } from "react";
import { getEmotionTheme } from "../lib/emotionTheme";
import type { EmotionCue } from "../types/hayat";

interface LiveMicWaveformProps {
  stream: MediaStream | null;
  emotion: EmotionCue;
  isCreator: boolean;
}

export function LiveMicWaveform({ stream, emotion, isCreator }: LiveMicWaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isUserSpeaking, setIsUserSpeaking] = useState(false);

  useEffect(() => {
    if (!stream || typeof window === "undefined") {
      setIsUserSpeaking(false);
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const audioCtx = new AudioCtx();
    const source = audioCtx.createMediaStreamSource(stream);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.78;
    source.connect(analyser);

    const dataArray = new Uint8Array(analyser.fftSize);
    let animationId = 0;
    let lastSpeakingState = false;
    let lastVoiceDetectedAt = 0;

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const activeColor = isCreator ? getEmotionTheme(emotion).hex : "#F59E0B";
    const quietColor = "rgba(148, 163, 184, 0.45)";

    const renderFrame = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const targetWidth = Math.max(1, Math.floor(rect.width * dpr));
      const targetHeight = Math.max(1, Math.floor(rect.height * dpr));

      if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth;
        canvas.height = targetHeight;
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      analyser.getByteTimeDomainData(dataArray);

      // Compute RMS amplitude from real microphone time-domain samples
      let sumSquares = 0;
      for (let i = 0; i < dataArray.length; i++) {
        const normalized = (dataArray[i] - 128) / 128;
        sumSquares += normalized * normalized;
      }
      const rms = Math.sqrt(sumSquares / dataArray.length);
      const now = performance.now();

      if (rms > 0.018) {
        lastVoiceDetectedAt = now;
      }
      const speakingNow = now - lastVoiceDetectedAt < 280;
      if (speakingNow !== lastSpeakingState) {
        lastSpeakingState = speakingNow;
        setIsUserSpeaking(speakingNow);
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const midY = canvas.height / 2;
      ctx.lineWidth = 1.75 * dpr;
      ctx.strokeStyle = speakingNow ? activeColor : quietColor;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      ctx.beginPath();
      if (prefersReducedMotion) {
        // Minimal level line for reduced motion preference
        const amp = Math.min(1, rms * 5) * (canvas.height * 0.35);
        ctx.moveTo(0, midY - amp);
        ctx.lineTo(canvas.width, midY - amp);
      } else {
        const sliceWidth = canvas.width / (dataArray.length - 1);
        for (let i = 0; i < dataArray.length; i++) {
          const sample = (dataArray[i] - 128) / 128;
          // Slight gain amplification so normal conversational speech forms a crisp wave
          const y = midY + sample * (canvas.height * 0.85);
          const x = i * sliceWidth;
          if (i === 0) {
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }
        }
      }
      ctx.stroke();

      animationId = window.requestAnimationFrame(renderFrame);
    };

    if (audioCtx.state === "suspended") {
      void audioCtx.resume();
    }
    animationId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(animationId);
      try {
        source.disconnect();
        analyser.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      if (audioCtx.state !== "closed") {
        void audioCtx.close().catch(() => {});
      }
    };
  }, [stream, emotion, isCreator]);

  if (!stream) {
    return null;
  }

  const theme = getEmotionTheme(emotion);

  return (
    <div
      className={`mt-2 px-3 py-2 rounded-xl border transition-colors duration-300 ${
        isUserSpeaking
          ? isCreator
            ? theme.statusSurface
            : "bg-amber-400/10 border-amber-400/35"
          : "bg-[#090D14]/70 border-white/[0.07]"
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-1 text-[11px]">
        <span className={isUserSpeaking ? (isCreator ? `${theme.textAccent} font-medium` : "text-amber-200 font-medium") : "text-slate-400"}>
          {isUserSpeaking ? "Speaking · Live mic waveform" : "Mic active · Waiting for speech"}
        </span>
        <span className="text-slate-500 font-mono">Web Audio</span>
      </div>
      <canvas
        ref={canvasRef}
        aria-label="Live microphone input waveform"
        className="w-full h-8 block"
      />
    </div>
  );
}
