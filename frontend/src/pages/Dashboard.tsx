import { useState, useRef, useEffect } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SearchBar } from "@/components/SearchBar";
import { ResourceCard } from "@/components/ResourceCard";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Clock, Trash2, BookmarkCheck, Sparkles, Loader2, Mail, Plus, X, Gauge } from "lucide-react";
import { motion, AnimatePresence, Variants } from "framer-motion";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { SEOHead } from "@/components/seo/SEOHead";
import { useAuth } from "@/components/auth/AuthContext";
import { API_BASE_URL, handleRejectedSession } from "@/lib/api";
import { RecommendationsPanel, recommendationsQueryKey } from "@/components/RecommendationsPanel";
import { AccountMenu } from "@/components/AccountMenu";
import { takePendingSearch } from "@/lib/pendingSearch";
import { SiteFooter } from "@/components/SiteFooter";
import { ToastAction } from "@/components/ui/toast";

type ResourceType = "youtube" | "podcast" | "documentation" | "course" | "video" | "article" | "audio" | "docs";

interface Resource {
  id: string;
  title: string;
  description: string;
  url: string;
  type: ResourceType;
  /** Why it ranks well, e.g. "2.2M views". Only search results have it. */
  popularity?: string | null;
  /** Real channel name and thumbnail, filled in for YouTube results when the link was checked. */
  author?: string | null;
  thumbnail?: string | null;
}

interface SavedResource {
  id: string;
  title: string;
  description: string | null;
  url: string;
  source: string;
  type: string;
  thumbnail?: string | null;
  createdAt: string;
}

interface SearchQuery {
  id: string;
  query: string;
  createdAt: string;
  resources: Resource[];
}

// Animation Variants
const pageVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1, delayChildren: 0.1 },
  },
};

const headerVariants: Variants = {
  hidden: { opacity: 0, y: -10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: "spring", stiffness: 220, damping: 24 },
  },
};

const sectionVariants: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: "spring", stiffness: 200, damping: 22 },
  },
};

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 16, scale: 0.98 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: "spring",
      stiffness: 220,
      damping: 22,
      delay: i * 0.05,
    },
  }),
  exit: { opacity: 0, y: -10, scale: 0.98, transition: { duration: 0.15 } },
};

const sidebarItemVariants: Variants = {
  hidden: { opacity: 0, x: 16 },
  visible: (i: number) => ({
    opacity: 1,
    x: 0,
    transition: {
      type: "spring",
      stiffness: 200,
      damping: 22,
      delay: 0.2 + i * 0.06,
    },
  }),
};

const getApiErrorMessage = async (res: Response, fallback: string) => {
  const data = await res.json().catch(() => null);
  if (data?.error === "Daily search quota reached" && data.resetAt) {
    return `Daily search quota reached. Try again after ${new Date(data.resetAt).toLocaleString()}.`;
  }
  return data?.error || fallback;
};

const resourceTypes = new Set<ResourceType>([
  "youtube",
  "podcast",
  "documentation",
  "course",
  "video",
  "article",
  "audio",
  "docs",
]);

const normalizeResourceType = (type: string): ResourceType => {
  return resourceTypes.has(type as ResourceType) ? (type as ResourceType) : "documentation";
};

const STARTER_TOPICS = ["Python for beginners", "React fundamentals", "System design basics", "SQL joins", "Machine learning intro"];

/** Skeleton grid while a search runs, with honest timing: elapsed seconds, not fake progress steps. */
const SearchInProgress = ({ topic }: { topic: string }) => {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div role="status" aria-live="polite">
      <div className="mb-5 flex flex-col gap-1 rounded-2xl border border-primary/20 bg-primary/[0.05] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center gap-2 text-sm font-medium text-foreground">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" aria-hidden />
          <span className="min-w-0 break-words">
            Searching for {topic ? <>“{topic}”</> : "resources"}
          </span>
        </p>
        <p className="text-xs tabular-nums text-muted-foreground sm:text-right">
          {seconds} s · {seconds < 40 ? "usually 20–40 s" : "almost there, a few sites are slow to answer"}
        </p>
      </div>
      <p className="sr-only">Finding about 30 resources and checking every link. This usually takes 20 to 40 seconds.</p>
      <div aria-hidden className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="overflow-hidden rounded-2xl border border-border/80 bg-card">
            {i < 3 && <div className="aspect-video w-full animate-pulse bg-muted motion-reduce:animate-none" />}
            <div className="space-y-3 p-5">
              <div className="h-5 w-20 animate-pulse rounded-lg bg-muted motion-reduce:animate-none" />
              <div className="h-5 w-11/12 animate-pulse rounded-md bg-muted motion-reduce:animate-none" />
              <div className="h-3.5 w-full animate-pulse rounded bg-muted/70 motion-reduce:animate-none" />
              <div className="h-3.5 w-4/5 animate-pulse rounded bg-muted/70 motion-reduce:animate-none" />
            </div>
          </div>
        ))}
      </div>
      <p className="mt-4 text-center text-xs text-muted-foreground">
        Finding about 30 videos, podcasts, docs and courses, then opening every link to make sure it's live and on topic.
      </p>
    </div>
  );
};

