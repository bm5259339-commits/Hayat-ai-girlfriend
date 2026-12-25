import type {
  EncryptedBackupPackage,
  EncryptedMemoryRecord,
  MemoryEntry,
} from "../types/hayat";

const VAULT_STORAGE_KEY = "hayat_encrypted_vault_v1";
const SALT_STORAGE_KEY = "hayat_vault_salt_v1";
const PASS_CHECK_KEY = "hayat_vault_check_v1";

export const DEFAULT_VAULT_PASSPHRASE = "hayat-edge-bond";

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function getOrCreateSalt(): Uint8Array {
  const existing = localStorage.getItem(SALT_STORAGE_KEY);
  if (existing) {
    return fromBase64(existing);
  }
  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  localStorage.setItem(SALT_STORAGE_KEY, toBase64(salt));
  return salt;
}

export async function deriveAesKey(passphrase: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const salt = getOrCreateSalt();
  const keyMaterial = await window.crypto.subtle.importKey(
    "raw",
    enc.encode(passphrase),
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );

  return window.crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt.buffer as ArrayBuffer,
      iterations: 100000,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function encryptMemoryEntry(
  entry: MemoryEntry,
  key: CryptoKey
): Promise<EncryptedMemoryRecord> {
  const enc = new TextEncoder();
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const payload = enc.encode(JSON.stringify(entry));
  const encryptedBuffer = await window.crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv.buffer as ArrayBuffer },
    key,
    payload
  );

  return {
    id: entry.id,
    timestamp: entry.timestamp,
    ivBase64: toBase64(iv),
    cipherBase64: toBase64(new Uint8Array(encryptedBuffer)),
  };
}

export async function decryptMemoryRecord(
  record: EncryptedMemoryRecord,
  key: CryptoKey
): Promise<MemoryEntry> {
  const iv = fromBase64(record.ivBase64);
  const cipherBytes = fromBase64(record.cipherBase64);
  const decryptedBuffer = await window.crypto.subtle.decrypt(
    { name: "AES-GCM", iv: iv.buffer as ArrayBuffer },
    key,
    cipherBytes.buffer as ArrayBuffer
  );
  const dec = new TextDecoder();
  return JSON.parse(dec.decode(decryptedBuffer)) as MemoryEntry;
}

export function loadRawEncryptedVault(): EncryptedMemoryRecord[] {
  try {
    const raw = localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as EncryptedMemoryRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveRawEncryptedVault(records: EncryptedMemoryRecord[]): void {
  localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(records));
}

export function hasStoredVault(): boolean {
  return localStorage.getItem(PASS_CHECK_KEY) !== null;
}

export async function initializeVaultVerificationToken(key: CryptoKey): Promise<void> {
  const enc = new TextEncoder();
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const cipher = await window.crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv.buffer as ArrayBuffer },
    key,
    enc.encode("HAYAT_VAULT_VERIFIED")
  );
  localStorage.setItem(
    PASS_CHECK_KEY,
    JSON.stringify({
      ivBase64: toBase64(iv),
      cipherBase64: toBase64(new Uint8Array(cipher)),
    })
  );
}

export async function verifyVaultKey(key: CryptoKey): Promise<boolean> {
  const raw = localStorage.getItem(PASS_CHECK_KEY);
  if (!raw) return true;
  try {
    const parsed = JSON.parse(raw) as { ivBase64: string; cipherBase64: string };
    const iv = fromBase64(parsed.ivBase64);
    const cipherBytes = fromBase64(parsed.cipherBase64);
    const decrypted = await window.crypto.subtle.decrypt(
      { name: "AES-GCM", iv: iv.buffer as ArrayBuffer },
      key,
      cipherBytes.buffer as ArrayBuffer
    );
    return new TextDecoder().decode(decrypted) === "HAYAT_VAULT_VERIFIED";
  } catch {
    return false;
  }
}

