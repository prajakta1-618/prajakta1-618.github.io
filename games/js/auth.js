// auth.js — sign in, create account (with invite code), password reset, and the "join" step
// for someone who has a login but no membership yet (e.g. they mistyped the invite code).
import {
  auth, db, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendPasswordResetEmail, signOut, doc, getDoc, setDoc, serverTimestamp,
} from './firebase.js';

const form = document.getElementById('form');
const msg = document.getElementById('msg');
const submit = document.getElementById('submit');
const tabs = document.querySelectorAll('[role=tab]');
let mode = 'signin';
let busy = false; // true while a submit is in flight, so the auth listener doesn't switch screens mid-signup
const f = form.elements;

const LABELS = { signin: 'Sign in', signup: 'Create account', reset: 'Send reset link', join: 'Join' };

function setMode(m) {
  mode = m;
  document.querySelectorAll('[data-for]').forEach((n) => {
    n.hidden = !n.dataset.for.split(' ').includes(m);
  });
  tabs.forEach((t) => t.setAttribute('aria-selected', String(t.dataset.mode === m)));
  document.querySelector('.tabs').hidden = m === 'join';
  f.password.autocomplete = m === 'signup' ? 'new-password' : 'current-password';
  f.email.placeholder = m === 'signup' ? 'preferably a burner email (that you can still check)' : '';
  submit.textContent = LABELS[m];
  say('');
}

function say(text, kind = '') {
  msg.textContent = text;
  msg.className = `msg ${kind}`;
}

const ERRORS = {
  'auth/invalid-credential': 'That email and password don\u2019t match an account.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/email-already-in-use': 'An account with this email already exists. Sign in instead.',
  'auth/weak-password': 'Use a password with at least 6 characters.',
  'auth/missing-password': 'Enter your password.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.',
  'auth/network-request-failed': 'Can\u2019t reach the server. Check your connection.',
  'permission-denied': 'That invite code doesn\u2019t match. Check it and try again.',
};
const explain = (e) => ERRORS[e.code] || `Something went wrong (${e.code || e.message}).`;

// Writing users/{uid} is what makes someone a member. The database rules only allow the write
// when the invite field equals the code stored in config/invite, which nobody can read.
async function join(user, name, invite) {
  await setDoc(doc(db, 'users', user.uid), { name, invite, joined: serverTimestamp() });
}

form.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const name = f.displayName.value.trim();
  const email = f.email.value.replace(/[\s\u200B-\u200D\uFEFF]/g, '');
  const password = f.password.value;
  const invite = f.invite.value.trim();

  if ((mode === 'signup' || mode === 'join') && (!name || !invite)) {
    return say('Enter a display name and the invite code.', 'error');
  }
  submit.disabled = true;
  busy = true;
  try {
    if (mode === 'signin') {
      const { user } = await signInWithEmailAndPassword(auth, email, password);
      const snap = await getDoc(doc(db, 'users', user.uid)).catch(() => null);
      if (snap?.exists()) location.replace('dashboard.html');
      else setMode('join');
    } else if (mode === 'signup') {
      const { user } = await createUserWithEmailAndPassword(auth, email, password);
      try {
        await join(user, name, invite);
        location.replace('dashboard.html');
      } catch (e) {
        await user.delete().catch(() => signOut(auth)); // don't leave a login with no membership behind
        throw e;
      }
    } else if (mode === 'join') {
      await join(auth.currentUser, name, invite);
      location.replace('dashboard.html');
    } else if (mode === 'reset') {
      await sendPasswordResetEmail(auth, email);
      say('If that email has an account, a reset link is on its way. Check your spam folder too.', 'ok');
    }
  } catch (e) {
    say(explain(e), 'error');
  } finally {
    submit.disabled = false;
    busy = false;
  }
});

tabs.forEach((t) => t.addEventListener('click', () => setMode(t.dataset.mode)));
document.getElementById('toReset').addEventListener('click', () => setMode('reset'));
document.getElementById('toSignin').addEventListener('click', () => setMode('signin'));

// Already signed in? Skip straight ahead.
const wantsJoin = new URLSearchParams(location.search).has('join');
onAuthStateChanged(auth, async (user) => {
  if (busy) return;
  if (!user) return;
  const snap = await getDoc(doc(db, 'users', user.uid)).catch(() => null);
  if (snap?.exists()) location.replace('dashboard.html');
  else if (wantsJoin || mode === 'signin') setMode('join');
});
setMode('signin');
