// Emails are sent through Resend's HTTP API: Cloudflare Workers can't use SMTP libraries.
// Without RESEND_API_KEY the service logs a dry run instead of sending.

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface EmailSendOptions {
  apiKey?: string;
  fromAddress?: string;
  fetchImpl?: FetchLike;
}

export interface SendWelcomeEmailOptions extends EmailSendOptions {
  toEmail: string;
  userName?: string;
  dailyQuota?: number;
  dashboardUrl?: string;
}

export interface SendLoginAlertOptions extends EmailSendOptions {
  toEmail: string;
  userName?: string;
  loginTime?: Date;
  userAgent?: string;
  ipAddress?: string;
}

export interface SendAccountDeletedEmailOptions extends EmailSendOptions {
  toEmail: string;
  userName?: string;
  deletedAt?: Date;
  initiatedBy?: "self" | "admin";
}

export interface SendSessionsRevokedEmailOptions extends EmailSendOptions {
  toEmail: string;
  userName?: string;
  revokedAt?: Date;
  initiatedBy?: "self" | "admin";
  userAgent?: string;
  ipAddress?: string;
}

export interface SendAccountSuspendedEmailOptions extends EmailSendOptions {
  toEmail: string;
  userName?: string;
  reason?: string;
  supportEmail?: string;
}

export interface PolicyUpdateRecipient {
  toEmail: string;
  userName?: string;
}

export interface SendPolicyUpdateEmailOptions extends EmailSendOptions {
  subject: string;
  summary: string;
  effectiveDate: string;
  policyUrl?: string;
}

export interface DigestTopicItem {
  topic: string;
  reason?: string | null;
}

export interface DigestSavedItem {
  title: string;
  url: string;
  type: string;
}

export interface WeeklyDigestRecipient {
  toEmail: string;
  userName?: string;
  unsubscribeUrl: string;
  apiUnsubscribeUrl?: string;
  suggestedTopics: DigestTopicItem[];
  savedResources: DigestSavedItem[];
}

export interface ResourceListItem {
  title: string;
  url: string;
  type: string;
  description?: string | null;
  popularity?: string | null;
  author?: string | null;
}

export interface SendResourceListEmailOptions extends EmailSendOptions {
  toEmail: string;
  userName?: string;
  kind: "search" | "saved";
  topic?: string;
  resources: ResourceListItem[];
  dashboardUrl?: string;
}

type ResendPayload = {
  from: string;
  to: string[];
  subject: string;
  html: string;
  headers?: Record<string, string>;
};

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const RESEND_BATCH_ENDPOINT = "https://api.resend.com/emails/batch";
const MAX_BATCH_SIZE = 100;

export const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] as string);

export const toSafeLink = (raw: string | undefined | null, fallback = "https://learnopto.site"): string => {
  if (!raw) return fallback;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // Fall back to safe site URL
  }
  return fallback;
};

const displayNameFor = (toEmail: string, userName?: string): string =>
  escapeHtml((userName && userName.trim()) || toEmail.split("@")[0] || "Learner");

const defaultFromAddress = (override?: string): string =>
  override || process.env.EMAIL_FROM || "LearnOpto <no-reply@learnopto.site>";

const defaultSecurityFromAddress = (override?: string): string =>
  override || process.env.EMAIL_FROM || "LearnOpto Security <no-reply@learnopto.site>";

const defaultApiKey = (override?: string): string | undefined =>
  override !== undefined ? override : process.env.RESEND_API_KEY;

