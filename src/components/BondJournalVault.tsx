import { useMemo, useState } from "react";
import {
  Check,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Filter,
  KeyRound,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Unlock,
} from "lucide-react";
import type {
  CreatorProfile,
  EmotionCue,
  EncryptedMemoryRecord,
  MemoryEntry,
} from "../types/hayat";
import { WeeklyEmotionTrendChart } from "./WeeklyEmotionTrendChart";

interface BondJournalVaultProps {
  profile: CreatorProfile;
  entries: MemoryEntry[];
  encryptedRecords: EncryptedMemoryRecord[];
  isLocked: boolean;
  vaultError: string | null;
  onUnlockVault: (passphrase: string) => Promise<void>;
  onLockVault: () => void;
  onRekeyVault: (newPassphrase: string) => Promise<void>;
  onAddMemory: (text: string, emotion: EmotionCue) => Promise<void>;
  onDeleteMemory: (id: string) => void;
  onExportSelectedMemories: (
    selectedEntries: MemoryEntry[],
    customPassphrase?: string
  ) => Promise<void>;
  onExportSelectedCsv: (selectedEntries: MemoryEntry[]) => void;
  onExportFullVaultJson: () => void;
  onWipeVault: () => void;
  onUpdateCreatorProfile: (patch: Partial<CreatorProfile>) => void;
}

const EMOTION_OPTIONS: EmotionCue[] = [
  "warm",
  "joyful",
  "neutral",
  "calm",
  "excited",
  "energized",
  "reflective",
  "grateful",
  "stressed",
  "curious",
];

