// Moteur commun : niveaux, joueurs, tours, scores, et règles de l'échelle des mots.
// Utilisé en local et par l'hôte en ligne (qui fait foi). Roue et pendu : wheel.js, hangman.js.
import * as D from './dico.js';
import * as Wh from './wheel.js';
import * as Hg from './hangman.js';

export const norm = s => String(s).toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae')
  .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');
export const U = s => String(s).toUpperCase();
export const ord = i => i === 0 ? '1re' : (i + 1) + 'e';
export const DIFF = { facile: [3, 4], moyen: [5, 6], difficile: [7, 9] };
export const MAX_EXTRA = 300;
export const MODES = { echelle: "L'échelle des mots", roue: 'La roue des mots', pendu: 'Le pendu' };
export const { randInt, shuffle } = D;

export function makeDico() {
  return { set: (len, extra) => D.withExtra(len, extra), base: new Proxy({}, { get: (_, k) => D.set(+k) }) };
}

export function neighbors(w, set) {
  const out = [];
  for (let i = 0; i < w.length; i++) for (let c = 97; c < 123; c++) {
    const l = String.fromCharCode(c); if (l === w[i]) continue;
    const v = w.slice(0, i) + l + w.slice(i + 1); if (set.has(v)) out.push(v);
  }
  return out;
}
export function bfs(src, set, ban, maxD = 99) {
  const d = new Map([[src, 0]]), p = new Map(), q = [src];
  for (let k = 0; k < q.length; k++) {
    const x = q[k]; if (d.get(x) >= maxD) continue;
    for (const y of neighbors(x, set)) if (!d.has(y) && !(ban && ban.has(y))) { d.set(y, d.get(x) + 1); p.set(y, x); q.push(y); }
  }
  return { d, p };
}
export function path(a, b, set, ban) {
  const { d, p } = bfs(a, set, ban); if (!d.has(b)) return null;
  const r = [b]; while (r[r.length - 1] !== a) r.push(p.get(r[r.length - 1]));
  return r.reverse();
}
// Départ et arrivée choisis parmi les mots courants ; le chemin peut passer par tous les mots
export function pickPuzzle(len, diff) {
  const full = D.set(len), common = D.courants(len).filter(w => full.has(w));
  const [lo, hi] = DIFF[diff] || DIFF.moyen;
  const tries = [[lo, hi], [Math.max(2, lo - 2), hi + 2], [2, 12]];
  for (const [a, b] of tries) for (let t = 0; t < 60; t++) {
    const s = D.pick(common); if (neighbors(s, full).length < 1) continue;
    const { d } = bfs(s, full, null, b);
    const c = common.filter(w => { const k = d.get(w); return k >= a && k <= b; });
    if (c.length) return [s, D.pick(c)];
  }
  return null;
}

// ---------- état commun ----------
export const cur = st => st.chain[st.chain.length - 1].w;
export const setFor = (st, dico) => dico.set(st.len, st.extra);
export function resetClock(st) { st.deadline = st.time && !st.over ? Date.now() + st.time * 1000 : 0; }
export function nextOn(st, from) {
  const n = st.players.length;
  for (let k = 1; k <= n; k++) { const t = (from + k) % n; if (st.players[t].on) return t; }
  return from;
}
// Passe au joueur suivant encore connecté
export function advance(st) {
  st.turn = nextOn(st, st.turn);
  if (st.mode === 'echelle') st.hint = { lvl: 0, idx: -1, l: '' };
  resetClock(st);
}
export function award(st, seat, pts) { if (st.players[seat]) st.players[seat].score += pts; }

/* Nouveau niveau.
   o = { mode, lens, diff, time, scores, players, shuffleOrder, extra, custom: {a, b} }
   prev = niveau précédent (joueurs, scores et niveau conservés)
   Renvoie { st, secret } (secret : mot du pendu, à ne jamais envoyer) ou { err } */
