// Pendu : deviner un mot courant lettre par lettre avant d'avoir trop d'erreurs.
// Le mot secret reste chez l'hôte (ou sur le téléphone en local) : il n'est envoyé qu'à la fin.
import * as D from './dico.js';

export const MAXERR = { facile: 9, moyen: 7, difficile: 5 };

export function create(len, diff) {
  const words = D.courants(len); if (!words.length) return null;
  const secret = D.pick(words);
  return { secret, state: { len, mask: '_'.repeat(len), tried: '', errors: 0, maxErr: MAXERR[diff] || 7, word: '' } };
}
function reveal(st, secret, l) {
  let n = 0, m = '';
  for (let i = 0; i < secret.length; i++) { if (secret[i] === l && st.mask[i] === '_') n++; m += secret[i] === l ? l : st.mask[i]; }
  st.mask = m; return n;
}
// Propose une lettre : {err} ou {hit: nombre de lettres découvertes, done, lost}
export function letter(st, secret, l) {
  if (!/^[a-z]$/.test(l)) return { err: 'Choisissez une lettre.' };
  if (st.tried.includes(l)) return { err: `La lettre ${l.toUpperCase()} a déjà été proposée.` };
  st.tried += l;
  const hit = reveal(st, secret, l);
  if (!hit) st.errors++;
  return finishCheck(st, secret, { hit });
}
// Propose le mot entier : une erreur si c'est faux
export function word(st, secret, w) {
  if (!w || w.length !== st.len) return { err: `Le mot fait ${st.len} lettres.` };
  if (w === secret) { const hidden = [...st.mask].filter(c => c === '_').length; st.mask = secret; return finishCheck(st, secret, { hit: hidden, whole: true }); }
  st.errors++;
  return finishCheck(st, secret, { hit: 0, wrong: true });
}
// Indice : dévoile une lettre cachée (toutes ses occurrences)
export function hint(st, secret) {
  const hidden = [...new Set([...secret].filter((c, i) => st.mask[i] === '_'))];
  if (!hidden.length) return { err: 'Le mot est déjà découvert.' };
  const l = D.pick(hidden); if (!st.tried.includes(l)) st.tried += l;
  reveal(st, secret, l);
  return finishCheck(st, secret, { msg: `Indice : il y a un ${l.toUpperCase()}.` });
}
function finishCheck(st, secret, r) {
  if (!st.mask.includes('_')) { r.done = true; st.word = secret; }
  else if (st.errors >= st.maxErr) { r.lost = true; st.word = secret; }
  return r;
}

export function validState(s) {
  return Number.isInteger(s.len) && typeof s.mask === 'string' && new RegExp(`^[a-z_]{${s.len}}$`).test(s.mask) &&
    typeof s.tried === 'string' && /^[a-z]{0,26}$/.test(s.tried) && Number.isInteger(s.errors) && Number.isInteger(s.maxErr) &&
    s.maxErr >= 1 && s.maxErr <= 12 && typeof s.word === 'string' && (s.word === '' || new RegExp(`^[a-z]{${s.len}}$`).test(s.word));
}
