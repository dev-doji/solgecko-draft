import { GoalNet } from "./GoalNet";
import { Change } from "./ui";
import { KICKS, tally, type Shot } from "@/lib/shootout";

/** The score, the row of kicks and the latest kick, from the viewer's side. */
export function Scoreboard({ shots, done, opponent }: { shots: Shot[]; done: boolean; opponent: string }) {
  const score = tally(shots);
  const last = shots.at(-1);
  return (
    <>
      <p className="scoreline" role="status">You <b>{score.you}</b> – <b>{score.them}</b> {opponent}</p>
      <ol className="dots" aria-label="Kicks taken">
        {Array.from({ length: Math.max(KICKS, done ? shots.length : shots.length + 1) }, (_, i) => {
          const s = shots[i];
          const mark = !s ? "todo" : s.winner ?? "miss";
          const word = { todo: "to come", miss: "no goal", you: "your goal", them: "their goal" }[mark];
          return <li key={i} className={mark}><span className="sr">Kick {i + 1}: {word}</span>{mark === "you" ? "✓" : mark === "them" ? "✕" : i + 1}</li>;
        })}
      </ol>
      {last && (
        <div key={shots.length} className={`reveal ${last.winner ?? "level"}`} aria-live="polite">
          {last.winner && <GoalNet />}
          <p><b>{last.winner === "you" ? "Goal! You score" : last.winner === "them" ? `${opponent} scores` : "Level, no goal"}</b></p>
          <div>
            <span><small>Your pick</small><b>{last.you}</b><Change pct={last.yours} /></span>
            <i aria-hidden="true">vs</i>
            <span><small>{opponent}</small><b>{last.them}</b><Change pct={last.theirs} /></span>
          </div>
        </div>
      )}
    </>
  );
}
