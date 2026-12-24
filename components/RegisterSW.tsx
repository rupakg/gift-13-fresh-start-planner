"use client";

import { useEffect } from "react";

// Offline support: a small service worker keeps the page and its own files for the next visit (https or localhost only).
export default function RegisterSW() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const go = async () => {
      try {
        await navigator.serviceWorker.register("/sw.js");
        const reg = await navigator.serviceWorker.ready;
        const urls = [location.pathname, ...performance.getEntriesByType("resource").map((e) => e.name)].filter((u) => u.startsWith("/") || u.startsWith(location.origin));
        reg.active?.postMessage({ type: "cache", urls });
      } catch { /* offline support is a bonus; the app works without it */ }
    };
    if (document.readyState === "complete") go(); else window.addEventListener("load", go, { once: true });
  }, []);
  return null;
}
