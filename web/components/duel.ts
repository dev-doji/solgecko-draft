// Small things both duel screens share.
import type { Window } from "@/lib/shootout";

export const WINDOW_NAMES: Record<Window, string> = {
  day: "Whole session (14:00–21:00 UTC)",
  open: "Opening hour (14:00 UTC)",
  mid: "Midday hour (17:00 UTC)",
  close: "Last hour (20:00 UTC)",
};

export async function duelCall<T>(url: string, data?: unknown): Promise<T> {
  const res = await fetch(url, data === undefined ? { cache: "no-store" } : {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data),
  });
  const next = await res.json();
  if (!res.ok) throw new Error(next.error ?? "Request failed.");
  return next;
}
