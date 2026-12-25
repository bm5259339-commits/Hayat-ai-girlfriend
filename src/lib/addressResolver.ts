import type { AddressConfig, AddressStyle, EmotionCue } from "../types/hayat";

const ADDRESS_STORAGE_KEY = "hayat_address_config_v1";

export const ADDRESS_STYLE_OPTIONS: {
  id: AddressStyle;
  label: string;
  hint: string;
}[] = [
  { id: "BOSS", label: "Boss", hint: "Default · Casual & respectful" },
  { id: "NAAM", label: "Mere naam se", hint: "Personal · Uses your real name" },
  { id: "YAAR", label: "Yaar / Dost", hint: "Close friend vibe" },
  { id: "SWEET", label: "Jaan", hint: "Affectionate (opt-in only)" },
  { id: "CUSTOM", label: "Kuch aur...", hint: "Your custom nickname" },
];

export function createDefaultAddressConfig(realName = "Arjun"): AddressConfig {
  return {
    style: "BOSS",
    customName: "",
    realName,
    onboarded: false,
  };
}

export function loadAddressConfig(fallbackRealName = "Arjun"): AddressConfig {
  const fallback = createDefaultAddressConfig(fallbackRealName);
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(ADDRESS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AddressConfig>;
    return {
      style: parsed.style ?? fallback.style,
      customName: typeof parsed.customName === "string" ? parsed.customName : "",
      realName:
        typeof parsed.realName === "string" && parsed.realName.trim()
          ? parsed.realName
          : fallbackRealName,
      onboarded: Boolean(parsed.onboarded),
    };
  } catch {
    return fallback;
  }
}

export function saveAddressConfig(config: AddressConfig): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ADDRESS_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Resolves how HAYAT addresses the user based on their preference & current emotion.
 * When stressed or reflective, default "Boss" softens to lowercase "boss" for warmth.
 */
export function resolveUserAddress(
  config: AddressConfig,
  emotion: EmotionCue
): string {
  const isSoftMoment = emotion === "stressed" || emotion === "reflective";
  switch (config.style) {
    case "BOSS":
      return isSoftMoment ? "boss" : "Boss";
    case "NAAM":
      return config.realName.trim() || "boss";
    case "YAAR":
      return "yaar";
    case "SWEET":
      return "Jaan";
    case "CUSTOM":
      return config.customName.trim() || "boss";
    default:
      return isSoftMoment ? "boss" : "Boss";
  }
}

export function getAddressDisplayLabel(config: AddressConfig): string {
  switch (config.style) {
    case "BOSS":
      return "Boss";
    case "NAAM":
      return config.realName.trim() || "Name";
    case "YAAR":
      return "Yaar";
    case "SWEET":
      return "Jaan";
    case "CUSTOM":
      return config.customName.trim() || "Custom";
    default:
      return "Boss";
  }
}
