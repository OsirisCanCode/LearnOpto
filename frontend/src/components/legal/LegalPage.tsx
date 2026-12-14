import { ReactNode, useEffect, useState } from "react";
import { ArrowLeft, ChevronDown, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SiteFooter } from "@/components/SiteFooter";
import { SEOHead } from "@/components/seo/SEOHead";
import { navigateBack, scrollToHash } from "@/lib/navigation";
import { SITE } from "@/lib/site";

export type LegalSection = { id: string; title: string; body: ReactNode };

type LegalPageProps = {
  title: string;
  seoTitle: string;
  description: string;
  path: string;
  /** "The short version": a few plain sentences read before the full text. */
  summary: ReactNode[];
  sections: LegalSection[];
};

/** Highlights the section the reader is in, for the contents list. */
const useActiveSection = (ids: string[]) => {
  const [active, setActive] = useState(ids[0]);
  useEffect(() => {
    const elements = ids.map((id) => document.getElementById(id)).filter((el): el is HTMLElement => !!el);
    const visible = new Map<string, boolean>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) visible.set(entry.target.id, entry.isIntersecting);
        const first = ids.find((id) => visible.get(id));
        if (first) setActive(first);
      },
      // A section counts as "current" while its top part sits in the upper third of the screen.
      { rootMargin: "-15% 0px -65% 0px" }
    );
    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [ids]);
  return active;
};

const Contents = ({ sections, active, onPick }: { sections: LegalSection[]; active?: string; onPick?: () => void }) => (
  <ol className="space-y-0.5 text-[13px]">
    {sections.map((section) => {
      const isActive = section.id === active;
      return (
        <li key={section.id}>
          <a
            href={`#${section.id}`}
            onClick={onPick}
            aria-current={isActive ? "location" : undefined}
            className={`block rounded-lg px-3 py-1.5 leading-snug transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              isActive ? "bg-primary/10 font-semibold text-primary" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            }`}
          >
            {section.title}
          </a>
        </li>
      );
    })}
  </ol>
);

/** Reading layout shared by the Privacy Policy, Terms and Cookie Policy. */
export const LegalPage = ({ title, seoTitle, description, path, summary, sections }: LegalPageProps) => {
  const [ids] = useState(() => sections.map((s) => s.id));
  const active = useActiveSection(ids);
  const [contentsOpen, setContentsOpen] = useState(false);

  // Arriving at /privacy#cookies: go to that section once it has rendered.
  useEffect(() => {
    if (window.location.hash) scrollToHash(window.location.hash);
  }, []);

  return (
    <div className="relative flex min-h-screen flex-col bg-background text-foreground">
      <SEOHead title={seoTitle} description={description} canonicalUrl={`${SITE.url}${path}`} />

      <header className="sticky top-0 z-40 flex w-full items-center justify-between border-b border-border/40 bg-background/90 px-6 py-4 backdrop-blur-md">
        <a href="/" aria-label="LearnOpto home" className="flex items-center gap-2 transition-opacity hover:opacity-80">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary">
            <Sparkles className="h-4 w-4 text-primary-foreground" />
          </div>
          <span className="font-poppins text-lg font-semibold tracking-tight">LearnOpto</span>
        </a>
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <Button
            variant="ghost"
            size="sm"
            onClick={navigateBack}
            className="gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </Button>
        </div>
      </header>

      <div className="mx-auto w-full max-w-6xl flex-1 px-6 pb-20 pt-10 sm:pt-14 lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-14">
        <aside className="hidden lg:block">
          <nav aria-label="On this page" className="sticky top-24">
            <p className="mb-2 px-3 text-xs font-semibold text-foreground">On this page</p>
            <Contents sections={sections} active={active} />
          </nav>
        </aside>

        <main className="min-w-0 max-w-[68ch]">
          <h1 className="font-poppins text-3xl font-bold tracking-tight text-balance sm:text-4xl">{title}</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Last updated <time dateTime={SITE.legalUpdatedIso}>{SITE.legalUpdated}</time>
          </p>

          <section aria-labelledby="short-version" className="mt-8 rounded-2xl border border-primary/20 bg-primary/[0.06] p-5 sm:p-6">
            <h2 id="short-version" className="font-poppins text-base font-semibold">
              The short version
            </h2>
            <ul className="mt-3 space-y-2 text-[15px] leading-relaxed text-foreground/85 [&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_a]:decoration-primary/40 [&_a]:underline-offset-[3px]">
              {summary.map((point, i) => (
                <li key={i} className="flex gap-2.5">
                  <span aria-hidden className="mt-[0.6em] h-1.5 w-1.5 flex-none rounded-full bg-primary" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Contents for small screens, where the side list is hidden. */}
          <div className="mt-6 rounded-2xl border border-border bg-card lg:hidden">
            <button
              type="button"
              onClick={() => setContentsOpen((open) => !open)}
              aria-expanded={contentsOpen}
              className="flex w-full items-center justify-between px-4 py-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Contents
              <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform duration-200 ${contentsOpen ? "rotate-180" : ""}`} />
            </button>
            {contentsOpen && (
              <div className="border-t border-border px-1 py-2">
                <Contents sections={sections} active={active} onPick={() => setContentsOpen(false)} />
              </div>
            )}
          </div>

          <div className="mt-10 space-y-12">
            {sections.map((section) => (
              <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`} className="scroll-mt-24">
                <h2 id={`${section.id}-title`} className="font-poppins text-xl font-semibold tracking-tight">
                  {section.title}
                </h2>
                <div className="legal-prose mt-4">{section.body}</div>
              </section>
            ))}
          </div>
        </main>
      </div>

      <SiteFooter />
    </div>
  );
};
