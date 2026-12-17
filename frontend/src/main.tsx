import { createRoot } from "react-dom/client";
import { MotionGlobalConfig } from "framer-motion";
import App from "./App.tsx";
// Fonts are bundled and served from learnopto.site, so visitors' browsers never contact Google Fonts.
import "@fontsource-variable/inter";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import "./index.css";

// After a deploy, a tab that was already open asks for page code that no longer exists. Reload once
// to pick up the new version instead of showing an error (at most once a minute, to avoid a loop).
window.addEventListener("vite:preloadError", (event) => {
  const key = "learnopto:reloadedForUpdate";
  const last = Number(sessionStorage.getItem(key) || 0);
  if (Date.now() - last < 60_000) return;
  sessionStorage.setItem(key, String(Date.now()));
  event.preventDefault();
  window.location.reload();
});

// Public pages ship with their content already in the HTML (scripts/snapshot-pages.mjs), so search
// engines, AI crawlers and slow phones see it before any JavaScript runs. React renders the app
// into a hidden container and swaps it in once the first page is ready, so the content never
// blanks or flashes, and entrance animations are skipped for that first, already visible page.
const staticRoot = document.getElementById("root")!;
let container = staticRoot;
if (staticRoot.hasAttribute("data-prerendered")) {
  container = document.createElement("div");
  container.hidden = true;
  staticRoot.after(container);
  MotionGlobalConfig.skipAnimations = true;
  window.__learnoptoFirstPageReady = () => {
    window.__learnoptoFirstPageReady = undefined;
    staticRoot.remove();
    container.id = "root";
    container.hidden = false;
    requestAnimationFrame(() => {
      MotionGlobalConfig.skipAnimations = false;
    });
  };
}

createRoot(container).render(<App />);