export default function Dashboard() {
  const { toast } = useToast();
  const { user: userProfile } = useAuth();
  const queryClient = useQueryClient();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [activeFeedId, setActiveFeedId] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<Resource[] | null>(null);
  // History id of the results currently shown from a fresh search (cleared if that entry is deleted).
  const [currentSearchId, setCurrentSearchId] = useState<string | null>(null);
  // Topic of the results from a fresh search (history entries carry their own).
  const [currentSearchTopic, setCurrentSearchTopic] = useState<string | null>(null);
  // "New search" clears the feed; without this flag the latest history entry would show again.
  const [isBlankEntry, setIsBlankEntry] = useState(false);
  const [activeFilter, setActiveFilter] = useState<string>("all");
  const [viewMode, setViewMode] = useState<"results" | "saved">("results");
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  // Fetch History
  const { data: historyData, isLoading: isLoadingHistory } = useQuery<{ history: SearchQuery[] }>({
    queryKey: ["searchHistory"],
    queryFn: async () => {
      const res = await fetch(`${API_BASE_URL}/api/search/history`, {
        credentials: "include",
      });
      if (await handleRejectedSession(res, queryClient)) throw new Error("Your session has ended. Please sign in again.");
      if (!res.ok) throw new Error("Failed to fetch history");
      return res.json();
    },
    enabled: !!userProfile,
  });

  const [hiddenHistoryIds, setHiddenHistoryIds] = useState<Set<string>>(() => new Set());
  const history = (historyData?.history || []).filter((item) => !hiddenHistoryIds.has(item.id));

  // Fetch Saved Resources
  const { data: savedResourcesData } = useQuery<{ resources: SavedResource[] }>({
    queryKey: ["savedResources"],
    queryFn: async () => {
      const res = await fetch(`${API_BASE_URL}/api/resources/saved`, {
        credentials: "include",
      });
      if (await handleRejectedSession(res, queryClient)) throw new Error("Your session has ended. Please sign in again.");
      if (!res.ok) throw new Error("Failed to fetch saved resources");
      return res.json();
    },
    enabled: !!userProfile,
  });

  const savedMap = new Map<string, string>();
  (savedResourcesData?.resources || []).forEach((r) => {
    savedMap.set(r.url, r.id);
  });

  // Toggle Save Mutation
  const toggleSaveMutation = useMutation({
    mutationFn: async (data: {
      title: string;
      description: string;
      url: string;
      source: string;
      type: string;
      isSaved?: boolean;
      savedId?: string;
    }) => {
      if (data.isSaved && data.savedId?.startsWith("pending:")) {
        throw new Error("Still saving this one. Try again in a moment.");
      }
      if (data.isSaved && data.savedId) {
        const res = await fetch(`${API_BASE_URL}/api/resources/save/${data.savedId}`, {
          method: "DELETE",
          credentials: "include",
        });
        if (!res.ok) throw new Error(await getApiErrorMessage(res, "Failed to remove saved resource"));
        return res.json();
      } else {
        const res = await fetch(`${API_BASE_URL}/api/resources/save`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            title: data.title,
            description: data.description,
            url: data.url,
            source: data.source,
            type: data.type,
          }),
        });
        if (!res.ok) throw new Error(await getApiErrorMessage(res, "Failed to save resource"));
        return res.json();
      }
    },
    // Show the bookmark and the Saved count change at once; put them back if the request fails.
    onMutate: async (variables) => {
      await queryClient.cancelQueries({ queryKey: ["savedResources"] });
      const previousSaved = queryClient.getQueryData<{ resources: SavedResource[] }>(["savedResources"]);
      queryClient.setQueryData<{ resources: SavedResource[] }>(["savedResources"], (old) => {
        const resources = old?.resources ?? [];
        if (variables.isSaved) return { resources: resources.filter((r) => r.id !== variables.savedId) };
        if (resources.some((r) => r.url === variables.url)) return { resources };
        return {
          resources: [
            {
              id: `pending:${variables.url}`,
              title: variables.title,
              description: variables.description,
              url: variables.url,
              source: variables.source,
              type: variables.type,
              createdAt: new Date().toISOString(),
            },
            ...resources,
          ],
        };
      });
      return { previousSaved };
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["savedResources"] });
    },
    onSuccess: (_resData, variables) => {
      toast({
        title: variables.isSaved ? "Removed from Saved" : "Resource Saved",
        description: variables.isSaved
          ? "Resource removed from your saved library."
          : "Resource added to your saved library.",
      });
      queryClient.invalidateQueries({ queryKey: ["userAnalytics"] });
      queryClient.invalidateQueries({ queryKey: recommendationsQueryKey });
    },
    onError: (error, _variables, context) => {
      if (context?.previousSaved) queryClient.setQueryData(["savedResources"], context.previousSaved);
      toast({
        title: "Action failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Fetch User Analytics
  const { data: analyticsData } = useQuery<{
    analytics: { totalSearches: number; totalResourcesSaved: number; totalResourcesViewed: number };
    searchQuota?: { used: number; limit: number; remaining: number; resetAt: string };
  }>({
    queryKey: ["userAnalytics"],
    queryFn: async () => {
      const res = await fetch(`${API_BASE_URL}/api/user/analytics`, { credentials: "include" });
      if (!res.ok) return { analytics: { totalSearches: 0, totalResourcesSaved: 0, totalResourcesViewed: 0 } };
      return res.json();
    },
    enabled: !!userProfile,
  });

  // Fetch User Format Preferences
  const { data: preferencesData } = useQuery<{ preferences: { preferredSources: string[] } }>({
    queryKey: ["userPreferences"],
    queryFn: async () => {
      const res = await fetch(`${API_BASE_URL}/api/user/preferences`, { credentials: "include" });
      if (!res.ok) return { preferences: { preferredSources: ["video", "podcast", "documentation", "course"] } };
      return res.json();
    },
    enabled: !!userProfile,
  });

  const updatePreferencesMutation = useMutation({
    mutationFn: async (preferredSources: string[]) => {
      const res = await fetch(`${API_BASE_URL}/api/user/preferences`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ preferredSources }),
      });
      if (!res.ok) throw new Error("Failed to update preferences");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["userPreferences"] });
      toast({ title: "Preferences Updated", description: "Search format weighting updated for future searches." });
    },
  });

  const emailResourcesMutation = useMutation({
    mutationFn: async (payload: { kind: "search"; searchId: string } | { kind: "saved" }) => {
      const res = await fetch(`${API_BASE_URL}/api/resources/email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      if (await handleRejectedSession(res, queryClient)) throw new Error("Your session has ended. Please sign in again.");
      if (!res.ok) throw new Error(await getApiErrorMessage(res, "Couldn't email resources"));
      return res.json() as Promise<{ success: boolean; count: number; dryRun?: boolean }>;
    },
    onSuccess: (data, variables) => {
      const label = variables.kind === "saved" ? "saved library" : "search results";
      toast({
        title: data.dryRun ? "Email prepared (preview mode)" : "Sent to your inbox",
        description: data.dryRun
          ? `Prepared ${data.count} resources from your ${label}.`
          : `Emailed ${data.count} ${data.count === 1 ? "resource" : "resources"} from your ${label} to ${userProfile?.email ?? "your email"}.`,
      });
    },
    onError: (error) => {
      toast({
        title: "Couldn't send email",
        description: error instanceof Error ? error.message : "Please try again in a moment.",
        variant: "destructive",
      });
    },
  });

  // Search Mutation
  const searchMutation = useMutation({
    mutationFn: async (topic: string) => {
      const res = await fetch(`${API_BASE_URL}/api/search`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ topic }),
      });
      if (await handleRejectedSession(res, queryClient)) throw new Error("Your session has ended. Please sign in again.");
      if (!res.ok) throw new Error(await getApiErrorMessage(res, "Search failed"));
      return res.json();
    },
    onSuccess: (data, topic) => {
      setSearchResults(data.resources);
      setCurrentSearchTopic(topic.trim());
      setIsBlankEntry(false);
      setCurrentSearchId(typeof data.searchId === "string" ? data.searchId : null);
      setActiveFeedId(null);
      setViewMode("results");
      queryClient.invalidateQueries({ queryKey: ["searchHistory"] });
      queryClient.invalidateQueries({ queryKey: ["userAnalytics"] });
      queryClient.invalidateQueries({ queryKey: recommendationsQueryKey });
    },
    onError: (error) => {
      toast({
        title: "Search failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Delete History Item Mutation
  const deleteHistoryMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`${API_BASE_URL}/api/search/history/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (await handleRejectedSession(res, queryClient)) throw new Error("Your session has ended. Please sign in again.");
      if (!res.ok) throw new Error(await getApiErrorMessage(res, "Failed to delete history item"));
      return res.json();
    },
    onMutate: async (deletedId: string) => {
      await queryClient.cancelQueries({ queryKey: ["searchHistory"] });
      const previousHistory = queryClient.getQueryData<{ history: SearchQuery[] }>(["searchHistory"]);

      queryClient.setQueryData<{ history: SearchQuery[] }>(["searchHistory"], (old) => {
        if (!old) return { history: [] };
        return {
          ...old,
          history: old.history.filter((item) => item.id !== deletedId),
        };
      });

      if (activeFeedId === deletedId || currentSearchId === deletedId) {
        setActiveFeedId(null);
        setSearchResults(null);
        setCurrentSearchId(null);
        setCurrentSearchTopic(null);
      }

      return { previousHistory };
    },
    onError: (error, _deletedId, context) => {
      if (context?.previousHistory) {
        queryClient.setQueryData(["searchHistory"], context.previousHistory);
      }
      toast({
        title: "Delete failed",
        description: error.message,
        variant: "destructive",
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["searchHistory"] });
      queryClient.invalidateQueries({ queryKey: recommendationsQueryKey });
    },
  });



  const handleSearch = (topic: string) => {
    searchMutation.mutate(topic);
  };

  // Deleting a search waits a few seconds so it can be undone; the entry disappears at once.
  const UNDO_MS = 5000;
  const pendingDeletes = useRef(new Map<string, number>());
  const requestDeleteHistory = (entry: SearchQuery) => {
    if (pendingDeletes.current.has(entry.id)) return;
    setHiddenHistoryIds((prev) => new Set(prev).add(entry.id));
    if (activeFeedId === entry.id || currentSearchId === entry.id) {
      setActiveFeedId(null);
      setSearchResults(null);
      setCurrentSearchId(null);
      setCurrentSearchTopic(null);
    }
    const unhide = () =>
      setHiddenHistoryIds((prev) => {
        const next = new Set(prev);
        next.delete(entry.id);
        return next;
      });
    const timer = window.setTimeout(() => {
      pendingDeletes.current.delete(entry.id);
      deleteHistoryMutation.mutate(entry.id, { onSettled: unhide });
    }, UNDO_MS);
    pendingDeletes.current.set(entry.id, timer);
    toast({
      title: "Search deleted",
      description: `“${entry.query}” and its results were removed.`,
      duration: UNDO_MS,
      action: (
        <ToastAction
          altText="Undo delete"
          onClick={() => {
            window.clearTimeout(timer);
            pendingDeletes.current.delete(entry.id);
            unhide();
          }}
        >
          Undo
        </ToastAction>
      ),
    });
  };

  // Leaving the dashboard, reloading or closing the tab doesn't cancel a delete the user didn't undo.
  useEffect(() => {
    const pending = pendingDeletes.current;
    const flush = () => {
      pending.forEach((timer, id) => {
        window.clearTimeout(timer);
        fetch(`${API_BASE_URL}/api/search/history/${id}`, { method: "DELETE", credentials: "include", keepalive: true }).catch(() => undefined);
      });
      pending.clear();
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);

  // "/" jumps to the search box from anywhere on the dashboard (unless you're typing somewhere).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      event.preventDefault();
      searchInputRef.current?.focus();
      searchInputRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // Run a search requested via /dashboard?q=… (topic & roadmap pages) or carried over sign-in.
  const pendingSearchHandled = useRef(false);
  useEffect(() => {
    if (!userProfile || pendingSearchHandled.current) return;
    pendingSearchHandled.current = true;
    const pending = takePendingSearch();
    if (pending) searchMutation.mutate(pending);
  }, [userProfile, searchMutation]);

  // "Visit Resource" is logged in the background; refresh the Viewed count shortly after.
  const handleResourceOpened = () => {
    window.setTimeout(() => queryClient.invalidateQueries({ queryKey: ["userAnalytics"] }), 1500);
  };

  const selectHistoryEntry = (id: string) => {
    setSearchResults(null);
    setCurrentSearchId(null);
    setCurrentSearchTopic(null);
    setIsBlankEntry(false);
    setActiveFeedId(id);
    setViewMode("results");
  };

  const historyEntryKeyDown = (event: React.KeyboardEvent, id: string, after?: () => void) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      selectHistoryEntry(id);
      after?.();
    }
  };

  const handleRecommendedTopic = (topic: string) => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    handleSearch(topic);
  };

  const handleCreateNewEntry = () => {
    setSearchResults(null);
    setCurrentSearchId(null);
    setCurrentSearchTopic(null);
    setActiveFeedId(null);
    setIsBlankEntry(true);
    setViewMode("results");
    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 50);
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
    }).format(date);
  };

  const FILTERS = [
    { key: "all", label: "All" },
    { key: "video", label: "Video" },
    { key: "audio", label: "Audio" },
    { key: "docs", label: "Docs" },
    { key: "course", label: "Course" },
  ];

  // Determine resources to show in feed
  let rawResources: Resource[] = [];
  if (viewMode === "saved") {
    rawResources = (savedResourcesData?.resources || []).map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description || "",
      url: r.url,
      type: normalizeResourceType(r.type),
      source: r.source,
      thumbnail: r.thumbnail ?? null,
    }));
  } else {
    if (searchResults) {
      rawResources = searchResults;
    } else if (activeFeedId) {
      const activeQuery = history.find((q) => q.id === activeFeedId);
      if (activeQuery) rawResources = activeQuery.resources;
    } else if (history.length > 0 && !isBlankEntry) {
      rawResources = history[0].resources;
    }
  }

  // What the results panel is showing, for its heading.
  const shownHistoryEntry = searchResults
    ? null
    : activeFeedId
      ? history.find((q) => q.id === activeFeedId) ?? null
      : !isBlankEntry
        ? history[0] ?? null
        : null;
  const shownTopic = searchResults ? currentSearchTopic : shownHistoryEntry?.query ?? null;
  const highlightedHistoryId = searchMutation.isPending ? null : searchResults ? currentSearchId : shownHistoryEntry?.id ?? null;
  const searchQuota = analyticsData?.searchQuota;
  const isNewLearner = !isLoadingHistory && history.length === 0 && !searchResults;

  // Filter resources by type
  const matchesFilter = (r: Resource, key: string) => {
    if (key === "video") return r.type === "youtube" || r.type === "video";
    if (key === "audio") return r.type === "podcast" || r.type === "audio";
    if (key === "docs") return r.type === "documentation" || r.type === "docs" || r.type === "article";
    if (key === "course") return r.type === "course";
    return true;
  };
  const filterCounts = Object.fromEntries(
    FILTERS.map((f) => [f.key, f.key === "all" ? rawResources.length : rawResources.filter((r) => matchesFilter(r, f.key)).length])
  ) as Record<string, number>;
  const filteredResources = activeFilter === "all" ? rawResources : rawResources.filter((r) => matchesFilter(r, activeFilter));

  return (
    <motion.div
      variants={pageVariants}
      initial="hidden"
      animate="visible"
      className="min-h-[100dvh] font-inter bg-background text-foreground flex flex-col"
    >
      <SEOHead
        title="Personal Learning Dashboard — LearnOpto"
        description="Your personal LearnOpto AI learning dashboard."
        noindex={true}
      />

      {/* Top Header */}
      <motion.header
        variants={headerVariants}
        className="border-b border-border bg-background/90 backdrop-blur-md sticky top-0 z-40 px-6 h-16 flex items-center justify-between"
      >
        <a
          href="/"
          aria-label="LearnOpto home"
          className="flex items-center gap-2 hover:opacity-80 transition-opacity"
        >
          <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-primary-foreground" />
          </div>
          <span className="text-lg font-semibold tracking-tight font-poppins">LearnOpto</span>
        </a>

        <div className="flex items-center gap-1.5 sm:gap-4">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsMobileSidebarOpen(true)}
            className="lg:hidden text-xs font-medium gap-1.5 h-9 px-2.5 sm:px-3 rounded-xl border-border hover:bg-accent"
          >
            <Clock className="w-3.5 h-3.5 text-primary" />
            <span className="hidden min-[400px]:inline">History & Stats</span>
            <span className="sr-only min-[400px]:hidden">History & Stats</span>
          </Button>
          <ThemeToggle />
          <AccountMenu current="dashboard" />
        </div>
      </motion.header>

      {/* Hero / Search Section */}
      <div className="flex flex-col items-center pt-8 pb-6 sm:pt-10 sm:pb-8 px-4 text-center">
        <motion.div variants={sectionVariants} className="mb-6 flex flex-col items-center max-w-2xl">
          <h1 className="text-2xl sm:text-4xl lg:text-5xl font-bold tracking-tight font-poppins mb-3">
            Discover top learning resources
          </h1>
          <p className="text-xs sm:text-base text-muted-foreground leading-relaxed max-w-xl">
            Type any topic to generate hand-picked YouTube videos, podcasts, documentation, and courses.
          </p>
        </motion.div>

        <motion.div variants={sectionVariants} className="w-full max-w-2xl mb-2">
          <SearchBar ref={searchInputRef} onSearch={handleSearch} isLoading={searchMutation.isPending} />
          {searchQuota && (
            <p
              className={`mt-2 flex items-center justify-center gap-1.5 text-[11px] ${searchQuota.remaining === 0 ? "text-destructive" : "text-muted-foreground"}`}
            >
              <Gauge className="w-3.5 h-3.5" />
              {searchQuota.remaining === 0
                ? `You've used all ${searchQuota.limit} searches for today. More at ${new Date(searchQuota.resetAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.`
                : `${searchQuota.remaining} of ${searchQuota.limit} searches left today`}
            </p>
          )}
        </motion.div>
      </div>

      {/* Main Grid Layout (Responsive Flex/Grid: stacked on mobile, 2 columns on desktop) */}
      <div className="flex-1 border-t border-border max-w-7xl w-full mx-auto grid grid-cols-1 lg:grid-cols-[1fr_320px] xl:grid-cols-[1fr_360px]">
        {/* Left Feed Panel */}
        <div className="p-4 sm:p-6 lg:p-8 lg:border-r border-border">
          {/* Feed Header / View Mode Controls */}
          <motion.div variants={sectionVariants} className="mb-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
              <div className="flex items-center justify-between sm:justify-start gap-3 w-full sm:w-auto">
                {/* Mode toggle */}
                <div className="flex items-center bg-muted/60 p-1 rounded-xl border border-border/80">
                  <button
                    onClick={() => setViewMode("results")}
                    className={`px-3.5 py-2 min-h-[40px] sm:min-h-[44px] rounded-lg text-xs font-medium transition-all ${viewMode === "results"
                        ? "bg-card text-foreground shadow-sm font-semibold"
                        : "text-muted-foreground hover:text-foreground"
                      }`}
                  >
                    Results
                  </button>
                  <button
                    onClick={() => setViewMode("saved")}
                    className={`px-3.5 py-2 min-h-[40px] sm:min-h-[44px] rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 ${viewMode === "saved"
                        ? "bg-card text-foreground shadow-sm font-semibold"
                        : "text-muted-foreground hover:text-foreground"
                      }`}
                  >
                    <BookmarkCheck className="w-3.5 h-3.5 text-primary" />
                    Saved ({savedResourcesData?.resources?.length || 0})
                  </button>
                </div>

                <span className="flex sm:flex text-xs font-medium text-muted-foreground items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                  {viewMode === "saved" ? "Saved Library" : "Learning Feed"}
                </span>
              </div>

              {/* Filters */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 touch-pan-x no-scrollbar">
                {FILTERS.map((f) => {
                  const count = filterCounts[f.key] ?? 0;
                  const isActive = activeFilter === f.key;
                  const isEmpty = count === 0 && f.key !== "all" && rawResources.length > 0 && !searchMutation.isPending;
                  return (
                    <button
                      key={f.key}
                      onClick={() => setActiveFilter(f.key)}
                      aria-pressed={isActive}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] sm:min-h-[44px] rounded-lg text-xs font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${isActive
                          ? "bg-primary/10 text-primary border border-primary/20 font-semibold"
                          : isEmpty
                            ? "text-muted-foreground/60 hover:bg-muted/50"
                            : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                        }`}
                    >
                      {f.label}
                      {rawResources.length > 0 && !searchMutation.isPending && (
                        <span
                          className={`min-w-[1.25rem] rounded-md px-1 text-center text-[10px] font-semibold tabular-nums ${isActive ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"}`}
                        >
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {viewMode === "results" && shownTopic && !searchMutation.isPending && (
              <div className="mt-5 mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <h2 className="font-poppins text-base sm:text-lg font-semibold text-foreground break-words">
                    Results for “{shownTopic}”
                  </h2>
                  {rawResources.length > 0 && (
                    <span className="text-[11px] text-muted-foreground">
                      {rawResources.length} {rawResources.length === 1 ? "resource" : "resources"}, ranked by popularity
                    </span>
                  )}
                  {shownHistoryEntry && (
                    <span className="text-[11px] text-muted-foreground">from {formatDate(shownHistoryEntry.createdAt)}</span>
                  )}
                </div>
                {highlightedHistoryId && rawResources.length > 0 && (
                  <button
                    type="button"
                    disabled={emailResourcesMutation.isPending}
                    onClick={() => emailResourcesMutation.mutate({ kind: "search", searchId: highlightedHistoryId })}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                  >
                    {emailResourcesMutation.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Mail className="h-3.5 w-3.5 text-primary" />
                    )}
                    Email results
                  </button>
                )}
              </div>
            )}

            {viewMode === "saved" && rawResources.length > 0 && (
              <div className="mt-5 mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <h2 className="font-poppins text-base sm:text-lg font-semibold text-foreground">
                    Your Saved Library
                  </h2>
                  <span className="text-[11px] text-muted-foreground">
                    {rawResources.length} {rawResources.length === 1 ? "resource" : "resources"}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={emailResourcesMutation.isPending}
                  onClick={() => emailResourcesMutation.mutate({ kind: "saved" })}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                >
                  {emailResourcesMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Mail className="h-3.5 w-3.5 text-primary" />
                  )}
                  Email saved list
                </button>
              </div>
            )}

            {/* Loading / Grid / Empty State */}
            {searchMutation.isPending ? (
              <SearchInProgress topic={searchMutation.variables ?? ""} />
            ) : filteredResources.length > 0 ? (
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeFilter + viewMode + (activeFeedId ?? "new")}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6"
                >
                  {filteredResources.map((resource, i) => (
                    <motion.div
                      key={resource.id || i}
                      custom={i}
                      variants={cardVariants}
                      initial="hidden"
                      animate="visible"
                      exit="exit"
                    >
                      <ResourceCard
                        {...resource}
                        views={resource.popularity ?? undefined}
                        index={i}
                        isSaved={savedMap.has(resource.url)}
                        savedId={savedMap.get(resource.url)}
                        onToggleSave={(data) => toggleSaveMutation.mutate(data)}
                        onOpen={handleResourceOpened}
                      />
                    </motion.div>
                  ))}
                </motion.div>
              </AnimatePresence>
            ) : (
              <div className="p-12 text-center border border-dashed border-border rounded-2xl bg-card">
                <p className="text-sm font-medium text-muted-foreground">
                  {viewMode === "saved"
                    ? (savedResourcesData?.resources?.length || 0) === 0
                      ? "Nothing saved yet — click the bookmark icon on any resource to save it here."
                      : `No ${activeFilter} saved resources found.`
                    : activeFilter === "all"
                      ? isNewLearner
                        ? "Welcome! Type anything you want to learn above, or start with one of these:"
                        : "Enter a topic above to generate a curated learning feed."
                      : `No ${activeFilter} resources found.`}
                </p>
                {viewMode === "results" && activeFilter === "all" && isNewLearner && (
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    {STARTER_TOPICS.map((topic) => (
                      <button
                        key={topic}
                        onClick={() => handleSearch(topic)}
                        disabled={searchMutation.isPending}
                        className="rounded-full border border-border bg-background px-3.5 py-2 text-xs font-medium text-foreground hover:border-primary/50 hover:bg-accent disabled:opacity-50"
                      >
                        {topic}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {viewMode === "results" && (
              <RecommendationsPanel
                onSearchTopic={handleRecommendedTopic}
                isSearching={searchMutation.isPending}
                savedMap={savedMap}
                onToggleSave={(data) => toggleSaveMutation.mutate(data)}
                onOpenResource={handleResourceOpened}
              />
            )}
          </motion.div>
        </div>

        {/* Right Sidebar Column */}
        <div className="p-6 sm:p-8 flex flex-col gap-6 bg-muted/20">
          {/* New Search Button */}
          <motion.div custom={0} variants={sidebarItemVariants} initial="hidden" animate="visible">
            <Button
              onClick={handleCreateNewEntry}
              className="w-full h-11 bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl font-medium text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm transition-all"
            >
              <Plus className="w-4 h-4" />
              New Search
            </Button>
          </motion.div>

          {/* Search History */}
          <motion.div custom={1} variants={sidebarItemVariants} initial="hidden" animate="visible">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2 font-poppins">
              <Clock className="w-3.5 h-3.5 text-primary" /> Search History
            </h3>

            <div className="flex flex-col gap-2">
              {isLoadingHistory ? (
                <p className="text-xs text-muted-foreground">Loading history...</p>
              ) : history.length > 0 ? (
                history.map((query, i) => (
                  <motion.div
                    key={query.id}
                    initial={{ opacity: 0, x: 12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.05 + i * 0.03 }}
                    role="button"
                    tabIndex={0}
                    aria-label={`Show results for ${query.query}`}
                    aria-pressed={viewMode === "results" && highlightedHistoryId === query.id}
                    onClick={() => selectHistoryEntry(query.id)}
                    onKeyDown={(e) => historyEntryKeyDown(e, query.id)}
                    className={`p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xl border transition-all cursor-pointer flex justify-between items-start group ${viewMode === "results" && highlightedHistoryId === query.id
                        ? "bg-card border-primary shadow-sm"
                        : "bg-card/60 border-border hover:border-primary/50 hover:bg-card"
                      }`}
                  >
                    <div className="flex-1 min-w-0 pr-2">
                      <p className="text-xs font-medium text-foreground truncate">
                        {query.query}
                      </p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {formatDate(query.createdAt)} · {query.resources?.length || 0} {(query.resources?.length || 0) === 1 ? "item" : "items"}
                      </p>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        requestDeleteHistory(query);
                      }}
                      title="Delete search entry"
                      aria-label={`Delete search "${query.query}"`}
                      className="text-muted-foreground hover:text-destructive transition-colors min-w-[44px] min-h-[44px] p-2 flex items-center justify-center rounded-xl hover:bg-destructive/10 shrink-0 -mr-1"
                    >
                      <Trash2 className="w-4 h-4 text-destructive/70 group-hover:text-destructive" />
                    </button>
                  </motion.div>
                ))
              ) : (
                <p className="text-xs text-muted-foreground">No recent search history</p>
              )}
            </div>
          </motion.div>

          {/* User Analytics Summary */}
          <motion.div custom={2} variants={sidebarItemVariants} initial="hidden" animate="visible">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2 font-poppins">
              <Sparkles className="w-3.5 h-3.5 text-primary" /> Your Activity Analytics
            </h3>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-card border border-border p-2.5 rounded-xl">
                <span className="text-lg font-bold text-foreground block font-poppins">
                  {analyticsData?.analytics?.totalSearches || 0}
                </span>
                <span className="text-[10px] text-muted-foreground font-medium">Searches</span>
              </div>
              <div className="bg-card border border-border p-2.5 rounded-xl">
                <span className="text-lg font-bold text-foreground block font-poppins">
                  {analyticsData?.analytics?.totalResourcesSaved || 0}
                </span>
                <span className="text-[10px] text-muted-foreground font-medium">Saved</span>
              </div>
              <div className="bg-card border border-border p-2.5 rounded-xl">
                <span className="text-lg font-bold text-foreground block font-poppins">
                  {analyticsData?.analytics?.totalResourcesViewed || 0}
                </span>
                <span className="text-[10px] text-muted-foreground font-medium">Viewed</span>
              </div>
            </div>
          </motion.div>

          {/* Format Preferences Selector */}
          <motion.div custom={3} variants={sidebarItemVariants} initial="hidden" animate="visible">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-2 font-poppins">
              <Sparkles className="w-3.5 h-3.5 text-primary" /> Format Preferences
            </h3>
            <p className="text-[11px] text-muted-foreground mb-3">
              Weight resource types during AI curation:
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                { id: "video", label: "Videos" },
                { id: "podcast", label: "Podcasts" },
                { id: "documentation", label: "Docs" },
                { id: "course", label: "Courses" },
              ].map((fmt) => {
                const currentPrefs = preferencesData?.preferences?.preferredSources || ["video", "podcast", "documentation", "course"];
                const isSelected = currentPrefs.includes(fmt.id);

                const toggleFormat = () => {
                  let updated = isSelected
                    ? currentPrefs.filter((p) => p !== fmt.id)
                    : [...currentPrefs, fmt.id];
                  if (updated.length === 0) updated = ["video", "podcast", "documentation", "course"];
                  updatePreferencesMutation.mutate(updated);
                };

                return (
                  <button
                    key={fmt.id}
                    onClick={toggleFormat}
                    className={`px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-medium transition-all ${isSelected
                        ? "bg-primary text-primary-foreground shadow-sm font-semibold"
                        : "bg-card border border-border text-muted-foreground hover:text-foreground"
                      }`}
                  >
                    {fmt.label}
                  </button>
                );
              })}
            </div>
          </motion.div>
        </div>
      </div>

      <SiteFooter width="max-w-7xl" />

      {/* Mobile Slide-Over Drawer for History & Stats (< lg screens) */}
      <AnimatePresence>
        {isMobileSidebarOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMobileSidebarOpen(false)}
              className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 lg:hidden"
            />
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 220 }}
              className="fixed inset-y-0 right-0 w-full max-w-xs sm:max-w-sm bg-card border-l border-border p-5 sm:p-6 shadow-2xl z-50 overflow-y-auto lg:hidden flex flex-col gap-6"
            >
              <div className="flex items-center justify-between pb-3 border-b border-border">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-primary" />
                  <h2 className="text-sm font-bold font-poppins">History & Activity</h2>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setIsMobileSidebarOpen(false)}
                  className="rounded-xl h-9 w-9"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>

              {/* New Search Button */}
              <div>
                <Button
                  onClick={() => {
                    handleCreateNewEntry();
                    setIsMobileSidebarOpen(false);
                  }}
                  className="w-full h-11 bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl font-medium text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm transition-all"
                >
                  <Plus className="w-4 h-4" />
                  New Search
                </Button>
              </div>

              {/* Search History */}
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2 font-poppins">
                  <Clock className="w-3.5 h-3.5 text-primary" /> Search History
                </h3>

                <div className="flex flex-col gap-2">
                  {isLoadingHistory ? (
                    <p className="text-xs text-muted-foreground">Loading history...</p>
                  ) : history.length > 0 ? (
                    history.map((query, i) => (
                      <div
                        key={query.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`Show results for ${query.query}`}
                        aria-pressed={viewMode === "results" && highlightedHistoryId === query.id}
                        onClick={() => {
                          selectHistoryEntry(query.id);
                          setIsMobileSidebarOpen(false);
                        }}
                        onKeyDown={(e) => historyEntryKeyDown(e, query.id, () => setIsMobileSidebarOpen(false))}
                        className={`p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xl border transition-all cursor-pointer flex justify-between items-start ${viewMode === "results" && highlightedHistoryId === query.id
                            ? "bg-card border-primary shadow-sm"
                            : "bg-card/60 border-border hover:border-primary/50 hover:bg-card"
                          }`}
                      >
                        <div className="flex-1 min-w-0 pr-2">
                          <p className="text-xs font-medium text-foreground truncate">
                            {query.query}
                          </p>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            {formatDate(query.createdAt)} · {query.resources?.length || 0} {(query.resources?.length || 0) === 1 ? "item" : "items"}
                          </p>
                        </div>

                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            requestDeleteHistory(query);
                          }}
                          title="Delete search entry"
                          aria-label={`Delete search "${query.query}"`}
                          className="text-muted-foreground hover:text-destructive transition-colors min-w-[44px] min-h-[44px] p-2 flex items-center justify-center rounded-xl hover:bg-destructive/10 shrink-0 -mr-1"
                        >
                          <Trash2 className="w-4 h-4 text-destructive/70" />
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-muted-foreground">No recent search history</p>
                  )}
                </div>
              </div>

              {/* User Analytics Summary */}
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2 font-poppins">
                  <Sparkles className="w-3.5 h-3.5 text-primary" /> Activity Analytics
                </h3>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="bg-card border border-border p-2.5 rounded-xl">
                    <span className="text-base font-bold text-foreground block font-poppins">
                      {analyticsData?.analytics?.totalSearches || 0}
                    </span>
                    <span className="text-[10px] text-muted-foreground font-medium">Searches</span>
                  </div>
                  <div className="bg-card border border-border p-2.5 rounded-xl">
                    <span className="text-base font-bold text-foreground block font-poppins">
                      {analyticsData?.analytics?.totalResourcesSaved || 0}
                    </span>
                    <span className="text-[10px] text-muted-foreground font-medium">Saved</span>
                  </div>
                  <div className="bg-card border border-border p-2.5 rounded-xl">
                    <span className="text-base font-bold text-foreground block font-poppins">
                      {analyticsData?.analytics?.totalResourcesViewed || 0}
                    </span>
                    <span className="text-[10px] text-muted-foreground font-medium">Viewed</span>
                  </div>
                </div>
              </div>

              {/* Format Preferences */}
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-2 font-poppins">
                  <Sparkles className="w-3.5 h-3.5 text-primary" /> Format Preferences
                </h3>
                <div className="flex flex-wrap gap-2 pt-1">
                  {[
                    { id: "video", label: "Videos" },
                    { id: "podcast", label: "Podcasts" },
                    { id: "documentation", label: "Docs" },
                    { id: "course", label: "Courses" },
                  ].map((fmt) => {
                    const currentPrefs = preferencesData?.preferences?.preferredSources || ["video", "podcast", "documentation", "course"];
                    const isSelected = currentPrefs.includes(fmt.id);

                    const toggleFormat = () => {
                      let updated = isSelected
                        ? currentPrefs.filter((p) => p !== fmt.id)
                        : [...currentPrefs, fmt.id];
                      if (updated.length === 0) updated = ["video", "podcast", "documentation", "course"];
                      updatePreferencesMutation.mutate(updated);
                    };

                    return (
                      <button
                        key={fmt.id}
                        onClick={toggleFormat}
                        className={`px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-medium transition-all ${isSelected
                            ? "bg-primary text-primary-foreground shadow-sm font-semibold"
                            : "bg-card border border-border text-muted-foreground hover:text-foreground"
                          }`}
                      >
                        {fmt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
