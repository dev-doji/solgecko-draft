import { Change } from "./ui";
import { BANDS, BEAT_MARKET, type Counted, MAN_OF_MATCH } from "@/lib/game";

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");

const Card = ({ label }: { label: string }) => {
  const card = BANDS.find((b) => b.label === label)?.card;
  return card ? <i className={`card ${card}`} aria-hidden="true" /> : null;
};

/** The scoring table, so players know what a move is worth before they pick. */
export function PointsGuide() {
  return (
    <div className="guide">
      <table>
        <thead>
          <tr><th scope="col">Weekly price move</th><th scope="col">Football name</th><th scope="col">Points</th></tr>
        </thead>
        <tbody>
          {BANDS.map((b) => (
            <tr key={b.label}><td>{b.range}</td><td><Card label={b.label} />{b.label}</td><td>{signed(b.points)}</td></tr>
          ))}
          <tr><td>Better than the board average</td><td>Beat the market</td><td>+{BEAT_MARKET}</td></tr>
          <tr><td>Best stock on the board</td><td>Man of the match</td><td>+{MAN_OF_MATCH}</td></tr>
          <tr><td>Your chosen starter</td><td>Captain</td><td>×2</td></tr>
        </tbody>
      </table>
    </div>
  );
}

/** Where a team's points came from. */
export function Breakdown({ counted }: { counted: Counted[] }) {
  return (
    <ol>
      {counted.map((c) => (
        <li key={c.id}>
          <b>{c.id}{c.captain && <span className="armband" title="Captain, points doubled">C</span>}</b>
          <strong>{signed(c.points)} pts</strong>
          <span><Card label={c.event} />{c.event}</span>
          <Change pct={c.ret * 100} />
          {c.beat && <small>Beat the market +{BEAT_MARKET}</small>}
          {c.star && <small>Man of the match +{MAN_OF_MATCH}</small>}
          {c.captain && <small>Captain ×2</small>}
          {c.replaced && <small>⇄ Bench sub for {c.replaced} (no valid price)</small>}
        </li>
      ))}
    </ol>
  );
}
