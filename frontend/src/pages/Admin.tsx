import { useEffect, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Database,
  KeyRound,
  Loader2,
  Mail,
  RefreshCw,
  Search,
  Shield,
  Users,
  XCircle,
} from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SEOHead } from "@/components/seo/SEOHead";
import { AccountMenu, UserAvatar } from "@/components/AccountMenu";
import { DailyBarChart } from "@/components/admin/DailyBarChart";
import { UserDrawer, providerLabel } from "@/components/admin/UserDrawer";
import { Button } from "@/components/ui/button";
import { navigateTo } from "@/lib/navigation";
import {
  AdminApiError,
  AdminOverview,
  AdminSystemStatus,
  AdminUserList,
  AuditEntry,
  adminFetch,
} from "@/lib/adminApi";
import { formatDateTime, formatRelative } from "@/lib/formatTime";

type Tab = "overview" | "users" | "activity" | "system";

const TABS: { id: Tab; label: string; icon: typeof Activity }[] = [
  { id: "overview", label: "Overview", icon: Activity },
  { id: "users", label: "Users", icon: Users },
  { id: "activity", label: "Activity log", icon: Shield },
  { id: "system", label: "System", icon: Database },
];

const readTab = (): Tab => {
  const tab = new URLSearchParams(window.location.search).get("tab");
  return TABS.some((entry) => entry.id === tab) ? (tab as Tab) : "overview";
};

const StatTile = ({ label, value, hint }: { label: string; value: number | string; hint?: string }) => (
  <div className="rounded-2xl border border-border bg-card p-4">
    <span className="block font-poppins text-2xl font-bold tabular-nums text-foreground">
      {typeof value === "number" ? value.toLocaleString() : value}
    </span>
    <span className="text-xs font-medium text-foreground">{label}</span>
    {hint && <span className="mt-0.5 block text-[11px] text-muted-foreground">{hint}</span>}
  </div>
);

const ErrorPanel = ({ error, onRetry }: { error: unknown; onRetry: () => void }) => (
  <div className="flex flex-col items-center gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-8 text-center">
    <AlertTriangle className="h-6 w-6 text-destructive" />
    <p className="text-sm text-foreground">{(error as Error)?.message || "Something went wrong."}</p>
    <Button size="sm" variant="outline" onClick={onRetry} className="rounded-xl gap-1.5">
      <RefreshCw className="h-3.5 w-3.5" /> Try again
    </Button>
  </div>
);

const Loading = () => (
  <div className="flex justify-center p-12">
    <Loader2 className="h-6 w-6 animate-spin text-primary" />
  </div>
);

