/** Shown only when someone scores: the ball flies into the net and the net bulges. */
export function GoalNet() {
  return (
    <svg className="net" viewBox="0 0 240 110" aria-hidden="true">
      <rect width="240" height="110" rx="12" fill="var(--pitch)" />
      <g className="mesh" stroke="#ffffff66" strokeWidth="1">
        {Array.from({ length: 15 }, (_, i) => <line key={`v${i}`} x1={30 + i * 12.86} x2={30 + i * 12.86} y1="16" y2="92" />)}
        {Array.from({ length: 6 }, (_, i) => <line key={`h${i}`} x1="30" x2="210" y1={16 + i * 15.2} y2={16 + i * 15.2} />)}
      </g>
      <path d="M30 94V16h180v78" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      <g className="shot">
        <circle r="10" fill="#fff" stroke="#1B0C30" strokeWidth="2" />
        <path d="m0-4.5 4.5 3.5-2 5.5h-5l-2-5.5Z" fill="#1B0C30" />
      </g>
    </svg>
  );
}
