// games.js — the list of games, how to read each game's share text, and how to show scores.
// This file has no Firebase or page code in it, so it can be tested on its own with Node.
//
// To add a game: copy one entry in GAMES, give it a new id, and write its parse().
// To remove a game: delete its entry. Old scores stay in the database but stop showing.
//
// Every parse(text) returns either null (text didn't match) or:
//   { ord, label, value, win }
//   ord   – integer that orders puzzles. Puzzle number, or days since 1970 for date-based games.
//           Same ord = same puzzle, which is how friends in different time zones line up.
//   label – what to show for that puzzle, e.g. "#1758" or "Dec 28".
//   value – the score as a number (or null if the game gives none, e.g. a Travle loss).
//   win   – true if solved.

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

// Turn keycap emoji (5️⃣) into plain digits and 🔟 into 10, so regexes can read them.
export function deKeycap(s) {
  return s.replace(/(\d)\uFE0F?\u20E3/g, '$1').replace(/\u{1F51F}/gu, '10');
}

export function dayOrd(y, m, d) {
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}

export function ordToLabel(ord) {
  const dt = new Date(ord * 86400000);
  return `${MONTHS[dt.getUTCMonth()][0].toUpperCase()}${MONTHS[dt.getUTCMonth()].slice(1)} ${dt.getUTCDate()}`;
}

