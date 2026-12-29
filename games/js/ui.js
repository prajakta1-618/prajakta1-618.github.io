// ui.js — small helpers shared by the pages: element builder, nav bar, and the "members only" gate.
import { auth, db, onAuthStateChanged, signOut, doc, getDoc } from './firebase.js';

// el('p', {class: 'x'}, 'text', child) — always sets text with textContent, so names and pasted
// text from friends can never inject HTML into the page.
export function el(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    n.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return n;
}

export function nav(active, name) {
  const link = (href, label) => el('a', { href, 'aria-current': active === href ? 'page' : null }, label);
  return el('nav', { class: 'topbar' },
    el('a', { class: 'brand', href: 'dashboard.html' }, 'Daily scorecard'),
    el('div', { class: 'links' },
      link('dashboard.html', 'My games'),
      link('leaderboard.html', 'Leaderboard'),
      el('span', { class: 'who' }, name),
      el('button', { class: 'linkish', onclick: () => signOut(auth).then(() => location.replace('index.html')) }, 'Sign out'),
    ),
  );
}

// Resolves with { user, name } for signed-in members. Anyone else is sent to the sign-in page.
export function requireMember() {
  return new Promise((resolve) => {
    onAuthStateChanged(auth, async (user) => {
      if (!user) return location.replace('index.html');
      try {
        const snap = await getDoc(doc(db, 'users', user.uid));
        if (!snap.exists()) return location.replace('index.html?join');
        resolve({ user, name: snap.data().name });
      } catch {
        location.replace('index.html?join');
      }
    });
  });
}
