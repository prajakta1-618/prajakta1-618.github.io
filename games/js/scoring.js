// scoring.js — turns raw score documents into leaderboard cells. No Firebase or page code here.
//
// A score document looks like: { uid, game, ord, label, value, win }.
// Views:
//   latest  – each player's result on the newest puzzle anyone has logged for that game
//   average – mean score over every puzzle the player logged (losses included where the game gives a number)
//   wins    – puzzles solved out of puzzles logged
//   streak  – current run of consecutive solved puzzles, ending at the newest puzzle (or the one before it,
//             so a streak isn't shown as broken just because someone hasn't played today's yet)

import { GAME_BY_ID } from './games.js';

export const VIEWS = [
  { id: 'latest', name: 'Latest' },
  { id: 'average', name: 'Average' },
  { id: 'wins', name: 'Wins' },
  { id: 'streak', name: 'Streak' },
];

function dir(game) {
  return game.better === 'high' ? -1 : 1;
}

export function latestOrd(scores) {
  return scores.reduce((m, s) => Math.max(m, s.ord), -Infinity);
}

export function currentStreak(playerScores, newest) {
  const won = new Set(playerScores.filter((s) => s.win).map((s) => s.ord));
  let start = won.has(newest) ? newest : newest - 1;
  let n = 0;
  while (won.has(start - n)) n++;
  return n;
}

function fmtAverage(game, avg) {
  if (game.fmtAvg) return game.fmtAvg(avg);
  if (Math.abs(avg) >= 100) return Math.round(avg).toLocaleString();
  return avg.toFixed(1);
}

// One cell: { text, sort, title }. Lower sort = better. sort is null when there is nothing to show.
export function cell(view, game, playerScores, gameScores) {
  const empty = { text: '—', sort: null, title: 'Not played' };
  if (!playerScores.length) return empty;

  if (view === 'latest') {
    const newest = latestOrd(gameScores);
    const s = playerScores.find((x) => x.ord === newest);
    if (!s) return { ...empty, title: `Hasn't logged ${gameScores.find((x) => x.ord === newest)?.label ?? 'it'} yet` };
    // Wins always rank above losses; then by the score in the game's own direction.
    const sort = (s.win ? 0 : 1e9) + (s.value == null ? 1e8 : dir(game) * s.value);
    return { text: game.fmt(s.value, s.win), sort, title: s.label };
  }

  if (view === 'average') {
    const vals = playerScores.map((s) => s.value).filter((v) => v != null);
    if (!vals.length) return empty;
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    return { text: fmtAverage(game, avg), sort: dir(game) * avg, title: `Over ${vals.length} puzzle${vals.length === 1 ? '' : 's'}` };
  }

  if (view === 'wins') {
    const wins = playerScores.filter((s) => s.win).length;
    return { text: `${wins}/${playerScores.length}`, sort: -wins, title: `${wins} solved of ${playerScores.length} logged` };
  }

  if (view === 'streak') {
    const n = currentStreak(playerScores, latestOrd(gameScores));
    return { text: String(n), sort: n ? -n : null, title: `${n} in a row` };
  }
  return empty;
}

// Build the whole table. Returns { columns, rows } where each row has a cell per game and
// each cell has .best = true if it ties for the best value in its column.
export function buildTable(view, scores, users, gameIds) {
  const byGame = {};
  for (const s of scores) {
    if (!GAME_BY_ID[s.game] || !users[s.uid]) continue;
    (byGame[s.game] ||= []).push(s);
  }
  const columns = gameIds.map((id) => {
    const g = GAME_BY_ID[id];
    const gs = byGame[id] || [];
    const newest = gs.length ? gs.find((x) => x.ord === latestOrd(gs)).label : null;
    return { id, name: g.name, unit: g.unit, url: g.url, newest };
  });

  const rows = Object.entries(users).map(([uid, name]) => ({
    uid, name,
    cells: gameIds.map((id) => {
      const gs = byGame[id] || [];
      return cell(view, GAME_BY_ID[id], gs.filter((s) => s.uid === uid), gs);
    }),
  }));

  // Mark the best cell(s) in each column.
  gameIds.forEach((_, i) => {
    const sorts = rows.map((r) => r.cells[i].sort).filter((v) => v != null);
    if (!sorts.length) return;
    const best = Math.min(...sorts);
    rows.forEach((r) => { if (r.cells[i].sort === best) r.cells[i].best = true; });
  });

  // Players with the most best cells first, then alphabetical.
  rows.forEach((r) => { r.bestCount = r.cells.filter((c) => c.best).length; });
  rows.sort((a, b) => b.bestCount - a.bestCount || a.name.localeCompare(b.name));
  return { columns, rows };
}
