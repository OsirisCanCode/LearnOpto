import { ReactNode, useId, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Download, Loader2, LogOut, Mail, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";
import { AccountMenu, UserAvatar } from "@/components/AccountMenu";
import { SiteFooter } from "@/components/SiteFooter";
import { SEOHead } from "@/components/seo/SEOHead";
import { useAuth } from "@/components/auth/AuthContext";
import { recommendationsQueryKey } from "@/components/RecommendationsPanel";
import { useToast } from "@/hooks/use-toast";
import { API_BASE_URL } from "@/lib/api";
import { navigateTo } from "@/lib/navigation";
import { SITE } from "@/lib/site";

type UserPreferences = {
  preferredSources: string[];
  weeklyDigestEnabled?: boolean;
  digestLastSentAt?: string | null;
};

type Profile = {
  provider: string;
  createdAt: string;
  lastLoginAt: string | null;
  stored: { searches: number; saved: number; interactions: number };
};

const FORMATS = [
  { id: "video", label: "Videos" },
  { id: "podcast", label: "Podcasts" },
  { id: "documentation", label: "Docs" },
  { id: "course", label: "Courses" },
];
const ALL_FORMATS = FORMATS.map((f) => f.id);

const formatDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) : "—";

const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** One settings group: title and explanation on the left, controls on the right (stacked on phones). */
const Group = ({ title, description, children, tone }: { title: string; description: ReactNode; children: ReactNode; tone?: "danger" }) => {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="grid gap-4 border-t border-border py-8 first:border-t-0 md:grid-cols-[220px_minmax(0,1fr)] md:gap-10">
      <div>
        <h2 id={headingId} className={`font-poppins text-base font-semibold ${tone === "danger" ? "text-destructive" : "text-foreground"}`}>
          {title}
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{description}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
};

