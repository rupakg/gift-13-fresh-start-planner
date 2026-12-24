// Original inline SVG hero: a rising trail with three milestone markers and a flag at the top, under a low sun.
// Decorative. Markers and flag fade in one after another (opacity and transform only, off under reduced motion).
export default function Trail() {
  return (
    <svg className="trail" viewBox="0 0 320 200" role="img" aria-label="A winding path with three milestone markers leading up to a flag">
      <circle cx="238" cy="62" r="46" fill="var(--accent-soft)" />
      <path d="M16 176H304" stroke="var(--border)" strokeWidth="3" strokeLinecap="round" />
      <path className="trail-path" d="M28 164C84 164 92 128 132 128S176 150 196 112 236 96 252 70" fill="none" stroke="var(--accent)" strokeWidth="4" strokeLinecap="round" strokeDasharray="2 12" />
      <g className="trail-mark" style={{ ["--i" as string]: 0 }}><circle cx="86" cy="150" r="13" fill="var(--surface)" stroke="var(--accent)" strokeWidth="3.5" /><text x="86" y="155" textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--accent)">1</text></g>
      <g className="trail-mark" style={{ ["--i" as string]: 1 }}><circle cx="150" cy="130" r="13" fill="var(--surface)" stroke="var(--accent)" strokeWidth="3.5" /><text x="150" y="135" textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--accent)">2</text></g>
      <g className="trail-mark" style={{ ["--i" as string]: 2 }}><circle cx="212" cy="104" r="13" fill="var(--surface)" stroke="var(--accent)" strokeWidth="3.5" /><text x="212" y="109" textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--accent)">3</text></g>
      <g className="trail-flag" style={{ ["--i" as string]: 3 }}>
        <path d="M252 72V28" stroke="var(--accent)" strokeWidth="4" strokeLinecap="round" />
        <path d="M254 30H290L278 42 290 54H254Z" fill="var(--accent)" />
      </g>
    </svg>
  );
}
