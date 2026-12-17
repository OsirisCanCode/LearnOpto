/// <reference types="vite/client" />
interface Window {
  /** Set by main.tsx while a pre-rendered page waits for the app to take over. */
  __learnoptoFirstPageReady?: () => void;
}
