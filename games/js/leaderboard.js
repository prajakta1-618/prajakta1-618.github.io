// leaderboard.js — loads every member and every score once, then redraws the table locally
// when the view toggle changes (so switching views costs no extra database reads).
import { db, collection, getDocs } from './firebase.js';
import { GAMES } from './games.js';
import { VIEWS, buildTable } from './scoring.js';
import { el, nav, requireMember } from './ui.js';

const { user, name } = await requireMember();
document.getElementById('nav').replaceWith(nav('leaderboard.html', name));

const EXPLAIN = {
  latest: 'Each game\u2019s newest puzzle that anyone has logged. Circled = best result.',
  average: 'Mean score over every puzzle logged. Losses count where the game gives a number (e.g. X/6 counts as 7).',
  wins: 'Puzzles solved out of puzzles logged.',
  streak: 'Current run of solved puzzles in a row. Not broken yet if you haven\u2019t played the newest one.',
};

let view = new URLSearchParams(location.search).get('view');
if (!VIEWS.some((v) => v.id === view)) view = 'latest';
let users = {};
let scores = [];

function renderViews() {
  const root = document.getElementById('views');
  root.replaceChildren(...VIEWS.map((v) => el('button', {
    role: 'radio', 'aria-checked': String(v.id === view),
    onclick: () => { view = v.id; history.replaceState(null, '', `?view=${v.id}`); renderViews(); render(); },
  }, v.name)));
}

function render() {
  document.getElementById('explain').textContent = EXPLAIN[view];
  const ids = GAMES.map((g) => g.id);
  const { columns, rows } = buildTable(view, scores, users, ids);

  const head = el('tr', {},
    el('th', { scope: 'col', class: 'player' }, 'Player'),
    columns.map((c) => el('th', { scope: 'col' },
      el('a', { href: c.url, target: '_blank', rel: 'noopener' }, c.name),
      el('span', { class: 'unit' }, view === 'latest' && c.newest ? `${c.newest}, ${c.unit}` : c.unit))));

  const body = rows.map((r) => el('tr', { class: r.uid === user.uid ? 'me' : null },
    el('th', { scope: 'row', class: 'player' }, r.name),
    r.cells.map((c) => el('td', { title: c.title, class: c.sort == null ? 'empty' : null },
      c.best ? el('span', { class: 'best' }, c.text) : c.text))));

  document.getElementById('board').replaceChildren(el('thead', {}, head), el('tbody', {}, body));
}

renderViews();
try {
  const [u, s] = await Promise.all([getDocs(collection(db, 'users')), getDocs(collection(db, 'scores'))]);
  u.forEach((d) => { users[d.id] = d.data().name; });
  scores = s.docs.map((d) => d.data());
  render();
} catch (e) {
  document.getElementById('msg').textContent = `Couldn\u2019t load the leaderboard (${e.code || e.message}).`;
}
