"use client";

import { useRef, useState } from "react";

// Web Share API with copy-link fallback. No tracking parameters.
export default function ShareButton({ title }: { title: string }) {
  const [status, setStatus] = useState("");
  const [showInput, setShowInput] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function share() {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setStatus("Link copied.");
    } catch {
      setShowInput(true);
      setStatus("Copy the link below.");
      setTimeout(() => { if (input.current) { input.current.value = url; input.current.focus(); input.current.select(); } }, 0);
    }
  }

  return (
    <div className="share">
      <button type="button" className="btn" onClick={share}>Share this gift</button>
      <p className="data-as-of" role="status" aria-live="polite">{status}</p>
      {showInput && <input ref={input} type="text" readOnly aria-label="Link to copy" />}
    </div>
  );
}