/** A destructive action that asks to be confirmed in place, instead of in a pop-up. */
const ConfirmAction = ({
  label,
  confirmLabel,
  warning,
  typeToConfirm,
  onConfirm,
  disabled,
}: {
  label: string;
  confirmLabel: string;
  warning: string;
  typeToConfirm?: string;
  onConfirm: () => Promise<unknown>;
  disabled?: boolean;
}) => {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const inputId = useId();
  const ready = !typeToConfirm || typed.trim().toUpperCase() === typeToConfirm;

  if (!open) {
    return (
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
        disabled={disabled}
        className="rounded-xl border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
      >
        <Trash2 className="mr-2 h-4 w-4" /> {label}
      </Button>
    );
  }

  return (
    <div className="rounded-2xl border border-destructive/30 bg-destructive/[0.05] p-4 sm:p-5">
      <p className="text-sm leading-relaxed text-foreground">{warning}</p>
      {typeToConfirm && (
        <div className="mt-4">
          <label htmlFor={inputId} className="block text-xs font-medium text-foreground">
            Type <span className="font-mono font-semibold">{typeToConfirm}</span> to confirm
          </label>
          <input
            id={inputId}
            autoFocus
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            className="mt-1.5 h-11 w-full max-w-xs rounded-xl border border-border bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive/50"
          />
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          variant="destructive"
          disabled={!ready || busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onConfirm();
              setOpen(false);
              setTyped("");
            } finally {
              setBusy(false);
            }
          }}
          className="rounded-xl"
        >
          {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {confirmLabel}
        </Button>
        <Button variant="ghost" disabled={busy} onClick={() => { setOpen(false); setTyped(""); }} className="rounded-xl">
          Cancel
        </Button>
      </div>
    </div>
  );
};

export default function Settings() {
  const { user, clearLocalSession } = useAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [downloading, setDownloading] = useState(false);
  const [sendingPreview, setSendingPreview] = useState(false);

  const { data: profileData, isLoading: profileLoading } = useQuery<{ profile: Profile }>({
    queryKey: ["userProfile"],
    queryFn: async () => {
      const res = await fetch(`${API_BASE_URL}/api/user/profile`, { credentials: "include" });
      if (!res.ok) throw new Error("profile");
      return res.json();
    },
    enabled: !!user,
  });
  const profile = profileData?.profile;

  const { data: preferencesData } = useQuery<{ preferences: UserPreferences }>({
    queryKey: ["userPreferences"],
    queryFn: async () => {
      const res = await fetch(`${API_BASE_URL}/api/user/preferences`, { credentials: "include" });
      if (!res.ok) return { preferences: { preferredSources: ALL_FORMATS, weeklyDigestEnabled: false, digestLastSentAt: null } };
      return res.json();
    },
    enabled: !!user,
  });
  const preferred = preferencesData?.preferences?.preferredSources ?? ALL_FORMATS;
  const weeklyDigestEnabled = Boolean(preferencesData?.preferences?.weeklyDigestEnabled);
  const digestLastSentAt = preferencesData?.preferences?.digestLastSentAt ?? null;

  const updatePreferences = useMutation({
    mutationFn: async (patch: { preferredSources?: string[]; weeklyDigestEnabled?: boolean }) => {
      const res = await fetch(`${API_BASE_URL}/api/user/preferences`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error("preferences");
      return res.json();
    },
    onMutate: async (patch) => {
      await queryClient.cancelQueries({ queryKey: ["userPreferences"] });
      const previous = queryClient.getQueryData<{ preferences: UserPreferences }>(["userPreferences"]);
      queryClient.setQueryData<{ preferences: UserPreferences }>(["userPreferences"], (old) => ({
        preferences: {
          preferredSources: patch.preferredSources ?? old?.preferences?.preferredSources ?? ALL_FORMATS,
          weeklyDigestEnabled:
            patch.weeklyDigestEnabled !== undefined
              ? patch.weeklyDigestEnabled
              : old?.preferences?.weeklyDigestEnabled ?? false,
          digestLastSentAt: old?.preferences?.digestLastSentAt ?? null,
        },
      }));
      return { previous };
    },
    onSuccess: (_data, vars) => {
      if (vars.weeklyDigestEnabled !== undefined) {
        toast({
          title: vars.weeklyDigestEnabled ? "Weekly digest turned on" : "Weekly digest turned off",
          description: vars.weeklyDigestEnabled
            ? "You'll get a short Monday email with suggested next topics and recent saves."
            : "You won't receive weekly study digest emails.",
        });
      }
    },
    onError: (_error, vars, context) => {
      queryClient.setQueryData(["userPreferences"], context?.previous);
      toast({
        variant: "destructive",
        title: vars.weeklyDigestEnabled !== undefined ? "Couldn't save email preference" : "Couldn't save your formats",
        description: "Please try again.",
      });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["userPreferences"] }),
  });

  const toggleFormat = (id: string) => {
    const next = preferred.includes(id) ? preferred.filter((f) => f !== id) : [...preferred, id];
    updatePreferences.mutate({ preferredSources: next.length ? next : ALL_FORMATS });
  };

  const toggleWeeklyDigest = () => {
    updatePreferences.mutate({ weeklyDigestEnabled: !weeklyDigestEnabled });
  };

  const sendDigestPreview = async () => {
    setSendingPreview(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/user/digest/preview`, {
        method: "POST",
        credentials: "include",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "Couldn't send sample digest.");
      toast({
        title: data?.dryRun ? "Sample digest logged (preview mode)" : "Sample digest sent",
        description: data?.dryRun
          ? "Email sending is disabled in this environment."
          : `Sent a preview to ${user?.email ?? "your inbox"}.`,
      });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Couldn't send sample digest",
        description: error instanceof Error ? error.message : "Please try again in a moment.",
      });
    } finally {
      setSendingPreview(false);
    }
  };

  const downloadData = async () => {
    setDownloading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/user/export`, { credentials: "include" });
      if (!res.ok) throw new Error("export");
      const blob = await res.blob();
      const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "learnopto-data.json";
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast({ title: "Your data is downloading", description: `${name} has everything LearnOpto stores about you.` });
    } catch {
      toast({ variant: "destructive", title: "Couldn't prepare your download", description: "Please try again in a moment." });
    } finally {
      setDownloading(false);
    }
  };

  const clearHistory = async () => {
    const res = await fetch(`${API_BASE_URL}/api/search/history`, { method: "DELETE", credentials: "include" });
    if (!res.ok) {
      toast({ variant: "destructive", title: "Couldn't clear your history", description: "Please try again." });
      return;
    }
    const { deleted } = (await res.json()) as { deleted: number };
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["searchHistory"] }),
      queryClient.invalidateQueries({ queryKey: ["userAnalytics"] }),
      queryClient.invalidateQueries({ queryKey: ["userProfile"] }),
      queryClient.removeQueries({ queryKey: recommendationsQueryKey }),
    ]);
    toast({ title: "History cleared", description: `${plural(deleted, "search", "searches")} and their results were deleted.` });
  };

  const signOutEverywhere = async () => {
    const res = await fetch(`${API_BASE_URL}/api/auth/logout-all`, { method: "POST", credentials: "include" });
    if (!res.ok) {
      toast({ variant: "destructive", title: "Couldn't sign out other devices", description: "Please try again." });
      return;
    }
    clearLocalSession();
    toast({ title: "Signed out everywhere", description: "Every device signed in to your account has been signed out." });
    navigateTo("/login", { replace: true });
  };

  const deleteAccount = async () => {
    const res = await fetch(`${API_BASE_URL}/api/user/account`, {
      method: "DELETE",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm: "DELETE" }),
    });
    if (!res.ok) {
      toast({ variant: "destructive", title: "Couldn't delete your account", description: "Please try again." });
      return;
    }
    clearLocalSession();
    toast({ title: "Account deleted", description: "Your account and all of its data have been removed." });
    navigateTo("/", { replace: true });
  };

  if (!user) return null;
  const providerName = profile?.provider === "github" ? "GitHub" : profile?.provider === "google" ? "Google" : null;

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <SEOHead title="Settings & your data — LearnOpto" description="Your LearnOpto account, preferences and data." noindex />

      <header className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-border bg-background/90 px-6 backdrop-blur-md">
        <a href="/" aria-label="LearnOpto home" className="flex items-center gap-2 transition-opacity hover:opacity-80">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary">
            <Sparkles className="h-4 w-4 text-primary-foreground" />
          </div>
          <span className="font-poppins text-lg font-semibold tracking-tight">LearnOpto</span>
        </a>
        <div className="flex items-center gap-1.5 sm:gap-4">
          <Button asChild variant="ghost" size="sm" className="text-xs font-medium">
            <a href="/dashboard">Dashboard</a>
          </Button>
          <ThemeToggle />
          <AccountMenu current="settings" />
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-6 pb-16 pt-10 sm:pt-14">
        <h1 className="font-poppins text-3xl font-bold tracking-tight">Settings &amp; your data</h1>
        <p className="mt-2 max-w-[60ch] text-sm leading-relaxed text-muted-foreground">
          See what LearnOpto keeps about you, take a copy, or delete it. The{" "}
          <a href="/privacy" className="font-medium text-primary underline decoration-primary/40 underline-offset-[3px] hover:decoration-primary">
            Privacy Policy
          </a>{" "}
          explains what each part is used for.
        </p>

        <div className="mt-8">
          <Group
            title="Profile"
            description={
              <>Your name, email and picture come from {providerName ?? "Google or GitHub"}. Change them there, then sign in again.</>
            }
          >
            <div className="flex items-center gap-4">
              <UserAvatar name={user.name} email={user.email} image={user.image} size={56} />
              <div className="min-w-0">
                <p className="truncate font-medium text-foreground">{user.name || "No name set"}</p>
                <p className="truncate text-sm text-muted-foreground">{user.email}</p>
              </div>
            </div>
            <dl className="mt-5 grid grid-cols-1 gap-x-8 gap-y-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-muted-foreground">Signs in with</dt>
                <dd className="mt-0.5 font-medium">{profileLoading ? "…" : providerName ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Member since</dt>
                <dd className="mt-0.5 font-medium">{profileLoading ? "…" : formatDate(profile?.createdAt)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Last sign-in</dt>
                <dd className="mt-0.5 font-medium">{profileLoading ? "…" : formatDate(profile?.lastLoginAt)}</dd>
              </div>
            </dl>
          </Group>

          <Group
            title="Formats you prefer"
            description="Searches give more of these. Leave all on for an even mix."
          >
            <div role="group" aria-label="Preferred formats" className="flex flex-wrap gap-2">
              {FORMATS.map((format) => {
                const on = preferred.includes(format.id);
                return (
                  <button
                    key={format.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleFormat(format.id)}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-4 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      on
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
                    }`}
                  >
                    {on && <Check className="h-4 w-4" aria-hidden />}
                    {format.label}
                  </button>
                );
              })}
            </div>
          </Group>

          <Group
            title="Email preferences"
            description="LearnOpto stays spam-free. Transactional alerts, deletion receipts, and requested link exports only fire when triggered."
          >
            <div className="space-y-4">
              <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-foreground">Weekly "Learn Next" study digest</p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Optional Monday summary with 2–3 next-topic ideas and your recent saves. Every email includes a one-click unsubscribe link.
                  </p>
                  {digestLastSentAt && (
                    <p className="text-[11px] text-muted-foreground">Last sent {formatDate(digestLastSentAt)}.</p>
                  )}
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={weeklyDigestEnabled}
                  disabled={updatePreferences.isPending}
                  onClick={toggleWeeklyDigest}
                  className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border px-4 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 ${
                    weeklyDigestEnabled
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground"
                  }`}
                >
                  {weeklyDigestEnabled ? (
                    <>
                      <Check className="h-4 w-4" aria-hidden />
                      On
                    </>
                  ) : (
                    "Off"
                  )}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={sendDigestPreview}
                  disabled={sendingPreview || (profile !== undefined && profile.stored.searches === 0 && profile.stored.saved === 0)}
                  className="min-h-[44px] rounded-xl"
                >
                  {sendingPreview ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Mail className="mr-2 h-4 w-4" />}
                  Send sample digest now
                </Button>
                {profile && profile.stored.searches === 0 && profile.stored.saved === 0 && (
                  <span className="text-xs text-muted-foreground">Search or save a resource first to preview your digest.</span>
                )}
              </div>
            </div>
          </Group>

          <Group
            title="Your data"
            description="Everything LearnOpto stores about you, as one file you can open or take elsewhere."
          >
            <p className="text-sm text-foreground">
              {profile
                ? `Stored now: ${plural(profile.stored.searches, "search", "searches")} with their results, ${plural(profile.stored.saved, "saved resource", "saved resources")}, ${plural(profile.stored.interactions, "opened or saved link", "opened or saved links")}.`
                : "Counting what's stored…"}
            </p>
            <Button onClick={downloadData} disabled={downloading} className="mt-4 rounded-xl">
              {downloading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
              Download my data
            </Button>
          </Group>

          <Group
            title="Search history"
            description="Deletes every search and its results, and the suggestions based on them. Saved resources stay."
          >
            <ConfirmAction
              label="Clear all history"
              confirmLabel="Clear history"
              warning={`This deletes ${profile ? plural(profile.stored.searches, "search", "searches") : "all your searches"} and their results now. It can't be undone.`}
              onConfirm={clearHistory}
              disabled={profile?.stored.searches === 0}
            />
            {profile?.stored.searches === 0 && <p className="mt-2 text-xs text-muted-foreground">Your history is empty.</p>}
          </Group>

          <Group title="Sessions" description="Signed in somewhere you no longer use? This signs out every device, including this one.">
            <Button variant="outline" onClick={signOutEverywhere} className="rounded-xl">
              <LogOut className="mr-2 h-4 w-4" /> Sign out of all devices
            </Button>
          </Group>

          <Group
            tone="danger"
            title="Delete account"
            description="Removes your account and everything in it: history, library, activity and preferences."
          >
            <ConfirmAction
              label="Delete my account"
              confirmLabel="Delete account forever"
              warning="Your account and all of its data are deleted immediately and can't be recovered. Download your data first if you want a copy."
              typeToConfirm="DELETE"
              onConfirm={deleteAccount}
            />
          </Group>
        </div>

        <p className="mt-6 text-sm text-muted-foreground">
          Something else, like correcting data or a complaint? Write to{" "}
          <a href={`mailto:${SITE.privacyEmail}`} className="font-medium text-primary underline decoration-primary/40 underline-offset-[3px]">
            {SITE.privacyEmail}
          </a>
          .
        </p>
      </main>

      <SiteFooter width="max-w-4xl" />
    </div>
  );
}
