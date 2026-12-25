import { useMemo, useState } from "react";
import { ArrowRight, Sparkles, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ResourceCard } from "@/components/ResourceCard";
import { SiteFooter } from "@/components/SiteFooter";
import { SEOHead } from "@/components/seo/SEOHead";
import { useAuth } from "@/components/auth/AuthContext";
import { navigateTo } from "@/lib/navigation";
import { JsonLd } from "@/components/seo/JsonLd";
import { buildBreadcrumbSchema, buildFAQSchema, buildItemListSchema, SITE_URL } from "@/components/seo/schemaHelpers";
import { SAMPLE_SEARCHES, samplePath, type SampleResource, type SampleSearch as SampleSearchData } from "@/data/sampleSearch";
import NotFound from "./NotFound";

const TYPE_WORD: Record<SampleResource["type"], string> = {
  video: "video",
  podcast: "podcast episode",
  documentation: "guide",
  course: "course",
};

/** A one-paragraph answer built from the real results: the top pick of each format. */
const quickAnswer = (search: SampleSearchData): string => {
  const picks = (["video", "documentation", "course", "podcast"] as const)
    .map((type) => search.resources.find((r) => r.type === type))
    .filter((r): r is SampleResource => Boolean(r))
    .map((r) => `the ${TYPE_WORD[r.type]} “${r.title}”${r.author ? ` by ${r.author}` : ""}${r.popularity && (r.type === "video" || r.type === "course") ? ` (${r.popularity})` : ""}`);
  const list = picks.length > 1 ? `${picks.slice(0, -1).join(", ")} and ${picks.at(-1)}` : picks[0];
  return `Good free places to start learning ${search.topic} are ${list}. These are the top picks of each format from a real LearnOpto search, and every link was checked when the search ran.`;
};

const FILTERS = [
  { key: "all", label: "All" },
  { key: "video", label: "Video" },
  { key: "podcast", label: "Audio" },
  { key: "documentation", label: "Docs" },
  { key: "course", label: "Course" },
] as const;

type FilterKey = (typeof FILTERS)[number]["key"];

/** A real search, saved, so visitors can see what LearnOpto returns without signing in. */
export default function SampleSearch({ slug }: { slug?: string }) {
  const search = slug ? SAMPLE_SEARCHES.find((s) => s.slug === slug && s !== SAMPLE_SEARCHES[0]) : SAMPLE_SEARCHES[0];
  if (!search) return <NotFound />;
  return <SampleSearchPage key={search.slug} search={search} />;
}

function SampleSearchPage({ search }: { search: SampleSearchData }) {
  const { isAuthenticated } = useAuth();
  const startPath = isAuthenticated ? "/dashboard" : "/login";
  const [filter, setFilter] = useState<FilterKey>("all");
  const { topic, searchedOn, resources } = search;
  const path = samplePath(search);
  const answer = quickAnswer(search);
  const others = SAMPLE_SEARCHES.filter((s) => s !== search);
  const question = `What are the best free resources to learn ${topic}?`;

  const counts = useMemo(() => {
    const byType: Record<string, number> = { all: resources.length };
    for (const r of resources) byType[r.type] = (byType[r.type] ?? 0) + 1;
    return byType;
  }, [resources]);
  const shown = filter === "all" ? resources : resources.filter((r) => r.type === filter);

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground font-inter">
      <SEOHead
        title={`Best free ways to learn ${topic} — LearnOpto`}
        description={`${resources.length} free ${topic} resources from a real LearnOpto search: YouTube tutorials, docs, podcasts and courses, every link checked. No account needed.`}
        canonicalUrl={`${SITE_URL}${path}`}
      />
      <JsonLd
        data={[
          buildItemListSchema(`Free resources to learn ${topic}`, resources.map((r) => ({ name: r.title, url: r.url }))),
          buildFAQSchema([{ question, answer }]),
          buildBreadcrumbSchema([
            { name: "Home", url: "/" },
            { name: "Sample searches", url: "/sample" },
            ...(path === "/sample" ? [] : [{ name: topic, url: path }]),
          ]),
        ]}
      />

      <header className="sticky top-0 z-40 w-full border-b border-border/40 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <a href="/" aria-label="LearnOpto home" className="flex items-center gap-2 transition-opacity hover:opacity-80">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary">
              <Sparkles className="h-4 w-4 text-primary-foreground" />
            </div>
            <span className="font-poppins text-lg font-semibold tracking-tight">LearnOpto</span>
          </a>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Button
              onClick={() => navigateTo(startPath)}
              size="sm"
              className="h-9 rounded-xl px-4 text-xs font-semibold sm:text-sm"
            >
              Start Learning
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-5 sm:px-6 sm:pt-12">
        <div className="max-w-3xl space-y-2.5 sm:space-y-4">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">Sample search</p>
          <h1 className="font-poppins text-2xl font-extrabold tracking-tight sm:text-5xl">
            Results for “{topic}”
          </h1>
          <p className="text-sm leading-snug sm:leading-relaxed text-muted-foreground sm:text-base">
            Real LearnOpto search ({searchedOn}): {resources.length} free resources ranked by popularity. Play videos inline or open any link.
          </p>
          <p className="flex items-start gap-2 text-xs sm:text-sm text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
            Every link was checked when the search ran. Dead or off-topic pages were dropped.
          </p>
        </div>

        <div className="mt-4 sm:mt-8 flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1 no-scrollbar" role="group" aria-label="Filter by format">
          {FILTERS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              aria-pressed={filter === key}
              className={`inline-flex min-h-[38px] sm:min-h-[40px] shrink-0 items-center gap-1.5 sm:gap-2 rounded-xl border px-3 sm:px-4 text-xs sm:text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                filter === key
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {label}
              <span className="rounded-md bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{counts[key] ?? 0}</span>
            </button>
          ))}
        </div>

        <div className="mt-4 sm:mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((r, i) => (
            <ResourceCard
              key={r.url}
              index={i}
              title={r.title}
              description={r.description}
              url={r.url}
              type={r.type}
              author={r.author}
              views={r.popularity ?? undefined}
              thumbnail={r.thumbnail}
              trackOpens={false}
              onToggleSave={() => navigateTo(startPath)}
            />
          ))}
        </div>

        <section aria-labelledby="quick-answer" className="mt-12 max-w-3xl rounded-2xl border border-border/80 bg-card p-5 sm:p-6">
          <h2 id="quick-answer" className="font-poppins text-base font-semibold">{question}</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">{answer}</p>
        </section>

        <nav aria-label="More sample searches" className="mt-10">
          <h2 className="font-poppins text-xl font-bold tracking-tight">More sample searches</h2>
          <ul className="mt-4 flex flex-wrap gap-3">
            {others.map((s) => (
              <li key={s.slug}>
                <a
                  href={samplePath(s)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-medium transition-colors hover:border-primary/50 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {s.topic}
                  <span className="text-xs text-muted-foreground">{s.resources.length} resources</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <section className="mt-10 rounded-3xl border border-border/80 bg-card p-8 text-center sm:p-12">
          <h2 className="font-poppins text-2xl font-bold tracking-tight sm:text-3xl">Search your own topic</h2>
          <p className="mx-auto mt-3 max-w-md text-sm text-muted-foreground sm:text-base">
            Sign in with Google or GitHub to search anything, save resources to your library and get “learn next” suggestions.
          </p>
          <Button onClick={() => navigateTo(startPath)} size="lg" className="mt-6 h-12 gap-2 rounded-xl px-8 text-base font-semibold">
            Start Learning
            <ArrowRight className="h-4 w-4" />
          </Button>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
