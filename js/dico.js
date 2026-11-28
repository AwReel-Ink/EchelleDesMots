// Accès au dictionnaire (généré dans words.js par outils/construire-dico.py)
import { MOTS, COURANTS } from './words.js';

const sets = {}, lists = {}, common = {};
export const list = len => lists[len] || (lists[len] = MOTS[len] ? MOTS[len].split(' ').filter(Boolean) : []);
export const set = len => sets[len] || (sets[len] = new Set(list(len)));
export const courants = len => common[len] || (common[len] = COURANTS[len] ? COURANTS[len].split(' ').filter(Boolean) : []);
// Dictionnaire + mots acceptés par l'équipe pendant la partie
export function withExtra(len, extra) {
  const b = set(len); if (!extra || !extra.length) return b;
  const s = new Set(b); for (const w of extra) if (w.length === len) s.add(w); return s;
}
export const has = w => set(w.length).has(w);

// Hasard cryptographique, sans biais
export function randInt(n) {
  const a = new Uint32Array(1), lim = Math.floor(0x100000000 / n) * n;
  do crypto.getRandomValues(a); while (a[0] >= lim);
  return a[0] % n;
}
export function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) { const j = randInt(i + 1); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr;
}
export const pick = arr => arr[randInt(arr.length)];
