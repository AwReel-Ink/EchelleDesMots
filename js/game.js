// Moteur du jeu : règles pures, utilisées en local et par l'hôte en ligne (qui fait foi).

export const norm = s => String(s).toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae')
  .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');
export const U = s => String(s).toUpperCase();
export const ord = i => i === 0 ? '1re' : (i + 1) + 'e';
export const DIFF = { facile: [3, 4], moyen: [5, 6], difficile: [7, 9] };
export const MAX_EXTRA = 300;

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

export function makeDico(W4, W5) {
  const base = { 4: new Set(W4.split(' ')), 5: new Set(W5.split(' ')) };
  return {
    base,
    // dictionnaire + mots acceptés par l'équipe
    set(len, extra) {
      const b = base[len];
      if (!extra || !extra.length) return b;
      const s = new Set(b);
      for (const w of extra) if (w.length === len) s.add(w);
      return s;
    }
  };
}

export function neighbors(w, set) {
  const out = [];
  for (let i = 0; i < w.length; i++) for (let c = 97; c < 123; c++) {
    const l = String.fromCharCode(c); if (l === w[i]) continue;
    const v = w.slice(0, i) + l + w.slice(i + 1); if (set.has(v)) out.push(v);
  }
  return out;
}
export function bfs(src, set, ban) {
  const d = new Map([[src, 0]]), p = new Map(), q = [src];
  for (let k = 0; k < q.length; k++) {
    const x = q[k];
    for (const y of neighbors(x, set)) if (!d.has(y) && !(ban && ban.has(y))) { d.set(y, d.get(x) + 1); p.set(y, x); q.push(y); }
  }
  return { d, p };
}
export function path(a, b, set, ban) {
  const { d, p } = bfs(a, set, ban); if (!d.has(b)) return null;
  const r = [b]; while (r[r.length - 1] !== a) r.push(p.get(r[r.length - 1]));
  return r.reverse();
}
export function pickPuzzle(set, diff) {
  const words = [...set], [lo, hi] = DIFF[diff] || DIFF.moyen;
  for (let t = 0; t < 400; t++) {
    const a = words[randInt(words.length)];
    if (neighbors(a, set).length < 2) continue;
    const { d } = bfs(a, set); if (d.size < 80) continue;
    const c = [...d].filter(([w, k]) => k >= lo && k <= hi && neighbors(w, set).length >= 2).map(x => x[0]);
    if (c.length) return [a, c[randInt(c.length)]];
  }
  return null;
}

// ---------- état de partie ----------
export function newGame({ a, b, players, time = 0, custom = false, extra = [], shuffleOrder = false, dico }) {
  const len = a.length, set = dico.set(len, extra);
  const r = path(a, b, set);
  if (!r) return null;
  const st = {
    v: 1, a, b, len,
    chain: [{ w: a, p: -1 }],
    players: players.map(p => ({ name: p.name, id: p.id || '', on: true })),
    turn: 0, hints: 0, hint: { lvl: 0, idx: -1, l: '' },
    over: false, won: false, opt: r.length - 1, time, deadline: 0,
    extra: extra.filter(w => w.length === len).slice(0, MAX_EXTRA), custom,
    note: { k: 'info', t: '' }
  };
  if (shuffleOrder) shuffle(st.players);
  resetClock(st);
  return st;
}
export const cur = st => st.chain[st.chain.length - 1].w;
export const setFor = (st, dico) => dico.set(st.len, st.extra);
export function resetClock(st) { st.deadline = st.time && !st.over ? Date.now() + st.time * 1000 : 0; }

// Passe au joueur suivant encore connecté
export function advance(st) {
  const n = st.players.length;
  for (let k = 1; k <= n; k++) { const t = (st.turn + k) % n; if (st.players[t].on) { st.turn = t; break; } }
  st.hint = { lvl: 0, idx: -1, l: '' };
  resetClock(st);
}

// Vérifie un mot proposé. Renvoie {err} ou {i, unknown}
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
  st.chain.push({ w, p: seat });
  st.hint = { lvl: 0, idx: -1, l: '' };
  if (w === st.b) { st.over = true; st.won = true; st.deadline = 0; st.note = { k: 'ok', t: `${who} atteint ${U(w)} !` }; return; }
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
  if (st.chain.length < 2 || st.over) return false;
  const s = st.chain.pop(); st.turn = st.players[s.p]?.on ? s.p : st.turn;
  st.hint = { lvl: 0, idx: -1, l: '' }; resetClock(st);
  st.note = { k: 'info', t: `Coup annulé : ${U(s.w)} retiré. À ${st.players[st.turn].name}.` };
  return true;
}

export function stars(st) {
  if (!st.won) return 0;
  const moves = st.chain.length - 1, pen = Math.max(0, moves - st.opt) + st.hints;
  return Math.max(1, 3 - pen);
}

// Vérifie un état reçu de l'hôte (un invité ne fait confiance qu'à un état bien formé)
export function validState(s) {
  const W = x => typeof x === 'string' && /^[a-z]{4,5}$/.test(x);
  const S = (x, n) => typeof x === 'string' && x.length <= n;
  try {
    if (!s || s.v !== 1 || !W(s.a) || !W(s.b) || (s.len !== 4 && s.len !== 5)) return false;
    if (!Array.isArray(s.chain) || s.chain.length < 1 || s.chain.length > 300) return false;
    if (!Array.isArray(s.players) || s.players.length < 1 || s.players.length > 4) return false;
    for (const c of s.chain) if (!W(c.w) || c.w.length !== s.len || !Number.isInteger(c.p) || c.p < -1 || c.p >= s.players.length) return false;
    for (const p of s.players) if (!S(p.name, 24) || !S(p.id, 64) || typeof p.on !== 'boolean') return false;
    if (!Number.isInteger(s.turn) || s.turn < 0 || s.turn >= s.players.length) return false;
    if (!Array.isArray(s.extra) || s.extra.length > MAX_EXTRA || !s.extra.every(W)) return false;
    if (!s.hint || !Number.isInteger(s.hint.idx) || !Number.isInteger(s.hint.lvl) || !S(s.hint.l, 1)) return false;
    if (!s.note || !S(s.note.t, 300) || !S(s.note.k, 8)) return false;
    return Number.isInteger(s.hints) && Number.isInteger(s.opt) && Number.isFinite(s.time) && typeof s.over === 'boolean' && typeof s.won === 'boolean';
  } catch (e) { return false; }
}
