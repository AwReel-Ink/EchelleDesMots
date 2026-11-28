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

// Choisit la roue et les mots à trouver (les « cases »). Les mots à trouver sont secrets : seul
// l'hôte (ou le téléphone en local) les connaît ; les invités ne reçoivent que leurs longueurs.
export function create(len, diff) {
  const want = (NEED[diff] || NEED.moyen)[len] || 3;
  const cands = D.shuffle(D.courants(len).slice());
  let best = null;
  for (const base of cands.slice(0, 80)) {
    const words = subwords(base), common = words.filter(x => D.courants(x.length).includes(x));
    const score = Math.min(common.length, want + 1) * 100 + words.length;
    if (!best || score > best.score) best = { base, words, common, score };
    if (common.length >= want) break;
  }
  if (!best) return null;
  // le mot de la roue, puis des mots courants de longueurs variées, puis (si besoin) d'autres mots
  const pool = D.shuffle(best.common.filter(x => x !== best.base));
  const byLen = {}; for (const x of pool) (byLen[x.length] = byLen[x.length] || []).push(x);
  const targets = [best.base];
  while (targets.length < want) {
    const lens = Object.keys(byLen).filter(k => byLen[k].length);
    if (!lens.length) break;
    for (const k of lens) if (targets.length < want && byLen[k].length) targets.push(byLen[k].pop());
  }
  for (const x of D.shuffle(best.words.slice())) if (targets.length < want && !targets.includes(x)) targets.push(x);
  targets.sort((a, b) => a.length - b.length || (a < b ? -1 : 1));
  return {
    secret: targets,
    state: { len, letters: D.shuffle([...best.base]), slots: targets.map(x => x.length), total: best.words.length, found: [], hint: { s: -1, t: '' }, answers: [] }
  };
}
// Case libre où ce mot doit aller (-1 : mot bonus)
export function slotOf(st, targets, w) {
  const i = targets.indexOf(w);
  return i >= 0 && !st.found.some(f => f.s === i) ? i : -1;
}
export const filled = st => st.found.filter(f => f.s >= 0).length;

// Vérifie un mot proposé : {err} ou {ok}
export function check(st, w) {
  if (!w || w.length < 3) return { err: 'Il faut au moins 3 lettres.' };
  if (w.length > st.letters.length) return { err: 'Trop de lettres.' };
  if (!fits(w, counts(st.letters.join('')))) return { err: `« ${w.toUpperCase()} » utilise des lettres qui ne sont pas dans la roue.` };
  if (st.found.some(f => f.w === w)) return { err: `« ${w.toUpperCase()} » a déjà été trouvé.` };
  if (!D.has(w)) return { err: `« ${w.toUpperCase()} » n'est pas dans le dictionnaire.` };
  return { ok: true };
}

// Indice : dévoile une lettre de plus dans une case encore vide
export function hint(st, targets) {
  const free = targets.map((x, i) => i).filter(i => !st.found.some(f => f.s === i));
  if (!free.length) return { err: 'Toutes les cases sont remplies !' };
  const i = free.includes(st.hint.s) ? st.hint.s : free[0], w = targets[i];
  const n = st.hint.s === i ? st.hint.t.replace(/_/g, '').length + 1 : 1;
  const t = w.slice(0, n) + '_'.repeat(w.length - n);
  return { s: i, t, msg: n >= w.length ? `Indice : le mot est ${w.toUpperCase()} !` : `Indice : un mot de ${w.length} lettres commence par ${w.slice(0, n).toUpperCase()}…` };
}

export function validState(s) {
  const W = (x, a, b) => typeof x === 'string' && new RegExp(`^[a-z]{${a},${b}}$`).test(x);
  return Array.isArray(s.letters) && s.letters.length >= 4 && s.letters.length <= 7 && s.letters.every(l => W(l, 1, 1)) &&
    Array.isArray(s.slots) && s.slots.length >= 1 && s.slots.length <= 16 && s.slots.every(n => Number.isInteger(n) && n >= 3 && n <= 7) &&
    Number.isInteger(s.total) && Array.isArray(s.found) && s.found.length <= 200 &&
    s.found.every(f => f && W(f.w, 3, 7) && Number.isInteger(f.p) && f.p >= -1 && f.p < s.players.length && Number.isInteger(f.s) && f.s >= -1 && f.s < s.slots.length) &&
    Array.isArray(s.answers) && s.answers.length <= 16 && s.answers.every(x => W(x, 3, 7)) &&
    s.hint && Number.isInteger(s.hint.s) && typeof s.hint.t === 'string' && /^[a-z_]{0,7}$/.test(s.hint.t);
}
