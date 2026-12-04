import { DATA_SOURCE } from "@/lib/data";

export function DataNote() {
  return DATA_SOURCE === "coingecko" ? (
    <p className="note">Data by Coingecko API</p>
  ) : (
    <p className="note"><span className="tag">Sample data</span> Prices, returns and managers are invented for this demo.</p>
  );
}

// Many meme coins cost a fraction of a cent, so small prices keep three significant figures.
export const usd = (n: number) =>
  `$${n.toLocaleString("en-US", n > 0 && n < 1 ? { maximumSignificantDigits: 3 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Direction is carried by arrow and sign, never by color alone. */
export function Change({ pct }: { pct: number }) {
  const v = +pct.toFixed(2);
  const [arrow, sign, word] = v > 0 ? ["▲", "+", "up"] : v < 0 ? ["▼", "−", "down"] : ["■", "", "flat"];
  return (
    <span className={`chg ${word}`}>
      <span aria-hidden="true">{arrow} {sign}{Math.abs(v).toFixed(2)}%</span>
      <span className="sr">{word} {Math.abs(v).toFixed(2)} percent</span>
    </span>
  );
}

export function Spark({ data }: { data: number[] }) {
  const min = Math.min(...data);
  const range = Math.max(...data) - min || 1;
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * 100},${28 - ((v - min) / range) * 26}`).join(" ");
  return (
    <svg className="spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="1.75" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** A football shirt. Fill and trim come from CSS. */
export function Shirt({ text, className = "" }: { text?: string; className?: string }) {
  return (
    <svg className={`shirt ${className}`} viewBox="0 0 64 56" aria-hidden="true">
      <path className="body" d="M21 3 4 11 1 26l11 3 3-6v31h34V23l3 6 11-3-3-15L43 3c-2 5-6 8-11 8S23 8 21 3Z" />
      <path className="collar" d="M21 3c2 5 6 8 11 8s9-3 11-8" fill="none" strokeWidth="3" />
      {text && <text x="32" y="38" textAnchor="middle">{text}</text>}
    </svg>
  );
}
