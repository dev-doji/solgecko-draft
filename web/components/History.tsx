"use client";
import { useState } from "react";
import { Chart } from "./Market";
import { Change, usd } from "./ui";
import { performance, RANGES, since, type Point } from "@/lib/history";

const date = (t: number) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function History({ ticker, prices }: { ticker: string; prices: Point[] }) {
  const [days, setDays] = useState(30);
  const range = since(prices, days);
  const series = range.map(([, p]) => (p / range[0][1] - 1) * 100);
  const month = since(prices, 30);

  return (
    <>
      <div className="tabs" role="group" aria-label="Chart range">
        {RANGES.map(([label, n]) => (
          <button key={n} type="button" aria-pressed={n === days} disabled={!performance(prices, n)} onClick={() => setDays(n)}>{label}</button>
        ))}
      </div>
      <Chart key={days} data={series} label={`${ticker} price change from ${date(range[0][0])}`}
        describe={(i) => `${usd(range[i][1])} on ${date(range[i][0])}`} />
      <p className="note">Daily prices from {date(range[0][0])}. This asset’s history starts {date(prices[0][0])}.</p>

      <h2 className="section">Performance</h2>
      <table className="perf">
        <thead><tr><th>Period</th><th>Change</th><th>High</th><th>Low</th></tr></thead>
        <tbody>
          {RANGES.map(([label, n]) => {
            const p = performance(prices, n);
            return (
              <tr key={n}>
                <th scope="row">{label}</th>
                {p ? <><td><Change pct={p.change} /></td><td>{usd(p.high)}</td><td>{usd(p.low)}</td></> : <td colSpan={3}>Not trading that long</td>}
              </tr>
            );
          })}
        </tbody>
      </table>

      <details>
        <summary>Day by day, last month</summary>
        <table className="perf">
          <thead><tr><th>Date</th><th>Price</th><th>Change</th></tr></thead>
          <tbody>
            {month.map(([t, p], i) => (
              <tr key={t}><th scope="row">{date(t)}</th><td>{usd(p)}</td><td>{i ? <Change pct={(p / month[i - 1][1] - 1) * 100} /> : "–"}</td></tr>
            )).reverse()}
          </tbody>
        </table>
      </details>
    </>
  );
}
