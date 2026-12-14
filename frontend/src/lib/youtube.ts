export type YouTubeTarget = { kind: "video"; id: string } | { kind: "playlist"; id: string };

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const PLAYLIST_ID = /^[A-Za-z0-9_-]{10,64}$/;
const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"]);

/** The video or playlist a YouTube link points to, or null for anything else. */
export const parseYouTube = (raw: string): YouTubeTarget | null => {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (host === "youtu.be") {
    const id = url.pathname.slice(1).split("/")[0];
    return VIDEO_ID.test(id) ? { kind: "video", id } : null;
  }
  if (!YOUTUBE_HOSTS.has(host)) return null;

  const v = url.searchParams.get("v");
  if (url.pathname === "/watch" && v && VIDEO_ID.test(v)) return { kind: "video", id: v };
  const list = url.searchParams.get("list");
  if (url.pathname === "/playlist" && list && PLAYLIST_ID.test(list)) return { kind: "playlist", id: list };
  const match = url.pathname.match(/^\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{11})/);
  return match ? { kind: "video", id: match[1] } : null;
};

/** Privacy-enhanced player URL; it only loads when the visitor presses play. */
export const youTubeEmbedUrl = (target: YouTubeTarget): string =>
  target.kind === "video"
    ? `https://www.youtube-nocookie.com/embed/${target.id}?autoplay=1&rel=0`
    : `https://www.youtube-nocookie.com/embed/videoseries?list=${target.id}&autoplay=1&rel=0`;

/** A thumbnail for a video even when none was stored (saved items, older searches). */
export const youTubeThumbnail = (target: YouTubeTarget, stored?: string | null): string | null =>
  stored && stored.startsWith("https://") ? stored : target.kind === "video" ? `https://i.ytimg.com/vi/${target.id}/hqdefault.jpg` : null;
