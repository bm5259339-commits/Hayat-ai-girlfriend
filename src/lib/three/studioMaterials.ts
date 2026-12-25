import * as THREE from "three";

export type CompanionFinishId =
  | "pearl-ceramic"
  | "brushed-titanium"
  | "obsidian-glass"
  | "rose-quartz";

export interface FinishPreset {
  id: CompanionFinishId;
  label: string;
  swatchHex: string;
  shellColor: number;
  shellRoughness: number;
  shellMetalness: number;
  shellClearcoat: number;
  trimColor: number;
  trimRoughness: number;
  trimMetalness: number;
  hairColor: number;
  hairRoughness: number;
  plinthColor: number;
}

export const FINISH_PRESETS: FinishPreset[] = [
  {
    id: "pearl-ceramic",
    label: "Pearl",
    swatchHex: "#E2E8F0",
    shellColor: 0xe6ebf2,
    shellRoughness: 0.24,
    shellMetalness: 0.12,
    shellClearcoat: 0.85,
    trimColor: 0x334155,
    trimRoughness: 0.22,
    trimMetalness: 0.9,
    hairColor: 0x1e2948,
    hairRoughness: 0.42,
    plinthColor: 0x0f172a,
  },
  {
    id: "brushed-titanium",
    label: "Titanium",
    swatchHex: "#94A3B8",
    shellColor: 0x94a3b8,
    shellRoughness: 0.26,
    shellMetalness: 0.88,
    shellClearcoat: 0.35,
    trimColor: 0x1e293b,
    trimRoughness: 0.52,
    trimMetalness: 0.35,
    hairColor: 0x162038,
    hairRoughness: 0.48,
    plinthColor: 0x111827,
  },
  {
    id: "obsidian-glass",
    label: "Obsidian",
    swatchHex: "#1E293B",
    shellColor: 0x1e293b,
    shellRoughness: 0.16,
    shellMetalness: 0.45,
    shellClearcoat: 1.0,
    trimColor: 0xcbd5e1,
    trimRoughness: 0.2,
    trimMetalness: 0.94,
    hairColor: 0x0f172a,
    hairRoughness: 0.32,
    plinthColor: 0x090d16,
  },
  {
    id: "rose-quartz",
    label: "Rose Quartz",
    swatchHex: "#F472B6",
    shellColor: 0xf7d6e6,
    shellRoughness: 0.22,
    shellMetalness: 0.14,
    shellClearcoat: 0.92,
    trimColor: 0x64748b,
    trimRoughness: 0.2,
    trimMetalness: 0.92,
    hairColor: 0x2b2144,
    hairRoughness: 0.44,
    plinthColor: 0x151226,
  },
];

export function detectSoftwareWebGL(): boolean {
  if (typeof document === "undefined") return true;
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function createPedestalDialTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    ctx.clearRect(0, 0, size, size);

    // Subtle concentric technical rings
    ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
    ctx.lineWidth = 2;
    for (const r of [280, 340, 415, 458]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Precision degree tick marks
    for (let deg = 0; deg < 360; deg += 5) {
      const rad = (deg * Math.PI) / 180;
      const isMajor = deg % 30 === 0;
      const isMid = deg % 15 === 0;
      const innerR = isMajor ? 418 : isMid ? 430 : 440;
      const outerR = 456;

      ctx.strokeStyle = isMajor
        ? "rgba(226, 232, 240, 0.72)"
        : "rgba(148, 163, 184, 0.35)";
      ctx.lineWidth = isMajor ? 3 : 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * innerR, cy + Math.sin(rad) * innerR);
      ctx.lineTo(cx + Math.cos(rad) * outerR, cy + Math.sin(rad) * outerR);
      ctx.stroke();
    }

    // Cardinal directional labels
    ctx.fillStyle = "rgba(226, 232, 240, 0.65)";
    ctx.font = "600 20px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("HAYAT-3D", cx, cy - 384);
    ctx.fillText("CORE", cx, cy + 384);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.max(1, maxAnisotropy);
  texture.needsUpdate = true;
  return texture;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.08,
      size / 2,
      size / 2,
      size * 0.48
    );
    grad.addColorStop(0, "rgba(0, 0, 0, 0.72)");
    grad.addColorStop(0.55, "rgba(0, 0, 0, 0.34)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export interface DeviceScreenState {
  assistantName: string;
  moodLabel: string;
  accentHex: string;
  wifi: boolean;
  bluetooth: boolean;
  battery: number;
  activeApp: string | null;
  phase: "idle" | "listening" | "thinking" | "speaking";
}

export function drawDeviceScreenCanvas(
  canvas: HTMLCanvasElement,
  state: DeviceScreenState
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;

  // OLED deep obsidian gradient
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#090F1A");
  bg.addColorStop(1, "#05070D");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle accent glow at top
  const glow = ctx.createRadialGradient(w / 2, h * 0.28, 12, w / 2, h * 0.28, w * 0.65);
  glow.addColorStop(0, `${state.accentHex}44`);
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Status bar
  ctx.fillStyle = "#CBD5E1";
  ctx.font = "600 18px monospace";
  ctx.textAlign = "left";
  ctx.fillText(state.wifi ? "Wi-Fi" : "Offline", 20, 34);
  ctx.textAlign = "right";
  ctx.fillText(`${state.battery}%`, w - 20, 34);

  // Assistant ring icon
  ctx.strokeStyle = state.accentHex;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.34, 42, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = `${state.accentHex}33`;
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.34, 28, 0, Math.PI * 2);
  ctx.fill();

  // Assistant title & mood
  ctx.fillStyle = "#F8FAFC";
  ctx.font = "700 28px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(state.assistantName || "HAYAT", w / 2, h * 0.56);

  ctx.fillStyle = state.accentHex;
  ctx.font = "600 18px sans-serif";
  ctx.fillText(state.moodLabel, w / 2, h * 0.64);

  // Active phase / app bar
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.fillRect(24, h * 0.74, w - 48, 56);
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(24, h * 0.74, w - 48, 56);

  ctx.fillStyle = "#E2E8F0";
  ctx.font = "500 16px sans-serif";
  const statusLine =
    state.phase === "speaking"
      ? "Speaking Voice..."
      : state.phase === "listening"
      ? "Listening..."
      : state.activeApp
      ? `App: ${state.activeApp}`
      : state.bluetooth
      ? "Android Link Ready"
      : "Standby Mode";
  ctx.fillText(statusLine, w / 2, h * 0.74 + 34);
}