const renderEmailShell = (opts: {
  heading: string;
  subheading?: string;
  greeting: string;
  bodyHtml: string;
  footerHtml?: string;
  accent?: "emerald" | "indigo" | "amber";
}): string => {
  const headerGradient =
    opts.accent === "indigo"
      ? "linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)"
      : opts.accent === "amber"
        ? "linear-gradient(135deg, #b45309 0%, #d97706 100%)"
        : "linear-gradient(135deg, #059669 0%, #10b981 100%)";

  const footer =
    opts.footerHtml ??
    `&copy; ${new Date().getFullYear()} LearnOpto &middot; <a href="https://learnopto.site" style="color:#6b7280;text-decoration:underline;">learnopto.site</a>`;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;background-color:#f4f7f6;margin:0;padding:20px;color:#1f2937;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 4px 15px rgba(0,0,0,0.05);">
    <div style="background:${headerGradient};padding:28px 24px;text-align:center;color:#ffffff;">
      <h1 style="margin:0;font-size:22px;font-weight:700;letter-spacing:0.2px;">${escapeHtml(opts.heading)}</h1>
      ${opts.subheading ? `<p style="margin:8px 0 0;font-size:13px;opacity:0.92;">${escapeHtml(opts.subheading)}</p>` : ""}
    </div>
    <div style="padding:28px 24px;line-height:1.6;font-size:14px;">
      <p style="margin:0 0 14px;font-size:17px;font-weight:600;color:#111827;">Hello ${opts.greeting},</p>
      ${opts.bodyHtml}
    </div>
    <div style="background:#f9fafb;padding:18px 24px;text-align:center;font-size:12px;color:#6b7280;border-top:1px solid #f3f4f6;">
      ${footer}
    </div>
  </div>
</body>
</html>`;
};

const renderCtaButton = (label: string, href: string): string =>
  `<p style="margin:24px 0 8px;">
    <a href="${escapeHtml(toSafeLink(href))}" style="display:inline-block;background:#10b981;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:11px 20px;border-radius:8px;">${escapeHtml(label)}</a>
  </p>`;

const postResend = async (
  payload: ResendPayload,
  options: EmailSendOptions,
  label: string
): Promise<boolean> => {
  try {
    const apiKey = defaultApiKey(options.apiKey);
    if (!apiKey) {
      console.log(`[EMAIL SERVICE - DRY RUN] RESEND_API_KEY not set; skipped ${label} for ${payload.to.join(", ")}.`);
      return false;
    }

    const fetchImpl: FetchLike = options.fetchImpl ?? ((input, init) => fetch(input, init));
    const response = await fetchImpl(RESEND_ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      console.error(`[EMAIL SERVICE ERROR] Resend (${label}) responded ${response.status}: ${await response.text()}`);
      return false;
    }
    return true;
  } catch (error) {
    console.error(`[EMAIL SERVICE ERROR] Failed to send ${label}:`, error);
    return false;
  }
};

export const postResendBatch = async (
  payloads: ResendPayload[],
  options: EmailSendOptions,
  label: string
): Promise<{ sent: number; failed: number; dryRun: boolean }> => {
  if (payloads.length === 0) return { sent: 0, failed: 0, dryRun: false };

  const apiKey = defaultApiKey(options.apiKey);
  if (!apiKey) {
    console.log(`[EMAIL SERVICE - DRY RUN] RESEND_API_KEY not set; skipped ${payloads.length} ${label} email(s).`);
    return { sent: 0, failed: 0, dryRun: true };
  }

  const fetchImpl: FetchLike = options.fetchImpl ?? ((input, init) => fetch(input, init));
  let sent = 0;
  let failed = 0;

  for (let i = 0; i < payloads.length; i += MAX_BATCH_SIZE) {
    const chunk = payloads.slice(i, i + MAX_BATCH_SIZE);
    try {
      const response = await fetchImpl(RESEND_BATCH_ENDPOINT, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify(chunk),
      });
      if (!response.ok) {
        console.error(`[EMAIL SERVICE ERROR] Resend batch (${label}) responded ${response.status}: ${await response.text()}`);
        failed += chunk.length;
      } else {
        sent += chunk.length;
      }
    } catch (error) {
      console.error(`[EMAIL SERVICE ERROR] Batch (${label}) failed:`, error);
      failed += chunk.length;
    }
  }

  return { sent, failed, dryRun: false };
};

/** Sends a welcome email when a user creates a LearnOpto account for the first time. */
export const sendWelcomeEmail = async (options: SendWelcomeEmailOptions): Promise<boolean> => {
  const { toEmail, userName, dailyQuota = 25, dashboardUrl = "https://learnopto.site/dashboard" } = options;
  const greeting = displayNameFor(toEmail, userName);
  const html = renderEmailShell({
    heading: "Welcome to LearnOpto",
    subheading: "Stop drowning in tabs. Start actually learning.",
    greeting,
    accent: "emerald",
    bodyHtml: `
      <p style="margin:0 0 14px;">Thanks for joining LearnOpto! Your account is ready to help you find verified, free learning resources without search clutter.</p>
      <div style="background:#f0fdf4;border-left:4px solid #10b981;padding:14px 16px;border-radius:6px;margin:18px 0;">
        <p style="margin:0 0 8px;font-weight:600;color:#065f46;">What you can do right away:</p>
        <ul style="margin:0;padding-left:18px;color:#1f2937;">
          <li style="margin-bottom:6px;"><strong>${dailyQuota} free searches per day:</strong> Search any topic and get up to 30 checked videos, podcasts, docs, and free courses.</li>
          <li style="margin-bottom:6px;"><strong>Your study desk:</strong> Bookmark resources to your saved library and revisit past searches anytime.</li>
          <li><strong>Format preferences:</strong> Prioritize videos, podcasts, docs, or courses from your dashboard or Settings.</li>
        </ul>
      </div>
      ${renderCtaButton("Open Your Dashboard", dashboardUrl)}
      <p style="margin:18px 0 0;font-size:12px;color:#6b7280;">Need help or have feedback? Reply or write to <a href="mailto:support@learnopto.site" style="color:#059669;">support@learnopto.site</a>.</p>
    `,
  });

  return postResend(
    {
      from: defaultFromAddress(options.fromAddress),
      to: [toEmail],
      subject: "Welcome to LearnOpto — Your Study Companion",
      html,
    },
    options,
    "welcome"
  );
};

/** Sends a security login notification email on subsequent OAuth sign-ins. */
export const sendLoginAlertEmail = async (options: SendLoginAlertOptions): Promise<boolean> => {
  const { toEmail, userName, loginTime = new Date() } = options;
  const userAgent = escapeHtml((options.userAgent || "Unknown Device").slice(0, 300));
  const ipAddress = escapeHtml(options.ipAddress || "Unknown IP");
  const greeting = displayNameFor(toEmail, userName);
  const formattedTime = escapeHtml(loginTime.toUTCString());

  const html = renderEmailShell({
    heading: "LearnOpto Security Alert",
    greeting,
    accent: "indigo",
    bodyHtml: `
      <p style="margin:0 0 14px;">We noticed a successful sign-in to your LearnOpto account.</p>
      <div style="background:#f0fdf4;border-left:4px solid #22c55e;padding:12px 15px;border-radius:6px;margin:16px 0;">
        <strong>Account Sign-In Confirmed</strong>
      </div>
      <table style="width:100%;border-collapse:collapse;margin-top:14px;">
        <tr>
          <td style="padding:10px 0;border-bottom:1px solid #edf2f7;font-size:13px;font-weight:600;color:#6b7280;width:36%;">Date &amp; Time</td>
          <td style="padding:10px 0;border-bottom:1px solid #edf2f7;font-size:13px;color:#111827;">${formattedTime}</td>
        </tr>
        <tr>
          <td style="padding:10px 0;border-bottom:1px solid #edf2f7;font-size:13px;font-weight:600;color:#6b7280;">IP Address</td>
          <td style="padding:10px 0;border-bottom:1px solid #edf2f7;font-size:13px;color:#111827;">${ipAddress}</td>
        </tr>
        <tr>
          <td style="padding:10px 0;border-bottom:1px solid #edf2f7;font-size:13px;font-weight:600;color:#6b7280;">Browser / Device</td>
          <td style="padding:10px 0;border-bottom:1px solid #edf2f7;font-size:13px;color:#111827;">${userAgent}</td>
        </tr>
      </table>
      <p style="margin:22px 0 0;font-size:13px;color:#6b7280;">
        If this was you, no action is required. If you did not authorize this sign-in, use <strong>Sign out of all devices</strong> in Settings and contact <a href="mailto:support@learnopto.site" style="color:#4f46e5;">support@learnopto.site</a>.
      </p>
    `,
  });

  return postResend(
    {
      from: defaultSecurityFromAddress(options.fromAddress),
      to: [toEmail],
      subject: "Security Notification: New Sign-In to LearnOpto",
      html,
    },
    options,
    "login-alert"
  );
};

/** Sends a one-time confirmation receipt after a user account and its data are deleted. */
export const sendAccountDeletedEmail = async (options: SendAccountDeletedEmailOptions): Promise<boolean> => {
  const { toEmail, userName, deletedAt = new Date(), initiatedBy = "self" } = options;
  const greeting = displayNameFor(toEmail, userName);
  const formattedTime = escapeHtml(deletedAt.toUTCString());
  const reasonLine =
    initiatedBy === "admin"
      ? "Your LearnOpto account has been removed by an administrator."
      : "This email confirms that your LearnOpto account has been permanently deleted as requested.";

  const html = renderEmailShell({
    heading: "LearnOpto Account Deleted",
    greeting,
    accent: "indigo",
    bodyHtml: `
      <p style="margin:0 0 14px;">${reasonLine}</p>
      <div style="background:#f9fafb;border:1px solid #e5e7eb;padding:14px 16px;border-radius:8px;margin:16px 0;">
        <p style="margin:0 0 6px;font-weight:600;color:#111827;">What was removed (${formattedTime}):</p>
        <ul style="margin:0;padding-left:18px;color:#4b5563;font-size:13px;">
          <li>Your profile and sign-in sessions</li>
          <li>Your search history, saved library, preferences, and cached recommendations</li>
        </ul>
      </div>
      <p style="margin:0;font-size:13px;color:#6b7280;">
        Per our <a href="https://learnopto.site/privacy" style="color:#4f46e5;">Privacy Policy</a>, database backups purge automatically within 7 days. Questions? Contact <a href="mailto:support@learnopto.site" style="color:#4f46e5;">support@learnopto.site</a>.
      </p>
    `,
  });

  return postResend(
    {
      from: defaultSecurityFromAddress(options.fromAddress),
      to: [toEmail],
      subject: "Your LearnOpto Account Has Been Deleted",
      html,
    },
    options,
    "account-deleted"
  );
};

/** Confirms that all active LearnOpto sessions were revoked across devices. */
export const sendSessionsRevokedEmail = async (options: SendSessionsRevokedEmailOptions): Promise<boolean> => {
  const { toEmail, userName, revokedAt = new Date(), initiatedBy = "self" } = options;
  const greeting = displayNameFor(toEmail, userName);
  const formattedTime = escapeHtml(revokedAt.toUTCString());
  const ipAddress = options.ipAddress ? escapeHtml(options.ipAddress) : null;
  const userAgent = options.userAgent ? escapeHtml(options.userAgent.slice(0, 300)) : null;

  const intro =
    initiatedBy === "admin"
      ? "An administrator signed out all active sessions for your LearnOpto account."
      : "All active sessions for your LearnOpto account have been signed out across every device as requested.";

  const metaRows = [
    `<tr><td style="padding:8px 0;border-bottom:1px solid #edf2f7;font-size:13px;font-weight:600;color:#6b7280;width:36%;">Date &amp; Time</td><td style="padding:8px 0;border-bottom:1px solid #edf2f7;font-size:13px;color:#111827;">${formattedTime}</td></tr>`,
    ipAddress
      ? `<tr><td style="padding:8px 0;border-bottom:1px solid #edf2f7;font-size:13px;font-weight:600;color:#6b7280;">IP Address</td><td style="padding:8px 0;border-bottom:1px solid #edf2f7;font-size:13px;color:#111827;">${ipAddress}</td></tr>`
      : "",
    userAgent
      ? `<tr><td style="padding:8px 0;border-bottom:1px solid #edf2f7;font-size:13px;font-weight:600;color:#6b7280;">Browser / Device</td><td style="padding:8px 0;border-bottom:1px solid #edf2f7;font-size:13px;color:#111827;">${userAgent}</td></tr>`
      : "",
  ].join("");

  const html = renderEmailShell({
    heading: "Sessions Signed Out",
    greeting,
    accent: "indigo",
    bodyHtml: `
      <p style="margin:0 0 14px;">${intro}</p>
      <table style="width:100%;border-collapse:collapse;margin:12px 0 18px;">${metaRows}</table>
      <p style="margin:0;font-size:13px;color:#6b7280;">
        You will need to sign in again with Google or GitHub on any device you use. If you need help, write to <a href="mailto:support@learnopto.site" style="color:#4f46e5;">support@learnopto.site</a>.
      </p>
    `,
  });

  return postResend(
    {
      from: defaultSecurityFromAddress(options.fromAddress),
      to: [toEmail],
      subject: "Security Notification: All LearnOpto Sessions Signed Out",
      html,
    },
    options,
    "sessions-revoked"
  );
};

/** Notifies a user when an administrator suspends their LearnOpto account. */
export const sendAccountSuspendedEmail = async (options: SendAccountSuspendedEmailOptions): Promise<boolean> => {
  const { toEmail, userName, reason, supportEmail = "support@learnopto.site" } = options;
  const greeting = displayNameFor(toEmail, userName);
  const safeReason = reason && reason.trim() ? escapeHtml(reason.trim()) : null;
  const safeSupport = escapeHtml(supportEmail);

  const html = renderEmailShell({
    heading: "LearnOpto Account Suspended",
    greeting,
    accent: "amber",
    bodyHtml: `
      <p style="margin:0 0 14px;">Your LearnOpto account has been suspended and all active sessions have been signed out.</p>
      ${
        safeReason
          ? `<div style="background:#fffbeb;border-left:4px solid #d97706;padding:12px 15px;border-radius:6px;margin:16px 0;font-size:13px;color:#92400e;"><strong>Note:</strong> ${safeReason}</div>`
          : ""
      }
      <p style="margin:0;font-size:13px;color:#4b5563;">
        If you believe this was a mistake or would like to appeal, please contact <a href="mailto:${safeSupport}" style="color:#b45309;">${safeSupport}</a>.
      </p>
    `,
  });

  return postResend(
    {
      from: defaultSecurityFromAddress(options.fromAddress),
      to: [toEmail],
      subject: "Important: Your LearnOpto Account Has Been Suspended",
      html,
    },
    options,
    "account-suspended"
  );
};

const buildPolicyUpdatePayload = (
  recipient: PolicyUpdateRecipient,
  options: SendPolicyUpdateEmailOptions
): ResendPayload => {
  const greeting = displayNameFor(recipient.toEmail, recipient.userName);
  const policyUrl = toSafeLink(options.policyUrl, "https://learnopto.site/privacy");
  const html = renderEmailShell({
    heading: "LearnOpto Privacy Policy Update",
    subheading: `Effective ${options.effectiveDate}`,
    greeting,
    accent: "indigo",
    bodyHtml: `
      <p style="margin:0 0 14px;">We are writing to let you know about a material update to the LearnOpto Privacy Policy, taking effect on <strong>${escapeHtml(options.effectiveDate)}</strong>.</p>
      <div style="background:#f9fafb;border-left:4px solid #4f46e5;padding:14px 16px;border-radius:6px;margin:16px 0;color:#1f2937;">
        <p style="margin:0 0 6px;font-weight:600;">Summary of changes:</p>
        <p style="margin:0;white-space:pre-line;">${escapeHtml(options.summary)}</p>
      </div>
      ${renderCtaButton("Read the Updated Privacy Policy", policyUrl)}
      <p style="margin:18px 0 0;font-size:13px;color:#6b7280;">
        You can download or delete your data anytime in <a href="https://learnopto.site/settings" style="color:#4f46e5;">Settings</a>, or write to <a href="mailto:privacy@learnopto.site" style="color:#4f46e5;">privacy@learnopto.site</a>.
      </p>
    `,
  });

  return {
    from: defaultFromAddress(options.fromAddress),
    to: [recipient.toEmail],
    subject: options.subject,
    html,
  };
};

/** Sends a material Privacy Policy update notice to a batch of active users via Resend's batch API. */
export const sendPolicyUpdateBatch = async (
  recipients: PolicyUpdateRecipient[],
  options: SendPolicyUpdateEmailOptions
): Promise<{ sent: number; failed: number; dryRun: boolean }> => {
  const payloads = recipients.map((recipient) => buildPolicyUpdatePayload(recipient, options));
  return postResendBatch(payloads, options, "policy-update");
};

const TYPE_LABEL: Record<string, string> = {
  video: "Video",
  youtube: "Video",
  podcast: "Podcast",
  audio: "Podcast",
  documentation: "Docs",
  docs: "Docs",
  article: "Article",
  course: "Course",
};

const buildWeeklyDigestPayload = (
  recipient: WeeklyDigestRecipient,
  options: EmailSendOptions
): ResendPayload => {
  const greeting = displayNameFor(recipient.toEmail, recipient.userName);
  const safeUnsubscribe = toSafeLink(recipient.unsubscribeUrl, "https://learnopto.site/settings");
  const listUnsubHeader = recipient.apiUnsubscribeUrl
    ? toSafeLink(recipient.apiUnsubscribeUrl, safeUnsubscribe)
    : safeUnsubscribe;

  const topicsHtml = recipient.suggestedTopics.length
    ? `<h2 style="margin:20px 0 10px;font-size:15px;color:#111827;">Suggested to learn next</h2>
       <ul style="margin:0;padding-left:18px;">
         ${recipient.suggestedTopics
           .slice(0, 3)
           .map((item) => {
             const searchHref = `https://learnopto.site/dashboard?q=${encodeURIComponent(item.topic)}`;
             return `<li style="margin-bottom:10px;">
               <a href="${escapeHtml(searchHref)}" style="font-weight:600;color:#059669;text-decoration:none;">${escapeHtml(item.topic)}</a>
               ${item.reason ? `<div style="font-size:12px;color:#6b7280;margin-top:2px;">${escapeHtml(item.reason)}</div>` : ""}
             </li>`;
           })
           .join("")}
       </ul>`
    : "";

  const savedHtml = recipient.savedResources.length
    ? `<h2 style="margin:22px 0 10px;font-size:15px;color:#111827;">From your saved library</h2>
       <ul style="margin:0;padding-left:18px;">
         ${recipient.savedResources
           .slice(0, 4)
           .map((item) => {
             const label = TYPE_LABEL[item.type] ?? "Resource";
             return `<li style="margin-bottom:8px;">
               <span style="font-size:11px;font-weight:600;color:#065f46;background:#ecfdf5;padding:2px 6px;border-radius:4px;margin-right:6px;">${escapeHtml(label)}</span>
               <a href="${escapeHtml(toSafeLink(item.url))}" style="color:#111827;font-weight:500;text-decoration:underline;">${escapeHtml(item.title)}</a>
             </li>`;
           })
           .join("")}
       </ul>`
    : "";

  const html = renderEmailShell({
    heading: "Your Weekly LearnOpto Digest",
    subheading: "Personalized next steps & saved study picks",
    greeting,
    accent: "emerald",
    bodyHtml: `
      <p style="margin:0 0 10px;">Here is a quick weekly study recap based on your recent searches and saved library.</p>
      ${topicsHtml}
      ${savedHtml}
      ${renderCtaButton("Continue Learning on LearnOpto", "https://learnopto.site/dashboard")}
    `,
    footerHtml: `
      You received this because you opted in to the Weekly Learn Next digest.<br>
      <a href="${escapeHtml(safeUnsubscribe)}" style="color:#059669;text-decoration:underline;">Unsubscribe in one click</a> &middot;
      <a href="https://learnopto.site/settings" style="color:#6b7280;text-decoration:underline;">Manage preferences</a>
    `,
  });

  return {
    from: defaultFromAddress(options.fromAddress),
    to: [recipient.toEmail],
    subject: "Your Weekly LearnOpto Study Digest",
    html,
    headers: {
      "List-Unsubscribe": `<${listUnsubHeader}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
};

