import { useState } from "react";
import { ExternalLink, TrendingUp, Bookmark, BookmarkCheck, Play, ListVideo } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { API_BASE_URL } from "@/lib/api";
import { parseYouTube, youTubeEmbedUrl, youTubeThumbnail } from "@/lib/youtube";

export interface ResourceCardProps {
  id?: string;
  title: string;
  description: string;
  url: string;
  type: "youtube" | "podcast" | "documentation" | "course" | "video" | "article" | "audio" | "docs" | string;
  source?: string;
  index: number;
  views?: string;
  /** Channel or author, when known (YouTube results carry the real channel name). */
  author?: string | null;
  thumbnail?: string | null;
  isSaved?: boolean;
  savedId?: string;
  onToggleSave?: (data: {
    title: string;
    description: string;
    url: string;
    source: string;
    type: string;
    isSaved?: boolean;
    savedId?: string;
  }) => void;
  onOpen?: () => void;
  /** Count opens in the signed-in learner's stats. Off on public pages, where there is no learner. */
  trackOpens?: boolean;
}

const typeColors: Record<string, string> = {
  youtube: "bg-red-500/10 text-red-600 dark:text-red-400",
  video: "bg-red-500/10 text-red-600 dark:text-red-400",
  podcast: "bg-purple-500/10 text-purple-600 dark:text-purple-400",
  audio: "bg-purple-500/10 text-purple-600 dark:text-purple-400",
  documentation: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
  docs: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
  article: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  course: "bg-green-500/10 text-green-600 dark:text-green-400",
};

const typeLabels: Record<string, string> = {
  youtube: "YouTube",
  video: "Video",
  podcast: "Podcast",
  audio: "Audio",
  documentation: "Documentation",
  docs: "Docs",
  article: "Article",
  course: "Course",
};

/** Counts the resource as opened, for the learner's stats. Never blocks or shows an error. */
const recordOpen = (url: string) => {
  fetch(`${API_BASE_URL}/api/resources/interaction`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ url }),
  }).catch(() => undefined);
};

export const ResourceCard = ({
  title,
  description,
  url,
  type,
  source,
  views,
  author,
  thumbnail,
  isSaved = false,
  savedId,
  onToggleSave,
  onOpen,
  trackOpens = true,
}: ResourceCardProps) => {
  const youtube = parseYouTube(url);
  const preview = youtube ? youTubeThumbnail(youtube, thumbnail) : null;
  const [playing, setPlaying] = useState(false);
  const [previewBroken, setPreviewBroken] = useState(false);

  const handleOpenLink = (e: React.MouseEvent) => {
    if (!url || url === "#") {
      e.preventDefault();
      return;
    }
    // The link itself opens the page (keeps middle-click, copy link, screen-reader semantics).
    if (trackOpens) recordOpen(url);
    onOpen?.();
  };

  const play = () => {
    setPlaying(true);
    if (trackOpens) recordOpen(url);
    onOpen?.();
  };

  const showMedia = youtube && (playing || (preview && !previewBroken) || youtube.kind === "playlist");

  return (
    <Card className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border/80 bg-card shadow-sm transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-md">
      {youtube && showMedia && (
        <div className="relative aspect-video w-full overflow-hidden border-b border-border/60 bg-muted">
          {playing ? (
            <iframe
              src={youTubeEmbedUrl(youtube)}
              title={title}
              className="absolute inset-0 h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          ) : (
            <button
              type="button"
              onClick={play}
              aria-label={`Play “${title}” here`}
              className="group/play absolute inset-0 flex h-full w-full items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
            >
              {preview && !previewBroken ? (
                <img
                  src={preview}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setPreviewBroken(true)}
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 ease-out group-hover/play:scale-[1.03]"
                />
              ) : (
                <ListVideo className="h-10 w-10 text-muted-foreground" aria-hidden />
              )}
              <span className="absolute inset-0 bg-gradient-to-t from-black/45 via-black/0 to-black/0" aria-hidden />
              <span className="relative flex items-center gap-2 rounded-full bg-black/70 px-4 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur-sm transition-colors duration-150 group-hover/play:bg-primary">
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden />
                {youtube.kind === "playlist" ? "Play playlist here" : "Play here"}
              </span>
            </button>
          )}
        </div>
      )}

      <CardHeader className="space-y-3 p-5 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Badge
              className={`${typeColors[type] || "bg-primary/10 text-primary"} rounded-lg border border-primary/20 px-2.5 py-0.5 font-inter text-[11px] font-semibold`}
            >
              {typeLabels[type] || type}
            </Badge>
            {views && (
              <Badge
                variant="secondary"
                className="gap-1 rounded-lg px-2.5 py-0.5 font-inter text-[11px] font-medium"
                title="Popularity, as estimated by the AI when it picked this resource"
              >
                <TrendingUp className="h-3 w-3" aria-hidden="true" />
                {views}
              </Badge>
            )}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSave?.({ title, description, url, source: source || type, type, isSaved, savedId });
            }}
            aria-pressed={isSaved}
            aria-label={isSaved ? `Remove “${title}” from saved` : `Save “${title}”`}
            title={isSaved ? "Remove from saved" : "Save to your library"}
            className="-mr-1 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl p-2 text-muted-foreground transition-[color,background-color,transform] duration-150 hover:bg-accent hover:text-primary active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {isSaved ? <BookmarkCheck className="h-5 w-5 fill-primary/20 text-primary" /> : <Bookmark className="h-5 w-5" />}
          </button>
        </div>

        <h3 className="min-w-0 font-poppins text-base font-bold leading-snug tracking-tight sm:text-lg">
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleOpenLink}
            className="line-clamp-2 break-words rounded-sm transition-colors duration-150 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {title}
          </a>
        </h3>
        {author && <p className="-mt-1.5 truncate text-xs font-medium text-muted-foreground">{author}</p>}

        <CardDescription className="mt-1.5 line-clamp-3 min-w-0 break-words font-inter text-xs leading-relaxed sm:text-sm">
          {description}
        </CardDescription>
      </CardHeader>
      <CardContent className="mt-auto p-5 pt-0">
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={handleOpenLink}
          aria-label={`Open “${title}” in a new tab`}
          className="group/link inline-flex min-h-[44px] min-w-0 items-center gap-2 break-words py-1 font-inter text-xs font-semibold text-primary hover:text-primary/80 sm:text-sm"
        >
          <span className="line-clamp-1">{youtube ? "Open on YouTube" : "Visit Resource"}</span>
          <ExternalLink className="h-3.5 w-3.5 flex-shrink-0 transition-transform duration-150 group-hover/link:translate-x-0.5" />
        </a>
      </CardContent>
    </Card>
  );
};
