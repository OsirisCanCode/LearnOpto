import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Compass, Flame, Loader2, RefreshCw, Sparkles, TrendingUp } from "lucide-react";
import { ResourceCard, ResourceCardProps } from "@/components/ResourceCard";
import { API_BASE_URL } from "@/lib/api";

interface Interest {
  topic: string;
  label: string;
  score: number;
  searches: number;
}

interface SuggestedTopic {
  topic: string;
  reason: string;
  basedOn: string | null;
}

interface RecommendedResource {
  id: string;
  title: string;
  description: string | null;
  url: string;
  type: string;
  source: string;
  matchedTopic: string;
  popularity: number;
}

export interface RecommendationsResponse {
  interests: Interest[];
  suggestedTopics: SuggestedTopic[];
  resources: RecommendedResource[];
  trending: { topic: string; searches: number }[];
  source: "ai" | "fallback" | "cache" | "none";
  generatedAt: string;
}

export const recommendationsQueryKey = ["recommendations"] as const;

const fetchRecommendations = async (refresh = false): Promise<RecommendationsResponse> => {
  const res = await fetch(`${API_BASE_URL}/api/recommendations${refresh ? "?refresh=1" : ""}`, {
    credentials: "include",
  });
  if (!res.ok) throw new Error("Failed to load recommendations");
  return res.json();
};

interface RecommendationsPanelProps {
  onSearchTopic: (topic: string) => void;
  isSearching: boolean;
  savedMap: Map<string, string>;
  onToggleSave: NonNullable<ResourceCardProps["onToggleSave"]>;
  onOpenResource?: () => void;
}

const TopicChip = ({
  label,
  hint,
  onClick,
  disabled,
}: {
  label: string;
  hint?: string;
  onClick: () => void;
  disabled: boolean;
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    title={hint}
    className="group text-left px-3.5 py-2.5 min-h-[44px] rounded-xl border border-border bg-card hover:border-primary/40 hover:bg-primary/5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
  >
    <span className="block text-sm font-medium text-foreground group-hover:text-primary">{label}</span>
    {hint && <span className="block text-xs text-muted-foreground mt-0.5 line-clamp-2">{hint}</span>}
  </button>
);

export const RecommendationsPanel = ({ onSearchTopic, isSearching, savedMap, onToggleSave, onOpenResource }: RecommendationsPanelProps) => {
  const queryClient = useQueryClient();
  const { data, isLoading, isFetching } = useQuery({
    queryKey: recommendationsQueryKey,
    queryFn: () => fetchRecommendations(),
    staleTime: 5 * 60 * 1000,
  });

  const refresh = async () => {
    const fresh = await fetchRecommendations(true).catch(() => null);
    if (fresh) queryClient.setQueryData(recommendationsQueryKey, fresh);
  };

  if (isLoading) {
    return (
      <section aria-label="Recommended for you" className="mt-10 p-6 border border-dashed border-border rounded-2xl bg-card text-center">
        <Loader2 className="w-5 h-5 text-primary animate-spin mx-auto mb-2" />
        <p className="text-xs text-muted-foreground">Personalising recommendations…</p>
      </section>
    );
  }

  // A failed refresh keeps the last suggestions on screen; hide only when there's nothing to show.
  if (!data) return null;

  const hasPersonal = data.interests.length > 0;
  const hasAnything = hasPersonal || data.trending.length > 0;
  if (!hasAnything) return null;

  return (
    <section aria-labelledby="recommendations-heading" className="mt-10 space-y-6">
      <div className="flex items-start justify-between gap-4 pb-3 border-b border-border">
        <div>
          <h2 id="recommendations-heading" className="text-lg font-semibold font-poppins flex items-center gap-2">
            <Compass className="w-5 h-5 text-primary" /> Recommended for you
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            {hasPersonal
              ? `Based on your searches: ${data.interests.slice(0, 3).map((i) => i.label).join(", ")}`
              : "Search a topic to get personalised picks. Here's what other learners are exploring."}
          </p>
        </div>
        {hasPersonal && (
          <button
            type="button"
            onClick={refresh}
            disabled={isFetching}
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 disabled:opacity-50"
            aria-label="Refresh recommendations"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`} /> Refresh
          </button>
        )}
      </div>

      {data.suggestedTopics.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-3 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-primary" /> Learn next
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {data.suggestedTopics.map((suggestion) => (
              <TopicChip
                key={suggestion.topic}
                label={suggestion.topic}
                hint={suggestion.reason || (suggestion.basedOn ? `Because you searched ${suggestion.basedOn}` : undefined)}
                onClick={() => onSearchTopic(suggestion.topic)}
                disabled={isSearching}
              />
            ))}
          </div>
        </div>
      )}

      {data.resources.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-3 flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-primary" /> Popular with learners like you
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6">
            {data.resources.map((resource, i) => (
              <ResourceCard
                key={resource.url}
                id={resource.id}
                title={resource.title}
                description={resource.description || `Related to ${resource.matchedTopic}`}
                url={resource.url}
                type={resource.type}
                source={resource.source}
                index={i}
                isSaved={savedMap.has(resource.url)}
                savedId={savedMap.get(resource.url)}
                onToggleSave={onToggleSave}
                onOpen={onOpenResource}
              />
            ))}
          </div>
        </div>
      )}

      {data.trending.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-3 flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-primary" /> Trending on LearnOpto
          </h3>
          <div className="flex flex-wrap gap-2">
            {data.trending.map((item) => (
              <button
                key={item.topic}
                type="button"
                onClick={() => onSearchTopic(item.topic)}
                disabled={isSearching}
                className="px-3 py-2 min-h-[40px] rounded-full text-xs font-medium border border-border bg-card hover:border-primary/40 hover:text-primary transition-colors disabled:opacity-50"
              >
                {item.topic}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
