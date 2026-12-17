import { FEEDBACK_MAILTO, SITE } from "@/lib/site";

const LINKS = [
  { href: "/faq", label: "FAQ" },
  { href: "/about", label: "About the creator" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/cookies", label: "Cookies" },
  { href: "/settings", label: "Your data" },
];

/** The compact footer shared by every page except the landing page, which has its own sitemap footer. */
export const SiteFooter = ({ width = "max-w-6xl" }: { width?: string }) => (
  <footer className="mt-auto w-full border-t border-border/40 bg-background px-6 py-5">
    <div
      className={`${width} mx-auto flex flex-col-reverse items-center gap-3 text-xs text-muted-foreground sm:flex-row sm:justify-between`}
    >
      <p>© {new Date().getFullYear()} LearnOpto</p>
      <nav aria-label="Legal and help" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
        {LINKS.map((link) => (
          <a
            key={link.href}
            href={link.href}
            className="inline-flex min-h-[32px] items-center rounded-sm px-1 underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {link.label}
          </a>
        ))}
        <a
          href={FEEDBACK_MAILTO}
          className="inline-flex min-h-[32px] items-center rounded-sm px-1 font-medium text-foreground underline-offset-4 transition-colors hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Send feedback
        </a>
        <a
          href={`mailto:${SITE.supportEmail}`}
          className="inline-flex min-h-[32px] items-center rounded-sm px-1 underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Contact
        </a>
      </nav>
    </div>
  </footer>
);