export function newLevel(o, prev) {
  const lens = (o.lens && o.lens.length ? o.lens : [4]).filter(n => n >= 4 && n <= 7);
  const len = o.custom ? o.custom.a.length : D.pick(lens);
  const st = {
    v: 2, mode: o.mode, level: prev ? prev.level + 1 : 1, lens, diff: o.diff, time: o.time || 0, scores: !!o.scores,
    players: prev ? prev.players.map(p => ({ ...p })) : o.players.map(p => ({ name: p.name, id: p.id || '', on: true, score: 0 })),
    turn: 0, hints: 0, over: false, won: false, deadline: 0, len, custom: !!o.custom, gid: '', note: { k: 'info', t: '' }
  };
  if (!prev && o.shuffleOrder) shuffle(st.players);
  if (prev) st.turn = nextOn(st, prev.turn);
  let secret = '';
  if (o.mode === 'roue') {
    const w = Wh.create(len, o.diff); if (!w) return { err: 'Aucune roue trouvée, réessayez.' };
    Object.assign(st, w.state); secret = w.secret;
  } else if (o.mode === 'pendu') {
    const h = Hg.create(len, o.diff); if (!h) return { err: 'Aucun mot trouvé, réessayez.' };
    Object.assign(st, h.state); secret = h.secret;
  } else {
    st.mode = 'echelle';
    let a, b;
    if (o.custom) { a = o.custom.a; b = o.custom.b; }
    else { const p = pickPuzzle(len, o.diff); if (!p) return { err: 'Aucune échelle trouvée, réessayez.' }; [a, b] = p; }
    st.extra = (o.extra || []).filter(w => w.length === len).slice(0, MAX_EXTRA);
    const r = path(a, b, D.withExtra(len, st.extra)); if (!r) return { err: `Impossible de relier ${U(a)} à ${U(b)}.` };
    Object.assign(st, { a, b, chain: [{ w: a, p: -1 }], opt: r.length - 1, hint: { lvl: 0, idx: -1, l: '' } });
  }
  resetClock(st);
  return { st, secret };
}

// ---------- échelle ----------
export function check(st, set, w) {
  const c = cur(st);
  if (!w) return { err: 'Écrivez un mot.' };
  if (w.length !== st.len) return { err: `Le mot doit faire ${st.len} lettres (« ${U(w)} » en a ${w.length}).` };
  const diff = [...w].map((l, i) => l !== c[i] ? i : -1).filter(i => i >= 0);
  if (!diff.length) return { err: 'Aucune lettre n\'a changé.' };
  if (diff.length > 1) return { err: `${diff.length} lettres changées (${diff.map(i => U(c[i]) + ' → ' + U(w[i])).join(', ')}) : une seule par tour !` };
  if (st.chain.some(s => s.w === w)) return { err: `« ${U(w)} » a déjà été joué : cherchez un autre mot.` };
  return { i: diff[0], unknown: !set.has(w) };
}
export function play(st, w, seat) {
  const c = cur(st), who = st.players[seat]?.name || '';
  st.chain.push({ w, p: seat }); award(st, seat, 1);
  st.hint = { lvl: 0, idx: -1, l: '' };
  if (w === st.b) { award(st, seat, 2); st.over = true; st.won = true; st.deadline = 0; st.note = { k: 'ok', t: `${who} atteint ${U(w)} !` }; return; }
  advance(st);
  st.note = { k: 'ok', t: `${who} : ${U(c)} → ${U(w)}. ${st.players.length > 1 ? 'À ' + st.players[st.turn].name + '.' : ''}` };
}
export function remaining(st, set) {
  const c = cur(st); if (c === st.b) return { n: 0 };
  const ban = new Set(st.chain.map(s => s.w)); ban.delete(c); ban.delete(st.b);
  const r = path(c, st.b, set, ban); if (r) return { n: r.length - 1, r };
  const r2 = path(c, st.b, set); return { n: null, dead: !r2 };
}
export function hint(st, set) {
  const R = remaining(st, set);
  if (R.n === null) return { err: R.dead ? 'Plus aucun chemin connu vers le mot visé : annulez le dernier coup.' : 'Impasse : il faudrait repasser par un mot déjà joué. Annulez un coup.' };
  const c = cur(st), nx = R.r[1], i = [...nx].findIndex((l, k) => l !== c[k]);
  if (st.hint.lvl >= 2 && st.hint.idx === i) return { msg: `Tout l'indice est donné : remplacez le ${U(c[i])} par un ${U(nx[i])}.` };
  st.hints++;
  const lvl = st.hint.idx === i ? st.hint.lvl + 1 : 1;
  st.hint = { lvl, idx: i, l: nx[i] };
  return { msg: lvl === 1 ? `Indice : changez le ${U(c[i])} (${ord(i)} lettre).` : `Indice : remplacez le ${U(c[i])} par un ${U(nx[i])}.` };
}
export function undo(st) {
  if (st.mode !== 'echelle' || st.chain.length < 2 || st.over) return false;
  const s = st.chain.pop(); award(st, s.p, -1);
  st.turn = st.players[s.p]?.on ? s.p : st.turn;
  st.hint = { lvl: 0, idx: -1, l: '' }; resetClock(st);
  st.note = { k: 'info', t: `Coup annulé : ${U(s.w)} retiré. À ${st.players[st.turn].name}.` };
  return true;
}
export function stars(st) {
  if (!st.won) return 0;
  if (st.mode !== 'echelle') return Math.max(1, 3 - st.hints);
  const moves = st.chain.length - 1, pen = Math.max(0, moves - st.opt) + st.hints;
  return Math.max(1, 3 - pen);
}

