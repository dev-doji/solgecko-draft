import Link from "next/link";
import { Featured } from "@/components/Featured";
import { Markets, type Group } from "@/components/Markets";
import { PointsGuide } from "@/components/Points";
import { DataNote, Shirt } from "@/components/ui";
import assets from "@/lib/assets.json";
import board from "@/lib/board.json";
import { GAMEWEEK, STOCKS, type Stock } from "@/lib/data";
import { BENCH, BUDGET, SQUAD, STARTERS } from "@/lib/game";
import { latestPrices } from "@/lib/live";
import { ASSET_NAMES } from "@/lib/shootout";
import { IS_SAMPLE, ROUND, ROWS } from "@/lib/standings";

// Latest prices are fetched on the server at most once every five minutes.
export const revalidate = 300;

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const time = (iso: string) => `${day(iso)}, ${new Date(iso).toISOString().slice(11, 16)} UTC`;

const STEPS: [string, string][] = [
  ["Create your team", "Pick a name. Connect a Solana wallet to sign in on another device or join a staked league."],
  ["Draft ten stocks", `Spend up to $${BUDGET} in fantasy credits. Stocks that did better over the last four weeks cost more.`],
  ["Set your five", `Start ${STARTERS}, bench ${BENCH} and give one starter the captain's armband. Edit as often as you like until the lock.`],
  ["Score the week", "Each starter earns points for its price move from the opening to the closing price: goals for rises, cards for falls."],
];

export default async function Home() {
  // Ids carry the class, so the same ticker in two classes cannot share a price.
  const others = (["etfs", "preipo", "memes"] as const).map((id) => ({
    id,
    items: assets[id].map((a): Stock => ({ ...a, id: `${id}:${a.ticker}`, sector: "", cost: 0, picked: 0, open: null, close: null })),
  }));
  const latest = await latestPrices(others.flatMap((g) => g.items));
  const priced = (list: Stock[]) => list.map((s) => ({ ...s, price: latest.prices[s.id] ?? s.price }));
  const stocks = priced(STOCKS);
  const published = (board as { publishedAt?: string } | null)?.publishedAt;
  const movers = [...stocks].sort((a, b) => Math.abs(b.change) - Math.abs(a.change)).slice(0, 6);
  const top = ROWS.slice(0, 4);

  return (
    <>
      <section className="hero">
        <div className="lanyards" aria-hidden="true">
          <div className="lanyard a"><i /><span>Gameweek<b>{GAMEWEEK.number}</b></span></div>
          <div className="lanyard b"><i /><span>Budget<b>${BUDGET}</b></span></div>
        </div>
        <h1>
          Pick your <em className="purple swoosh">five.</em>
          <br />
          <em className="green">Play the</em> market.
        </h1>
        <p>Spend ${BUDGET} in fantasy credits on {SQUAD} tokenized stocks, start {STARTERS}, bench {BENCH}, and climb the weekly table.</p>
        <div className="hero-actions">
          <Link href="/draft" className="btn">Build my squad ↗</Link>
          <Link href="/shootout" className="btn ghost">Play a shootout</Link>
          <a href="#how" className="btn ghost">How it works</a>
        </div>
        <div className="crosses" aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <i key={i}>✕</i>)}</div>
      </section>

      <section className="cell" aria-labelledby="market">
        <h2 id="market">The <em className="green">market</em></h2>
        <DataNote />
        {latest.at && <p className="note">Latest prices fetched {time(latest.at)}.</p>}
        <Markets
          latestAt={latest.at}
          groups={[
            { id: "stocks", label: ASSET_NAMES.stocks, items: stocks, asOf: published ? day(published) : "the sample date", about: "The weekly game and the shootout." },
            ...others.map((g): Group => ({
              id: g.id,
              label: ASSET_NAMES[g.id],
              items: priced(g.items),
              asOf: day(assets.generatedAt),
              about: {
                etfs: "Funds, gold, silver and oil as Solana tokens. Playable in the shootout.",
                preipo: "Tokens tracking private companies. They are not shares in the company. Playable in the shootout.",
                memes: "The long tail: they swing hard. Playable in the shootout, and not a suggestion to buy any.",
              }[g.id],
            })),
          ]}
        />
      </section>

      <section className="cell" id="how" aria-labelledby="how-title">
        <h2 id="how-title">How the <em className="purple swoosh">game</em> works</h2>
        <p className="lede">Fantasy football, played with assets that trade as tokens on Solana. The weekly game uses tokenized stocks such as NVIDIA. The Penalty Shootout adds ETFs, gold, pre-IPO companies and meme coins.</p>
        <ol className="steps">
          {STEPS.map(([title, text], i) => (
            <li key={title}><b className="num">{i + 1}</b><h3>{title}</h3><p>{text}</p></li>
          ))}
        </ol>
        <h3 className="section">Points</h3>
        <PointsGuide />
        <div className="two">
          <div>
            <h3>Rules worth knowing</h3>
            <p>If a starter has no valid price, your first eligible bench pick comes on, and takes the armband if the captain is replaced. With fewer than {STARTERS} priced picks, the team is not ranked that week.</p>
            <p>Opening and closing prices are each stock’s first trade in the hour after the set time.</p>
            <p>Most points wins. Level points go to the higher average price change.</p>
            <p>Gameweek {GAMEWEEK.number} locks {time(GAMEWEEK.deadline)} and closes {time(GAMEWEEK.close)}.</p>
          </div>
          <div>
            <h3>Playing friends</h3>
            <p>Private leagues are free, or staked in devnet SOL (test money). Stakes sit in a Solana program until the app reports the winner; if it never does, each player can take their stake back.</p>
            <p>Prices and history come from the CoinGecko API. A fingerprint of every locked Gameweek is written to Solana so lineups can be checked.</p>
          </div>
        </div>
      </section>

      <div className="split">
        <div className="split-left">
          <section className="cell standings" aria-labelledby="table">
            <div className="panel">
              {top.length ? (
                <ol>
                  {top.map((m) => (
                    <li key={m.name}>
                      <b className="num">{m.rank ?? "–"}</b>
                      <span className="grow">{m.name}</span>
                      {m.points !== null && <span>{m.points} pts</span>}
                    </li>
                  ))}
                </ol>
              ) : (
                <p>No round has finished yet. Your name could be first.</p>
              )}
            </div>
            <div>
              <h2 id="table">Top of the <em className="purple">table</em></h2>
              <p className="note">{top.length ? <>{IS_SAMPLE && <span className="tag">Sample round</span>} {ROUND}</> : "Ranked every Gameweek."}</p>
              <Link href="/leaderboard" className="btn">See leaderboard ↗</Link>
            </div>
          </section>

          <section className="cell bench-note" aria-labelledby="subs">
            <div>
              <h2 id="subs">Your bench matters</h2>
              <blockquote>If a starter has no valid price, your first eligible bench pick comes on.</blockquote>
              <Link href="/leagues" className="text-link">Play friends in a private league</Link>
            </div>
            <div className="trio" aria-hidden="true">
              <Shirt text="5" /><Shirt text="?" className="ghost" /><Shirt text="B1" className="alt" />
            </div>
          </section>
        </div>

        <section className="cell movers" aria-labelledby="movers">
          <h2 id="movers">Movers of the <em className="purple swoosh">week</em></h2>
          <DataNote />
          <Featured stocks={movers} />
        </section>
      </div>
    </>
  );
}
