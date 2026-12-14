// A search requested before sign-in (e.g. "Search React resources" on a topic page while signed
// out). Kept in sessionStorage so it survives the OAuth round-trip and runs once on the dashboard.
const KEY = "learnopto:pendingSearch";
const MAX_LENGTH = 200;

const clean = (value: string | null | undefined): string | null => {
  const trimmed = value?.trim().slice(0, MAX_LENGTH);
  return trimmed ? trimmed : null;
};

export const rememberPendingSearch = (value: string | null | undefined): void => {
  const topic = clean(value);
  if (!topic) return;
  try {
    sessionStorage.setItem(KEY, topic);
  } catch {
    // Storage unavailable (private mode): the search is simply not carried over.
  }
};

/** The topic waiting to run after sign-in, without clearing it. */
export const peekPendingSearch = (): string | null => {
  try {
    return clean(sessionStorage.getItem(KEY));
  } catch {
    return null;
  }
};

/** Returns the requested search from the URL (?q=) or from before sign-in, and clears both. */
export const takePendingSearch = (): string | null => {
  const params = new URLSearchParams(window.location.search);
  const fromUrl = clean(params.get("q"));
  if (params.has("q")) {
    params.delete("q");
    const query = params.toString();
    window.history.replaceState({}, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
  }

  let fromStorage: string | null = null;
  try {
    fromStorage = clean(sessionStorage.getItem(KEY));
    sessionStorage.removeItem(KEY);
  } catch {
    // ignore
  }
  return fromUrl ?? fromStorage;
};

/** True when a search is waiting to run after sign-in (decides where sign-in lands). */
export const hasPendingSearch = (): boolean => {
  try {
    return clean(sessionStorage.getItem(KEY)) !== null;
  } catch {
    return false;
  }
};
