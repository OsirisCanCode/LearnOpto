// A signed-in-only page opened while signed out (e.g. "Your data" in the footer) is where sign-in
// should come back to. Kept in sessionStorage so it survives the OAuth round-trip.
const KEY = "learnopto:returnTo";

/** Only same-site paths, never protocol-relative ("//evil.example") or back to the sign-in page. */
const isSafePath = (path: string | null): path is string =>
  !!path && path.startsWith("/") && !path.startsWith("//") && !path.startsWith("/\\") && !/^\/(login|signup)\b/.test(path);

export const rememberReturnTo = (path: string): void => {
  if (!isSafePath(path)) return;
  try {
    sessionStorage.setItem(KEY, path.slice(0, 300));
  } catch {
    // Storage unavailable: sign-in lands on the usual home page.
  }
};

/** The page to return to after sign-in, if any; cleared once read. */
export const takeReturnTo = (): string | null => {
  try {
    const path = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return isSafePath(path) ? path : null;
  } catch {
    return null;
  }
};
