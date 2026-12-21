const listeners = [];
export function getAuth(app) { return { app, currentUser: null }; }
export async function signInAnonymously(auth) {
  auth.currentUser = { uid: 'anon_' + Math.random().toString(36).slice(2, 9), isAnonymous: true };
  listeners.forEach(f => f(auth.currentUser));
  return { user: auth.currentUser };
}
export async function signInWithCustomToken(auth) { return signInAnonymously(auth); }
export function onAuthStateChanged(auth, cb) { listeners.push(cb); setTimeout(() => cb(auth.currentUser), 0); return () => {}; }
export class GoogleAuthProvider {}
export async function signInWithPopup() { throw Object.assign(new Error('popup'), { code: 'auth/popup-closed-by-user' }); }
export async function signOut(auth) { auth.currentUser = null; }