// Today in the player's own time zone, for games whose share text has no puzzle number or date.
export function todayOrd(now = new Date()) {
  return dayOrd(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

const num = (s) => Number(String(s).replace(/,/g, ''));

// Read board results one emoji at a time: keycap digits, 🔟, clock faces 🕚🕛🕐 (11–13), and 🟥 (missed board → null).
const CLOCKS = { '\u{1F55A}': 11, '\u{1F55B}': 12, '\u{1F550}': 13 };
function boardCells(line) {
  const out = [];
  for (const m of line.matchAll(/(\d)\uFE0F?\u20E3|\u{1F51F}|[\u{1F55A}\u{1F55B}\u{1F550}]|\u{1F7E5}/gu)) {
    if (m[1]) out.push(Number(m[1]));
    else if (m[0] === '\u{1F51F}') out.push(10);
    else if (m[0] === '\u{1F7E5}') out.push(null);
    else out.push(CLOCKS[m[0]]);
  }
  return out;
}
const boards = (v, win) => (win ? `${v}` : `${v} ✗`);

// "x/6"-style games: fewer guesses is better, a loss (X) counts as one more than the maximum.
function slashParser(regex, max) {
  return (text) => {
    const m = text.match(regex);
    if (!m) return null;
    const lost = m[2].toUpperCase() === 'X';
    return { ord: Number(m[1]), label: `#${m[1]}`, value: lost ? max + 1 : Number(m[2]), win: !lost };
  };
}

const guesses = (max) => (v, win) => (win ? `${v}/${max}` : `X/${max}`);
const plain = (v, win) => (win ? `${v}` : `X`);

function formatTime(sec) {
  if (sec == null) return '—';
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const GROUPS = ['Word', 'Number', 'Geography', 'Trivia', 'Mystery'];

export const GAMES = [
  // ---------- Word ----------
  {
    id: 'wordle', name: 'Wordle', group: 'Word',
    url: 'https://www.nytimes.com/games/wordle/index.html',
    unit: 'guesses', better: 'low',
    example: 'Wordle 2,020 4/6',
    // First line is "Wordle <puzzle number> <guesses>/6". The number can contain commas.
    // A loss (X/6) counts as 7. A trailing * (hard mode) is ignored.
    parse(text) {
      const m = text.match(/\bWordle\s+([\d,]+)\s+([1-6X])\s*\/\s*6/i);
      if (!m) return null;
      const n = Number(m[1].replace(/,/g, ''));
      const lost = m[2].toUpperCase() === 'X';
      return { ord: n, label: `#${n}`, value: lost ? 7 : Number(m[2]), win: !lost };
    },
    fmt: guesses(6),
  },
  {
    id: 'quordle', name: 'Quordle', group: 'Word',
    url: 'https://www.merriam-webster.com/games/quordle/',
    unit: 'total guesses', better: 'low',
    example: 'Daily Quordle 1234\n6️⃣5️⃣\n🟥8️⃣',
    // Sum of the four boards; a missed board (🟥) counts as 10, one past the 9-guess limit.
    parse(text) {
      const m = text.match(/Daily Quordle\s+#?(\d+)\s*\n([^\n]*)\n([^\n]*)/i);
      if (!m) return null;
      const cells = boardCells(m[2] + m[3]);
      if (cells.length !== 4) return null;
      const value = cells.reduce((a, c) => a + (c == null ? 10 : c), 0);
      return { ord: Number(m[1]), label: `#${m[1]}`, value, win: !cells.includes(null) };
    },
    fmt: boards,
  },
  {
    id: 'octordle', name: 'Octordle', group: 'Word',
    url: 'https://octordle.com/',
    unit: 'score', better: 'low',
    example: 'Daily Octordle #1795\n4️⃣5️⃣\n8️⃣🕐\n🟥🕛\n🕚9️⃣\nScore: 76',
    // Octordle prints its own "Score:" (sum of guesses; a miss counts 14). Clock emoji = 11, 12, 13.
    parse(text) {
      const head = text.match(/Daily Octordle\s+#?(\d+)/i);
      if (!head) return null;
      const rows = text.slice(head.index + head[0].length).split('\n').filter((l) => l.trim()).slice(0, 4).join(' ');
      const cells = boardCells(rows);
      const s = text.match(/Score:\s*(\d+)/i);
      if (!s && cells.length !== 8) return null;
      const value = s ? Number(s[1]) : cells.reduce((a, c) => a + (c == null ? 14 : c), 0);
      return { ord: Number(head[1]), label: `#${head[1]}`, value, win: !cells.includes(null) };
    },
    fmt: boards,
  },
  {
    id: 'connections', name: 'Connections', group: 'Word',
    url: 'https://www.nytimes.com/games/connections',
    unit: 'mistakes', better: 'low',
    example: 'Connections\nPuzzle #567\n🟨🟨🟨🟨\n🟩🟦🟩🟩\n🟩🟩🟩🟩\n🟦🟦🟦🟦\n🟪🟪🟪🟪',
    // Each line of 4 squares is one guess. A one-colour line is a solved group, anything else is a mistake.
    parse(text) {
      const m = text.match(/Connections\s*\n?\s*Puzzle\s*#?\s*(\d+)/i);
      if (!m) return null;
      const rows = text.split('\n')
        .map((l) => l.match(/[\u{1F7E8}\u{1F7E9}\u{1F7E6}\u{1F7EA}]/gu))
        .filter((r) => r && r.length === 4);
      if (!rows.length) return null;
      const solved = rows.filter((r) => r.every((c) => c === r[0])).length;
      const mistakes = rows.length - solved;
      return { ord: Number(m[1]), label: `#${m[1]}`, value: mistakes, win: solved === 4 };
    },
    fmt: plain,
  },
  {
    id: 'waffle', name: 'Waffle', group: 'Word',
    url: 'https://wafflegame.net/daily',
    unit: 'stars', better: 'high',
    example: '#waffle1234 3/5',
    parse(text) {
      const m = text.match(/#waffle\s*#?(\d+)\s+([0-5X])\s*\/\s*5/i);
      if (!m) return null;
      const lost = m[2].toUpperCase() === 'X';
      return { ord: Number(m[1]), label: `#${m[1]}`, value: lost ? 0 : Number(m[2]), win: !lost };
    },
    fmt: (v, win) => (win ? `${v}★` : 'X'),
  },

  // ---------- Number ----------
  {
    id: 'nerdle', name: 'Nerdle', group: 'Number',
    url: 'https://nerdlegame.com/',
    unit: 'guesses', better: 'low',
    example: 'nerdlegame 1805 4/6',
    parse: slashParser(/nerdlegame\s+#?(\d+)\s+([1-6X])\s*\/\s*6/i, 6),
    fmt: guesses(6),
  },

  // ---------- Geography ----------
  {
    id: 'worldle', name: 'Worldle', group: 'Geography',
    url: 'https://worldle.teuteuf.fr/',
    unit: 'guesses', better: 'low',
    example: '#Worldle #1234 (28.12.2026) 3/6 (100%)',
    parse: slashParser(/#Worldle\s+#(\d+).*?([1-6X])\s*\/\s*6/i, 6),
    fmt: guesses(6),
  },
  {
    id: 'globle', name: 'Globle', group: 'Geography',
    url: 'https://globle-game.com/',
    unit: 'guesses', better: 'low',
    example: '🌎 Dec 28, 2026 🌍\n🔥 1 | Avg. Guesses: 14\n⬜🟨🟨⬜🟨🟧🟧🟧\n🟥🟧🟧🟥🟧🟩 = 14',
    // Globle has no puzzle number, so the date in the text is the key. Score is the "= N" at the end.
    parse(text) {
      const d = text.match(/([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),\s*(\d{4})/);
      const g = [...text.matchAll(/=\s*(\d+)/g)].pop();
      if (!d || !g || !/globle|🌎|🌍/i.test(text)) return null;
      const mon = MONTHS.indexOf(d[1].toLowerCase()) + 1;
      if (!mon) return null;
      const ord = dayOrd(Number(d[3]), mon, Number(d[2]));
      return { ord, label: ordToLabel(ord), value: Number(g[1]), win: true };
    },
    fmt: plain,
  },
  {
    id: 'tradle', name: 'Tradle', group: 'Geography',
    url: 'https://tradle.net/',
    unit: 'guesses', better: 'low',
    example: '#Tradle #1758 6/6',
    parse: slashParser(/#Tradle\s+#(\d+)\s+([1-6X])\s*\/\s*6/i, 6),
    fmt: guesses(6),
  },
  {
    id: 'flagle', name: 'Flagle', group: 'Geography',
    url: 'https://www.flagle.io/',
    unit: 'guesses', better: 'low',
    example: '#Flagle #1771 (28.12.2026) X/6',
    parse: slashParser(/#Flagle\s+#(\d+).*?([1-6X])\s*\/\s*6/i, 6),
    fmt: guesses(6),
  },
  {
    id: 'travle', name: 'Travle', group: 'Geography',
    url: 'https://travle.earth/',
    unit: 'extra guesses', better: 'low',
    example: '#travle #123 +2',
    // Format not yet confirmed with a real sample. Win: "+N" extra guesses. Loss: "(N away)".
    parse(text) {
      const m = text.match(/#travle\s+#(\d+)\s+(?:\+(\d+)|\((\d+)\s*away\))/i);
      if (!m) return null;
      if (m[2] != null) return { ord: Number(m[1]), label: `#${m[1]}`, value: Number(m[2]), win: true };
      return { ord: Number(m[1]), label: `#${m[1]}`, value: null, win: false };
    },
    fmt: (v, win) => (win ? `+${v}` : 'X'),
  },
  {
    id: 'timeguessr', name: 'TimeGuessr', group: 'Geography',
    url: 'https://timeguessr.com/',
    unit: 'points', better: 'high',
    example: 'TimeGuessr #987 32,469/50,000',
    // Format not yet confirmed with a real sample.
    parse(text) {
      const m = text.match(/TimeGuessr\s+#(\d+)\s+([\d,]+)\s*\/\s*50,?000/i);
      if (!m) return null;
      return { ord: Number(m[1]), label: `#${m[1]}`, value: num(m[2]), win: true };
    },
    fmt: (v) => Number(v).toLocaleString(),
  },
  {
    id: 'farflung', name: 'Farflung', group: 'Geography',
    url: 'https://farflung.game/',
    unit: 'km', better: 'high',
    example: 'Farflung #85 · 110/500 km',
    parse(text) {
      const m = text.match(/Farflung\s+#(\d+)\D+?([\d,]+)\s*\/\s*[\d,]+\s*km/i);
      if (!m) return null;
      return { ord: Number(m[1]), label: `#${m[1]}`, value: num(m[2]), win: true };
    },
    fmt: (v) => `${Number(v).toLocaleString()}`,
  },

  // ---------- Trivia ----------
  {
    id: 'krillion', name: 'Krillion', group: 'Trivia',
    url: 'https://krillion.io/',
    unit: 'points', better: 'high', manual: true,
    example: '(paste your share text, or type your points)',
    // Share format not confirmed yet. Tries to find "<number> pts/points" and otherwise asks for manual entry.
    // Keyed by the player's local date until we know the real format.
    parse(text) {
      if (!/krill/i.test(text)) return null;
      const p = text.match(/([\d,]+)\s*(?:pts|points)/i);
      if (!p) return null;
      const ord = todayOrd();
      return { ord, label: ordToLabel(ord), value: num(p[1]), win: true };
    },
    fmt: (v) => `${v}`,
  },
  {
    id: 'minellion', name: 'Minellion', group: 'Trivia',
    url: 'https://minellion.io/',
    unit: 'points', better: 'high', manual: true,
    example: '(paste your share text, or type your points)',
    parse(text) {
      if (!/minellion/i.test(text)) return null;
      const p = text.match(/([\d,]+)\s*(?:pts|points)/i);
      if (!p) return null;
      const ord = todayOrd();
      return { ord, label: ordToLabel(ord), value: num(p[1]), win: true };
    },
    fmt: (v) => `${v}`,
  },

  // ---------- Mystery ----------
  {
    id: 'murdle', name: 'Murdle', group: 'Mystery',
    url: 'https://murdle.com/',
    unit: 'time', better: 'low',
    example: 'Murdle for 12/28/2026\n\n👤🔪🏡     🕰️\n✅✅✅     5️⃣:2️⃣0️⃣',
    // Keyed by date. Solved if there are no ❌. Score is the solve time in seconds (lower is better).
    parse(text) {
      const d = text.match(/Murdle for\s+(\d{1,2})\/(\d{1,2})\/(\d{4})/i);
      if (!d) return null;
      const t = deKeycap(text);
      const time = t.match(/(\d+):(\d{2})/);
      const wrong = /\u274C/u.test(text);
      const right = (text.match(/\u2705/gu) || []).length;
      if (!time && !right) return null;
      const ord = dayOrd(Number(d[3]), Number(d[1]), Number(d[2]));
      const value = time ? Number(time[1]) * 60 + Number(time[2]) : null;
      return { ord, label: ordToLabel(ord), value, win: !wrong };
    },
    fmt: (v, win) => (win ? formatTime(v) : `✗ ${formatTime(v)}`),
    fmtAvg: formatTime,
  },
];

export const GAME_BY_ID = Object.fromEntries(GAMES.map((g) => [g.id, g]));

// Build a score from a typed number, for games that allow manual entry.
export function manualScore(game, value) {
  const v = Number(value);
  if (!Number.isFinite(v) || v < 0) return null;
  const ord = todayOrd();
  return { ord, label: ordToLabel(ord), value: v, win: true };
}

// Try the given game first; if that fails, see if the text belongs to another game.
export function parseShare(gameId, text) {
  const own = GAME_BY_ID[gameId]?.parse(text);
  if (own) return { gameId, score: own };
  for (const g of GAMES) {
    if (g.id === gameId) continue;
    const s = g.parse(text);
    if (s) return { gameId: g.id, score: s, wrongBox: true };
  }
  return null;
}