const OverviewTab = ({ onOpenUser }: { onOpenUser: (id: string) => void }) => {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["admin", "overview"],
    queryFn: () => adminFetch<AdminOverview>("/overview"),
  });
  if (isLoading) return <Loading />;
  if (error || !data) return <ErrorPanel error={error} onRetry={refetch} />;

  const maxTopic = Math.max(1, ...data.topTopics.map((topic) => topic.searches));
  const providers = data.users.byProvider.map((entry) => `${entry.count} ${providerLabel(entry.provider)}`).join(" · ");

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Total users" value={data.users.total} hint={providers || undefined} />
        <StatTile label="New users (7 days)" value={data.users.new7d} hint={`${data.users.new30d} in 30 days`} />
        <StatTile label="Signed in (7 days)" value={data.users.active7d} hint={`${data.searches.searchers7d} searched`} />
        <StatTile label="Searches today (UTC)" value={data.searches.today} hint={`${data.searches.last7d} in 7 days · deleted searches not counted`} />
        <StatTile label="Searches (all time)" value={data.searches.lifetime} />
        <StatTile label="AI requests (all time)" value={data.searches.geminiRequests} hint="Gemini calls, incl. retries" />
        <StatTile label="Saved resources" value={data.library.saved} hint={`${data.library.clicks} links opened`} />
        <StatTile label="Suspended accounts" value={data.users.suspended} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <DailyBarChart title="Searches per day" unit="searches" unitOne="search" data={data.series.searches} />
        <DailyBarChart title="Sign-ups per day" unit="sign-ups" unitOne="sign-up" data={data.series.signups} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-2xl border border-border bg-card p-5 lg:col-span-2">
          <h3 className="font-poppins text-sm font-semibold text-foreground">Top searched topics</h3>
          <p className="mb-4 text-[11px] text-muted-foreground">Last 30 days, with how many different people searched each</p>
          {data.topTopics.length === 0 ? (
            <p className="text-xs text-muted-foreground">No searches yet.</p>
          ) : (
            <ol className="flex flex-col gap-2.5">
              {data.topTopics.map((topic) => (
                <li key={topic.topic} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-xs">
                  <span className="truncate font-medium text-foreground">{topic.topic}</span>
                  <span className="tabular-nums text-muted-foreground">
                    <span className="font-semibold text-foreground">{topic.searches}</span> · {topic.users}{" "}
                    {topic.users === 1 ? "person" : "people"}
                  </span>
                  <span className="col-span-2 h-1.5 rounded-full bg-muted">
                    <span
                      className="block h-1.5 rounded-full bg-primary"
                      style={{ width: `${(topic.searches / maxTopic) * 100}%` }}
                    />
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="rounded-2xl border border-border bg-card p-5">
          <h3 className="mb-3 font-poppins text-sm font-semibold text-foreground">Newest users</h3>
          <ul className="flex flex-col gap-1">
            {data.recentUsers.map((user) => (
              <li key={user.id}>
                <button
                  onClick={() => onOpenUser(user.id)}
                  className="flex w-full items-center gap-2.5 rounded-xl p-2 text-left hover:bg-muted"
                >
                  <UserAvatar name={user.name} email={user.email} image={user.image} size={28} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium text-foreground">{user.name || user.email}</span>
                    <span className="block truncate text-[11px] text-muted-foreground">{user.email}</span>
                  </span>
                  <span className="shrink-0 text-[11px] text-muted-foreground">{formatRelative(user.createdAt)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h3 className="mb-3 font-poppins text-sm font-semibold text-foreground">Most saved resources</h3>
        {data.topSaved.length === 0 ? (
          <p className="text-xs text-muted-foreground">Nobody has saved anything yet.</p>
        ) : (
          <ul className="divide-y divide-border">
            {data.topSaved.map((item) => (
              <li key={item.url} className="flex items-center justify-between gap-3 py-2 text-xs">
                <span className="min-w-0">
                  <span className="block truncate font-medium text-foreground">{item.title}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">{item.url}</span>
                </span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  <span className="font-semibold text-foreground">{item.saves}</span> {item.saves === 1 ? "save" : "saves"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

const UsersTab = ({ onOpenUser }: { onOpenUser: (id: string) => void }) => {
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [status, setStatus] = useState<"all" | "suspended">("all");
  const [sort, setSort] = useState<"recent" | "lastLogin" | "searches">("recent");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(search.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const params = new URLSearchParams({ page: String(page), sort, status, ...(debounced ? { q: debounced } : {}) });
  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["admin", "users", params.toString()],
    queryFn: () => adminFetch<AdminUserList>(`/users?${params.toString()}`),
    placeholderData: keepPreviousData,
  });

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Search users</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name or email"
            maxLength={100}
            className="h-10 w-full rounded-xl border border-border bg-card pl-9 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
        </label>
        <div className="flex gap-2">
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as typeof status);
              setPage(1);
            }}
            aria-label="Filter by status"
            className="h-10 rounded-xl border border-border bg-card px-3 text-xs"
          >
            <option value="all">All users</option>
            <option value="suspended">Suspended</option>
          </select>
          <select
            value={sort}
            onChange={(event) => {
              setSort(event.target.value as typeof sort);
              setPage(1);
            }}
            aria-label="Sort users"
            className="h-10 rounded-xl border border-border bg-card px-3 text-xs"
          >
            <option value="recent">Newest first</option>
            <option value="lastLogin">Last sign-in</option>
            <option value="searches">Most searches</option>
          </select>
        </div>
      </div>

      {isLoading ? (
        <Loading />
      ) : error || !data ? (
        <ErrorPanel error={error} onRetry={refetch} />
      ) : (
        <div className={`overflow-x-auto rounded-2xl border border-border bg-card ${isFetching ? "opacity-70" : ""}`}>
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="border-b border-border text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">User</th>
                <th className="px-3 py-3 font-medium">Sign-in</th>
                <th className="px-3 py-3 font-medium">Joined</th>
                <th className="px-3 py-3 font-medium">Last sign-in</th>
                <th className="px-3 py-3 text-right font-medium">Searches</th>
                <th className="px-3 py-3 text-right font-medium">Today</th>
                <th className="px-3 py-3 text-right font-medium">Saved</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {data.users.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">
                    No users match.
                  </td>
                </tr>
              )}
              {data.users.map((user) => (
                <tr
                  key={user.id}
                  tabIndex={0}
                  onClick={() => onOpenUser(user.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onOpenUser(user.id);
                    }
                  }}
                  aria-label={`Open ${user.email}`}
                  className="cursor-pointer border-t border-border/60 hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <UserAvatar name={user.name} email={user.email} image={user.image} size={28} />
                      <div className="min-w-0">
                        <p className="max-w-[220px] truncate font-medium text-foreground">{user.name || "No name"}</p>
                        <p className="max-w-[220px] truncate text-[11px] text-muted-foreground">{user.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-muted-foreground">{providerLabel(user.provider)}</td>
                  <td className="px-3 py-3 text-muted-foreground">{formatRelative(user.createdAt)}</td>
                  <td className="px-3 py-3 text-muted-foreground">{user.lastLoginAt ? formatRelative(user.lastLoginAt) : "Never"}</td>
                  <td className="px-3 py-3 text-right tabular-nums text-foreground">{user.searchCount}</td>
                  <td className="px-3 py-3 text-right tabular-nums text-foreground">
                    {user.quota.used}/{user.quota.limit}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-foreground">{user.savedCount}</td>
                  <td className="px-4 py-3">
                    {user.blockedAt ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive">
                        <Ban className="h-3 w-3" /> Suspended
                      </span>
                    ) : user.isAdmin ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-medium text-primary">
                        <Shield className="h-3 w-3" /> Admin
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                        <CheckCircle2 className="h-3 w-3" /> Active
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && data.total > 0 && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {data.total.toLocaleString()} {data.total === 1 ? "user" : "users"} · page {page} of {pages}
          </span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" className="rounded-xl" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              <ChevronLeft className="h-4 w-4" /> Previous
            </Button>
            <Button size="sm" variant="outline" className="rounded-xl" disabled={page >= pages} onClick={() => setPage(page + 1)}>
              Next <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

const ACTION_LABELS: Record<string, string> = {
  "user.suspend": "Suspended",
  "user.unsuspend": "Reactivated",
  "user.sign_out_everywhere": "Signed out everywhere",
  "user.reset_daily_quota": "Reset daily quota",
  "user.delete": "Deleted account",
  "policy_update.email_sent": "Sent policy update email",
};

const ActivityTab = () => {
  const [page, setPage] = useState(1);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["admin", "audit", page],
    queryFn: () => adminFetch<{ total: number; pageSize: number; entries: AuditEntry[] }>(`/audit-log?page=${page}`),
    placeholderData: keepPreviousData,
  });
  if (isLoading) return <Loading />;
  if (error || !data) return <ErrorPanel error={error} onRetry={refetch} />;
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-muted-foreground">
        Every change made from this panel is recorded here, including who made it and from which IP address.
      </p>
      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full min-w-[640px] text-left text-xs">
          <thead className="border-b border-border text-[11px] uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">When</th>
              <th className="px-3 py-3 font-medium">Action</th>
              <th className="px-3 py-3 font-medium">User</th>
              <th className="px-3 py-3 font-medium">By</th>
              <th className="px-4 py-3 font-medium">Note</th>
            </tr>
          </thead>
          <tbody>
            {data.entries.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">
                  No admin actions yet.
                </td>
              </tr>
            )}
            {data.entries.map((entry) => (
              <tr key={entry.id} className="border-t border-border/60">
                <td className="whitespace-nowrap px-4 py-3 text-muted-foreground" title={formatDateTime(entry.createdAt)}>
                  {formatRelative(entry.createdAt)}
                </td>
                <td className="px-3 py-3 font-medium text-foreground">{ACTION_LABELS[entry.action] ?? entry.action}</td>
                <td className="max-w-[200px] truncate px-3 py-3 text-foreground">{entry.targetEmail ?? "—"}</td>
                <td className="max-w-[200px] truncate px-3 py-3 text-muted-foreground">
                  {entry.adminEmail}
                  {entry.ipAddress ? ` · ${entry.ipAddress}` : ""}
                </td>
                <td className="max-w-[240px] truncate px-4 py-3 text-muted-foreground">{entry.details?.reason ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="outline" className="rounded-xl" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            <ChevronLeft className="h-4 w-4" /> Newer
          </Button>
          <Button size="sm" variant="outline" className="rounded-xl" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Older <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  );
};

const StatusRow = ({
  icon: Icon,
  label,
  ok,
  detail,
  optional,
}: {
  icon: typeof Activity;
  label: string;
  ok: boolean;
  detail: string;
  optional?: boolean;
}) => (
  <li className="flex items-center justify-between gap-3 px-4 py-3">
    <span className="flex items-center gap-2.5 text-sm text-foreground">
      <Icon className="h-4 w-4 text-muted-foreground" /> {label}
    </span>
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-medium ${
        ok ? "text-primary" : optional ? "text-muted-foreground" : "text-destructive"
      }`}
    >
      {ok ? <CheckCircle2 className="h-4 w-4" /> : optional ? <AlertTriangle className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
      {detail}
    </span>
  </li>
);

const PolicyUpdateEmailPanel = () => {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState("Important update to LearnOpto's Privacy Policy");
  const [effectiveDate, setEffectiveDate] = useState("");
  const [summary, setSummary] = useState("");
  const [confirm, setConfirm] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ totalUsers: number; sent: number; failed: number; dryRun: boolean } | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);

  const canSend =
    subject.trim().length >= 3 &&
    effectiveDate.trim().length >= 4 &&
    summary.trim().length >= 10 &&
    confirm.trim() === "SEND_POLICY_UPDATE" &&
    !sending;

  const handleSend = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSend) return;
    setSending(true);
    setSendError(null);
    setResult(null);
    try {
      const data = await adminFetch<{ totalUsers: number; sent: number; failed: number; dryRun: boolean }>(
        "/emails/policy-update",
        {
          method: "POST",
          body: {
            subject: subject.trim(),
            effectiveDate: effectiveDate.trim(),
            summary: summary.trim(),
            confirm: confirm.trim(),
          },
        },
      );
      setResult(data);
      setConfirm("");
      queryClient.invalidateQueries({ queryKey: ["admin", "audit"] });
    } catch (err) {
      setSendError(err instanceof Error ? err.message : "Failed to send policy update email.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-poppins text-sm font-semibold text-foreground">Material Privacy Policy update email</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Notify every active user before material data-use changes take effect (as promised in the Privacy Policy).
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" className="rounded-xl" onClick={() => setOpen((v) => !v)}>
          {open ? "Close" : "Compose notice"}
        </Button>
      </div>

      {open && (
        <form onSubmit={handleSend} className="mt-4 space-y-3 border-t border-border pt-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-foreground">
              Email subject
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                required
                className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
              />
            </label>
            <label className="block text-xs font-medium text-foreground">
              Effective date
              <input
                type="text"
                placeholder="e.g. 15 January 2027"
                value={effectiveDate}
                onChange={(e) => setEffectiveDate(e.target.value)}
                required
                className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
              />
            </label>
          </div>
          <label className="block text-xs font-medium text-foreground">
            Plain-English summary of changes
            <textarea
              rows={3}
              placeholder="Describe what changed and why..."
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              required
              className="mt-1 w-full rounded-xl border border-border bg-background p-3 text-sm"
            />
          </label>
          <label className="block text-xs font-medium text-foreground">
            Type <code className="rounded bg-muted px-1.5 py-0.5 text-xs">SEND_POLICY_UPDATE</code> to confirm sending to all users
            <input
              type="text"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="off"
              className="mt-1 h-10 w-full max-w-xs rounded-xl border border-border bg-background px-3 text-sm"
            />
          </label>

          {sendError && <p className="text-xs text-destructive">{sendError}</p>}
          {result && (
            <p className="text-xs text-foreground">
              {result.dryRun ? "Preview mode (no live emails dispatched): " : "Dispatched: "}
              {result.sent} of {result.totalUsers} users notified{result.failed > 0 ? `, ${result.failed} failed` : ""}.
            </p>
          )}

          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={!canSend} className="rounded-xl gap-1.5">
              {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
              Send policy update email
            </Button>
          </div>
        </form>
      )}
    </div>
  );
};

const SystemTab = () => {
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["admin", "system"],
    queryFn: () => adminFetch<AdminSystemStatus>("/system"),
  });
  if (isLoading) return <Loading />;
  if (error || !data) return <ErrorPanel error={error} onRetry={refetch} />;
  const { integrations } = data;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">
          Shows whether each service is set up. Secret values never leave the server.
        </p>
        <Button size="sm" variant="outline" className="rounded-xl gap-1.5" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} /> Re-check
        </Button>
      </div>
      <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
        <StatusRow
          icon={Database}
          label="Database"
          ok={data.database.ok}
          detail={data.database.ok ? `Connected · ${data.database.latencyMs} ms` : "Not reachable"}
        />
        <StatusRow
          icon={KeyRound}
          label="Gemini AI keys"
          ok={integrations.geminiKeys > 0}
          detail={integrations.geminiKeys > 0 ? `${integrations.geminiKeys} configured` : "None: searches will fail"}
        />
        <StatusRow icon={Shield} label="Google sign-in" ok={integrations.googleOAuth} detail={integrations.googleOAuth ? "Configured" : "Not configured"} />
        <StatusRow icon={Shield} label="GitHub sign-in" ok={integrations.githubOAuth} detail={integrations.githubOAuth ? "Configured" : "Not configured"} />
        <StatusRow
          icon={Mail}
          label="Email service (Resend)"
          ok={integrations.emailService ?? integrations.loginAlertEmails}
          optional
          detail={
            (integrations.emailService ?? integrations.loginAlertEmails)
              ? "Sending alerts, receipts, and opt-in emails"
              : "Off (optional)"
          }
        />
      </ul>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile label="Daily searches per user" value={data.limits.dailySearchQuota} />
        <StatTile label="Recommendation cache" value={`${data.limits.recommendationCacheHours} h`} />
        <StatTile label="Environment" value={data.environment} />
        <StatTile label="Server time (UTC)" value={new Date(data.serverTime).toISOString().slice(11, 16)} />
      </dl>
      <PolicyUpdateEmailPanel />
    </div>
  );
};

export default function Admin() {
  const [tab, setTab] = useState<Tab>(readTab);
  const [openUserId, setOpenUserId] = useState<string | null>(null);
  const queryClient = useQueryClient();

  // Keep the tab in the URL so a refresh or a shared link opens the same view.
  const selectTab = (next: Tab) => {
    setTab(next);
    window.history.replaceState({}, "", next === "overview" ? "/admin" : `/admin?tab=${next}`);
  };

  // If the server stops treating this session as an admin (signed out, revoked, or the email was
  // removed from the allow-list), leave the panel instead of showing errors.
  useEffect(() => {
    const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
      const err = event.query.state.error;
      if (event.query.queryKey[0] === "admin" && err instanceof AdminApiError && (err.status === 401 || err.status === 404)) {
        if (err.status === 404 && event.query.queryKey[1] === "user") return; // a deleted user, not lost access
        queryClient.invalidateQueries({ queryKey: ["authMe"] });
        navigateTo(err.status === 401 ? "/login" : "/dashboard", { replace: true });
      }
    });
    return unsubscribe;
  }, [queryClient]);

  return (
    <div className="flex min-h-[100dvh] flex-col bg-background font-inter text-foreground">
      <SEOHead title="Admin Panel — LearnOpto" description="LearnOpto administration." noindex={true} />

      <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <a href="/admin" className="flex items-center gap-2 hover:opacity-80" aria-label="Admin overview">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary">
              <Shield className="h-4 w-4 text-primary-foreground" />
            </span>
            <span className="font-poppins text-lg font-semibold tracking-tight">LearnOpto</span>
            <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-semibold text-primary">Admin</span>
          </a>
          <div className="flex items-center gap-1.5 sm:gap-3">
            <ThemeToggle />
            <AccountMenu current="admin" />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-6 flex flex-col gap-1">
          <h1 className="font-poppins text-2xl font-bold tracking-tight sm:text-3xl">Admin panel</h1>
          <p className="text-sm text-muted-foreground">Users, usage and service health for learnopto.site.</p>
        </div>

        <div role="tablist" aria-label="Admin sections" className="mb-6 flex gap-1 overflow-x-auto border-b border-border no-scrollbar">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              onClick={() => selectTab(id)}
              className={`-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors ${
                tab === id
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>

        {tab === "overview" && <OverviewTab onOpenUser={setOpenUserId} />}
        {tab === "users" && <UsersTab onOpenUser={setOpenUserId} />}
        {tab === "activity" && <ActivityTab />}
        {tab === "system" && <SystemTab />}
      </main>

      {openUserId && <UserDrawer userId={openUserId} onClose={() => setOpenUserId(null)} />}
    </div>
  );
}
