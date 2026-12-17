import { motion } from "framer-motion";
import { Sparkles, ArrowLeft, BookOpen, Play, Headphones, FileText, CheckCircle2, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";
import { navigateTo, navigateBack } from "@/lib/navigation";
import NotFound from "./NotFound";
import { SEOHead } from "@/components/seo/SEOHead";
import { JsonLd } from "@/components/seo/JsonLd";
import { buildLearningResourceSchema, buildBreadcrumbSchema, buildFAQSchema } from "@/components/seo/schemaHelpers";
import { SiteFooter } from "@/components/SiteFooter";
import { SAMPLE_SEARCHES, samplePath } from "@/data/sampleSearch";

// Real saved searches worth showing on each topic page.
const SAMPLES_FOR_TOPIC: Record<string, string[]> = {
  react: ["react-hooks"],
  python: ["python"],
  "machine-learning": ["python"],
  "cloud-computing": ["docker", "kubernetes"],
  "system-design": ["docker", "kubernetes"],
};

interface TopicData {
  slug: string;
  name: string;
  category: string;
  description: string;
  learningObjectives: string[];
  recommendedTypes: string[];
  faq: Array<{ question: string; answer: string }>;
  relatedTopics: Array<{ name: string; slug: string }>;
}

const TOPICS: Record<string, TopicData> = {
  react: {
    slug: "react",
    name: "React & Modern Frontend Engineering",
    category: "Software Development",
    description: "Master React 18+, Server Components, Hooks, State Management, and Next.js performance optimizations with AI-curated video courses, official docs, and podcasts.",
    learningObjectives: [
      "Understand Component Lifecycle, Virtual DOM, and Concurrent React 18 features",
      "Master useState, useEffect, useMemo, useCallback, and Custom Hooks",
      "Implement robust state management with React Query, Zustand, or Redux Toolkit",
      "Optimize web vital metrics (LCP, INP, CLS) and code-splitting",
    ],
    recommendedTypes: ["Official Documentation", "Video Tutorials", "Interactive Code Sandboxes", "Audio Interviews"],
    faq: [
      {
        question: "What is the best way to learn React in 2026?",
        answer: "Start with the official interactive React docs, practice building real-world component projects, and follow structured video roadmaps for state management and server components.",
      },
      {
        question: "Does LearnOpto search for free React courses?",
        answer: "Yes! LearnOpto aggregates free YouTube courses, GitHub repositories, official documentation, and open-access podcasts with zero paywalls.",
      },
    ],
    relatedTopics: [
      { name: "Frontend Development Roadmap", slug: "frontend-development" },
      { name: "System Design", slug: "system-design" },
      { name: "Cloud Computing", slug: "cloud-computing" },
    ],
  },
  python: {
    slug: "python",
    name: "Python Programming & Data Science",
    category: "Programming Languages",
    description: "Learn Python from fundamentals to advanced Data Science, Machine Learning, Web Development (FastAPI/Django), and automation scripts.",
    learningObjectives: [
      "Master Python syntax, object-oriented programming (OOP), and type hinting",
      "Build REST APIs with FastAPI and Django",
      "Manipulate data with Pandas, NumPy, and Matplotlib",
      "Deploy scalable Python applications with Docker and cloud services",
    ],
    recommendedTypes: ["Interactive Notebooks", "Video Playlists", "Documentation", "Deep-Dive Podcasts"],
    faq: [
      {
        question: "Is Python beginner-friendly for new developers?",
        answer: "Yes, Python features clean syntax and readable code, making it the top choice for beginners in web development, automation, and AI.",
      },
    ],
    relatedTopics: [
      { name: "Machine Learning", slug: "machine-learning" },
      { name: "Backend Development Roadmap", slug: "backend-development" },
      { name: "AI Engineering Roadmap", slug: "ai-engineering" },
    ],
  },
  "system-design": {
    slug: "system-design",
    name: "System Design & Distributed Systems",
    category: "Software Architecture",
    description: "Master high-availability architecture, microservices, load balancing, database sharding, caching strategies, and message queues.",
    learningObjectives: [
      "Design scalable, fault-tolerant distributed web architectures",
      "Master Caching strategies (Redis, Memcached) and CDN delivery",
      "Understand SQL vs. NoSQL, database sharding, and replication",
      "Implement event-driven architecture using Kafka and RabbitMQ",
    ],
    recommendedTypes: ["Architecture Diagrams", "Video Case Studies", "Technical Papers", "Whitepapers"],
    faq: [
      {
        question: "How do I prepare for System Design interviews?",
        answer: "Study real-world case studies (Uber, Netflix, Twitter architecture), practice drawing component diagrams, and understand latency vs. throughput trade-offs.",
      },
    ],
    relatedTopics: [
      { name: "Cloud Computing", slug: "cloud-computing" },
      { name: "Backend Development Roadmap", slug: "backend-development" },
      { name: "Python", slug: "python" },
    ],
  },
  "machine-learning": {
    slug: "machine-learning",
    name: "Machine Learning & AI Engineering",
    category: "Artificial Intelligence",
    description: "Explore Deep Learning, Neural Networks, Natural Language Processing (NLP), Large Language Models (LLMs), PyTorch, and TensorFlow.",
    learningObjectives: [
      "Understand Supervised and Unsupervised Learning algorithms",
      "Train Neural Networks with PyTorch and PyTorch Lightning",
      "Fine-tune LLMs and build RAG (Retrieval-Augmented Generation) systems",
      "Deploy AI models into production environments",
    ],
    recommendedTypes: ["Video Lectures", "Jupyter Notebooks", "Research Papers", "Audio Podcasts"],
    faq: [
      {
        question: "What prerequisites do I need for Machine Learning?",
        answer: "Linear Algebra, Calculus, Statistics, and intermediate Python programming with NumPy and Pandas.",
      },
    ],
    relatedTopics: [
      { name: "Python", slug: "python" },
      { name: "System Design", slug: "system-design" },
      { name: "AI Engineering Roadmap", slug: "ai-engineering" },
    ],
  },
  "cloud-computing": {
    slug: "cloud-computing",
    name: "Cloud Computing & DevOps Engineering",
    category: "Cloud Infrastructure",
    description: "Master AWS, GCP, Azure, Docker, Kubernetes, CI/CD pipelines, serverless architecture, and infrastructure as code (Terraform).",
    learningObjectives: [
      "Understand cloud service models (IaaS, PaaS, SaaS) and provider ecosystems",
      "Deploy containerized applications with Docker and orchestrate with Kubernetes",
      "Build CI/CD pipelines with GitHub Actions, Jenkins, and ArgoCD",
      "Implement Infrastructure as Code using Terraform and Pulumi",
    ],
    recommendedTypes: ["Video Tutorials", "Official Documentation", "Certification Guides", "Hands-On Labs"],
    faq: [
      {
        question: "Which cloud provider should I learn first in 2026?",
        answer: "AWS has the largest market share, but GCP and Azure are growing rapidly. Start with one provider's fundamentals, then learn multi-cloud patterns.",
      },
      {
        question: "Does LearnOpto cover cloud certification resources?",
        answer: "Yes! LearnOpto curates free YouTube courses, official documentation, practice exams, and study guides for AWS, GCP, and Azure certifications.",
      },
    ],
    relatedTopics: [
      { name: "System Design", slug: "system-design" },
      { name: "Backend Development Roadmap", slug: "backend-development" },
      { name: "AI Engineering Roadmap", slug: "ai-engineering" },
    ],
  },
};

// Related links may point at another topic or at a roadmap; anything else is dropped.
const ROADMAP_SLUGS = new Set(["frontend-development", "backend-development", "ai-engineering"]);
const relatedHref = (slug: string): string | null =>
  TOPICS[slug] ? `/topics/${slug}` : ROADMAP_SLUGS.has(slug) ? `/roadmaps/${slug}` : null;

// Unknown slugs get the 404 page instead of a generated, indexable placeholder topic.
export default function TopicDetail({ slug = "react" }: { slug?: string }) {
  const topic = TOPICS[slug.toLowerCase()];
  if (!topic) return <NotFound />;
  return <TopicDetailContent topic={topic} />;
}

function TopicDetailContent({ topic }: { topic: TopicData }) {
  const courseSchema = buildLearningResourceSchema({
    name: topic.name,
    description: topic.description,
    url: `https://learnopto.site/topics/${topic.slug}`,
    teaches: topic.learningObjectives,
    category: topic.category,
  });

  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: "Home", url: "/" },
    { name: topic.name, url: `/topics/${topic.slug}` },
  ]);

  const faqSchema = buildFAQSchema(topic.faq);

  return (
    <div className="min-h-screen flex flex-col justify-between bg-background text-foreground font-inter relative overflow-hidden">
      <SEOHead
        title={`Learn ${topic.name} free — LearnOpto`}
        description={topic.description}
        canonicalUrl={`https://learnopto.site/topics/${topic.slug}`}
      />
      <JsonLd data={[courseSchema, breadcrumbSchema, faqSchema]} />

      {/* Header */}
      <header className="w-full px-4 sm:px-6 py-4 flex items-center justify-between border-b border-border/40 bg-background/80 backdrop-blur-md sticky top-0 z-40">
        <a
          href="/"
          aria-label="LearnOpto home"
          className="flex items-center gap-2 hover:opacity-80 transition-opacity"
        >
          <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center shadow-sm">
            <Sparkles className="w-4 h-4 text-primary-foreground" />
          </div>
          <span className="text-lg font-semibold tracking-tight font-poppins">LearnOpto</span>
        </a>

        <div className="flex items-center gap-3">
          <ThemeToggle />
          <Button
            variant="ghost"
            size="sm"
            onClick={navigateBack}
            className="text-xs font-medium text-muted-foreground hover:text-foreground gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back
          </Button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-12">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="space-y-10"
        >
          {/* Breadcrumb Navigation */}
          <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground flex items-center gap-2">
            <a href="/" className="inline-flex min-h-[32px] items-center rounded-sm px-1 -mx-1 hover:text-foreground transition-colors">Home</a>
            <span>/</span>
            <span className="text-muted-foreground">Topics</span>
            <span>/</span>
            <span className="text-foreground font-medium">{topic.name}</span>
          </nav>

          {/* Hero Header */}
          <div className="space-y-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent text-accent-foreground text-xs font-semibold border border-primary/20">
              <BookOpen className="w-3.5 h-3.5 text-primary" /> {topic.category}
            </span>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight font-poppins">
              {topic.name}
            </h1>
            <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
              {topic.description}
            </p>

            <div className="pt-2 flex flex-wrap gap-3">
              <Button
                onClick={() => navigateTo(`/dashboard?q=${encodeURIComponent(topic.name)}`)}
                className="bg-primary text-primary-foreground hover:bg-primary/90 font-semibold px-6 py-2.5 h-auto min-h-10 max-w-full whitespace-normal text-left rounded-xl text-xs sm:text-sm shadow-md flex items-center gap-2"
              >
                <span>Search {topic.name} Resources</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
            {(SAMPLES_FOR_TOPIC[topic.slug] ?? []).length > 0 && (
              <p className="text-sm text-muted-foreground">
                No account? See real results:{" "}
                {(SAMPLES_FOR_TOPIC[topic.slug] ?? [])
                  .map((slug) => SAMPLE_SEARCHES.find((s) => s.slug === slug))
                  .filter((s) => s !== undefined)
                  .map((s, i, list) => (
                    <span key={s.slug}>
                      <a href={samplePath(s)} className="font-medium text-foreground underline underline-offset-4 hover:text-primary">
                        free {s.topic} resources
                      </a>
                      {i < list.length - 1 ? ", " : "."}
                    </span>
                  ))}
              </p>
            )}
          </div>

          {/* Learning Objectives */}
          <div className="bg-card border border-border/80 rounded-3xl p-6 sm:p-8 shadow-sm space-y-4">
            <h2 className="text-lg font-bold font-poppins text-foreground flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-primary" /> Key Learning Objectives
            </h2>
            <ul className="space-y-2.5 pl-2">
              {topic.learningObjectives.map((obj, i) => (
                <li key={i} className="flex items-start gap-2.5 text-xs sm:text-sm text-muted-foreground leading-relaxed">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0 mt-2" />
                  <span>{obj}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Recommended Resource Formats */}
          <div className="space-y-4">
            <h2 className="text-lg font-bold font-poppins">Curated Media Formats</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { icon: Play, label: "Video Tutorials", desc: "Step-by-step videos and full project walk-throughs." },
                { icon: FileText, label: "Official Documentation", desc: "In-depth API guides and core reference material." },
                { icon: Headphones, label: "Tech Podcasts", desc: "Expert interviews and architectural discussions." },
                { icon: BookOpen, label: "Structured Courses", desc: "Guided syllabus and hands-on exercises." },
              ].map(({ icon: Icon, label, desc }, i) => (
                <div key={i} className="bg-card border border-border/80 rounded-2xl p-5 space-y-2">
                  <div className="w-9 h-9 rounded-xl bg-accent flex items-center justify-center text-primary">
                    <Icon className="w-4 h-4" />
                  </div>
                  <h3 className="text-xs sm:text-sm font-bold font-poppins text-foreground">{label}</h3>
                  <p className="text-[11px] sm:text-xs text-muted-foreground leading-relaxed">{desc}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Related Topics */}
          <div className="space-y-3">
            <h2 className="text-base font-bold font-poppins">Related Learning Topics</h2>
            <div className="flex flex-wrap gap-2.5">
              {topic.relatedTopics.flatMap((rel) => {
                const href = relatedHref(rel.slug);
                return href ? [{ ...rel, href }] : [];
              }).map((rel) => (
                <a
                  key={rel.slug}
                  href={rel.href}
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo(rel.href);
                  }}
                  className="px-4 py-2 rounded-xl bg-card border border-border/80 hover:border-primary/50 text-xs font-semibold text-foreground hover:text-primary transition-all shadow-sm"
                >
                  {rel.name} →
                </a>
              ))}
            </div>
          </div>
        </motion.div>
      </main>

      <SiteFooter width="max-w-4xl" />
    </div>
  );
}