// Vérifie un état reçu de l'hôte (un invité ne fait confiance qu'à un état bien formé)
export function validState(s) {
  const W = x => typeof x === 'string' && /^[a-z]{4,7}$/.test(x);
  const S = (x, n) => typeof x === 'string' && x.length <= n;
  try {
    if (!s || s.v !== 2 || !(s.mode in MODES) || !Number.isInteger(s.len) || s.len < 4 || s.len > 7) return false;
    if (!Array.isArray(s.players) || s.players.length < 1 || s.players.length > 4) return false;
    for (const p of s.players) if (!S(p.name, 24) || !S(p.id, 64) || typeof p.on !== 'boolean' || !Number.isInteger(p.score)) return false;
    if (!Number.isInteger(s.turn) || s.turn < 0 || s.turn >= s.players.length) return false;
    if (!Array.isArray(s.lens) || !s.lens.every(n => Number.isInteger(n) && n >= 4 && n <= 7) || !Number.isInteger(s.level)) return false;
    if (!s.note || !S(s.note.t, 300) || !S(s.note.k, 8) || !S(s.gid || '', 16)) return false;
    if (!(Number.isInteger(s.hints) && Number.isFinite(s.time) && typeof s.over === 'boolean' && typeof s.won === 'boolean' && typeof s.scores === 'boolean')) return false;
    if (s.mode === 'roue') return Wh.validState(s);
    if (s.mode === 'pendu') return Hg.validState(s);
    if (!W(s.a) || !W(s.b) || !Array.isArray(s.chain) || s.chain.length < 1 || s.chain.length > 300) return false;
    for (const c of s.chain) if (!W(c.w) || c.w.length !== s.len || !Number.isInteger(c.p) || c.p < -1 || c.p >= s.players.length) return false;
    if (!Array.isArray(s.extra) || s.extra.length > MAX_EXTRA || !s.extra.every(W)) return false;
    return !!s.hint && Number.isInteger(s.hint.idx) && Number.isInteger(s.hint.lvl) && S(s.hint.l, 1) && Number.isInteger(s.opt);
  } catch (e) { return false; }
}
