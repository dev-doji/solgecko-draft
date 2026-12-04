import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import bs58 from "bs58";
import { memoryDb } from "../lib/db.ts";
import * as s from "../lib/service.ts";
import { checkStake, split } from "../lib/stake-rules.ts";

const ids = Array.from({ length: 16 }, (_, i) => `S${i}`);
const stocks = Object.fromEntries(ids.map((id) => [id, { cost: 6 }]));
const lineup = { starters: ids.slice(0, 5), bench: ids.slice(5, 10), captain: "S0" };
const open = { id: "gw1", deadline: "2999-01-01T00:00:00Z", close: "2999-01-05T00:00:00Z" };
const closed = { id: "gw1", deadline: "2000-01-01T00:00:00Z" };

function wallet() {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const address = bs58.encode(publicKey.export({ format: "der", type: "spki" }).subarray(-32));
  return { address, sign: (m: string) => sign(null, Buffer.from(m), privateKey).toString("base64") };
}

test("accounts, wallet sign-in, squads and leagues", async () => {
  const db = await memoryDb();
  const a = await s.createTeam(db, "  Ada  ");
  assert.equal(a.team.alias, "Ada");
  await assert.rejects(s.createTeam(db, "ada"), /taken/);
  assert.equal((await s.teamFor(db, a.token))?.id, a.team.id);

  const w = wallet();
  let message = await s.walletChallenge(db, w.address, "x.test");
  await assert.rejects(s.walletSignIn(db, w.address, wallet().sign(message), a.team), /did not match/);
  await assert.rejects(s.walletSignIn(db, w.address, w.sign(message), a.team), /expired/); // nonce is single-use
  message = await s.walletChallenge(db, w.address, "x.test");
  const linked = (await s.walletSignIn(db, w.address, w.sign(message), a.team)).team;
  assert.equal(linked.wallet, w.address);
  message = await s.walletChallenge(db, w.address, "x.test");
  const again = await s.walletSignIn(db, w.address, w.sign(message), null);
  assert.equal((await s.teamFor(db, again.token!))?.id, a.team.id);
  await assert.rejects(s.walletChallenge(db, "not-a-wallet", "x.test"), /not a Solana address/);

  await assert.rejects(s.saveSquad(db, a.team, open, stocks, { starters: ["S0"], bench: [] }), /Add 9/);
  await assert.rejects(s.saveSquad(db, a.team, open, stocks, { ...lineup, bench: ["constructor", "S6", "S7", "S8", "S9"] }), /not on this board/);
  await s.saveSquad(db, a.team, open, stocks, lineup);
  await assert.rejects(s.saveSquad(db, a.team, closed, stocks, lineup), /locked/);
  assert.deepEqual(await s.squadFor(db, a.team.id, "gw1"), lineup);

  const b = await s.createTeam(db, "Tunde");
  await assert.rejects(s.createLeague(db, b.team, "Pot", 0.05, open), /Connect a wallet/);
  await assert.rejects(s.createLeague(db, linked, "Pot", 7, open), /listed stakes/);
  const code = await s.createLeague(db, linked, "Pot", 0.05, open);
  await assert.rejects(s.joinLeague(db, b.team, code, closed), /closed/);
  await s.joinLeague(db, b.team, code.toLowerCase(), open);

  const sig = "5".repeat(80);
  const { terms } = await s.stakeTerms(db, linked, code, open, "AUTH");
  const chain = { league: { ...terms, settled: false }, joined: true, signatureOk: true };
  const other = { ...chain, league: { ...chain.league, authority: "OTHER" } };
  await assert.rejects(s.recordStake(db, linked, code, sig, open, "AUTH", async () => other), /does not match/);
  await s.recordStake(db, linked, code, sig, open, "AUTH", async () => chain);
  const [league] = await s.leaguesFor(db, a.team.id, "gw1");
  assert.equal(league.stake, 50_000_000);
  assert.equal(league.paid, true);
  assert.equal(league.stakeTx, sig);
  assert.deepEqual(league.members, [{ alias: "Ada", entered: true, paid: true }, { alias: "Tunde", entered: false, paid: false }]);
  const [due] = await s.unsettled(db, "gw1");
  assert.deepEqual(due.stakers, [{ alias: "Ada", wallet: w.address, entered: true }]);
});

test("a stake needs the right league terms, an entry and its own transaction", () => {
  const want = { authority: "A", stake: 10, deadline: 100, refundAfter: 200 };
  const chain = { league: { ...want, settled: false }, joined: true, signatureOk: true };
  assert.equal(checkStake(chain, want), null);
  assert.match(checkStake({ ...chain, league: { ...chain.league, stake: 9 } }, want)!, /does not match/);
  assert.match(checkStake({ ...chain, league: { ...chain.league, deadline: 999 } }, want)!, /does not match/);
  assert.match(checkStake({ ...chain, joined: false }, want)!, /not found/);
  assert.match(checkStake({ ...chain, signatureOk: false }, want)!, /not your stake/);
});

test("pot goes to the best score; no-shows and dead rounds are refunded", () => {
  const stakers = ["a", "b", "c"].map((x) => ({ alias: x, wallet: x.toUpperCase(), entered: x !== "c" }));
  const scores = [{ name: "a", points: 5, bps: 0 }, { name: "b", points: 9, bps: 0 }];
  assert.deepEqual(split(stakers, 100, scores, 5), [{ wallet: "B", lamports: 195 }, { wallet: "C", lamports: 100 }]);
  const tie = split(stakers, 100, [{ name: "a", points: 9, bps: 1 }, { name: "b", points: 9, bps: 1 }], 0);
  assert.equal(tie.reduce((n, l) => n + l.lamports, 0), 300);
  const odd = split(stakers.map((x) => ({ ...x, entered: true })), 100, stakers.map((x) => ({ name: x.alias, points: 1, bps: 1 })).slice(0, 2), 0);
  assert.equal(odd.reduce((n, l) => n + l.lamports, 0), 300);
  assert.deepEqual(split(stakers, 100, [], 0).map((l) => l.lamports), [100, 100, 100]);
});
