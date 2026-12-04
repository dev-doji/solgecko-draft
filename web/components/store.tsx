"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { GAMEWEEK, STOCK } from "@/lib/data";
import { addPick, BENCH, BUDGET, EMPTY, Lineup, picks, removePick, spent, SQUAD, STARTERS } from "@/lib/game";
import type { League } from "@/lib/service";

/** Demo switch so the post-deadline screens can be shown before the deadline. */
export type Phase = "open" | "locked" | "receipt";

/** Only the draft in progress lives in the browser. Accounts, squads and leagues are on the server. */
type Saved = { lineup: Lineup; phase: Phase };
type Me = { team: { id: string; alias: string; wallet: string | null } | null; squad: Lineup | null; leagues: League[] };
const KEY = "solgecko-draft:v3"; // v3: five-a-side squads

type Store = Saved & {
  team: Me["team"];
  submitted: Lineup | null;
  leagues: League[];
  now: number | null;
  locked: boolean;
  message: string;
  toggle: (id: string) => void;
  edit: (fn: (l: Lineup) => Lineup) => void;
  submit: () => Promise<void>;
  setPhase: (p: Phase) => void;
  /** Calls the API; returns an error message, or "" on success. */
  send: (method: string, url: string, data?: unknown, onOk?: (response: Record<string, unknown>) => void) => Promise<string>;
  /** A short confirmation that follows the user across pages. */
  notify: (text: string) => void;
};

const Ctx = createContext<Store | null>(null);
export const useStore = () => useContext(Ctx)!;

const known = (l: Lineup | null | undefined) => !!l && picks(l).every((id) => Object.hasOwn(STOCK, id));

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [saved, setSaved] = useState<Saved>({ lineup: EMPTY, phase: "open" });
  const [account, setAccount] = useState<Me>({ team: null, squad: null, leagues: [] });
  const [ready, setReady] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [toast, setToast] = useState("");

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const apply = (next: Me) => {
    setAccount(next);
  };

  /** A saved squad fills an empty draft board, such as on a second device. */
  const restore = (next: Me) => {
    if (next.squad && known(next.squad) && next.squad.starters.length === STARTERS && next.squad.bench.length === BENCH) {
      setSaved((s) => (picks(s.lineup).length ? s : { ...s, lineup: next.squad! }));
    }
  };

  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved | null;
      if (raw && known(raw.lineup)) setSaved(raw);
    } catch {
      // Unreadable or blocked storage: start fresh.
    }
    setReady(true);
    fetch("/api/me")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((next: Me) => {
        apply(next);
        restore(next);
      })
      .catch(() => setMessage("Could not reach the server. Drafting still works; saving does not."));
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(saved));
    } catch {
      // Storage full or blocked: the draft still works in memory.
    }
  }, [saved, ready]);

  const locked = saved.phase !== "open" || (now !== null && now >= Date.parse(GAMEWEEK.deadline));

  const edit = (fn: (l: Lineup) => Lineup) => {
    if (locked) return setMessage("Lineup locked. Changes closed at the deadline.");
    setSaved((s) => ({ ...s, lineup: fn(s.lineup) }));
  };

  const toggle = (id: string) => {
    if (locked) return setMessage("Lineup locked. Changes closed at the deadline.");
    const has = picks(saved.lineup).includes(id);
    if (!has && picks(saved.lineup).length >= SQUAD) return setMessage("Your squad is full. Remove a pick first.");
    const next = has ? removePick(saved.lineup, id) : addPick(saved.lineup, id);
    const left = BUDGET - spent(next, STOCK);
    setMessage(`${has ? "Removed" : "Added"} ${id}. ${left < 0 ? `$${-left} over budget` : `$${left} left`}.`);
    edit(() => next);
  };

  const send = async (method: string, url: string, data?: unknown, onOk?: (response: Record<string, unknown>) => void) => {
    try {
      const res = await fetch(url, {
        method,
        headers: data === undefined ? undefined : { "content-type": "application/json" },
        body: data === undefined ? undefined : JSON.stringify(data),
      });
      const next = await res.json();
      if (!res.ok) return (next.error as string) ?? "Request failed.";
      apply(next);
      onOk?.(next);
      if (url === "/api/wallet/verify") restore(next);
      if (url === "/api/session") setSaved((s) => ({ ...s, lineup: EMPTY }));
      return "";
    } catch {
      return "Could not reach the server. Try again.";
    }
  };

  return (
    <Ctx.Provider
      value={{
        ...saved,
        team: account.team,
        submitted: account.squad,
        leagues: account.leagues,
        now,
        locked,
        message,
        toggle,
        edit,
        send,
        notify: setToast,
        submit: async () => {
          if (locked) return;
          setMessage((await send("PUT", "/api/squad", saved.lineup)) || "Squad saved for this Gameweek.");
        },
        setPhase: (phase) => setSaved((s) => ({ ...s, phase })),
      }}
    >
      {children}
      <div className="pop" role="status">{toast && <p>✓ {toast}</p>}</div>
    </Ctx.Provider>
  );
}
