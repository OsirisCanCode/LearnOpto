import { createRoot } from "react-dom/client";
import App from "./App.tsx";
// Fonts are bundled and served from learnopto.site, so visitors' browsers never contact Google Fonts.
import "@fontsource-variable/inter";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import "./index.css";

createRoot(document.getElementById("root")!).render(<App />);