import { createRoot } from "react-dom/client";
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

createRoot(document.getElementById("root")!).render(<App />);