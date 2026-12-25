import { useState } from "react";
import { navigateTo } from "@/lib/navigation";
import { useAuth } from "@/components/auth/AuthContext";
import { FEEDBACK_MAILTO } from "@/lib/site";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  BookOpen,
  Bookmark,
  ArrowRight,
  Sparkles,
  Play,
  FileText,
  Headphones,
  ShieldCheck,
  Sliders,
  BarChart3,
  Lock,
  ExternalLink,
} from "lucide-react";
import { useScrollAnimation } from "@/hooks/use-scroll-animation";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { SEOHead } from "@/components/seo/SEOHead";
import { JsonLd } from "@/components/seo/JsonLd";
import { buildWebSiteSchema, buildOrganizationSchema, buildSoftwareApplicationSchema } from "@/components/seo/schemaHelpers";
import { SAMPLE_SEARCHES, samplePath, type SampleResource } from "@/data/sampleSearch";

export default function Index() {
  // The page only describes the app and never mentions the visitor's role. Its one action leads to sign-in,
  // or to the dashboard when already signed in.
  const { isAuthenticated } = useAuth();
  const startPath = isAuthenticated ? "/dashboard" : "/login";
  const featuresAnimation = useScrollAnimation();
  const howItWorksAnimation = useScrollAnimation();
  const demoAnimation = useScrollAnimation();
  const ctaAnimation = useScrollAnimation();

  const [activeDemoTab, setActiveDemoTab] = useState<"all" | "video" | "podcast" | "documentation">("all");

  const websiteSchema = buildWebSiteSchema();
  const orgSchema = buildOrganizationSchema();
  const softwareSchema = buildSoftwareApplicationSchema();

  const reactSample = SAMPLE_SEARCHES[0];
  const previewTypes = [
    { type: "video" as const, badge: "Video", icon: Play },
    { type: "podcast" as const, badge: "Podcast", icon: Headphones },
    { type: "documentation" as const, badge: "Docs", icon: FileText },
  ];
  const sampleDemoItems = previewTypes
    .map(({ type, badge, icon }) => {
      const resource = reactSample.resources.find((r) => r.type === type);
      return resource ? { ...resource, badge, icon } : null;
    })
    .filter((item): item is SampleResource & { badge: string; icon: typeof Play } => item !== null);

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-primary/20 selection:text-primary relative overflow-hidden font-inter">
      <SEOHead
        title="LearnOpto: free AI search for the best tutorials, podcasts & courses"
        description="LearnOpto is an AI-powered learning resource search engine. Find the best YouTube tutorials, podcasts, technical docs and courses on any topic, with every link checked."
        canonicalUrl="https://learnopto.site"
      />
      <JsonLd data={[websiteSchema, orgSchema, softwareSchema]} />
      {/* Ambient background glow orbs */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden -z-10">
        <div className="absolute -top-[30%] -right-[15%] w-[800px] h-[800px] rounded-full bg-primary/[0.04] blur-[140px]" />
        <div className="absolute -bottom-[20%] -left-[10%] w-[600px] h-[600px] rounded-full bg-primary/[0.06] blur-[120px]" />
      </div>

      {/* ─── HEADER ─── */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/40">
        <div className="container mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <a
            href="/"
          aria-label="LearnOpto home"
            className="flex items-center gap-2 hover:opacity-80 transition-opacity"
          >
            <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center shadow-sm">
              <Sparkles className="w-4 h-4 text-primary-foreground" />
            </div>
            <span className="text-lg font-semibold tracking-tight font-poppins">
              LearnOpto
            </span>
          </a>

          <div className="flex items-center gap-3 sm:gap-4">
            {/* No room beside the logo on phones; the footer has the same link. */}
            <a
              href="/about"
              className="hidden min-h-[32px] items-center rounded-sm px-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:inline-flex"
            >
              About the creator
            </a>
            <ThemeToggle />
            <Button
              onClick={() => navigateTo(startPath)}
              size="sm"
              className="text-xs sm:text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm h-9 px-4 rounded-xl transition-all"
            >
              Start Learning
            </Button>
          </div>
        </div>
      </header>

      {/* ─── HERO SECTION ─── */}
      <main>
        <section className="container mx-auto px-4 sm:px-6 pt-28 pb-16 sm:pt-36 sm:pb-24 lg:pt-44 lg:pb-32">
          <div className="max-w-3xl mx-auto text-center space-y-6">
            {/* Headline */}
            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.2 }}
              className="text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight leading-[1.1] font-poppins"
            >
              Stop drowning in tabs.{" "}
              <span className="text-primary underline decoration-primary/30 underline-offset-8">Start actually learning.</span>
            </motion.h1>

            {/* Subhead */}
            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.3 }}
              className="text-base sm:text-xl text-muted-foreground max-w-2xl mx-auto leading-relaxed"
            >
              Tell LearnOpto what you're trying to master today. We cut through the search noise to pick the best YouTube videos, podcasts, docs and courses, and check every link before you see it.
            </motion.p>

            {/* CTA Buttons */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.4 }}
              className="flex flex-col items-center gap-3 pt-2"
            >
              {/* Search is only for signed-in users, on the dashboard. This page just leads there. */}
              <Button
                onClick={() => navigateTo(startPath)}
                size="lg"
                className="h-12 gap-2 rounded-xl bg-primary px-8 text-base font-semibold text-primary-foreground shadow-md transition-all hover:bg-primary/90"
              >
                Start Learning
                <ArrowRight className="h-4 w-4" />
              </Button>
              {!isAuthenticated && (
                <p className="text-sm text-muted-foreground">
                  Free. Sign in with Google or GitHub, or{" "}
                  <a
                    href="/sample"
                    className="rounded-sm font-medium text-foreground underline underline-offset-4 transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    see a sample search
                  </a>
                  .
                </p>
              )}
            </motion.div>
          </div>

          {/* Platform Source Badges */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.55 }}
            className="flex flex-wrap justify-center items-center gap-6 sm:gap-10 mt-12 sm:mt-16 text-muted-foreground"
          >
            {[
              { icon: Play, label: "YouTube Tutorials" },
              { icon: Headphones, label: "Podcasts & Audio" },
              { icon: FileText, label: "Hand-Picked Docs" },
              { icon: BookOpen, label: "Structured Courses" },
            ].map(({ icon: Icon, label }) => (
              <div key={label} className="flex items-center gap-2 text-xs sm:text-sm font-medium">
                <Icon className="w-4 h-4 text-primary" />
                <span>{label}</span>
              </div>
            ))}
          </motion.div>
        </section>

        {/* ─── LIVE PLATFORM INTERACTIVE PREVIEW ─── */}
        <section
          ref={demoAnimation.ref}
          className={`container mx-auto px-4 sm:px-6 pb-20 transition-all duration-700 ${
            demoAnimation.isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8"
          }`}
        >
          <div className="max-w-4xl mx-auto bg-card border border-border/80 rounded-3xl p-6 sm:p-8 shadow-xl relative overflow-hidden">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pb-6 border-b border-border">
              <div className="flex items-center gap-3 w-full sm:w-auto">
                <div className="w-3 h-3 rounded-full bg-red-500/80" />
                <div className="w-3 h-3 rounded-full bg-yellow-500/80" />
                <div className="w-3 h-3 rounded-full bg-green-500/80" />
                <span className="text-xs font-mono text-muted-foreground ml-2 truncate">
                  Sample results · “{reactSample.topic}”
                </span>
              </div>

              <div className="flex items-center gap-1.5 self-end sm:self-auto">
                {(
                  [
                    { key: "all", label: "All" },
                    { key: "video", label: "Video" },
                    { key: "podcast", label: "Audio" },
                    { key: "documentation", label: "Docs" },
                  ] as const
                ).map(({ key, label }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveDemoTab(key)}
                    aria-pressed={activeDemoTab === key}
                    className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                      activeDemoTab === key
                        ? "bg-primary/10 text-primary border border-primary/20 font-semibold"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Real Sample Result Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6">
              {sampleDemoItems
                .filter((item) => activeDemoTab === "all" || item.type === activeDemoTab)
                .map((item) => {
                  const Icon = item.icon;
                  const host = (() => {
                    try {
                      return new URL(item.url).hostname.replace(/^www\./, "");
                    } catch {
                      return "";
                    }
                  })();
                  const meta = item.author
                    ? `${item.author}${item.popularity ? ` • ${item.popularity}` : ""}`
                    : `${host}${item.popularity ? ` • ${item.popularity}` : ""}`;
                  return (
                    <a
                      key={item.url}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bg-background border border-border/70 rounded-2xl p-4 flex flex-col justify-between hover:border-primary/40 transition-all group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-primary uppercase tracking-wider bg-accent px-2 py-0.5 rounded-md">
                            <Icon className="w-3 h-3" /> {item.badge}
                          </span>
                          <ExternalLink className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary transition-colors" aria-hidden />
                        </div>
                        <p className="text-xs sm:text-sm font-bold text-foreground font-poppins mb-1 line-clamp-2 group-hover:text-primary transition-colors">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-muted-foreground leading-relaxed line-clamp-3">
                          {item.description}
                        </p>
                      </div>
                      <span className="text-[11px] font-mono text-muted-foreground mt-4 block truncate">
                        {meta}
                      </span>
                    </a>
                  );
                })}
            </div>

            <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-border/60">
              <p className="text-xs text-muted-foreground">
                Real verified results for “{reactSample.topic}” — play videos inline, no account needed.
              </p>
              <a
                href={samplePath(reactSample)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2 text-xs font-semibold text-primary transition-colors hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring shrink-0"
              >
                See all {reactSample.resources.length} resources
                <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </a>
            </div>
          </div>
        </section>

        {/* ─── METRICS BANNER ─── */}
        <section className="border-y border-border/50 bg-accent/20 py-12">
          <div className="container mx-auto px-4 sm:px-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-center max-w-4xl mx-auto">
              {[
                { number: "Up to 30", label: "Picks per search" },
                { number: "4 formats", label: "Video, audio, docs & courses" },
                { number: "Every link", label: "Checked before you see it" },
                { number: "Free", label: "No paywalls, no ads" },
              ].map((stat, i) => (
                <div key={i} className="space-y-1">
                  <div className="text-2xl sm:text-3xl font-extrabold font-poppins text-primary">{stat.number}</div>
                  <div className="text-xs text-muted-foreground font-medium">{stat.label}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ─── FEATURES GRID ─── */}
        <section
          ref={featuresAnimation.ref}
          className={`container mx-auto px-4 sm:px-6 py-20 lg:py-28 transition-all duration-700 ${
            featuresAnimation.isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8"
          }`}
        >
          <div className="text-center mb-14 max-w-2xl mx-auto space-y-3">
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight font-poppins">
              Everything you need to master anything, stress-free
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground">
              Say goodbye to 45-minute search rabbit holes. LearnOpto does the heavy lifting so you can focus on building.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
            {[
              {
                icon: Sparkles,
                title: "Smart Multi-Source Curation",
                desc: "We bring together the best YouTube tutorials, technical documentation, podcast episodes, and structured courses into one clean view.",
              },
              {
                icon: ShieldCheck,
                title: "Links Checked First",
                desc: "Nothing ruins your study flow like a broken tutorial. Every link is checked, and pages that are gone or off-topic are dropped before they reach your screen.",
              },
              {
                icon: Bookmark,
                title: "Your Personal Study Desk",
                desc: "Save the gems you discover with one click. Build an organized library of your favorite learning materials to revisit anytime.",
              },
              {
                icon: Sliders,
                title: "Learns How You Learn Best",
                desc: "Prefer watching a quick video over reading dense documentation? Fine-tune your format preferences so AI prioritizes your favorite media.",
              },
              {
                icon: BarChart3,
                title: "Track Your Momentum",
                desc: "Watch your curiosity turn into real progress. Keep track of your search history, saved items, and learning milestones over time.",
              },
              {
                icon: Lock,
                title: "Hassle-Free & Secure",
                desc: "Sign in seamlessly with 1-click Google or GitHub — no password to remember. Your personal library stays synced across all your devices.",
              },
            ].map(({ icon: Icon, title, desc }, i) => (
              <div
                key={i}
                className="bg-card border border-border/80 rounded-3xl p-7 hover:border-primary/40 hover:shadow-soft transition-all space-y-3"
              >
                <div className="w-11 h-11 rounded-2xl bg-accent flex items-center justify-center text-primary">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-foreground font-poppins">{title}</h3>
                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ─── HOW IT WORKS ─── */}
        <section
          ref={howItWorksAnimation.ref}
          className={`container mx-auto px-4 sm:px-6 py-20 border-t border-border/50 transition-all duration-700 ${
            howItWorksAnimation.isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8"
          }`}
        >
          <div className="text-center mb-14 space-y-3 max-w-2xl mx-auto">
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight font-poppins">
              How LearnOpto works for you
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-4xl mx-auto">
            {[
              {
                step: "01",
                title: "Sign in and pick a topic",
                desc: "Then search whatever you're curious about — from System Design and Quantum Physics to React or French Grammar.",
              },
              {
                step: "02",
                title: "We filter the noise",
                desc: "Our AI scans top platforms, checks every URL for live reachability, and handpicks the most relevant resources.",
              },
              {
                step: "03",
                title: "Learn & Level Up",
                desc: "Dive right in without distractions. Save your favorite videos, docs, and courses to your library whenever you want.",
              },
            ].map(({ step, title, desc }) => (
              <div key={step} className="bg-card border border-border/80 rounded-3xl p-7 space-y-3">
                <span className="text-3xl font-extrabold text-primary font-poppins">{step}</span>
                <h3 className="text-lg font-bold text-foreground font-poppins">{title}</h3>
                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ─── CTA BANNER ─── */}
        <section
          ref={ctaAnimation.ref}
          className={`container mx-auto px-4 sm:px-6 pb-24 transition-all duration-700 ${
            ctaAnimation.isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8"
          }`}
        >
          <div className="relative bg-card border border-border/80 rounded-3xl p-10 sm:p-16 text-center overflow-hidden shadow-xl max-w-4xl mx-auto">
            <div className="absolute top-0 right-0 w-80 h-80 bg-primary/5 blur-[100px] rounded-full pointer-events-none" />
            <div className="absolute bottom-0 left-0 w-60 h-60 bg-primary/5 blur-[80px] rounded-full pointer-events-none" />

            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-foreground mb-4 relative z-10 font-poppins">
              Ready to supercharge your learning?
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground mb-8 max-w-md mx-auto relative z-10">
              Skip the search fatigue. Jump straight into the best resources for your next goal.
            </p>
            <Button
              onClick={() => navigateTo(startPath)}
              size="lg"
              className="h-12 px-8 text-base font-semibold bg-primary text-primary-foreground hover:bg-primary/90 shadow-md rounded-xl transition-all relative z-10"
            >
              Start Learning
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </div>
        </section>
      </main>

      {/* ─── FOOTER ─── */}
      <footer className="border-t border-border/40 bg-background py-12">
        <div className="container mx-auto px-4 sm:px-6 space-y-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-xs text-muted-foreground">
            <div>
              <h2 className="text-xs font-bold text-foreground font-poppins mb-3">Popular Topics</h2>
              <ul className="space-y-0.5">
                <li><a href="/topics/react" className="inline-flex min-h-[32px] items-center hover:text-primary transition-colors">React 18 & Next.js</a></li>
                <li><a href="/topics/python" className="inline-flex min-h-[32px] items-center hover:text-primary transition-colors">Python & Data Science</a></li>
                <li><a href="/topics/system-design" className="inline-flex min-h-[32px] items-center hover:text-primary transition-colors">System Design</a></li>
                <li><a href="/topics/machine-learning" className="inline-flex min-h-[32px] items-center hover:text-primary transition-colors">Machine Learning & AI</a></li>
              </ul>
            </div>
            <div>
              <h2 className="text-xs font-bold text-foreground font-poppins mb-3">Learning Roadmaps</h2>
              <ul className="space-y-0.5">
                <li><a href="/roadmaps/frontend-development" className="inline-flex min-h-[32px] items-center hover:text-primary transition-colors">Frontend Developer</a></li>
                <li><a href="/roadmaps/backend-development" className="inline-flex min-h-[32px] items-center hover:text-primary transition-colors">Backend Architecture</a></li>
                <li><a href="/roadmaps/ai-engineering" className="inline-flex min-h-[32px] items-center hover:text-primary transition-colors">AI Engineer Roadmap</a></li>
              </ul>
            </div>
            <div>
              <h2 className="text-xs font-bold text-foreground font-poppins mb-3">Core Features</h2>
              <ul className="space-y-0.5">
                <li><a href="/sample" className="inline-flex min-h-[32px] items-center hover:text-primary transition-colors">Sample search (no sign-in)</a></li>
                <li><a href="/features/ai-search" className="inline-flex min-h-[32px] items-center hover:text-primary transition-colors">AI Educational Search</a></li>
                <li><a href="/features/personal-library" className="inline-flex min-h-[32px] items-center hover:text-primary transition-colors">Personal Library</a></li>
                <li><a href="/features/roadmaps" className="inline-flex min-h-[32px] items-center hover:text-primary transition-colors">Interactive Roadmaps</a></li>
              </ul>
            </div>
            <div>
              <h2 className="text-xs font-bold text-foreground font-poppins mb-3">Platform & Legal</h2>
              <ul className="space-y-0.5">
                <li><a href="/about" className="inline-flex min-h-[32px] items-center hover:text-primary transition-colors">About the creator</a></li>
                <li><a href="/faq" className="inline-flex min-h-[32px] items-center hover:text-primary transition-colors font-semibold text-primary">Frequently Asked Questions (FAQ)</a></li>
                <li><a href="/privacy" className="inline-flex min-h-[32px] items-center hover:text-primary transition-colors">Privacy Policy</a></li>
                <li><a href="/terms" className="inline-flex min-h-[32px] items-center hover:text-primary transition-colors">Terms of Service</a></li>
                <li><a href="/cookies" className="inline-flex min-h-[32px] items-center hover:text-primary transition-colors">Cookie Policy</a></li>
                <li><a href="/settings" className="inline-flex min-h-[32px] items-center hover:text-primary transition-colors">Your data &amp; settings</a></li>
                <li><a href={FEEDBACK_MAILTO} className="inline-flex min-h-[32px] items-center hover:text-primary transition-colors">Send feedback</a></li>
                <li><a href="mailto:support@learnopto.site" className="inline-flex min-h-[32px] items-center hover:text-primary transition-colors">Contact</a></li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-border/40 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-md bg-primary flex items-center justify-center">
                <Sparkles className="w-3.5 h-3.5 text-primary-foreground" />
              </div>
              <span className="font-semibold text-foreground font-poppins">LearnOpto</span>
            </div>
            <p>© {new Date().getFullYear()} LearnOpto. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
