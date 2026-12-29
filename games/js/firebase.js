// firebase.js — loads the Firebase SDK straight from Google's CDN (no npm, no build step)
// and re-exports the few functions the pages use. To upgrade, change the version in the three URLs.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendPasswordResetEmail, signOut,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {
  getFirestore, doc, getDoc, setDoc, collection, getDocs, query, where, serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

export {
  onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendPasswordResetEmail, signOut,
  doc, getDoc, setDoc, collection, getDocs, query, where, serverTimestamp,
};
