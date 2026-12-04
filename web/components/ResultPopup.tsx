"use client";
import { useEffect, useRef } from "react";

const COLORS = ["#087A43", "#8F46D0", "#F2B705", "#E4572E", "#2E9BDA", "#FFFCF8"];
// Fixed spreads rather than random numbers, so a re-render does not move pieces mid-fall.
const CONFETTI = Array.from({ length: 80 }, (_, i) => ({
  left: `${(i * 37) % 100}%`,
  background: COLORS[i % COLORS.length],
  animationDelay: `${((i * 13) % 20) / 20}s`,
  animationDuration: `${2.2 + ((i * 7) % 15) / 10}s`,
  "--drift": `${((i * 29) % 160) - 80}px`,
  "--spin": `${360 + ((i * 53) % 720)}deg`,
}));

const TITLES = { won: "You win!", lost: "You lose", drawn: "It's a draw" };

/** The full-screen result, shown after a beat so the last kick can be seen first. */
export function ResultPopup({ you, them, opponent = "the computer", onAgain }: { you: number; them: number; opponent?: string; onAgain?: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const result = you > them ? "won" : you < them ? "lost" : "drawn";

  useEffect(() => {
    const timer = setTimeout(() => dialog.current?.showModal(), 1400);
    return () => clearTimeout(timer);
  }, []);
  const close = () => dialog.current?.close();

  return (
    <dialog ref={dialog} className={`result ${result}`} aria-labelledby="result-title">
      {result === "won" && (
        <div className="confetti" aria-hidden="true">
          {CONFETTI.map((style, i) => <i key={i} style={style as React.CSSProperties} />)}
        </div>
      )}
      <div className="result-card">
        <span className="result-icon" aria-hidden="true">{result === "won" ? "🏆" : result === "lost" ? "🧤" : "🤝"}</span>
        <h2 id="result-title">{TITLES[result]}</h2>
        <p className="result-score">{you} – {them}</p>
        <p>{result === "won" ? `Your picks beat ${opponent}’s.` : result === "lost" ? `${opponent === "the computer" ? "The computer" : opponent}’s picks did better.` : "Neither side could be separated."}</p>
        {onAgain && <button type="button" className="btn" onClick={() => { close(); onAgain(); }}>{result === "lost" ? "Try again" : "Play again"} ↗</button>}
        <button type="button" className="btn ghost" onClick={close}>See the match</button>
      </div>
    </dialog>
  );
}