/** Sends a single weekly study digest email (used for previews or single sends). */
export const sendWeeklyDigestEmail = async (
  recipient: WeeklyDigestRecipient,
  options: EmailSendOptions = {}
): Promise<boolean> => {
  return postResend(buildWeeklyDigestPayload(recipient, options), options, "weekly-digest");
};

/** Sends a batch of weekly study digest emails via Resend's batch API. */
export const sendWeeklyDigestBatch = async (
  recipients: WeeklyDigestRecipient[],
  options: EmailSendOptions = {}
): Promise<{ sent: number; failed: number; dryRun: boolean }> => {
  const payloads = recipients.map((recipient) => buildWeeklyDigestPayload(recipient, options));
  return postResendBatch(payloads, options, "weekly-digest-batch");
};

/** Sends a user-triggered email containing either search results or their saved library. */
export const sendResourceListEmail = async (options: SendResourceListEmailOptions): Promise<boolean> => {
  const {
    toEmail,
    userName,
    kind,
    topic,
    resources,
    dashboardUrl = "https://learnopto.site/dashboard",
  } = options;
  const greeting = displayNameFor(toEmail, userName);
  const safeTopic = topic ? escapeHtml(topic) : "";
  const heading = kind === "search" ? `Resources for "${topic || "your search"}"` : "Your Saved LearnOpto Library";
  const subject =
    kind === "search"
      ? `Your LearnOpto Resources: ${topic || "Search Results"}`
      : `Your Saved LearnOpto Library (${resources.length} ${resources.length === 1 ? "resource" : "resources"})`;

  const itemsHtml = resources
    .slice(0, 50)
    .map((item) => {
      const label = TYPE_LABEL[item.type] ?? "Resource";
      const safeUrl = toSafeLink(item.url);
      const meta = [item.author, item.popularity].filter(Boolean).map((v) => escapeHtml(String(v))).join(" · ");
      return `<div style="padding:12px 0;border-bottom:1px solid #edf2f7;">
        <div style="margin-bottom:4px;">
          <span style="font-size:11px;font-weight:600;color:#065f46;background:#ecfdf5;padding:2px 7px;border-radius:4px;">${escapeHtml(label)}</span>
          ${meta ? `<span style="font-size:11px;color:#6b7280;margin-left:8px;">${meta}</span>` : ""}
        </div>
        <a href="${escapeHtml(safeUrl)}" style="font-size:14px;font-weight:600;color:#111827;text-decoration:underline;">${escapeHtml(item.title)}</a>
        ${item.description ? `<p style="margin:4px 0 0;font-size:12px;color:#4b5563;">${escapeHtml(item.description)}</p>` : ""}
      </div>`;
    })
    .join("");

  const intro =
    kind === "search"
      ? `Here are the ${resources.length} resources from your LearnOpto search for <strong>${safeTopic}</strong>:`
      : `Here are the ${resources.length} resources from your LearnOpto saved library:`;

  const html = renderEmailShell({
    heading,
    subheading: `${resources.length} curated ${resources.length === 1 ? "link" : "links"} from LearnOpto`,
    greeting,
    accent: "emerald",
    bodyHtml: `
      <p style="margin:0 0 14px;">${intro}</p>
      <div>${itemsHtml}</div>
      ${renderCtaButton("Open LearnOpto Dashboard", dashboardUrl)}
    `,
  });

  return postResend(
    {
      from: defaultFromAddress(options.fromAddress),
      to: [toEmail],
      subject,
      html,
    },
    options,
    kind === "search" ? "email-search-results" : "email-saved-library"
  );
};
