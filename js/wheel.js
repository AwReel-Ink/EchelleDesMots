// Roue des mots : les lettres d'un mot courant sont disposées en cercle ; il faut trouver
// un certain nombre de mots (3 lettres et plus) écrits avec ces lettres.
import * as D from './dico.js';

// Nombre de mots à trouver selon la longueur du mot de la roue et la difficulté
export const NEED = {
  facile: { 4: 2, 5: 3, 6: 4, 7: 5 },
  moyen: { 4: 3, 5: 5, 6: 6, 7: 8 },
  difficile: { 4: 4, 5: 7, 6: 9, 7: 12 }
};
const code = ch => ch.charCodeAt(0) - 97;
function counts(w) { const c = new Uint8Array(26); for (const ch of w) c[code(ch)]++; return c; }
function mask(w) { let m = 0; for (const ch of w) m |= 1 << code(ch); return m; }
export function fits(w, cnt) {
  const c = cnt.slice();
  for (const ch of w) if (--c[code(ch)] < 0) return false;
  return true;
}
// Tous les mots du dictionnaire (3 lettres et plus) que l'on peut écrire avec ces lettres
const cache = new Map();
export function subwords(letters) {
  const key = [...letters].sort().join(''); if (cache.has(key)) return cache.get(key);
  const cnt = counts(key), m = mask(key), out = [];
  for (let L = 3; L <= key.length; L++) for (const w of D.list(L)) {
    if ((mask(w) & ~m) === 0 && fits(w, cnt)) out.push(w);
  }
  if (cache.size > 50) cache.clear();
  cache.set(key, out); return out;
}

export function create(len, diff) {
  const want = (NEED[diff] || NEED.moyen)[len] || 3;
  const cands = D.shuffle(D.courants(len).slice());
  let best = null;
  for (const base of cands.slice(0, 80)) {
    const words = subwords(base);
    if (!best || words.length > best.words.length) best = { base, words };
    if (words.length >= want + 1) { best = { base, words }; break; }
  }
  if (!best) return null;
  return {
    len, letters: D.shuffle([...best.base]),
    need: Math.max(1, Math.min(want, best.words.length)), total: best.words.length,
    found: [], hint: { t: '' }
  };
}

// Vérifie un mot proposé : {err} ou {ok}
export function check(st, w) {
  if (!w || w.length < 3) return { err: 'Il faut au moins 3 lettres.' };
  if (w.length > st.letters.length) return { err: 'Trop de lettres.' };
  if (!fits(w, counts(st.letters.join('')))) return { err: `« ${w.toUpperCase()} » utilise des lettres qui ne sont pas dans la roue.` };
  if (st.found.some(f => f.w === w)) return { err: `« ${w.toUpperCase()} » a déjà été trouvé.` };
  if (!D.has(w)) return { err: `« ${w.toUpperCase()} » n'est pas dans le dictionnaire.` };
  return { ok: true };
}

// Indice : la première lettre (puis une lettre de plus à chaque indice) d'un mot pas encore trouvé
export function hint(st) {
  const left = subwords(st.letters.join('')).filter(w => !st.found.some(f => f.w === w));
  if (!left.length) return { err: 'Tous les mots ont été trouvés !' };
  const shown = st.hint.t.replace(/_/g, '');
  let w = st.hint.t ? left.find(x => x.length === st.hint.t.length && x.startsWith(shown)) : null, n = shown.length + 1;
  if (!w) { left.sort((a, b) => a.length - b.length); w = left[0]; n = 1; }
  if (n >= w.length) return { msg: `Indice : le mot est ${w.toUpperCase()} !`, t: w };
  const t = w.slice(0, n) + '_'.repeat(w.length - n);
  return { msg: `Indice : un mot de ${w.length} lettres commence par ${w.slice(0, n).toUpperCase()}…`, t };
}

export function validState(s) {
  const W = (x, a, b) => typeof x === 'string' && new RegExp(`^[a-z]{${a},${b}}$`).test(x);
  return Array.isArray(s.letters) && s.letters.length >= 4 && s.letters.length <= 7 && s.letters.every(l => W(l, 1, 1)) &&
    Number.isInteger(s.need) && Number.isInteger(s.total) && Array.isArray(s.found) && s.found.length <= 200 &&
    s.found.every(f => f && W(f.w, 3, 7) && Number.isInteger(f.p) && f.p >= -1 && f.p < s.players.length) &&
    s.hint && typeof s.hint.t === 'string' && /^[a-z_]{0,7}$/.test(s.hint.t);
}
