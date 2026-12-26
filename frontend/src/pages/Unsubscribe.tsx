import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Mail, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SiteFooter } from "@/components/SiteFooter";
import { SEOHead } from "@/components/seo/SEOHead";
import { API_BASE_URL } from "@/lib/api";
import { navigateTo } from "@/lib/navigation";

type UnsubscribeState = "loading" | "success" | "invalid" | "idle";

export default function Unsubscribe() {
  const [state, setState] = useState<UnsubscribeState>(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get("status");
    if (status === "success") return "success";
    if (status === "invalid" || status === "error") return "invalid";
    if (params.get("token")) return "loading";
    return "idle";
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("status")) return;
    const token = params.get("token");
    if (!token) return;

    let cancelled = false;
    fetch(`${API_BASE_URL}/api/user/digest/unsubscribe`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then((res) => {
        if (!cancelled) setState(res.ok ? "success" : "invalid");
      })
      .catch(() => {
        if (!cancelled) setState("invalid");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="flex min-h-[100dvh] flex-col bg-background font-inter text-foreground">
      <SEOHead
        title="Email Preferences — LearnOpto"
        description="Unsubscribe from the LearnOpto weekly study digest."
        noindex={true}
      />

      <header className="sticky top-0 z-40 flex w-full items-center justify-between border-b border-border/40 bg-background/80 px-4 py-4 backdrop-blur-md sm:px-6">
        <a href="/" aria-label="LearnOpto home" className="flex items-center gap-2 transition-opacity hover:opacity-80">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary shadow-sm">
            <Sparkles className="h-4 w-4 text-primary-foreground" />
          </div>
          <span className="font-poppins text-lg font-semibold tracking-tight">LearnOpto</span>
        </a>
        <ThemeToggle />
      </header>

      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center px-6 py-16 text-center">
        {state === "loading" && (
          <>
            <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent">
              <Loader2 className="h-7 w-7 animate-spin text-primary" />
            </div>
            <h1 className="font-poppins text-2xl font-bold text-foreground">Updating your preferences…</h1>
            <p className="mt-2 text-sm text-muted-foreground">Turning off the weekly study digest for your account.</p>
          </>
        )}

        {state === "success" && (
          <>
            <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10">
              <CheckCircle2 className="h-7 w-7 text-primary" />
            </div>
            <h1 className="font-poppins text-2xl font-bold text-foreground">You're unsubscribed</h1>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              You won't receive the weekly "Learn Next" study digest anymore. Important security alerts and emails you
              explicitly trigger yourself are unaffected.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Button onClick={() => navigateTo("/settings")} className="rounded-xl">
                Manage email preferences
              </Button>
              <Button variant="outline" onClick={() => navigateTo("/")} className="rounded-xl">
                Back to LearnOpto
              </Button>
            </div>
          </>
        )}

        {state === "invalid" && (
          <>
            <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive/10">
              <AlertCircle className="h-7 w-7 text-destructive" />
            </div>
            <h1 className="font-poppins text-2xl font-bold text-foreground">This link isn't valid</h1>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              The unsubscribe link may be incomplete or malformed. Sign in and manage the weekly digest directly in your
              account settings.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Button onClick={() => navigateTo("/settings")} className="rounded-xl">
                Open Settings
              </Button>
              <Button variant="outline" onClick={() => navigateTo("/")} className="rounded-xl">
                Back to LearnOpto
              </Button>
            </div>
          </>
        )}

        {state === "idle" && (
          <>
            <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent">
              <Mail className="h-7 w-7 text-primary" />
            </div>
            <h1 className="font-poppins text-2xl font-bold text-foreground">Email preferences</h1>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Turn the optional weekly study digest on or off anytime from your account settings.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Button onClick={() => navigateTo("/settings")} className="rounded-xl">
                Go to Settings
              </Button>
              <Button variant="outline" onClick={() => navigateTo("/")} className="rounded-xl">
                Back to LearnOpto
              </Button>
            </div>
          </>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
