import type { AvatarConfig, AvatarVisualMode } from "../types/hayat";

export const ANIME_AVATAR_IMAGE = "/src/assets/images/hayat_anime_avatar_1796819172435.jpg";
export const COMPANION_PORTRAIT_IMAGE =
  "/src/assets/images/hayat_companion_portrait_1796819173664.jpg";

export const AVATAR_MODE_OPTIONS: {
  id: AvatarVisualMode;
  label: string;
  hint: string;
}[] = [
  { id: "orb", label: "Voice Orb", hint: "Minimal harmonic ring" },
  { id: "3d-companion", label: "3D Model", hint: "Real-time 3D avatar" },
  { id: "anime-live", label: "Live Anime", hint: "Real blinking & lip-sync" },
  { id: "anime-portrait", label: "Anime Art", hint: "Illustrated AI character" },
  { id: "companion-photo", label: "Realistic", hint: "Studio portrait avatar" },
  { id: "custom-photo", label: "My Photo", hint: "Animate your own photo" },
];

const AVATAR_STORAGE_KEY = "hayat_avatar_config_v1";

export function loadAvatarConfig(): AvatarConfig {
  const fallback: AvatarConfig = {
    mode: "anime-live",
    customPhotoDataUrl: null,
  };
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(AVATAR_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AvatarConfig>;
    return {
      mode: parsed.mode ?? fallback.mode,
      customPhotoDataUrl:
        typeof parsed.customPhotoDataUrl === "string" ? parsed.customPhotoDataUrl : null,
    };
  } catch {
    return fallback;
  }
}

export function saveAvatarConfig(config: AvatarConfig): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AVATAR_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota overflow for large photos
  }
}

export function getAvatarModeLabel(mode: AvatarVisualMode): string {
  return AVATAR_MODE_OPTIONS.find((item) => item.id === mode)?.label ?? "Live Anime";
}

/**
 * Downscales an uploaded image file to <= 420px JPEG data URL so it saves cleanly
 * in localStorage and animates smoothly inside the talking portrait stage.
 */
export function resizePhotoToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read selected image."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Unsupported image format."));
      img.onload = () => {
        const maxSide = 420;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const width = Math.max(64, Math.round(img.width * scale));
        const height = Math.max(64, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas unavailable."));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
