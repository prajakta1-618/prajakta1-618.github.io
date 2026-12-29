// dashboard.js — the paste box, the list of games with Play links, and each game's last logged result.
import { db, doc, getDoc, setDoc, collection, getDocs, query, where, serverTimestamp } from './firebase.js';
import { GAMES, GROUPS, GAME_BY_ID, parseShare, manualScore } from './games.js';
import { el, nav, requireMember } from './ui.js';

const { user, name } = await requireMember();
document.getElementById('nav').replaceWith(nav('dashboard.html', name));

const msg = document.getElementById('msg');
const share = document.getElementById('share');
const mine = {}; // gameId -> newest score this player logged

function say(text, kind = '') {
  msg.textContent = text;
  msg.className = `msg ${kind}`;
}

async function save(gameId, score, raw) {
  // One document per player, game and puzzle. Pasting the same puzzle again overwrites it.
  const ref = doc(db, 'scores', `${user.uid}_${gameId}_${score.ord}`);
  const existed = (await getDoc(ref)).exists();
  await setDoc(ref, {
    uid: user.uid, game: gameId, ord: score.ord, label: score.label,
    value: score.value, win: score.win, raw: raw.slice(0, 1500), ts: serverTimestamp(),
  });
  if (!mine[gameId] || score.ord >= mine[gameId].ord) mine[gameId] = score;
  renderGames();
  const g = GAME_BY_ID[gameId];
  return `${existed ? 'Updated' : 'Logged'} ${g.name} ${score.label}: ${g.fmt(score.value, score.win)}`;
}

document.getElementById('log').addEventListener('click', async () => {
  const text = share.value.trim();
  if (!text) return say('Paste a result first.', 'error');
  const hit = parseShare(null, text);
  if (!hit) {
    return say('That text doesn\u2019t match any game on the list. Paste the whole thing from the game\u2019s Share button, or type points next to Krillion or Minellion below.', 'error');
  }
  try {
    say(await save(hit.gameId, hit.score, text), 'ok');
    share.value = '';
  } catch (e) {
    say(`Couldn\u2019t save (${e.code || e.message}).`, 'error');
  }
});

function gameRow(g) {
  const last = mine[g.id];
  const status = last
    ? el('span', { class: 'status done' }, `${last.label}: ${g.fmt(last.value, last.win)}`)
    : el('span', { class: 'status' }, 'Nothing logged yet');

  let manual = null;
  if (g.manual) {
    const input = el('input', { type: 'number', min: '0', inputmode: 'numeric', placeholder: 'Points', 'aria-label': `${g.name} points for today` });
    manual = el('span', { class: 'manual' }, input,
      el('button', {
        class: 'btn-small',
        onclick: async () => {
          const s = manualScore(g, input.value);
          if (!s) return say(`Type your ${g.name} points as a number.`, 'error');
          try { say(await save(g.id, s, `manual: ${input.value}`), 'ok'); } catch (e) { say(`Couldn\u2019t save (${e.code || e.message}).`, 'error'); }
        },
      }, 'Log'));
  }

  return el('li', { class: 'game' },
    el('span', { class: 'gname' }, g.name, el('span', { class: 'unit' }, g.unit)),
    status,
    manual,
    el('a', { class: 'play', href: g.url, target: '_blank', rel: 'noopener' }, 'Play'),
  );
}

function renderGames() {
  const root = document.getElementById('games');
  root.replaceChildren(...GROUPS.map((grp) => {
    const list = GAMES.filter((g) => g.group === grp);
    if (!list.length) return null;
    return el('div', { class: 'group' }, el('h2', {}, grp), el('ul', {}, list.map(gameRow)));
  }).filter(Boolean));
}

renderGames();
try {
  const snap = await getDocs(query(collection(db, 'scores'), where('uid', '==', user.uid)));
  snap.forEach((d) => {
    const s = d.data();
    if (!mine[s.game] || s.ord > mine[s.game].ord) mine[s.game] = s;
  });
  renderGames();
} catch (e) {
  say(`Couldn\u2019t load your scores (${e.code || e.message}).`, 'error');
}
