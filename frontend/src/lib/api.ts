const envApiUrl = import.meta.env.VITE_API_URL;

// The Cloudflare Worker serves both the app and /api on one origin, so production builds use
// relative "/api/..." URLs and the auth cookie is first-party. Local dev talks to `wrangler dev`.
// VITE_API_URL, when set, overrides both.
const defaultApiUrl = import.meta.env.DEV ? "http://localhost:8787" : "";

export const API_BASE_URL = (envApiUrl ?? defaultApiUrl).replace(/\/+$/, "");

type QueryClientLike = { setQueryData: (key: readonly unknown[], data: unknown) => unknown };

/**
 * Call when the API rejects the session (401, or 403 for a suspended account). It marks the user
 * signed out in the cached session so route guards send them to sign-in once, instead of the
 * stale "signed in" cache bouncing them between /login and the page they were on.
 * Returns true when the response was a session rejection.
 */
export const handleRejectedSession = async (res: Response, queryClient: QueryClientLike): Promise<boolean> => {
  if (res.status === 401) {
    queryClient.setQueryData(["authMe"], { user: null, suspended: false });
    return true;
  }
  if (res.status === 403) {
    const body = await res.clone().json().catch(() => null);
    if (body?.code === "ACCOUNT_SUSPENDED") {
      queryClient.setQueryData(["authMe"], { user: null, suspended: true });
      return true;
    }
  }
  return false;
};
