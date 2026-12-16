/** Line drawing of a café front with a half-stamped card in the window. Colours come from theme tokens so it works in dark mode. */
export function CafeIllustration({ className }: { className?: string }) {
  const stripes = [0, 1, 2, 3, 4, 5, 6];
  return (
    <svg viewBox="0 0 260 160" fill="none" aria-hidden="true" className={className}>
      {/* Sun */}
      <g stroke="var(--accent)" strokeWidth="2" strokeLinecap="round">
        <circle cx="38" cy="34" r="9" fill="color-mix(in srgb, var(--accent) 35%, transparent)" />
        <path d="M38 15v5M38 48v5M19 34h5M52 34h5M24.5 20.5l3.5 3.5M48 44l3.5 3.5M24.5 47.5l3.5-3.5M48 24l3.5-3.5" />
      </g>

      {/* Building */}
      <g stroke="var(--muted)" strokeWidth="2" strokeLinejoin="round">
        <rect x="72" y="22" width="76" height="16" rx="3" fill="var(--surface)" />
        <path d="M86 30h48" strokeLinecap="round" stroke="var(--line-strong)" />
        <path d="M66 62v84h138V62" fill="var(--surface)" />
      </g>

      {/* Awning */}
      <g stroke="var(--muted)" strokeWidth="2" strokeLinejoin="round">
        {stripes.map((i) => (
          <path
            key={i}
            d={`M${60 + i * 21.4} 42h21.4v16q-10.7 10-21.4 0z`}
            fill={i % 2 === 0 ? "var(--brand)" : "var(--surface)"}
          />
        ))}
      </g>

      {/* Door */}
      <g stroke="var(--muted)" strokeWidth="2" strokeLinejoin="round">
        <rect x="80" y="84" width="30" height="62" rx="2" fill="color-mix(in srgb, var(--accent) 22%, var(--surface))" />
        <circle cx="104" cy="116" r="1.8" fill="var(--muted)" stroke="none" />
      </g>

      {/* Window with a stamp card */}
      <g strokeWidth="2" strokeLinejoin="round">
        <rect x="122" y="80" width="68" height="44" rx="2" fill="var(--surface-2)" stroke="var(--muted)" />
        <rect x="131" y="91" width="50" height="22" rx="4" fill="var(--surface)" stroke="var(--brand)" strokeWidth="1.6" />
        {[0, 1, 2, 3, 4].map((i) => (
          <circle
            key={i}
            cx={139 + i * 8.5}
            cy={102}
            r={3}
            fill={i < 3 ? "var(--brand)" : "none"}
            stroke="var(--brand)"
            strokeWidth="1.4"
          />
        ))}
      </g>

      {/* Plant */}
      <g stroke="var(--muted)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
        <path d="M214 146l-3-18h22l-3 18z" fill="var(--surface)" />
        <path d="M222 128c0-10-6-16-12-18M222 128c0-12 5-19 12-21M222 128v-16" stroke="var(--brand)" />
      </g>

      {/* Ground */}
      <path d="M14 146h232" stroke="var(--line-strong)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