function formatChronologicalTimestamp(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

export function BondJournalVault({
  profile,
  entries,
  encryptedRecords,
  isLocked,
  vaultError,
  onUnlockVault,
  onLockVault,
  onRekeyVault,
  onAddMemory,
  onDeleteMemory,
  onExportSelectedMemories,
  onExportSelectedCsv,
  onExportFullVaultJson,
  onWipeVault,
  onUpdateCreatorProfile,
}: BondJournalVaultProps) {
  const [unlockPass, setUnlockPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [showRekeyForm, setShowRekeyForm] = useState(false);
  const [showBackupPanel, setShowBackupPanel] = useState(false);
  const [selectedMemoryIds, setSelectedMemoryIds] = useState<string[]>([]);
  const [backupPassphrase, setBackupPassphrase] = useState("");
  const [backupError, setBackupError] = useState<string | null>(null);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const [isExportingBackup, setIsExportingBackup] = useState(false);
  const [showCiphertext, setShowCiphertext] = useState(false);
  const [emotionFilterEnabled, setEmotionFilterEnabled] = useState(false);
  const [selectedEmotion, setSelectedEmotion] = useState<EmotionCue>("warm");
  const [searchQuery, setSearchQuery] = useState("");
  const [noteText, setNoteText] = useState("");
  const [noteEmotion, setNoteEmotion] = useState<EmotionCue>("warm");
  const [editingCreator, setEditingCreator] = useState(false);
  const [draftCreatorName, setDraftCreatorName] = useState(profile.creatorName);
  const [draftRelation, setDraftRelation] = useState(profile.creatorRelation);

  const activeEmotionFilter: "all" | EmotionCue = emotionFilterEnabled
    ? selectedEmotion
    : "all";

  const cipherMap = useMemo(() => {
    const map = new Map<string, EncryptedMemoryRecord>();
    encryptedRecords.forEach((rec) => map.set(rec.id, rec));
    return map;
  }, [encryptedRecords]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (emotionFilterEnabled && entry.emotion !== selectedEmotion) return false;
      if (!q) return true;
      return (
        entry.text.toLowerCase().includes(q) ||
        entry.speaker.toLowerCase().includes(q) ||
        entry.emotion.toLowerCase().includes(q)
      );
    });
  }, [entries, emotionFilterEnabled, selectedEmotion, searchQuery]);

  const selectedEntries = useMemo(() => {
    const idSet = new Set(selectedMemoryIds);
    return entries.filter((entry) => idSet.has(entry.id));
  }, [entries, selectedMemoryIds]);

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockPass.trim()) return;
    await onUnlockVault(unlockPass.trim());
    setUnlockPass("");
  };

  const handleRekeySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPass.trim().length < 4) return;
    await onRekeyVault(newPass.trim());
    setNewPass("");
    setShowRekeyForm(false);
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    await onAddMemory(noteText.trim(), noteEmotion);
    setNoteText("");
  };

  const toggleSelectMemory = (id: string) => {
    setBackupNotice(null);
    setSelectedMemoryIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectFilteredMemories = () => {
    setBackupNotice(null);
    setSelectedMemoryIds(filteredEntries.map((entry) => entry.id));
  };

  const handleClearSelection = () => {
    setBackupNotice(null);
    setSelectedMemoryIds([]);
  };

  const handleToggleBackupPanel = () => {
    setShowBackupPanel((prev) => {
      const next = !prev;
      if (next && selectedMemoryIds.length === 0 && filteredEntries.length > 0) {
        setSelectedMemoryIds([filteredEntries[0].id]);
      }
      setBackupError(null);
      setBackupNotice(null);
      return next;
    });
  };

  const handleExportSelected = async (e: React.FormEvent) => {
    e.preventDefault();
    setBackupError(null);
    setBackupNotice(null);

    if (selectedEntries.length === 0) {
      setBackupError("Select at least one memory below to export.");
      return;
    }

    const trimmedPass = backupPassphrase.trim();
    if (trimmedPass.length > 0 && trimmedPass.length < 4) {
      setBackupError("Custom backup passphrase must be at least 4 characters.");
      return;
    }

    setIsExportingBackup(true);
    try {
      await onExportSelectedMemories(selectedEntries, trimmedPass || undefined);
      setBackupNotice(
        `Encrypted JSON backup saved for ${selectedEntries.length} ${
          selectedEntries.length === 1 ? "memory" : "memories"
        }.`
      );
      setBackupPassphrase("");
    } catch {
      setBackupError("Could not encrypt selected memories for export.");
    } finally {
      setIsExportingBackup(false);
    }
  };

  const handleExportCsv = () => {
    setBackupError(null);
    setBackupNotice(null);

    if (selectedEntries.length === 0) {
      setBackupError("Select at least one memory below to export as CSV.");
      return;
    }

    onExportSelectedCsv(selectedEntries);
    setBackupNotice(
      `Spreadsheet CSV exported for ${selectedEntries.length} ${
        selectedEntries.length === 1 ? "memory" : "memories"
      }.`
    );
  };

  const handleExportFullVault = () => {
    setBackupError(null);
    setBackupNotice(null);
    onExportFullVaultJson();
    setBackupNotice(
      `Full encrypted vault JSON backed up (${encryptedRecords.length} records).`
    );
  };

  const handleSaveCreator = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftCreatorName.trim()) return;
    onUpdateCreatorProfile({
      creatorName: draftCreatorName.trim(),
      creatorRelation: draftRelation.trim() || "Creator",
    });
    setEditingCreator(false);
  };

  return (
    <div className="space-y-6">
      {/* Creator Identity Anchor Section */}
      <div className="rounded-2xl bg-[#111827] border border-white/[0.08] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <img
              src="/src/assets/images/creator_profile_portrait_1796453402582.jpg"
              alt={profile.creatorName}
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-xl object-cover border border-white/15 shrink-0"
            />
            <div>
              <h2 className="text-lg font-semibold text-slate-100 font-display">
                Creator Bond &amp; Identity Recognition
              </h2>
              <p className="text-sm text-slate-400 mt-0.5">
                {profile.creatorName} · {profile.creatorRelation} · Wake word &ldquo;{profile.wakeWord}&rdquo;
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setEditingCreator((v) => !v)}
            className="min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-medium bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            {editingCreator ? "Cancel" : "Edit Creator"}
          </button>
        </div>

        {editingCreator && (
          <form onSubmit={handleSaveCreator} className="mt-4 pt-4 border-t border-white/[0.07] grid sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={draftCreatorName}
              onChange={(e) => setDraftCreatorName(e.target.value)}
              placeholder="Creator name"
              className="min-h-[40px] px-3 rounded-lg bg-[#090D14] border border-white/[0.1] text-sm text-slate-100"
            />
            <input
              type="text"
              value={draftRelation}
              onChange={(e) => setDraftRelation(e.target.value)}
              placeholder="Role / relationship"
              className="min-h-[40px] px-3 rounded-lg bg-[#090D14] border border-white/[0.1] text-sm text-slate-100"
            />
            <button
              type="submit"
              className="min-h-[40px] px-4 rounded-lg bg-cyan-400 text-[#090D14] text-sm font-medium hover:bg-cyan-300 transition-colors"
            >
              Save Identity
            </button>
          </form>
        )}
      </div>

      {/* Weekly Emotion Trend D3 Chart */}
      {!isLocked && (
        <WeeklyEmotionTrendChart
          entries={entries}
          activeEmotionFilter={activeEmotionFilter}
          onSelectEmotion={(emo) => {
            if (emotionFilterEnabled && selectedEmotion === emo) {
              setEmotionFilterEnabled(false);
            } else {
              setSelectedEmotion(emo);
              setEmotionFilterEnabled(true);
            }
          }}
        />
      )}

      {/* Encrypted Local Memory Vault */}
      <div className="rounded-2xl bg-[#111827] border border-white/[0.08] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.07]">
          <div>
            <h2 className="text-lg font-semibold text-slate-100 font-display">
              Private Bond Journal
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
              On-device AES-GCM 256-bit · {encryptedRecords.length} encrypted memories · Zero cloud sync
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isLocked && (
              <>
                <button
                  type="button"
                  onClick={() => setShowCiphertext((v) => !v)}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  {showCiphertext ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{showCiphertext ? "Hide Ciphertext" : "Inspect Ciphertext"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowRekeyForm((v) => !v)}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Set Passphrase</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleBackupPanel}
                  aria-expanded={showBackupPanel}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                    showBackupPanel
                      ? "bg-cyan-400/15 border-cyan-400/35 text-cyan-200"
                      : "bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.08] text-slate-200"
                  }`}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Backup</span>
                </button>
                <button
                  type="button"
                  onClick={onLockVault}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/30 text-amber-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Lock Vault</span>
                </button>
              </>
            )}
          </div>
        </div>

        {showRekeyForm && !isLocked && (
          <form onSubmit={handleRekeySubmit} className="mt-4 pb-4 border-b border-white/[0.07] flex flex-wrap items-center gap-2">
            <input
              type="password"
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              placeholder="New local vault passphrase (min 4 chars)"
              className="flex-1 min-w-[220px] min-h-[40px] px-3 rounded-lg bg-[#090D14] border border-white/[0.1] text-sm text-slate-100"
            />
            <button
              type="submit"
              className="min-h-[40px] px-4 rounded-lg bg-cyan-400 text-[#090D14] text-xs font-medium hover:bg-cyan-300"
            >
              Re-encrypt All Memories
            </button>
          </form>
        )}

        {showBackupPanel && !isLocked && (
          <form
            onSubmit={handleExportSelected}
            className="mt-4 pb-4 border-b border-white/[0.07] space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium text-slate-100">
                  Memory Export &amp; Encrypted Backup
                </p>
                <p className="text-xs text-slate-400 tabular-nums mt-0.5">
                  {selectedEntries.length} of {entries.length} memories selected · AES-GCM-256 JSON or spreadsheet CSV
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSelectFilteredMemories}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs text-slate-200 whitespace-nowrap shrink-0"
                >
                  Select Filtered ({filteredEntries.length})
                </button>
                <button
                  type="button"
                  onClick={handleClearSelection}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs text-slate-400 hover:text-slate-200 whitespace-nowrap shrink-0"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="password"
                value={backupPassphrase}
                onChange={(e) => setBackupPassphrase(e.target.value)}
                placeholder="Optional JSON backup passphrase (defaults to vault passphrase)"
                aria-label="Optional backup encryption passphrase"
                className="flex-1 min-w-[240px] min-h-[40px] px-3 rounded-lg bg-[#090D14] border border-white/[0.1] text-sm text-slate-100 placeholder:text-slate-500"
              />
              <button
                type="submit"
                disabled={selectedEntries.length === 0 || isExportingBackup}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-cyan-400 text-[#090D14] text-xs font-semibold hover:bg-cyan-300 disabled:opacity-40 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {isExportingBackup
                    ? "Encrypting..."
                    : `Encrypted JSON (${selectedEntries.length})`}
                </span>
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={selectedEntries.length === 0}
                className="min-h-[40px] px-3.5 py-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-xs font-medium text-slate-100 disabled:opacity-40 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-300" />
                <span>Export CSV ({selectedEntries.length})</span>
              </button>
              <button
                type="button"
                onClick={handleExportFullVault}
                disabled={encryptedRecords.length === 0}
                className="min-h-[40px] px-3.5 py-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-medium text-slate-300 disabled:opacity-40 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-cyan-300" />
                <span>Full Vault JSON ({encryptedRecords.length})</span>
              </button>
            </div>

            <p className="text-[11px] text-slate-500">
              CSV exports selected memories in standard spreadsheet columns (UTF-8) without encryption; JSON exports stay AES-GCM-256 encrypted.
            </p>

            {backupError && (
              <p className="text-xs text-rose-300">{backupError}</p>
            )}
            {backupNotice && (
              <p className="text-xs text-emerald-300 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>{backupNotice}</span>
              </p>
            )}
          </form>
        )}

        {isLocked ? (
          <div className="py-10 max-w-md mx-auto text-center">
            <div className="w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center mx-auto mb-4">
              <Lock className="w-5 h-5 text-cyan-300" />
            </div>
            <h3 className="text-base font-semibold text-slate-100 font-display">
              Local Bond Vault Locked
            </h3>
            <p className="text-sm text-slate-400 mt-1.5">
              {encryptedRecords.length} AES-GCM encrypted records remain sealed on this device. Enter your passphrase to decrypt locally.
            </p>
            <p className="text-xs text-slate-500 mt-1 font-mono">
              Default passphrase: hayat-edge-bond
            </p>

            <form onSubmit={handleUnlockSubmit} className="mt-5 flex items-center gap-2">
              <input
                type="password"
                value={unlockPass}
                onChange={(e) => setUnlockPass(e.target.value)}
                placeholder="Enter vault passphrase"
                className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#090D14] border border-white/[0.1] text-sm text-slate-100"
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-xl bg-cyan-400 text-[#090D14] text-sm font-medium hover:bg-cyan-300 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Unlock className="w-4 h-4" />
                <span>Unlock</span>
              </button>
            </form>

            {vaultError && (
              <p className="mt-3 text-xs text-rose-300">{vaultError}</p>
            )}
          </div>
        ) : (
          <div className="pt-4 space-y-4">
            {/* Add Manual Journal Entry */}
            <form onSubmit={handleAddNote} className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Log a private bond memory or emotional reflection..."
                className="flex-1 min-w-[240px] min-h-[44px] px-3.5 rounded-xl bg-[#090D14] border border-white/[0.09] text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/50"
              />
              <select
                value={noteEmotion}
                onChange={(e) => setNoteEmotion(e.target.value as EmotionCue)}
                aria-label="Select emotional cue"
                className="min-h-[44px] px-3 rounded-xl bg-[#090D14] border border-white/[0.09] text-sm text-slate-200"
              >
                <option value="warm">Mood: Warm</option>
                <option value="joyful">Mood: Joyful</option>
                <option value="calm">Mood: Calm</option>
                <option value="excited">Mood: Excited</option>
                <option value="energized">Mood: Energized</option>
                <option value="reflective">Mood: Reflective</option>
                <option value="grateful">Mood: Grateful</option>
                <option value="stressed">Mood: Stressed</option>
                <option value="curious">Mood: Curious</option>
                <option value="neutral">Mood: Neutral</option>
              </select>
              <button
                type="submit"
                disabled={!noteText.trim()}
                className="min-h-[44px] px-4 rounded-xl bg-cyan-400 text-[#090D14] text-sm font-medium hover:bg-cyan-300 disabled:opacity-40 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Encrypt &amp; Save</span>
              </button>
            </form>

            {/* Search & Detected Emotion Filter Toggle */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[200px] max-w-xs">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search memories..."
                    className="w-full min-h-[40px] pl-9 pr-3 rounded-lg bg-[#090D14] border border-white/[0.08] text-xs text-slate-200 placeholder:text-slate-500"
                  />
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={emotionFilterEnabled}
                    onClick={() => setEmotionFilterEnabled((prev) => !prev)}
                    className={`min-h-[40px] px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-2.5 transition-colors whitespace-nowrap shrink-0 ${
                      emotionFilterEnabled
                        ? "bg-cyan-400/15 border-cyan-400/35 text-cyan-200"
                        : "bg-[#090D14] border-white/[0.08] text-slate-300 hover:border-white/[0.16]"
                    }`}
                  >
                    <Filter className="w-3.5 h-3.5 shrink-0" />
                    <span>Filter by Emotion</span>
                    <span
                      className={`w-8 h-4.5 rounded-md p-0.5 flex items-center transition-colors ${
                        emotionFilterEnabled ? "bg-cyan-400 justify-end" : "bg-slate-700 justify-start"
                      }`}
                      aria-hidden="true"
                    >
                      <span className="w-3.5 h-3.5 rounded-sm bg-[#090D14]" />
                    </span>
                  </button>
                </div>
              </div>

              {emotionFilterEnabled && (
                <div
                  className="flex flex-wrap items-center justify-between gap-2 p-2 bg-[#090D14] rounded-xl border border-white/[0.07]"
                  role="group"
                  aria-label="Filter memories by detected emotion"
                >
                  <div className="flex items-center gap-1 overflow-x-auto max-w-full">
                    {EMOTION_OPTIONS.map((emo) => (
                      <button
                        key={emo}
                        type="button"
                        onClick={() => setSelectedEmotion(emo)}
                        aria-pressed={selectedEmotion === emo}
                        className={`min-h-[34px] px-2.5 py-1 rounded-md text-xs capitalize transition-colors whitespace-nowrap shrink-0 ${
                          selectedEmotion === emo
                            ? "bg-cyan-400/20 border border-cyan-400/40 text-cyan-200 font-medium"
                            : "text-slate-400 hover:text-slate-200 border border-transparent"
                        }`}
                      >
                        {emo}
                      </button>
                    ))}
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400 px-1.5 whitespace-nowrap shrink-0">
                    {filteredEntries.length} matching &ldquo;{selectedEmotion}&rdquo;
                  </span>
                </div>
              )}
            </div>

            {/* Chronological Memory Feed */}
            {filteredEntries.length === 0 ? (
              <div className="py-10 text-center border-t border-white/[0.06]">
                <p className="text-sm text-slate-400">
                  No memories match the current filter. Talk to HAYAT or log an entry above.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                {filteredEntries.map((entry) => {
                  const rawCipher = cipherMap.get(entry.id);
                  const isSelected = selectedMemoryIds.includes(entry.id);
                  return (
                    <div
                      key={entry.id}
                      className={`py-4 flex items-start justify-between gap-4 transition-colors ${
                        showBackupPanel && isSelected ? "bg-cyan-400/[0.04] -mx-2 px-2 rounded-lg" : ""
                      }`}
                    >
                      {showBackupPanel && (
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={isSelected}
                          aria-label={`Select memory from ${formatChronologicalTimestamp(entry.timestamp)} for encrypted backup`}
                          onClick={() => toggleSelectMemory(entry.id)}
                          className={`mt-0.5 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border transition-colors shrink-0 ${
                            isSelected
                              ? "bg-cyan-400 border-cyan-400 text-[#090D14]"
                              : "bg-[#090D14] border-white/[0.15] text-transparent hover:border-cyan-400/50"
                          }`}
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
                          <span>{formatChronologicalTimestamp(entry.timestamp)}</span>
                          <span aria-hidden="true">·</span>
                          <span className={entry.isCreator ? "text-cyan-300" : "text-amber-300"}>
                            {entry.speaker}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">Mood: {entry.emotion}</span>
                          <span aria-hidden="true">·</span>
                          <span>{entry.language}</span>
                        </div>

                        <p className="mt-1.5 text-sm text-slate-100 leading-relaxed">
                          {entry.text}
                        </p>

                        {entry.actionTaken && (
                          <p className="mt-1 text-xs text-slate-400">
                            Device action: {entry.actionTaken}
                          </p>
                        )}

                        {showCiphertext && rawCipher && (
                          <div className="mt-2.5 p-2.5 rounded-lg bg-[#090D14] border border-white/[0.07] font-mono text-[11px] text-slate-400 break-all">
                            <span className="text-cyan-300">AES-GCM IV:</span> {rawCipher.ivBase64}{" "}
                            <span className="text-cyan-300 ml-2">CIPHER:</span>{" "}
                            {rawCipher.cipherBase64.slice(0, 96)}...
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onDeleteMemory(entry.id)}
                        aria-label="Delete memory entry"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-300 hover:bg-white/[0.04] transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between">
              <span className="text-xs text-slate-500">
                Stored exclusively in browser localStorage via Web Crypto API.
              </span>
              <button
                type="button"
                onClick={onWipeVault}
                className="text-xs text-rose-400 hover:text-rose-300 transition-colors"
              >
                Reset Local Vault
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
