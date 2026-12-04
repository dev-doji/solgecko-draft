"use client";
import { GAMEWEEK, STOCK } from "@/lib/data";
import { BENCH, BUDGET, picks, problems, spent, SQUAD, STARTERS } from "@/lib/game";
import { useStore } from "./store";
import { TeamPanel } from "./Team";
import { Shirt } from "./ui";

/**
 * The pitch and bench. With `onSelect`, filled slots are buttons that pick a stock for actions.
 * Without it, tapping a filled slot removes the pick.
 */
export function Board({ selected, onSelect }: { selected?: string | null; onSelect?: (id: string) => void }) {
  const { lineup, toggle, locked } = useStore();

  const slot = (id: string | undefined, label: string, key: string) => {
    if (!id) {
      return (
        <li key={key} className="player empty">
          <Shirt text={label} />
          <span className="plate">Open</span>
        </li>
      );
    }
    const s = STOCK[id];
    const captain = lineup.captain === id;
    return (
      <li key={id} className="player">
        <button
          type="button"
          className={selected === id ? "on" : ""}
          disabled={locked}
          aria-pressed={onSelect ? selected === id : undefined}
          aria-label={`Slot ${label}: ${s.ticker}, ${s.name}, fantasy cost $${s.cost}.${captain ? " Captain." : ""} ${onSelect ? "Select" : "Remove"}`}
          onClick={() => (onSelect ? onSelect(id) : toggle(id))}
        >
          <Shirt text={label} />
          {captain && <span className="armband" aria-hidden="true">C</span>}
          <span className="plate">{s.ticker}</span>
          <span className="fee">${s.cost}{onSelect || locked ? "" : " ✕"}</span>
        </button>
      </li>
    );
  };

  // Five-a-side shape: one, two, two. Positions carry no game meaning.
  const count = Math.max(STARTERS, lineup.starters.length);
  const rows = [[0, 1], [1, 3], [3, count]];
  const bench = Array.from({ length: Math.max(BENCH, lineup.bench.length) }, (_, i) =>
    slot(lineup.bench[i], `B${i + 1}`, `b${i}`));

  return (
    <div className="board">
      <h3>Starting five <span>{lineup.starters.length}/{STARTERS}</span></h3>
      <div className="pitch">
        <svg className="markings" viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true">
          <g fill="none" stroke="currentColor" strokeWidth="1.5">
            {[
              "M3 3H97V137H3Z", "M3 70H97", "M24 3C24 36 76 36 76 3", "M24 137C24 104 76 104 76 137",
              "M40 3V9H60V3", "M40 137V131H60V137",
              "M50 56C59 56 65 62 65 70S59 84 50 84 35 78 35 70 41 56 50 56",
            ].map((d) => <path key={d} d={d} vectorEffect="non-scaling-stroke" />)}
          </g>
        </svg>
        {rows.map(([from, to]) => (
          <ol key={from} start={from + 1}>
            {Array.from({ length: to - from }, (_, k) => slot(lineup.starters[from + k], `${from + k + 1}`, `x${from + k}`))}
          </ol>
        ))}
      </div>
      <h3>Bench, in order <span>{lineup.bench.length}/{BENCH}</span></h3>
      <ol className="bench">{bench}</ol>
    </div>
  );
}

export function Submit() {
  const { lineup, submitted, submit, locked, team } = useStore();
  const issues = problems(lineup, STOCK);
  // Compare the lists, not the objects: the database does not preserve key order.
  const saved = !!submitted && `${submitted.starters}|${submitted.bench}|${submitted.captain}` === `${lineup.starters}|${lineup.bench}|${lineup.captain}`;
  if (locked) {
    return (
      <div className="submit">
        <p className="status">{submitted ? "Your last submitted squad is the one that counts." : "No squad was submitted before the lock."}</p>
        <TeamPanel />
      </div>
    );
  }
  return (
    <div className="submit">
      {issues.length > 0 ? (
        <>
          <h3>Before you can submit</h3>
          <ul>{issues.map((p) => <li key={p}>{p}</li>)}</ul>
        </>
      ) : (
        <p className="status">{saved ? "✓ Squad submitted. You can still edit until the deadline." : "Squad is valid and ready."}</p>
      )}
      <button type="button" className="btn" disabled={!team || issues.length > 0 || saved} onClick={submit}>
        {!team ? "Create your team to submit" : saved ? "Submitted" : submitted ? "Save changes" : "Submit squad"}
      </button>
      <TeamPanel />
    </div>
  );
}

function countdown(now: number | null) {
  if (now === null) return "--";
  const s = Math.max(0, Math.floor((Date.parse(GAMEWEEK.deadline) - now) / 1000));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${Math.floor(s / 86400)}d ${p(Math.floor(s / 3600) % 24)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
}

export function BudgetBar({ children }: { children?: React.ReactNode }) {
  const { lineup, now, locked } = useStore();
  const left = BUDGET - spent(lineup, STOCK);
  return (
    <div className="budget">
      <div>
        <span>Budget left</span>
        <b className={left < 0 ? "over" : ""}>{left < 0 ? `−$${-left} over` : `$${left}`}</b>
      </div>
      <div>
        <span>Picked</span>
        <b>{picks(lineup).length}/{SQUAD}</b>
      </div>
      <div>
        <span>GW{GAMEWEEK.number} deadline</span>
        <b>{locked ? "Locked" : countdown(now)}</b>
      </div>
      {children}
    </div>
  );
}
