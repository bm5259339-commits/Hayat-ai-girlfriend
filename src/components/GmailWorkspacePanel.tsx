import { useCallback, useEffect, useState } from "react";
import type { User } from "firebase/auth";
import {
  AlertTriangle,
  Check,
  Info,
  LogOut,
  Mail,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { getApiUrl } from "../lib/apiClient";
import {
  clearGmailAccessToken,
  getGmailAccessToken,
  initGmailAuth,
  signInWithGoogleForGmail,
  signOutGmail,
} from "../lib/gmailAuth";
import {
  fetchGmailInboxSnapshot,
  type GmailInboxSnapshot,
  type GmailMessageSummary,
  sendGmailMessage,
} from "../lib/gmailService";

interface GmailWorkspacePanelProps {
  assistantName: string;
  preferredAddress: string;
  onSpeakLocalSummary?: (summaryText: string) => void;
}

function extractEmailAddress(fromHeader: string): string {
  const match = fromHeader.match(/<([^>]+)>/);
  if (match && match[1]) return match[1].trim();
  return fromHeader.trim();
}

export function GmailWorkspacePanel({
  assistantName,
  preferredAddress,
  onSpeakLocalSummary,
}: GmailWorkspacePanelProps) {
  const [user, setUser] = useState<User | null>(null);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [snapshot, setSnapshot] = useState<GmailInboxSnapshot | null>(null);
  const [isLoadingInbox, setIsLoadingInbox] = useState(false);
  const [inboxError, setInboxError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("is:unread");

  const [toEmail, setToEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [showSendConfirm, setShowSendConfirm] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [draftingMessageId, setDraftingMessageId] = useState<string | null>(null);
  const [sendNotice, setSendNotice] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);

  const [showRealityCheck, setShowRealityCheck] = useState(false);

  const loadInbox = useCallback(
    async (queryOverride?: string) => {
      const token = getGmailAccessToken();
      if (!token) {
        setNeedsAuth(true);
        return;
      }
      setIsLoadingInbox(true);
      setInboxError(null);
      try {
        const result = await fetchGmailInboxSnapshot(token, {
          maxResults: 6,
          query: queryOverride ?? searchQuery,
        });
        setSnapshot(result);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not load Gmail messages.";
        if (msg.includes("401") || msg.toLowerCase().includes("invalid credentials")) {
          clearGmailAccessToken();
          setNeedsAuth(true);
        }
        setInboxError(msg);
      } finally {
        setIsLoadingInbox(false);
      }
    },
    [searchQuery]
  );

  useEffect(() => {
    const unsubscribe = initGmailAuth(
      (authedUser) => {
        setUser(authedUser);
        setNeedsAuth(false);
      },
      (maybeUser) => {
        setUser(maybeUser);
        setNeedsAuth(true);
      }
    );
    return unsubscribe;
  }, []);

  const handleSignIn = async () => {
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      const result = await signInWithGoogleForGmail();
      setUser(result.user);
      setNeedsAuth(false);
      await loadInbox("is:unread");
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : "Google Sign-In was cancelled or failed."
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOutGmail();
    setUser(null);
    setNeedsAuth(true);
    setSnapshot(null);
    setSendNotice(null);
  };

  const handleReplyFromMessage = (msg: GmailMessageSummary) => {
    setToEmail(extractEmailAddress(msg.from));
    setSubject(msg.subject.startsWith("Re:") ? msg.subject : `Re: ${msg.subject}`);
    setBody(`Hi,\n\nThanks for your email regarding "${msg.subject}".\n\nBest regards,\n${preferredAddress}`);
    setSendNotice(null);
    setSendError(null);
  };

  const handleDraftReplyWithGemini = async (msg: GmailMessageSummary) => {
    if (msg.isSensitive) return;
    setDraftingMessageId(msg.id);
    setToEmail(extractEmailAddress(msg.from));
    setSubject(msg.subject.startsWith("Re:") ? msg.subject : `Re: ${msg.subject}`);
    setSendNotice(null);
    setSendError(null);

    try {
      const res = await fetch(getApiUrl("/api/hayat/draft-email"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          from: msg.from,
          subject: msg.subject,
          snippet: msg.snippet,
          assistantName,
          preferredAddress,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        draftBody?: string;
        error?: string;
      };
      if (!res.ok || !data.draftBody) {
        throw new Error(data.error || "Could not generate email draft with Gemini.");
      }
      setBody(data.draftBody);
      setSendNotice("Gemini drafted a reply below — review it carefully before sending.");
    } catch (err) {
      setSendError(
        err instanceof Error ? err.message : "Could not reach Gemini draft service."
      );
    } finally {
      setDraftingMessageId(null);
    }
  };

  const handleRequestSend = (e: React.FormEvent) => {
    e.preventDefault();
    setSendError(null);
    setSendNotice(null);
    if (!toEmail.trim() || !toEmail.includes("@")) {
      setSendError("Please enter a valid recipient email address.");
      return;
    }
    if (!subject.trim()) {
      setSendError("Please enter an email subject.");
      return;
    }
    if (!body.trim()) {
      setSendError("Please enter a message body.");
      return;
    }
    setShowSendConfirm(true);
  };

  const handleConfirmSend = async () => {
    const token = getGmailAccessToken();
    if (!token) {
      setShowSendConfirm(false);
      setNeedsAuth(true);
      setSendError("Please sign in with Google again before sending.");
      return;
    }

    setIsSending(true);
    setSendError(null);
    try {
      await sendGmailMessage(token, {
        to: toEmail,
        subject,
        body,
      });
      setShowSendConfirm(false);
      setSendNotice(`Email sent to ${toEmail.trim()}.`);
      setToEmail("");
      setSubject("");
      setBody("");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to send email.";
      if (msg.includes("401")) {
        clearGmailAccessToken();
        setNeedsAuth(true);
      }
      setSendError(msg);
      setShowSendConfirm(false);
    } finally {
      setIsSending(false);
    }
  };

  const handleSpeakSummary = () => {
    if (!snapshot || !onSpeakLocalSummary) return;
    const readable = snapshot.messages.filter((m) => !m.isSensitive);
    const firstPart =
      readable.length > 0
        ? readable
            .slice(0, 2)
            .map((m) => `${m.from.split("<")[0].trim()}: ${m.subject}`)
            .join("; ")
        : "no non-sensitive unread emails to read aloud";

    const privacyNote =
      snapshot.skippedSensitiveCount > 0
        ? ` ${snapshot.skippedSensitiveCount} sensitive OTP or banking email(s) were skipped for your safety.`
        : "";

    onSpeakLocalSummary(
      `${preferredAddress}, Gmail inbox mein ${snapshot.unreadCount} unread emails hain — ${firstPart}.${privacyNote}`
    );
  };

  return (
    <div className="rounded-2xl bg-[#111827] border border-white/[0.08] p-5 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-white/[0.07]">
        <div>
          <h2 className="text-lg font-semibold text-slate-100 font-display">
            Gmail Integration &amp; Privacy Guard
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Read-only &amp; send access · In-memory token only · Confirmation required before sending
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowRealityCheck((v) => !v)}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#090D14] border border-white/[0.08] text-xs font-medium text-slate-300 hover:text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Info className="w-3.5 h-3.5 text-cyan-300" />
            <span>{showRealityCheck ? "Hide Scope Limits" : "Scope Reality Check"}</span>
          </button>

          {!needsAuth && user && (
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#090D14] border border-white/[0.08] text-xs font-medium text-slate-300 hover:text-rose-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Disconnect</span>
            </button>
          )}
        </div>
      </div>

      {/* Scope & Full Control Reality Check */}
      {showRealityCheck && (
        <div className="p-4 rounded-xl bg-[#090D14] border border-white/[0.08] space-y-2.5 text-xs">
          <p className="font-semibold text-slate-100">
            Gmail Scope &amp; &ldquo;Full Control&rdquo; Reality Check
          </p>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <p className="text-emerald-300 font-medium">Allowed with Permission (gmail.readonly + gmail.send)</p>
              <p className="text-slate-400 leading-relaxed">
                Check inbox unread count, summarize non-sensitive emails, search sender metadata, and send emails after explicit user confirmation.
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-amber-300 font-medium">Never Granted by Gmail</p>
              <p className="text-slate-400 leading-relaxed">
                No Google account password or 2FA bypass, no phone/app admin control, no Drive/Calendar/Contacts access, and no deleting mail without explicit modify scope.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Official Google Sign-In Gate when unauthenticated */}
      {needsAuth ? (
        <div className="p-6 rounded-xl bg-[#090D14] border border-white/[0.08] flex flex-col items-center text-center space-y-4">
          <div className="w-11 h-11 rounded-full bg-cyan-400/12 border border-cyan-400/30 flex items-center justify-center">
            <Mail className="w-5 h-5 text-cyan-300" />
          </div>
          <div className="space-y-1 max-w-md">
            <p className="text-sm font-semibold text-slate-100">
              {user
                ? `Re-connect Gmail for ${user.email}`
                : `Connect Gmail to ${assistantName}`}
            </p>
            <p className="text-xs text-slate-400 leading-relaxed">
              Sign in with Google to allow {assistantName} to read non-sensitive emails and send drafts with your explicit confirmation. Access tokens stay strictly in memory and are never saved to localStorage.
            </p>
          </div>

          <button
            type="button"
            disabled={isLoggingIn}
            onClick={() => void handleSignIn()}
            className="gsi-material-button inline-flex items-center justify-center rounded-full bg-white text-[#1F1F1F] border border-[#747775] hover:bg-[#F3F6FB] active:bg-[#E8EEF7] px-5 min-h-[42px] text-sm font-medium shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
          >
            <span className="gsi-material-button-content-wrapper flex items-center gap-3">
              <span className="gsi-material-button-icon w-[18px] h-[18px] shrink-0">
                <svg
                  version="1.1"
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 48 48"
                  className="block w-full h-full"
                >
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                  <path fill="none" d="M0 0h48v48H0z" />
                </svg>
              </span>
              <span className="gsi-material-button-contents whitespace-nowrap">
                {isLoggingIn ? "Connecting Google..." : "Sign in with Google"}
              </span>
            </span>
          </button>

          {authError && <p className="text-xs text-rose-300 max-w-md">{authError}</p>}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Connected Account Summary */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[#090D14] border border-white/[0.08]">
            <div className="flex items-center gap-2.5 min-w-0">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-100 truncate">
                  Connected: {user?.email ?? "Authorized Gmail Account"}
                </p>
                <p className="text-[11px] text-slate-400 font-mono tabular-nums">
                  {snapshot
                    ? `${snapshot.unreadCount} unread · ${snapshot.messages.length} checked · ${snapshot.skippedSensitiveCount} sensitive skipped`
                    : "Privacy Guard active · Sensitive OTP & bank messages hidden from LLM"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {snapshot && onSpeakLocalSummary && (
                <button
                  type="button"
                  onClick={handleSpeakSummary}
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-cyan-400/15 border border-cyan-400/35 text-xs font-medium text-cyan-200 hover:bg-cyan-400/25 whitespace-nowrap shrink-0"
                >
                  Read Summary Aloud
                </button>
              )}
              <button
                type="button"
                disabled={isLoadingInbox}
                onClick={() => void loadInbox()}
                className="min-h-[34px] px-3 py-1 rounded-lg bg-[#111827] border border-white/[0.08] text-xs font-medium text-slate-200 hover:text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingInbox ? "animate-spin" : ""}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {/* Search & Quick Filters */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadInbox();
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Gmail (e.g. is:unread, from:github)"
                className="w-full min-h-[38px] pl-8 pr-3 rounded-xl bg-[#090D14] border border-white/[0.1] text-xs text-slate-100 placeholder:text-slate-500"
              />
            </div>
            <button
              type="submit"
              disabled={isLoadingInbox}
              className="min-h-[38px] px-3.5 rounded-xl bg-cyan-400 text-[#090D14] hover:bg-cyan-300 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              Search Inbox
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("is:unread");
                void loadInbox("is:unread");
              }}
              className="min-h-[38px] px-3 rounded-xl bg-[#090D14] border border-white/[0.08] text-xs text-slate-300 hover:text-white whitespace-nowrap shrink-0"
            >
              Unread
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("in:inbox");
                void loadInbox("in:inbox");
              }}
              className="min-h-[38px] px-3 rounded-xl bg-[#090D14] border border-white/[0.08] text-xs text-slate-300 hover:text-white whitespace-nowrap shrink-0"
            >
              Latest 6
            </button>
          </form>

          {inboxError && (
            <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
              {inboxError}
            </p>
          )}

          {/* Email Summaries */}
          <div className="space-y-2">
            {!snapshot && !isLoadingInbox && (
              <div className="p-4 rounded-xl bg-[#090D14] border border-white/[0.06] text-xs text-slate-400 text-center">
                Click <span className="text-cyan-300 font-medium">Search Inbox</span> or{" "}
                <span className="text-cyan-300 font-medium">Refresh</span> to load unread messages.
              </div>
            )}

            {snapshot && snapshot.messages.length === 0 && (
              <div className="p-4 rounded-xl bg-[#090D14] border border-white/[0.06] text-xs text-slate-400 text-center">
                No emails matched query <code className="text-slate-200">{searchQuery}</code>.
              </div>
            )}

            {snapshot?.messages.map((msg) => (
              <div
                key={msg.id}
                className={`p-3.5 rounded-xl border space-y-1.5 ${
                  msg.isSensitive
                    ? "bg-amber-400/[0.04] border-amber-400/25"
                    : "bg-[#090D14] border-white/[0.07]"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-100 truncate">
                      {msg.subject}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                      {msg.from}
                    </p>
                  </div>

                  {msg.isSensitive ? (
                    <span className="text-[11px] text-amber-300 flex items-center gap-1 shrink-0">
                      <AlertTriangle className="w-3 h-3" />
                      <span>Privacy Masked</span>
                    </span>
                  ) : (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={draftingMessageId === msg.id}
                        onClick={() => void handleDraftReplyWithGemini(msg)}
                        className="min-h-[30px] px-2.5 rounded-lg bg-cyan-400/12 border border-cyan-400/30 text-[11px] text-cyan-200 hover:bg-cyan-400/20 disabled:opacity-60 flex items-center gap-1 whitespace-nowrap shrink-0"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>{draftingMessageId === msg.id ? "Drafting..." : "Gemini Draft"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReplyFromMessage(msg)}
                        className="min-h-[30px] px-2.5 rounded-lg bg-[#111827] border border-white/[0.08] text-[11px] text-slate-300 hover:text-white whitespace-nowrap shrink-0"
                      >
                        Template
                      </button>
                    </div>
                  )}
                </div>

                <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">
                  {msg.snippet}
                </p>
              </div>
            ))}
          </div>

          {/* Compose & Confirm Send Form */}
          <form
            onSubmit={handleRequestSend}
            className="pt-4 border-t border-white/[0.07] space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-100">
                Compose Email (Confirm Before Send)
              </p>
              <span className="text-[11px] text-slate-400">
                Uses gmail.send · Requires confirmation
              </span>
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5">
              <input
                type="email"
                value={toEmail}
                onChange={(e) => setToEmail(e.target.value)}
                placeholder="Recipient email (To)"
                className="min-h-[38px] px-3 rounded-xl bg-[#090D14] border border-white/[0.1] text-xs text-slate-100 placeholder:text-slate-500"
              />
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Subject"
                className="min-h-[38px] px-3 rounded-xl bg-[#090D14] border border-white/[0.1] text-xs text-slate-100 placeholder:text-slate-500"
              />
            </div>

            <textarea
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write your message..."
              className="w-full p-3 rounded-xl bg-[#090D14] border border-white/[0.1] text-xs text-slate-100 placeholder:text-slate-500"
            />

            {sendError && <p className="text-xs text-rose-300">{sendError}</p>}
            {sendNotice && (
              <p className="text-xs text-emerald-300 flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5" />
                <span>{sendNotice}</span>
              </p>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                className="min-h-[38px] px-4 py-2 rounded-xl bg-cyan-400 text-[#090D14] hover:bg-cyan-300 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Review &amp; Send</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mandatory Explicit User Confirmation Dialog Before Sending Email */}
      {showSendConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-gmail-send-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#111827] border border-white/[0.14] p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="confirm-gmail-send-title"
                  className="text-base font-semibold text-slate-100"
                >
                  Confirm Email Send
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  HAYAT will send this email from your connected Gmail account only after you confirm.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSendConfirm(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
                aria-label="Close confirmation dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-[#090D14] border border-white/[0.08] space-y-2 text-xs">
              <div>
                <span className="text-slate-400">To: </span>
                <span className="text-slate-100 font-medium break-all">{toEmail}</span>
              </div>
              <div>
                <span className="text-slate-400">Subject: </span>
                <span className="text-slate-100 font-medium">{subject}</span>
              </div>
              <div className="pt-2 border-t border-white/[0.06]">
                <p className="text-slate-300 whitespace-pre-wrap leading-relaxed max-h-40 overflow-y-auto">
                  {body}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isSending}
                onClick={() => setShowSendConfirm(false)}
                className="min-h-[38px] px-4 py-2 rounded-xl bg-[#090D14] border border-white/[0.1] text-xs font-medium text-slate-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSending}
                onClick={() => void handleConfirmSend()}
                className="min-h-[38px] px-4 py-2 rounded-xl bg-cyan-400 text-[#090D14] hover:bg-cyan-300 text-xs font-semibold flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSending ? "Sending..." : "Confirm & Send Email"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
