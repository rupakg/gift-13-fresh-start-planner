// Server-safe animated SVG pieces. Animation CSS lives in app/tokens/motion.css and is
// skipped under prefers-reduced-motion. For confetti, import confettiBurst from "../app/tokens/graphics".

export function Sparkle({ size = 24, index = 0 }: { size?: number; index?: number }) {
  return (
    <svg className="fx-sparkle" style={{ ["--i" as string]: index }} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 1 14.5 9.5 23 12 14.5 14.5 12 23 9.5 14.5 1 12 9.5 9.5Z" fill="currentColor" />
    </svg>
  );
}

export function Ribbon({ width = 240, height = 48 }: { width?: number; height?: number }) {
  return (
    <svg width={width} height={height} viewBox="0 0 240 48" aria-hidden="true" focusable="false">
      <rect className="fx-ribbon-band" x="0" y="18" width="240" height="12" rx="2" fill="currentColor" />
      <g className="fx-ribbon-bow" fill="currentColor">
        <path d="M120 24 98 6c-8-5-18 4-12 12l14 10Z" />
        <path d="M120 24 142 6c8-5 18 4 12 12l-14 10Z" />
        <circle cx="120" cy="24" r="6" />
      </g>
    </svg>
  );
}
