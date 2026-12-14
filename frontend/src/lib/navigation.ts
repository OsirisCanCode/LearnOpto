type NavigateOptions = {
  replace?: boolean;
};

// Forward navigations (a link click or navigateTo) open the next page at its top, or at its #hash.
// Back/forward keep whatever the browser restores.
let pendingScroll: { hash: string } | null = null;

export const markForwardNavigation = (hash = "") => {
  pendingScroll = { hash };
};

/** Called once the old page has left: puts the new page at its top (or its #hash target). */
export const applyPendingScroll = () => {
  if (!pendingScroll) return;
  const { hash } = pendingScroll;
  pendingScroll = null;
  window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
  if (hash) scrollToHash(hash);
};

/** Scroll to an element by #id once it exists (lazy pages render a moment after navigation). */
export const scrollToHash = (hash: string, attempts = 20) => {
  const id = decodeURIComponent(hash.replace(/^#/, ""));
  if (!id) return;
  const element = document.getElementById(id);
  if (element) {
    element.scrollIntoView({ block: "start" });
    return;
  }
  if (attempts > 0) window.setTimeout(() => scrollToHash(hash, attempts - 1), 50);
};

export const navigateTo = (path: string, options: NavigateOptions = {}) => {
  markForwardNavigation(new URL(path, window.location.href).hash);
  if (options.replace) {
    window.history.replaceState({}, "", path);
  } else {
    window.history.pushState({}, "", path);
  }

  window.dispatchEvent(new PopStateEvent("popstate"));
};

export const navigateBack = () => {
  if (window.history.length > 1) {
    window.history.back();
    return;
  }

  navigateTo("/");
};

export const reloadCurrentPage = () => {
  window.location.reload();
};
