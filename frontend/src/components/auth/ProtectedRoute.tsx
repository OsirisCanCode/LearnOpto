import { ReactNode, lazy, useCallback, useEffect, useRef } from "react";
import { homePathFor, useAuth } from "./AuthContext";
import { navigateTo } from "@/lib/navigation";
import { Loader2 } from "lucide-react";
import { hasPendingSearch, rememberPendingSearch } from "@/lib/pendingSearch";
import { rememberReturnTo, takeReturnTo } from "@/lib/returnTo";

const NotFound = lazy(() => import("@/pages/NotFound"));

const SessionCheck = ({ label }: { label: string }) => (
  <div className="min-h-[60dvh] flex flex-col items-center justify-center p-6 text-center">
    <Loader2 className="w-8 h-8 text-primary animate-spin mb-2" />
    <span className="text-xs font-medium text-muted-foreground">{label}</span>
  </div>
);

const loginPath = (isSuspended: boolean) => (isSuspended ? "/login?error=AccountSuspended" : "/login");

/**
 * True while the browser is still on the page this guard was mounted for. A page that is animating
 * out (e.g. after "Delete my account" navigates home) must not redirect the user to sign-in.
 */
const useStillOnOwnPage = () => {
  const ownPath = useRef(window.location.pathname);
  return useCallback(() => window.location.pathname === ownPath.current, []);
};

export const ProtectedRoute = ({ children }: { children: ReactNode }) => {
  const { isAuthenticated, isLoading, isSuspended } = useAuth();
  const stillOnOwnPage = useStillOnOwnPage();

  useEffect(() => {
    if (!isLoading && !isAuthenticated && stillOnOwnPage()) {
      // Keep a requested search (e.g. /dashboard?q=React from a topic page) across sign-in.
      rememberPendingSearch(new URLSearchParams(window.location.search).get("q"));
      // Any other signed-in page (e.g. /settings) is where sign-in should bring them back.
      if (window.location.pathname !== "/dashboard") rememberReturnTo(window.location.pathname + window.location.search);
      navigateTo(loginPath(isSuspended), { replace: true });
    }
  }, [isLoading, isAuthenticated, isSuspended, stillOnOwnPage]);

  if (isLoading) return <SessionCheck label="Verifying security session..." />;
  if (!isAuthenticated) return null;
  return <>{children}</>;
};

/**
 * UI gate for /admin. It only decides what to render: every admin API call is authorised again on
 * the server, so this can't be bypassed by editing client state. Signed-in non-admins see the
 * normal 404 page, so the route doesn't advertise that it exists.
 */
export const AdminRoute = ({ children }: { children: ReactNode }) => {
  const { user, isAuthenticated, isLoading, isSuspended } = useAuth();
  const stillOnOwnPage = useStillOnOwnPage();

  useEffect(() => {
    if (!isLoading && !isAuthenticated && stillOnOwnPage()) navigateTo(loginPath(isSuspended), { replace: true });
  }, [isLoading, isAuthenticated, isSuspended, stillOnOwnPage]);

  if (isLoading) return <SessionCheck label="Verifying security session..." />;
  if (!isAuthenticated) return null;
  if (!user?.isAdmin) return <NotFound />;
  return <>{children}</>;
};

export const GuestRoute = ({ children }: { children: ReactNode }) => {
  const { user, isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      // A search started before sign-in runs on the dashboard, even for admins.
      const returnTo = takeReturnTo();
      navigateTo(hasPendingSearch() ? "/dashboard" : (returnTo ?? homePathFor(user)), { replace: true });
    }
  }, [isLoading, isAuthenticated, user]);

  if (isLoading) return <SessionCheck label="Checking session..." />;
  if (isAuthenticated) return null;
  return <>{children}</>;
};