export function seedInitialMemories(creatorName: string): MemoryEntry[] {
  const now = Date.now();
  return [
    {
      id: "mem-seed-1",
      timestamp: new Date(now - 1000 * 60 * 60 * 48).toISOString(),
      speaker: creatorName,
      isCreator: true,
      emotion: "energized",
      language: "Hinglish",
      text: `${creatorName} compiled HAYAT's first Android Intent Bridge at 2:10 AM and tested the Hinglish wake word.`,
      actionTaken: "Creator bond anchored locally",
    },
    {
      id: "mem-seed-2",
      timestamp: new Date(now - 1000 * 60 * 60 * 18).toISOString(),
      speaker: creatorName,
      isCreator: true,
      emotion: "warm",
      language: "Hinglish",
      text: `Mummy ko evening check-in message bheja ("Reached home safely") and set morning alarm for 07:00.`,
      actionTaken: "Sent message to Mummy · Alarm 07:00",
    },
    {
      id: "mem-seed-3",
      timestamp: new Date(now - 1000 * 60 * 60 * 4).toISOString(),
      speaker: creatorName,
      isCreator: true,
      emotion: "reflective",
      language: "English",
      text: `Enabled AES-GCM 256-bit local vault encryption so personal memories never leave the Android device.`,
      actionTaken: "Local edge vault verified",
    },
  ];
}

export async function unlockAndLoadVault(
  passphrase: string,
  creatorName: string
): Promise<{ key: CryptoKey; entries: MemoryEntry[]; records: EncryptedMemoryRecord[] }> {
  const key = await deriveAesKey(passphrase);
  const firstRun = !hasStoredVault();

  if (firstRun) {
    await initializeVaultVerificationToken(key);
    const seeds = seedInitialMemories(creatorName);
    const encryptedSeeds = await Promise.all(seeds.map((s) => encryptMemoryEntry(s, key)));
    saveRawEncryptedVault(encryptedSeeds);
    return { key, entries: seeds, records: encryptedSeeds };
  }

  const valid = await verifyVaultKey(key);
  if (!valid) {
    throw new Error("INVALID_PASSPHRASE");
  }

  const records = loadRawEncryptedVault();
  const entries = await Promise.all(records.map((r) => decryptMemoryRecord(r, key)));
  entries.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  return { key, entries, records };
}

export async function rekeyEncryptedVault(
  entries: MemoryEntry[],
  newPassphrase: string
): Promise<{ key: CryptoKey; records: EncryptedMemoryRecord[] }> {
  const newKey = await deriveAesKey(newPassphrase);
  await initializeVaultVerificationToken(newKey);
  const newRecords = await Promise.all(entries.map((e) => encryptMemoryEntry(e, newKey)));
  saveRawEncryptedVault(newRecords);
  return { key: newKey, records: newRecords };
}

export async function createEncryptedMemoryBackup(
  entries: MemoryEntry[],
  passphrase: string,
  creatorHint: string
): Promise<EncryptedBackupPackage> {
  const enc = new TextEncoder();
  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const iterations = 100000;

  const keyMaterial = await window.crypto.subtle.importKey(
    "raw",
    enc.encode(passphrase),
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );

  const backupKey = await window.crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt.buffer as ArrayBuffer,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt"]
  );

  const exportedAt = new Date().toISOString();
  const plaintext = JSON.stringify({
    exportedAt,
    creatorHint,
    memories: entries,
  });

  const cipherBuffer = await window.crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv.buffer as ArrayBuffer },
    backupKey,
    enc.encode(plaintext)
  );

  return {
    format: "hayat-bond-backup-v1",
    exportedAt,
    creatorHint,
    memoryCount: entries.length,
    kdf: {
      algorithm: "PBKDF2",
      hash: "SHA-256",
      iterations,
      saltBase64: toBase64(salt),
    },
    cipher: {
      algorithm: "AES-GCM",
      keyLength: 256,
      ivBase64: toBase64(iv),
    },
    ciphertextBase64: toBase64(new Uint8Array(cipherBuffer)),
  };
}

function escapeCsvCell(value: string | undefined | null): string {
  const raw = value ?? "";
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function formatMemoriesAsCsv(entries: MemoryEntry[]): string {
  const headers = [
    "ID",
    "Timestamp",
    "Speaker",
    "Identity",
    "Emotion",
    "Language",
    "Memory",
    "Device Action",
  ];
  const rows = entries.map((entry) =>
    [
      escapeCsvCell(entry.id),
      escapeCsvCell(entry.timestamp),
      escapeCsvCell(entry.speaker),
      escapeCsvCell(entry.isCreator ? "Creator" : "Guest"),
      escapeCsvCell(entry.emotion),
      escapeCsvCell(entry.language),
      escapeCsvCell(entry.text),
      escapeCsvCell(entry.actionTaken ?? ""),
    ].join(",")
  );
  return `\uFEFF${[headers.join(","), ...rows].join("\r\n")}`;
}

export function clearLocalVault(): void {
  localStorage.removeItem(VAULT_STORAGE_KEY);
  localStorage.removeItem(PASS_CHECK_KEY);
  localStorage.removeItem(SALT_STORAGE_KEY);
}
