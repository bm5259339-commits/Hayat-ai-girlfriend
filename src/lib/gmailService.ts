export interface GmailMessageSummary {
  id: string;
  threadId: string;
  from: string;
  subject: string;
  date: string;
  snippet: string;
  isSensitive: boolean;
  sensitiveReason: string | null;
}

export interface GmailInboxSnapshot {
  unreadCount: number;
  messages: GmailMessageSummary[];
  skippedSensitiveCount: number;
}

const SENSITIVE_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: "OTP / verification code", regex: /\b(otp|one[- ]time password|verification code|2fa)\b/i },
  { label: "Banking / transaction", regex: /\b(bank|ifsc|upi|account statement|debit card|credit card|netbanking)\b/i },
  { label: "Password / security credential", regex: /\b(password|reset password|passcode|pin|cvv)\b/i },
  { label: "Government ID", regex: /\b(aadhaar|aadhar|pan card|passport)\b/i },
];

export function sanitizeEmailText(text: string): string {
  return text
    .replace(/\b\d{6}\b/g, "[OTP]")
    .replace(/\b(?:\d[ -]*?){13,16}\b/g, "[CARD]")
    .replace(/(password|passcode|pin)\s*[:=]\s*\S+/gi, "$1: [REDACTED]");
}

export function detectSensitiveEmail(
  subject: string,
  snippet: string
): { isSensitive: boolean; reason: string | null } {
  const combined = `${subject} ${snippet}`;
  for (const rule of SENSITIVE_PATTERNS) {
    if (rule.regex.test(combined)) {
      return { isSensitive: true, reason: rule.label };
    }
  }
  return { isSensitive: false, reason: null };
}

function getHeader(
  headers: Array<{ name?: string; value?: string }> | undefined,
  targetName: string
): string {
  if (!Array.isArray(headers)) return "";
  const match = headers.find(
    (h) => h.name?.toLowerCase() === targetName.toLowerCase()
  );
  return match?.value ?? "";
}

function encodeBase64UrlUtf8(raw: string): string {
  const bytes = new TextEncoder().encode(raw);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

export async function fetchGmailInboxSnapshot(
  accessToken: string,
  options?: { maxResults?: number; query?: string }
): Promise<GmailInboxSnapshot> {
  const maxResults = Math.min(Math.max(options?.maxResults ?? 6, 1), 15);
  const query = options?.query?.trim() || "in:inbox";

  const headers = {
    Authorization: `Bearer ${accessToken}`,
  };

  // 1. Fetch unread count on INBOX label
  const labelRes = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/labels/INBOX",
    { headers }
  );
  if (!labelRes.ok) {
    const errJson = (await labelRes.json().catch(() => ({}))) as {
      error?: { message?: string };
    };
    throw new Error(
      errJson?.error?.message || `Gmail label check failed (${labelRes.status})`
    );
  }
  const labelData = (await labelRes.json()) as { messagesUnread?: number };
  const unreadCount = Number(labelData.messagesUnread ?? 0);

  // 2. List matching message IDs
  const listUrl = new URL("https://gmail.googleapis.com/gmail/v1/users/me/messages");
  listUrl.searchParams.set("maxResults", String(maxResults));
  listUrl.searchParams.set("q", query);

  const listRes = await fetch(listUrl.toString(), { headers });
  if (!listRes.ok) {
    const errJson = (await listRes.json().catch(() => ({}))) as {
      error?: { message?: string };
    };
    throw new Error(
      errJson?.error?.message || `Gmail list failed (${listRes.status})`
    );
  }

  const listData = (await listRes.json()) as {
    messages?: Array<{ id: string; threadId?: string }>;
  };

  const refs = listData.messages ?? [];
  if (refs.length === 0) {
    return { unreadCount, messages: [], skippedSensitiveCount: 0 };
  }

  // 3. Fetch metadata-only summaries (never pull raw attachments or pass PII to cloud LLM)
  const summaries = await Promise.all(
    refs.map(async (ref): Promise<GmailMessageSummary | null> => {
      const msgUrl = new URL(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(
          ref.id
        )}`
      );
      msgUrl.searchParams.set("format", "metadata");
      msgUrl.searchParams.append("metadataHeaders", "From");
      msgUrl.searchParams.append("metadataHeaders", "Subject");
      msgUrl.searchParams.append("metadataHeaders", "Date");

      const msgRes = await fetch(msgUrl.toString(), { headers });
      if (!msgRes.ok) return null;

      const msgData = (await msgRes.json()) as {
        id: string;
        threadId?: string;
        snippet?: string;
        payload?: { headers?: Array<{ name?: string; value?: string }> };
      };

      const rawSubject = getHeader(msgData.payload?.headers, "Subject") || "(No subject)";
      const rawFrom = getHeader(msgData.payload?.headers, "From") || "Unknown sender";
      const rawDate = getHeader(msgData.payload?.headers, "Date");
      const rawSnippet = msgData.snippet ?? "";

      const sensitivity = detectSensitiveEmail(rawSubject, rawSnippet);

      return {
        id: msgData.id,
        threadId: msgData.threadId ?? ref.threadId ?? msgData.id,
        from: rawFrom,
        subject: sensitivity.isSensitive
          ? `[Sensitive Email Hidden — ${sensitivity.reason}]`
          : sanitizeEmailText(rawSubject),
        date: rawDate,
        snippet: sensitivity.isSensitive
          ? "Skipped by HAYAT Privacy Guard to protect OTP, banking, or credential details."
          : sanitizeEmailText(rawSnippet),
        isSensitive: sensitivity.isSensitive,
        sensitiveReason: sensitivity.reason,
      };
    })
  );

  const messages = summaries.filter((item): item is GmailMessageSummary => item !== null);
  const skippedSensitiveCount = messages.filter((m) => m.isSensitive).length;

  return {
    unreadCount,
    messages,
    skippedSensitiveCount,
  };
}

export async function sendGmailMessage(
  accessToken: string,
  params: { to: string; subject: string; body: string }
): Promise<{ id: string }> {
  const to = sanitizeHeaderValue(params.to);
  const subject = sanitizeHeaderValue(params.subject);
  const body = params.body.trim();

  if (!to || !to.includes("@")) {
    throw new Error("Please enter a valid recipient email address.");
  }
  if (!subject) {
    throw new Error("Please provide an email subject.");
  }
  if (!body) {
    throw new Error("Please write a message body before sending.");
  }

  const rfc2822 = [
    `To: ${to}`,
    `Subject: ${subject}`,
    "Content-Type: text/plain; charset=UTF-8",
    "MIME-Version: 1.0",
    "",
    body,
  ].join("\r\n");

  const raw = encodeBase64UrlUtf8(rfc2822);

  const res = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ raw }),
    }
  );

  if (!res.ok) {
    const errJson = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
    };
    throw new Error(
      errJson?.error?.message || `Failed to send email (${res.status})`
    );
  }

  const data = (await res.json()) as { id?: string };
  return { id: data.id ?? "sent" };
}
