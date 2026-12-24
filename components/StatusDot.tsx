// Week status as a small shape plus a text label elsewhere, so color is never the only cue.
export default function StatusDot({ status }: { status: string }) {
  return (
    <svg className={`dot dot--${status || "none"}`} width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="2" />
      {status === "on" && <circle cx="8" cy="8" r="6" fill="currentColor" />}
      {status === "partly" && <><path className="dot-g" d="M8 2a6 6 0 0 0 0 12Z" /><path className="dot-a" d="M8 2a6 6 0 0 1 0 12Z" /></>}
      {status === "off" && <path d="M5.5 5.5l5 5M10.5 5.5l-5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />}
    </svg>
  );
}
