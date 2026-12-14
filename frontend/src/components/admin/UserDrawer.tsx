import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, CheckCircle2, ExternalLink, Loader2, LogOut, RotateCcw, ShieldAlert, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/AccountMenu";
import { useToast } from "@/hooks/use-toast";
import { AdminUserDetail, adminFetch } from "@/lib/adminApi";
import { formatDateTime, formatRelative } from "@/lib/formatTime";

export const providerLabel = (provider: string) =>
  ({ google: "Google", github: "GitHub" })[provider] ?? provider;

type PendingAction = "suspend" | "unsuspend" | "delete" | null;

const isSafeHttpUrl = (value: string) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
};

const Stat = ({ label, value }: { label: string; value: string | number }) => (
  <div className="rounded-xl border border-border bg-background p-3">
    <span className="block font-poppins text-base font-bold tabular-nums text-foreground">{value}</span>
    <span className="text-[11px] text-muted-foreground">{label}</span>
  </div>
);

export const UserDrawer = ({ userId, onClose }: { userId: string; onClose: () => void }) => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [pending, setPending] = useState<PendingAction>(null);
  const [reason, setReason] = useState("");
  const [confirmEmail, setConfirmEmail] = useState("");

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin", "user", userId],
    queryFn: () => adminFetch<{ user: AdminUserDetail }>(`/users/${encodeURIComponent(userId)}`),
  });
  const user = data?.user;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ["admin"] });
  };

  const action = useMutation({
    mutationFn: async (kind: "suspend" | "unsuspend" | "sign-out" | "reset-quota" | "delete") => {
      const path = `/users/${encodeURIComponent(userId)}`;
      if (kind === "suspend" || kind === "unsuspend") {
        return adminFetch(`${path}/suspend`, { method: "POST", body: { suspend: kind === "suspend", reason } });
      }
      if (kind === "sign-out") return adminFetch(`${path}/sign-out`, { method: "POST", body: {} });
      if (kind === "reset-quota") return adminFetch(`${path}/reset-quota`, { method: "POST", body: {} });
      return adminFetch(path, { method: "DELETE", body: { confirmEmail } });
    },
    onSuccess: (_result, kind) => {
      const messages = {
        suspend: "Account suspended and signed out everywhere.",
        unsuspend: "Account reactivated. They can sign in again.",
        "sign-out": "Every session for this user has been ended.",
        "reset-quota": "Today's search quota has been reset.",
        delete: "The account and all of its data were deleted.",
      } as const;
      toast({ title: "Done", description: messages[kind] });
      setPending(null);
      setReason("");
      setConfirmEmail("");
      refreshAll();
      if (kind === "delete") onClose();
    },
    onError: (err: Error) => toast({ variant: "destructive", title: "Action failed", description: err.message }),
  });

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-background/70 backdrop-blur-sm" onClick={onClose} />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="User details"
        className="absolute inset-y-0 right-0 flex w-full max-w-lg flex-col overflow-y-auto border-l border-border bg-card shadow-2xl"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-card px-5 py-4">
          <h2 className="font-poppins text-sm font-bold text-foreground">User details</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>

        {isLoading && (
          <div className="flex flex-1 items-center justify-center p-10">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        )}
        {error && <p className="p-5 text-sm text-destructive">{(error as Error).message}</p>}

        {user && (
          <div className="flex flex-col gap-6 p-5">
            <div className="flex items-center gap-3">
              <UserAvatar name={user.name} email={user.email} image={user.image} size={48} />
              <div className="min-w-0">
                <p className="truncate font-semibold text-foreground">{user.name || "No name"}</p>
                <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                <div className="mt-1 flex flex-wrap gap-1.5 text-[10px] font-medium">
                  <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">{providerLabel(user.provider)}</span>
                  {user.isAdmin && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-primary">Admin</span>}
                  {user.blockedAt ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-destructive">
                      <Ban className="h-3 w-3" /> Suspended {formatRelative(user.blockedAt)}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-primary">
                      <CheckCircle2 className="h-3 w-3" /> Active
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <Stat label="Searches (all time)" value={user.searchCount} />
              <Stat label={`Today (of ${user.quota.limit})`} value={user.quota.used} />
              <Stat label="Links opened" value={user.analytics?.totalResourcesViewed ?? 0} />
            </div>

            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
              <dt className="text-muted-foreground">Joined</dt>
              <dd className="text-right text-foreground">{formatDateTime(user.createdAt)}</dd>
              <dt className="text-muted-foreground">Last sign-in</dt>
              <dd className="text-right text-foreground">{user.lastLoginAt ? formatRelative(user.lastLoginAt) : "Never"}</dd>
              <dt className="text-muted-foreground">Last activity</dt>
              <dd className="text-right text-foreground">
                {user.analytics?.lastActivity ? formatRelative(user.analytics.lastActivity) : "None"}
              </dd>
              <dt className="text-muted-foreground">AI requests</dt>
              <dd className="text-right tabular-nums text-foreground">{user.totalGeminiRequests}</dd>
              <dt className="text-muted-foreground">Preferred formats</dt>
              <dd className="text-right capitalize text-foreground">
                {(user.preferences?.preferredSources ?? []).join(", ") || "All"}
              </dd>
            </dl>

            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Recent searches</h3>
              {user.recentSearches.length === 0 ? (
                <p className="text-xs text-muted-foreground">No searches in history.</p>
              ) : (
                <ul className="divide-y divide-border rounded-xl border border-border">
                  {user.recentSearches.map((search) => (
                    <li key={search.id} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                      <span className="min-w-0 truncate text-foreground">{search.query}</span>
                      <span className="shrink-0 text-muted-foreground">
                        {search.resourceCount} {search.resourceCount === 1 ? "result" : "results"} · {formatRelative(search.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Recently saved</h3>
              {user.savedResources.length === 0 ? (
                <p className="text-xs text-muted-foreground">Nothing saved.</p>
              ) : (
                <ul className="divide-y divide-border rounded-xl border border-border">
                  {user.savedResources.map((saved) => (
                    <li key={saved.id} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                      <span className="min-w-0 truncate text-foreground">{saved.title}</span>
                      {isSafeHttpUrl(saved.url) && (
                        <a
                          href={saved.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${saved.title}`}
                          className="shrink-0 text-muted-foreground hover:text-primary"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-2xl border border-border bg-background p-4">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Actions</h3>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-xl gap-1.5"
                  disabled={action.isPending || user.quota.used === 0}
                  onClick={() => action.mutate("reset-quota")}
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset today's quota
                </Button>
                {!user.isAdmin && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-xl gap-1.5"
                      disabled={action.isPending}
                      onClick={() => action.mutate("sign-out")}
                    >
                      <LogOut className="h-3.5 w-3.5" /> Sign out everywhere
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-xl gap-1.5"
                      disabled={action.isPending}
                      onClick={() => setPending(user.blockedAt ? "unsuspend" : "suspend")}
                    >
                      <Ban className="h-3.5 w-3.5" /> {user.blockedAt ? "Reactivate" : "Suspend"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-xl gap-1.5 border-destructive/40 text-destructive hover:bg-destructive/10"
                      disabled={action.isPending}
                      onClick={() => setPending("delete")}
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete user
                    </Button>
                  </>
                )}
              </div>
              {user.isAdmin && (
                <p className="mt-3 flex items-start gap-1.5 text-[11px] text-muted-foreground">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  Admin accounts can't be suspended, signed out or deleted from the panel.
                </p>
              )}

              {pending === "suspend" && (
                <div className="mt-4 space-y-2 rounded-xl border border-border p-3">
                  <p className="text-xs text-foreground">
                    Suspending signs {user.name || user.email} out on every device and blocks sign-in until you reactivate
                    the account. Their data is kept.
                  </p>
                  <input
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    maxLength={200}
                    placeholder="Reason (optional, kept in the activity log)"
                    className="h-9 w-full rounded-lg border border-border bg-card px-3 text-xs outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  />
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="ghost" onClick={() => setPending(null)}>
                      Cancel
                    </Button>
                    <Button size="sm" variant="destructive" disabled={action.isPending} onClick={() => action.mutate("suspend")}>
                      Suspend account
                    </Button>
                  </div>
                </div>
              )}
              {pending === "unsuspend" && (
                <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-border p-3">
                  <p className="text-xs text-foreground">Let this user sign in again?</p>
                  <div className="flex gap-2">
                    <Button size="sm" variant="ghost" onClick={() => setPending(null)}>
                      Cancel
                    </Button>
                    <Button size="sm" disabled={action.isPending} onClick={() => action.mutate("unsuspend")}>
                      Reactivate
                    </Button>
                  </div>
                </div>
              )}
              {pending === "delete" && (
                <div className="mt-4 space-y-2 rounded-xl border border-destructive/40 p-3">
                  <p className="text-xs text-foreground">
                    This permanently deletes the account with its searches, saved library and preferences. It can't be
                    undone. Type <span className="font-mono font-semibold">{user.email}</span> to confirm.
                  </p>
                  <input
                    value={confirmEmail}
                    onChange={(event) => setConfirmEmail(event.target.value)}
                    autoComplete="off"
                    aria-label="Type the user's email to confirm"
                    className="h-9 w-full rounded-lg border border-border bg-card px-3 text-xs outline-none focus-visible:ring-2 focus-visible:ring-destructive"
                  />
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="ghost" onClick={() => setPending(null)}>
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={action.isPending || confirmEmail.trim().toLowerCase() !== user.email.toLowerCase()}
                      onClick={() => action.mutate("delete")}
                    >
                      Delete permanently
                    </Button>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </aside>
    </div>
  );
};
