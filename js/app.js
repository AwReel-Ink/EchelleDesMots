import * as E from './game.js';
import * as N from './net.js';
import * as Wh from './wheel.js';
import * as Hg from './hangman.js';

// ---------- outils ----------
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
// Prénoms : pas de caractères de contrôle ni d'inversion de sens d'écriture, 20 caractères max
const cleanName = s => String(s || '').replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, '').trim().slice(0, 20);
const APP_VERSION = '10';
const COLORS = ['var(--p0)', 'var(--p1)', 'var(--p2)', 'var(--p3)'];
const KB = ['azertyuiop', 'qsdfghjklm', 'wxcvbn'];
const SCREENS = ['home', 'local', 'create', 'hostLobby', 'join', 'info', 'game'];
const show = id => {
  for (const s of SCREENS) $(s).classList.toggle('hidden', s !== id);
  if (id === 'home' || id === 'local') document.body.dataset.mode = cfg.mode;
  if (id === 'create' || id === 'hostLobby') document.body.dataset.mode = H ? H.mode : cfg.hMode;
  window.scrollTo(0, 0);
};
let toastT = 0;
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.add('hidden'), 2600); }
function info(title, text) { $('infoTitle').textContent = title; $('infoText').textContent = text; show('info'); netPill(''); }
function netPill(t) { const p = $('netPill'); p.textContent = t; p.classList.toggle('hidden', !t); p.classList.toggle('live', !!t); }
const emoHTML = emo => emo ? `<div class="emo">${emo.map(([e, n]) => `<figure><span class="e" aria-hidden="true">${e}</span><figcaption>${esc(n)}</figcaption></figure>`).join('')}</div>` : '';
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) {
    const ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e2) {} ta.remove(); return ok;
  }
}
// Retrouve un code dans un texte collé (message WhatsApp complet, lien, code seul)
function extractCode(text) {
  const t = String(text || '').toUpperCase();
  const h = t.includes('#') ? t.slice(t.lastIndexOf('#') + 1) : '';
  const pats = [/(?<![0-9A-Z])([0-9A-Z]{4})-([0-9A-Z]{4})-([0-9A-Z]{4})(?![0-9A-Z])/g, /(?=([0-9A-Z]{4})[-\s]?([0-9A-Z]{4})[-\s]?([0-9A-Z]{4}))/g];
  for (const src of [h, t]) for (const re of pats) for (const m of src.matchAll(re)) {
    const c = N.parseCode(m[1] + m[2] + m[3]); if (c) return c;
  }
  return null;
}

// ---------- dictionnaire et préférences ----------
const dico = E.makeDico();
const LENS = [4, 5, 6, 7];
const cleanList = a => Array.isArray(a) ? a.filter(w => typeof w === 'string' && /^[a-z]{4,7}$/.test(w)).slice(0, E.MAX_EXTRA) : [];
const ex0 = store.get('echelle-extra', {});
const localExtra = {}; for (const n of LENS) localExtra[n] = cleanList(ex0[n]).filter(w => w.length === n);
const allExtra = () => [].concat(...LENS.map(n => localExtra[n]));
function remember(w) { const l = localExtra[w.length]; if (l && !l.includes(w) && l.length < E.MAX_EXTRA) { l.push(w); store.set('echelle-extra', localExtra); } }
const cfg = Object.assign({ n: 2, names: ['Joueur 1', 'Joueur 2', 'Joueur 3', 'Joueur 4'], mode: 'echelle', lens: [4], diff: 'moyen', time: 0, shuffle: false, scores: false, showCount: false,
  hMax: 2, hMode: 'echelle', hLens: [4], hDiff: 'moyen', hTime: 60, hShuffle: true, hScores: false, myName: '' }, store.get('echelle-cfg', {}));
for (const k of ['lens', 'hLens']) if (!Array.isArray(cfg[k]) || !cfg[k].length || !cfg[k].every(n => LENS.includes(n))) cfg[k] = [k === 'lens' ? (cfg.len || 4) : (cfg.hLen || 4)];
if (!(cfg.mode in E.MODES)) cfg.mode = 'echelle'; if (!(cfg.hMode in E.MODES)) cfg.hMode = 'echelle';
const saveCfg = () => store.set('echelle-cfg', cfg);
const rec = store.get('echelle-record', { won: 0, stars: 0, played: 0 });
$('dicoInfo').textContent = `Dictionnaire : ${[3, 4, 5, 6, 7].reduce((t, n) => t + dico.base[n].size, 0).toLocaleString('fr-FR')} mots de 3 à 7 lettres.`;
const plur = (n, s, p) => n > 1 ? p : s;
const drawRecord = () => { $('record').textContent = rec.played ? `Sur ce téléphone : ${rec.won} ${plur(rec.won, 'niveau réussi', 'niveaux réussis')} sur ${rec.played}, ${rec.stars} ${plur(rec.stars, 'étoile', 'étoiles')}.` : ''; };
drawRecord();
$('appVersion').textContent = `L'échelle des mots · version ${APP_VERSION}`;

function seg(el, items, key, cb) {
  el.innerHTML = items.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${cfg[key] == v}">${l}</button>`).join('');
  el.onclick = e => { const b = e.target.closest('button'); if (!b) return; cfg[key] = isNaN(+b.dataset.v) ? b.dataset.v : +b.dataset.v; for (const x of el.children) x.setAttribute('aria-pressed', x === b); saveCfg(); cb && cb(); };
}
// Choix multiple des longueurs : chaque niveau tire une longueur parmi celles cochées
function lenSeg(el, key) {
  el.innerHTML = LENS.map(n => `<button type="button" data-v="${n}" aria-pressed="${cfg[key].includes(n)}">${n} lettres</button>`).join('');
  el.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const n = +b.dataset.v, s = new Set(cfg[key]);
    if (s.has(n)) { if (s.size === 1) return toast('Gardez au moins une longueur.'); s.delete(n); } else s.add(n);
    cfg[key] = [...s].sort(); b.setAttribute('aria-pressed', s.has(n)); saveCfg();
  };
}
const DIF = [['facile', 'Facile'], ['moyen', 'Moyen'], ['difficile', 'Difficile']];
const DIFF_HELP = {
  echelle: { facile: 'Chemins courts : 3 à 4 coups.', moyen: 'Chemins de 5 à 6 coups.', difficile: 'Chemins de 7 à 9 coups.' },
  roue: { facile: 'Peu de mots à trouver (2 à 5 selon la longueur).', moyen: '3 à 8 mots à trouver.', difficile: '4 à 12 mots à trouver.' },
  pendu: { facile: '9 erreurs permises.', moyen: '7 erreurs permises.', difficile: '5 erreurs permises.' }
};
const RULES = {
  echelle: ['On joue chacun son tour, mais on gagne ou on perd ensemble : discutez !', 'Touchez la lettre à changer dans le dernier mot, puis la nouvelle lettre au clavier. Une seule lettre par tour.', 'Le mot obtenu doit exister et ne pas avoir déjà été joué.', 'Les lettres déjà à la bonne place passent au vert.', 'L\'indice dit d\'abord quelle lettre changer, puis par quelle lettre la remplacer.', 'Une fois le mot atteint, on passe au niveau suivant.'],
  roue: ['Les lettres d\'un mot sont placées en cercle.', 'Touchez les lettres l\'une après l\'autre (ou glissez le doigt de lettre en lettre) pour écrire un mot de 3 lettres ou plus, puis validez.', 'Chaque mot trouvé compte pour le niveau, et passe la main au joueur suivant.', 'Quand le nombre de mots demandé est atteint, on passe au niveau suivant avec de nouvelles lettres.', 'L\'indice dévoile le début d\'un mot à trouver.'],
  pendu: ['Il faut deviner le mot caché, lettre par lettre.', 'À tour de rôle, chaque joueur propose une lettre. On peut aussi tenter le mot entier : une erreur s\'il est faux.', 'Chaque mauvaise lettre fait avancer le dessin : attention au nombre d\'erreurs permises.', 'L\'indice dévoile une lettre du mot.']
};
const SCORE_RULES = 'Points : un mot trouvé rapporte des points (échelle : 1 par mot, +2 pour le mot final ; roue : 1 par lettre ; pendu : 1 par lettre découverte, +3 pour le mot). Passer ou laisser filer le temps ne rapporte rien.';
// Bloc « jeu, longueurs, difficulté » (p = '' en local, 'h' pour une partie en ligne)
function drawOpts(box, p) {
  const k = x => p ? 'h' + x[0].toUpperCase() + x.slice(1) : x;
  box.innerHTML = `<label class="f">Jeu</label><div class="seg" data-o="mode"></div>
    <label class="f">Longueur des mots</label><div class="seg lenseg" data-o="lens"></div>
    <p class="small" style="margin:4px 0 0">Cochez plusieurs longueurs : chaque niveau en tire une au sort.</p>
    <label class="f">Difficulté</label><div class="seg" data-o="diff"></div><p class="small" data-o="help" style="margin:4px 0 0"></p>`;
  const q = o => box.querySelector(`[data-o="${o}"]`);
  const upd = () => {
    document.body.dataset.mode = cfg[k('mode')];
    q('help').textContent = DIFF_HELP[cfg[k('mode')]][cfg[k('diff')]];
    if (!p) { $('ladderOnlyL').classList.toggle('hidden', cfg.mode !== 'echelle'); $('rulesL').innerHTML = '<ol class="rules">' + RULES[cfg.mode].map(r => `<li>${r}</li>`).join('') + '</ol><p class="small">' + SCORE_RULES + '</p>'; }
  };
  seg(q('mode'), [['echelle', 'Échelle'], ['roue', 'Roue des mots'], ['pendu', 'Pendu']], k('mode'), upd);
  lenSeg(q('lens'), k('lens')); seg(q('diff'), DIF, k('diff'), upd); upd();
}
function drawNames() { $('names').innerHTML = cfg.names.slice(0, cfg.n).map((n, i) => `<input data-i="${i}" value="${esc(n)}" maxlength="20" aria-label="Nom du joueur ${i + 1}" style="border-left:6px solid ${COLORS[i]}">`).join(''); }
$('names').oninput = e => { cfg.names[+e.target.dataset.i] = e.target.value; saveCfg(); };
function drawLocalSetup() {
  seg($('nbP'), [[1, 'Solo'], [2, '2'], [3, '3'], [4, '4']], 'n', drawNames);
  drawOpts($('optsL'), '');
  seg($('timeSeg'), [[0, 'Sans limite'], [30, '30 s'], [60, '60 s'], [90, '90 s']], 'time');
  $('shuffleL').checked = cfg.shuffle; $('scoresL').checked = cfg.scores; $('showCountSetup').checked = cfg.showCount; drawNames();
}
function drawCreate() {
  $('hostName').value = cfg.myName;
  seg($('maxSeg'), [[2, '2'], [3, '3'], [4, '4']], 'hMax');
  drawOpts($('optsH'), 'h');
  seg($('timeSegH'), [[30, '30 s'], [60, '60 s'], [90, '90 s'], [0, 'Sans limite']], 'hTime');
  $('shuffleH').checked = cfg.hShuffle; $('scoresH').checked = cfg.hScores;
}
for (const [id, key] of [['shuffleL', 'shuffle'], ['shuffleH', 'hShuffle'], ['scoresL', 'scores'], ['scoresH', 'hScores'], ['showCountSetup', 'showCount']])
  $(id).onchange = e => { cfg[key] = e.target.checked; saveCfg(); };

// ---------- état ----------
let S = null;                       // état de la partie (fait foi chez l'hôte / en local)
let SECRET = '';                    // mot caché du pendu : jamais envoyé aux invités avant la fin
const V = { mode: 'local', me: -1, sel: -1, pend: '', wsel: [], drag: null, guestDeadline: 0, pendingLocal: null, recorded: '', lock: null, quitArmed: false };
let H = null, G = null;             // hôte, invité

const canAct = () => !!S && !S.over && (V.mode === 'local' || S.turn === V.me);
const cur = () => E.cur(S);
const P = () => S.players[S.turn];
function shake() {
  if (!S || $('game').classList.contains('hidden')) return;
  const el = $(S.mode === 'roue' ? 'wWord' : S.mode === 'pendu' ? 'hMask' : 'cur');
  el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
  try { navigator.vibrate && navigator.vibrate(60); } catch (e) {}
}
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.className = 'confetti'; document.body.appendChild(c);
  const W = c.width = innerWidth, Hh = c.height = innerHeight, cols = ['#ffb81f', '#4f5bff', '#e5484d', '#12a46f', '#b145e9', '#22d3a6', '#ff5fa8'];
  const ps = Array.from({ length: 140 }, () => ({ x: W / 2 + (Math.random() - .5) * W * .3, y: Hh * .35, vx: (Math.random() - .5) * 14, vy: -Math.random() * 14 - 4, s: 6 + Math.random() * 7, r: Math.random() * 6, vr: (Math.random() - .5) * .3, c: cols[Math.floor(Math.random() * cols.length)] }));
  const t0 = performance.now();
  (function f(t) {
    x.clearRect(0, 0, W, Hh);
    for (const p of ps) { p.vy += .35; p.x += p.vx; p.y += p.vy; p.vx *= .99; p.r += p.vr; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore(); }
    if (t - t0 < 2600) requestAnimationFrame(f); else c.remove();
  })(t0);
}
function say(t, k, html) { const m = $('msg'); m.className = 'msg ' + (k || ''); if (html) m.innerHTML = html; else m.textContent = t || ''; }

// ---------- niveaux ----------
const levelOpts = () => V.mode === 'host' || (H && !S)
  ? { mode: H.mode, lens: H.lens, diff: H.diff, time: H.time, scores: H.scores, shuffleOrder: H.shuffle }
  : { mode: cfg.mode, lens: cfg.lens, diff: cfg.diff, time: cfg.time, scores: cfg.scores, shuffleOrder: cfg.shuffle && cfg.n > 1 };
const START_NOTE = { echelle: 'Touchez la lettre à changer, puis choisissez la nouvelle lettre.', roue: 'Touchez les lettres de la roue (ou glissez le doigt) pour écrire un mot, puis validez.', pendu: 'Choisissez une lettre au clavier.' };
function applyLevel(r, mode) {
  if (H) H.pendingWord = null;
  S = r.st; SECRET = r.secret || ''; S.gid = N.genCode(); V.mode = mode;
  if (mode === 'host') V.me = S.players.findIndex(x => x.id === H.selfId);
  const order = S.level === 1 && S.players.length > 1 && levelOpts().shuffleOrder ? `Ordre tiré au sort : ${S.players.map(p => p.name).join(', ')}. ` : '';
  const lvl = S.level > 1 ? `Niveau ${S.level} : ${S.len} lettres. ` : '';
  S.note = { k: 'info', t: (order || lvl) + (S.players.length > 1 ? `${P().name} commence. ` : '') + START_NOTE[S.mode] };
  enterGame(); if (mode === 'host') hostBroadcast();
}
function startLocal(ca, cb) {
  const err = t => { $('setupMsg').textContent = t; };
  let custom = null;
  if (cfg.mode === 'echelle' && (ca || cb)) {
    const a = E.norm(ca), b = E.norm(cb);
    if (!a || !b) return err('Indiquez le mot de départ et le mot d\'arrivée, ou laissez les deux vides.');
    if (a.length !== b.length) return err('Les deux mots doivent avoir la même longueur.');
    if (a.length < 4 || a.length > 7) return err('Les mots doivent faire de 4 à 7 lettres.');
    const s = dico.set(a.length, localExtra[a.length]);
    for (const w of [a, b]) if (!s.has(w)) return err(`« ${E.U(w)} » n'est pas dans le dictionnaire.`);
    if (a === b) return err('Choisissez deux mots différents.');
    custom = { a, b };
  }
  const players = cfg.names.slice(0, cfg.n).map((n, i) => ({ name: cleanName(n) || `Joueur ${i + 1}` }));
  V.mode = 'local'; V.me = -1;
  const r = E.newLevel({ ...levelOpts(), players, extra: allExtra(), custom }, null);
  if (r.err) return err(r.err);
  err(''); applyLevel(r, 'local');
}
function nextLevel() {
  if (!S || V.mode === 'guest') return;
  const r = E.newLevel({ ...levelOpts(), extra: allExtra() }, S);
  if (r.err) return toast(r.err);
  applyLevel(r, V.mode);
}

// ---------- écran de jeu ----------
function enterGame() {
  show('game'); $('showCount').checked = cfg.showCount; V.sel = -1; V.pend = ''; V.wsel = []; V.drag = null; V.pendingLocal = null; V.quitArmed = false; $('quit').textContent = 'Quitter la partie';
  $('win').classList.add('hidden'); $('playZone').classList.remove('hidden'); $('netBanner').classList.add('hidden');
  say(S.note.t, S.note.k); render(true); if (S.over) finish();
}
const initial = n => (String(n).trim()[0] || '?').toUpperCase();
const DONE = { echelle: 'Échelle gravie !', roue: 'Niveau réussi !', pendu: 'Mot trouvé !' };
function turnText() {
  if (S.over) return S.won ? DONE[S.mode] : (S.mode === 'pendu' ? 'Perdu…' : 'Niveau terminé');
  if (V.mode === 'local') return S.players.length > 1 ? `Au tour de ${P().name}` : 'À vous de jouer';
  return S.turn === V.me ? `À vous de jouer, ${P().name} !` : `Au tour de ${P().name}`;
}
const STATS = { echelle: ['coups joués', 'minimum'], roue: ['mots trouvés', 'à trouver'], pendu: ['erreurs', 'permises'] };
function render(pop) {
  if (!S) return;
  const act = canAct(), m = S.mode;
  document.documentElement.style.setProperty('--pc', S.over ? 'var(--ok)' : COLORS[S.turn]);
  $('stage').style.setProperty('--n', S.len);
  for (const [id, md] of [['ladderBox', 'echelle'], ['wheelBox', 'roue'], ['hangBox', 'pendu']]) $(id).classList.toggle('hidden', m !== md);
  document.body.dataset.mode = m;
  $('hudMode').textContent = E.MODES[m]; $('hudLevel').textContent = `Niveau ${S.level}`;
  $('hudLen').innerHTML = `<i aria-hidden="true">${'<b></b>'.repeat(S.len)}</i> ${m === 'roue' ? 'Roue de' : m === 'pendu' ? 'Mot de' : 'Mots de'} ${S.len} lettres`;
  $('turnBar').style.setProperty('--pc', S.over ? 'var(--ok)' : COLORS[S.turn]);
  $('turnAv').textContent = S.over ? '★' : initial(P().name);
  if (m === 'roue') renderWheel(act); else if (m === 'pendu') renderHang(act); else renderLadder(act, pop);
  // équipe et chiffres
  $('turn').textContent = $('turnTop').textContent = turnText();
  for (const id of ['turn', 'turnTop']) $(id).style.setProperty('--pc', S.over ? 'var(--ok)' : COLORS[S.turn]);
  $('team').innerHTML = S.players.map((p, i) => `<span class="mate${i === S.turn && !S.over ? ' on' : ''}${p.on ? '' : ' gone'}" style="--pc:${COLORS[i]}"><span class="avatar">${esc(initial(p.name))}</span>${esc(p.name)}${i === V.me ? ' (vous)' : ''}${S.scores ? `<span class="pts">${p.score}</span>` : ''}</span>`).join('');
  const st = m === 'roue' ? [Wh.filled(S), S.slots.length] : m === 'pendu' ? [S.errors, S.maxErr] : [S.chain.length - 1, S.opt];
  $('sMoves').textContent = st[0]; $('sOpt').textContent = st[1]; $('sHints').textContent = S.hints;
  $('sMovesL').textContent = STATS[m][0]; $('sOptL').textContent = STATS[m][1];
  renderScores();
  // clavier : choix de lettre (échelle), lettre proposée (pendu), inutile pour la roue
  $('kb').classList.toggle('hidden', m === 'roue');
  $('kb').innerHTML = KB.map(r => `<div class="kr">${[...r].map(l => {
    let cls = 'k', dis = !act;
    if (m === 'echelle' && act && S.hint.lvl > 1 && l === S.hint.l) cls += ' hint';
    if (m === 'pendu' && S.tried.includes(l)) { cls += S.mask.includes(l) || (S.word && S.word.includes(l)) ? ' good' : ' bad'; dis = true; }
    return `<button type="button" class="${cls}" data-l="${l}"${dis ? ' disabled' : ''}>${E.U(l)}</button>`;
  }).join('')}</div>`).join('');
  $('ok').classList.toggle('hidden', m === 'pendu'); $('clear').classList.toggle('hidden', m === 'pendu'); $('shuffleW').classList.toggle('hidden', m !== 'roue');
  for (const id of ['ok', 'clear', 'hint']) $(id).disabled = !act;
  $('word').disabled = !act;
  $('typeSum').textContent = m === 'pendu' ? 'Proposer le mot entier' : m === 'roue' ? 'Écrire le mot au clavier' : 'Écrire le mot en entier';
  $('pass').disabled = !act; $('pass').classList.toggle('hidden', S.players.length < 2);
  $('undo').classList.toggle('hidden', V.mode === 'guest' || m !== 'echelle'); $('giveup').classList.toggle('hidden', V.mode === 'guest');
  $('undo').disabled = S.over || m !== 'echelle' || S.chain.length < 2; $('giveup').disabled = S.over;
  $('showCountRow').classList.toggle('hidden', m !== 'echelle');
  if (m !== 'echelle') $('trail').innerHTML = '';
  renderApprove();
}
function renderLadder(act, pop) {
  const c = cur();
  $('goal').innerHTML = [...S.b].map((l, i) => `<span class="t${c[i] === l ? ' got' : ''}">${esc(l)}</span>`).join('');
  $('cur').className = 'tiles cur' + (pop ? ' pop' : '') + (act ? '' : ' wait');
  $('cur').innerHTML = [...c].map((l, i) => {
    const sel = act && i === V.sel, pend = sel && V.pend, shown = pend ? V.pend : l;
    const cls = ['t', S.won ? 'won' : '', !S.won && !pend && l === S.b[i] ? 'match' : '', sel ? 'sel' : '', pend ? 'pend' : '', !S.over && S.hint.lvl > 0 && i === S.hint.idx ? 'hint' : ''].filter(Boolean).join(' ');
    return `<button type="button" class="${cls}" data-i="${i}" aria-label="Lettre ${i + 1} : ${esc(E.U(l))}${pend ? ', remplacée par ' + esc(E.U(V.pend)) : ''}"${act ? '' : ' disabled'}>${esc(shown)}</button>`;
  }).join('');
  const last = S.chain[S.chain.length - 1];
  $('curLbl').innerHTML = S.won ? '<b>Mot atteint !</b>' : last.p < 0 ? 'Mot de départ' : `Dernier mot, joué par <b style="color:${COLORS[last.p]}">${esc(S.players[last.p].name)}</b>`;
  const R = S.over ? { n: 0 } : E.remaining(S, E.setFor(S, dico)), lad = $('ladder');
  let rungs, txt, cls = 'ladder';
  if (S.won) { rungs = 1; txt = 'Arrivés !'; cls += ' close'; }
  else if (S.over) { rungs = 1; txt = 'Niveau terminé'; cls += ' unknown'; }
  else if (R.n === null) { rungs = 2; txt = R.dead ? 'Plus de chemin connu : annulez' : 'Impasse : annulez un coup'; cls += ' unknown'; }
  else if ($('showCount').checked) { rungs = Math.min(Math.max(R.n, 1), 7); txt = R.n === 1 ? 'Plus qu\'un coup !' : `Encore ${R.n} coups minimum`; if (R.n <= 2) cls += ' close'; }
  else { rungs = 3; txt = '? coups restants'; cls += ' unknown'; }
  lad.className = cls; lad.innerHTML = '<div class="rung"></div>'.repeat(rungs) + `<span class="count">${esc(txt)}</span>`;
  $('trail').innerHTML = S.chain.map((s, i) => `${i ? '<span class="sep">›</span>' : ''}<span class="chip" style="${s.p >= 0 ? '--pc:' + COLORS[s.p] : ''}">${esc(s.w)}</span>`).join('') + (S.won ? '' : `<span class="sep">› … ›</span><span class="chip" style="--pc:var(--red);border-style:dashed">${esc(S.b)}</span>`);
}
// ----- roue des mots -----
const wpos = (k, n) => { const a = -Math.PI / 2 + k * 2 * Math.PI / n; return [50 + 36 * Math.cos(a), 50 + 36 * Math.sin(a)]; };
function wperm() {
  const n = S.letters.length;
  if (V.wkey !== S.gid || !V.wperm || V.wperm.length !== n) { V.wkey = S.gid; V.wperm = [...Array(n).keys()]; V.wsel = []; }
  return V.wperm;
}
// Nouveaux mots trouvés depuis le dernier affichage : bulle animée (bonus en doré, case en vert)
function floatGain(f) {
  const el = document.createElement('div'), bonus = f.s < 0, pts = S.scores ? ` +${f.w.length}` : '';
  el.className = 'floater' + (bonus ? '' : ' slotgain'); el.setAttribute('role', 'status');
  el.innerHTML = bonus ? `★ Mot bonus !${pts}<small>${esc(f.w)}</small>` : `✓ ${esc(E.U(f.w))}${pts}`;
  document.body.appendChild(el); setTimeout(() => el.remove(), 1900);
  if (bonus) try { navigator.vibrate && navigator.vibrate([40, 50, 40]); } catch (e) {}
}
function newFinds() {
  if (V.fKey !== S.gid) { V.fKey = S.gid; V.fN = S.found.length; return; }   // nouveau niveau : rien à fêter
  if (S.found.length <= V.fN) { V.fN = S.found.length; return; }
  const news = S.found.slice(V.fN); V.fN = S.found.length;
  const b = news.filter(f => f.s < 0).pop(); if (b) { V.newW = b.w; clearTimeout(V.newT); V.newT = setTimeout(() => { V.newW = ''; }, 1500); }
  news.forEach((f, i) => setTimeout(() => floatGain(f), i * 350));
}
function renderWheel(act) {
  newFinds();
  const L = S.letters, n = L.length, perm = wperm(), w = V.wsel.map(i => L[i]).join('');
  const left = S.slots.length - Wh.filled(S);
  $('wProg').innerHTML = S.over ? (S.won ? 'Toutes les cases sont remplies !' : 'Niveau terminé') : `Trouve ces <em>${S.slots.length} mots</em> · encore ${left}`;
  $('wSlots').innerHTML = S.slots.map((len, i) => {
    const f = S.found.find(x => x.s === i), ans = S.answers[i] || '';
    const word = f ? f.w : ans || (S.hint.s === i ? S.hint.t : '');
    const cls = f ? 'slot done' : ans ? 'slot missed' : 'slot';
    return `<span class="${cls}" style="${f ? '--pc:' + COLORS[f.p] : ''}" aria-label="Mot de ${len} lettres${f ? ' : ' + esc(f.w) : ''}">${[...Array(len)].map((_, k) => { const c = word[k] && word[k] !== '_' ? word[k] : ''; return `<i class="${!f && !ans && c ? 'h' : ''}">${esc(c)}</i>`; }).join('')}</span>`;
  }).join('');
  $('wWord').innerHTML = w ? [...w].map(l => `<span class="t">${esc(l)}</span>`).join('') : '<span class="t ghost"></span>';
  const pts = V.wsel.map(i => wpos(perm.indexOf(i), n).map(v => v.toFixed(1)).join(',')).join(' ');
  $('wheel').innerHTML = `<svg viewBox="0 0 100 100"><polyline points="${pts}" fill="none" stroke="var(--pc)" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" opacity=".6"/></svg>` +
    perm.map((li, k) => { const [x, y] = wpos(k, n); return `<button type="button" class="wl${V.wsel.includes(li) ? ' on' : ''}" data-i="${li}" style="left:${x}%;top:${y}%"${act ? '' : ' disabled'}>${esc(L[li])}</button>`; }).join('');
  const bonus = S.found.filter(f => f.s < 0);
  $('wFound').innerHTML = bonus.length ? `<p class="small" style="width:100%;margin:0">Mots bonus (${bonus.length}) :</p>` + bonus.map(f => `<span class="chip${f.w === V.newW ? ' new' : ''}" style="--pc:${COLORS[f.p]}">${esc(f.w)}</span>`).join('')
    : `<p class="small" style="margin:0">Les autres mots trouvés comptent en bonus · ${S.total} mots possibles</p>`;
}
function wheelAdd(i) {
  if (!canAct() || V.wsel.includes(i)) return;
  V.wsel.push(i); renderWheel(true); say(E.U(V.wsel.map(j => S.letters[j]).join('')), 'info');
}
function submitWheel() {
  if (!canAct()) return;
  const w = V.wsel.map(i => S.letters[i]).join('');
  if (w.length < 3) return say('Il faut au moins 3 lettres.', 'err');
  V.wsel = []; renderWheel(true); intent('word', { w });
}
$('wheel').addEventListener('pointerdown', e => {
  const b = e.target.closest('.wl'); if (!b || !canAct()) return;
  e.preventDefault(); const i = +b.dataset.i;
  if (V.wsel[V.wsel.length - 1] === i) { V.wsel.pop(); renderWheel(true); return; }   // toucher la dernière lettre l'enlève
  try { $('wheel').setPointerCapture(e.pointerId); } catch (err) {}
  V.drag = { moved: false }; wheelAdd(i);
});
$('wheel').addEventListener('pointermove', e => {
  if (!V.drag) return;
  const b = document.elementFromPoint(e.clientX, e.clientY)?.closest('.wl'); if (!b) return;
  const i = +b.dataset.i;
  if (!V.wsel.includes(i)) { V.drag.moved = true; wheelAdd(i); }
  else if (V.wsel.length >= 2 && V.wsel[V.wsel.length - 2] === i) { V.wsel.pop(); V.drag.moved = true; renderWheel(true); }
});
const endDrag = () => { const d = V.drag; V.drag = null; if (d && d.moved && V.wsel.length >= 3) submitWheel(); };
$('wheel').addEventListener('pointerup', endDrag); $('wheel').addEventListener('pointercancel', () => { V.drag = null; });
$('shuffleW').onclick = () => { if (!S || S.mode !== 'roue') return; E.shuffle(wperm()); renderWheel(canAct()); };
// ----- pendu -----
const HANG = ['<line class="gal" x1="8" y1="104" x2="70" y2="104"/>', '<line class="gal" x1="24" y1="104" x2="24" y2="6"/>', '<line class="gal" x1="24" y1="6" x2="82" y2="6"/>',
  '<line class="gal" x1="24" y1="24" x2="42" y2="6"/>', '<line class="gal" x1="82" y1="6" x2="82" y2="20"/>', '<circle class="man" cx="82" cy="29" r="9"/>',
  '<line class="man" x1="82" y1="38" x2="82" y2="66"/>', '<line class="man" x1="82" y1="46" x2="70" y2="58"/>', '<line class="man" x1="82" y1="46" x2="94" y2="58"/>',
  '<path class="man" d="M82 66 L72 86 M82 66 L92 86"/>'];
function renderHang() {
  $('hLives').innerHTML = [...Array(S.maxErr)].map((_, i) => `<span class="${i < S.maxErr - S.errors ? '' : 'lost'}" aria-hidden="true">♥</span>`).join('') + `<span class="small" style="align-self:center;margin-left:8px;color:var(--soft)">${S.maxErr - S.errors} ${plur(S.maxErr - S.errors, 'vie', 'vies')}</span>`;
  const k = S.over && !S.won ? HANG.length : Math.round(S.errors / S.maxErr * HANG.length);
  $('hang').innerHTML = HANG.slice(0, k).join('');
  const shown = S.word || S.mask;
  $('hMask').innerHTML = [...shown].map((c, i) => `<span class="t${S.mask[i] !== '_' ? ' open' : S.word ? ' got' : ''}">${c === '_' ? '' : esc(c)}</span>`).join('');
  const bad = [...S.tried].filter(l => !(S.word || S.mask).includes(l) || (!S.word && !S.mask.includes(l)));
  $('hInfo').innerHTML = bad.length ? `Lettres absentes : <b>${esc(bad.map(E.U).join(' '))}</b>` : 'Propose une lettre au clavier.';
}
// ----- scores -----
function scoresHTML() {
  return S.players.map((p, i) => ({ p, i })).sort((a, b) => b.p.score - a.p.score)
    .map(({ p, i }, r) => `<div class="scorerow" style="--pc:${COLORS[i]}"><span class="rk">${r + 1}</span><span class="avatar">${esc(initial(p.name))}</span><span>${esc(p.name)}${i === V.me ? ' (vous)' : ''}</span><b>${p.score}</b></div>`).join('');
}
function renderScores() { $('scoreCard').classList.toggle('hidden', !S.scores); if (S.scores) $('scores').innerHTML = scoresHTML(); }

function finish() {
  const st = E.stars(S), m = S.mode;
  if (S.won && V.party !== S.gid) { V.party = S.gid; confetti(); }
  if (V.recorded !== S.gid) { V.recorded = S.gid; rec.played++; if (S.won) { rec.won++; rec.stars += st; } store.set('echelle-record', rec); drawRecord(); }
  $('playZone').classList.add('hidden'); const w = $('win'); w.classList.remove('hidden'); w.classList.toggle('lost', !S.won);
  const stars = `<div class="stars" aria-label="${st} étoiles sur 3">${'★'.repeat(st)}<span class="off">${'★'.repeat(3 - st)}</span></div>`;
  const hints = S.hints ? `, avec ${S.hints} ${plur(S.hints, 'indice', 'indices')}` : ', sans indice';
  let html = '';
  if (m === 'echelle') {
    const moves = S.chain.length - 1, s = E.path(S.a, S.b, E.setFor(S, dico)), same = S.won && s && s.join() === S.chain.map(x => x.w).join();
    html = (S.won ? `<h3>Bravo l'équipe !</h3>${stars}<p>${E.U(S.a)} → ${E.U(S.b)} en <b>${moves}</b> ${plur(moves, 'coup', 'coups')} (minimum ${S.opt})${hints}.${st === 3 ? ' Un chemin parfait !' : ''}</p>`
      : `<h3>Niveau abandonné</h3><p>Il fallait relier ${E.U(S.a)} à ${E.U(S.b)}.</p>`) +
      (same ? '' : `<p class="small">${S.won && moves === S.opt ? 'Un autre chemin parfait' : 'Un chemin le plus court'} :</p><p class="sol">${esc((s || []).join(' → '))}</p>`);
  } else if (m === 'roue') {
    const left = Wh.subwords(S.letters.join('')).filter(x => !S.found.some(f => f.w === x) && !S.answers.includes(x));
    html = (S.won ? `<h3>Niveau réussi !</h3>${stars}` : '<h3>Niveau abandonné</h3>') + `<p>${S.found.length} ${plur(S.found.length, 'mot trouvé', 'mots trouvés')}${hints}.</p>` +
      (left.length ? `<p class="small">D'autres mots possibles :</p><p class="sol">${esc(left.slice(0, 30).join(' · '))}${left.length > 30 ? ' …' : ''}</p>` : '<p>Tous les mots possibles ont été trouvés !</p>');
  } else {
    html = (S.won ? `<h3>Mot trouvé !</h3>${stars}` : '<h3>Perdu…</h3>') + `<p>Le mot était <b>${esc(E.U(S.word || SECRET))}</b>${S.won ? hints : ''}.</p>`;
  }
  if (S.scores) html += `<div class="card" style="margin:12px auto;max-width:360px;text-align:left"><h2>Scores</h2>${scoresHTML()}</div>`;
  let btns;
  if (V.mode === 'local') btns = `<button id="next">Niveau suivant</button>${m === 'echelle' && S.custom ? '<button class="ghost" id="same">Rejouer la même</button>' : ''}`;
  else if (V.mode === 'host') btns = '<button id="next">Niveau suivant pour tous</button>';
  else btns = `<p class="small">En attente de ${esc(G ? G.hostName : 'l\'hôte')} pour le niveau suivant…</p>`;
  w.innerHTML = html + `<div class="row" style="justify-content:center">${btns}</div>`;
}

// ---------- actions (local / hôte : seule autorité) ----------
function intent(type, data = {}) {
  if (!S) return;
  if (V.mode === 'guest') {
    if (!G || !G.hostId) return;
    G.net.send({ t: type, w: data.w, l: data.l }, G.hostId);
    if (type === 'move' || type === 'word' || type === 'guess') say('Envoyé…', 'info');
    return;
  }
  const seat = V.mode === 'local' ? S.turn : V.me;
  const r = handle(seat, type, data);
  if (r) { say(r.err, 'err', r.html); shake(); }
}
const txt12 = x => typeof x === 'string' ? x.slice(0, 12) : '';
function handle(seat, type, d) {
  if (!S || S.over) return { err: 'La partie est terminée.' };
  if (['move', 'word', 'letter', 'guess', 'hint', 'pass'].includes(type) && seat !== S.turn) return { err: 'Ce n\'est pas votre tour.' };
  const m = S.mode, who = S.players[seat]?.name || '', next = () => S.players.length > 1 ? ` À ${P().name}.` : '';
  switch (type) {
    case 'move': {
      if (m !== 'echelle') return { err: 'Action inconnue.' };
      const set = E.setFor(S, dico), w = E.norm(txt12(d.w));
      const c = E.check(S, set, w); if (c.err) return { err: c.err };
      if (c.unknown) {
        if (V.mode === 'local' || seat === V.me) { V.pendingLocal = w; return { html: `« ${esc(E.U(w))} » n'est pas dans le dictionnaire.<br><button type="button" class="ghost" id="accept">${S.players.length > 1 ? 'L\'équipe accepte ce mot' : 'Accepter ce mot'}</button>` }; }
        H.pendingWord = { w, seat, n: S.chain.length }; renderApprove(); alertHost(`${who} propose « ${E.U(w)} » : à vous de décider.`);
        return { err: `« ${E.U(w)} » n'est pas dans le dictionnaire : ${H.name} décide.` };
      }
      E.play(S, w, seat); break;
    }
    case 'word': {
      if (m !== 'roue' || !Array.isArray(SECRET)) return { err: 'Action inconnue.' };
      const w = E.norm(txt12(d.w)), c = Wh.check(S, w); if (c.err) return { err: c.err };
      const s = Wh.slotOf(S, SECRET, w);
      S.found.push({ w, p: seat, s }); E.award(S, seat, w.length);
      if (s >= 0 && S.hint.s === s) S.hint = { s: -1, t: '' };
      if (Wh.filled(S) >= S.slots.length) { S.over = true; S.won = true; S.deadline = 0; S.answers = SECRET.slice(); S.note = { k: 'ok', t: `${who} trouve ${E.U(w)} : niveau réussi !` }; }
      else { E.advance(S); S.note = { k: 'ok', t: `${who} trouve ${E.U(w)}${s < 0 ? ' (mot bonus)' : ''} : +${w.length}.` + next() }; }
      break;
    }
    case 'letter': case 'guess': {
      if (m !== 'pendu' || !SECRET) return { err: 'Action inconnue.' };
      const val = E.norm(txt12(type === 'letter' ? d.l : d.w)), r = type === 'letter' ? Hg.letter(S, SECRET, val.slice(0, 1)) : Hg.word(S, SECRET, val);
      if (r.err) return { err: r.err };
      if (r.hit) E.award(S, seat, r.hit);
      const what = type === 'letter' ? `la lettre ${E.U(val.slice(0, 1))}` : `le mot ${E.U(val)}`;
      if (r.done) { E.award(S, seat, 3); S.over = true; S.won = true; S.deadline = 0; S.note = { k: 'ok', t: `${who} trouve le mot ${E.U(SECRET)} !` }; }
      else if (r.lost) { S.over = true; S.won = false; S.deadline = 0; S.note = { k: 'err', t: `${who} propose ${what}… Perdu ! Le mot était ${E.U(SECRET)}.` }; }
      else { E.advance(S); S.note = { k: r.hit ? 'ok' : 'err', t: `${who} propose ${what} : ${r.hit ? (r.hit > 1 ? r.hit + ' lettres trouvées !' : 'bien vu !') : 'raté.'}` + next() }; }
      break;
    }
    case 'hint': {
      const pre = S.players.length > 1 ? who + ' demande un indice. ' : '';
      if (m === 'roue') { const r = Wh.hint(S, SECRET); if (r.err) return { err: r.err }; S.hint = { s: r.s, t: r.t }; S.hints++; S.note = { k: 'info', t: pre + r.msg }; }
      else if (m === 'pendu') { const r = Hg.hint(S, SECRET); if (r.err) return { err: r.err }; S.hints++; if (r.done) { S.over = true; S.won = true; S.deadline = 0; } S.note = { k: 'info', t: pre + r.msg }; }
      else { const r = E.hint(S, E.setFor(S, dico)); if (r.err) return { err: r.err }; S.note = { k: 'info', t: pre + r.msg }; }
      break;
    }
    case 'pass': { E.advance(S); S.note = { k: 'info', t: `${who} passe la main à ${P().name}.` }; break; }
    case 'undo': if (!E.undo(S)) return { err: 'Rien à annuler.' }; break;
    case 'giveup': S.over = true; S.won = false; S.deadline = 0; if (m === 'pendu') S.word = SECRET; if (m === 'roue') S.answers = SECRET.slice(); S.note = { k: 'err', t: 'Niveau abandonné.' + (m === 'pendu' ? ` Le mot était ${E.U(SECRET)}.` : '') }; break;
    default: return { err: 'Action inconnue.' };
  }
  changed(true); return null;
}
function changed(pop) {
  V.sel = -1; V.pend = ''; V.pendingLocal = null; V.wsel = [];
  if (H && H.pendingWord && (S.mode !== 'echelle' || S.chain.length !== H.pendingWord.n || S.turn !== H.pendingWord.seat || S.over)) H.pendingWord = null;
  if (S.mode === 'echelle' && S.hint.lvl > 0 && canAct()) V.sel = S.hint.idx;
  say(S.note.t, S.note.k); render(pop);
  if (S.over) finish(); else { $('win').classList.add('hidden'); $('playZone').classList.remove('hidden'); }
  if (V.mode === 'host') hostBroadcast();
}
function acceptOwnWord() {
  const w = V.pendingLocal; if (!w || !canAct() || S.mode !== 'echelle') return;
  const c = E.check(S, E.setFor(S, dico), w); if (c.err) return say(c.err, 'err');
  if (!S.extra.includes(w)) S.extra.push(w); remember(w);
  E.play(S, w, V.mode === 'local' ? S.turn : V.me); changed(true);
}

// ---------- saisie ----------
function selectTile(i) {
  if (!canAct()) return;
  if (V.sel >= 0 && V.pend && V.sel !== i) say(`Une seule lettre par tour : le changement de la ${E.ord(V.sel)} lettre est annulé.`, 'info');
  else if (V.sel === i) { V.pend = ''; render(); return say(`Choisissez la lettre qui remplace le ${E.U(cur()[i])}.`, 'info'); }
  else say(`Choisissez la lettre qui remplace le ${E.U(cur()[i])}.`, 'info');
  V.sel = i; V.pend = ''; render();
}
function typeLetter(l) {
  if (!canAct()) return;
  if (V.sel < 0) return say('Touchez d\'abord la lettre à changer dans le dernier mot.', 'err');
  if (l === cur()[V.sel]) { V.pend = ''; render(); return say(`C'est déjà un ${E.U(l)} : choisissez une autre lettre.`, 'err'); }
  V.pend = l; render(); say(`${E.U(cur().slice(0, V.sel) + l + cur().slice(V.sel + 1))} ? Appuyez sur Valider.`, 'info');
}
function submitTiles() {
  if (!canAct()) return;
  if (V.sel < 0 || !V.pend) return say('Choisissez une lettre à changer et sa nouvelle valeur.', 'err');
  const c = cur(); intent('move', { w: c.slice(0, V.sel) + V.pend + c.slice(V.sel + 1) });
}
$('cur').addEventListener('click', e => { const b = e.target.closest('.t'); if (b) selectTile(+b.dataset.i); });
$('kb').addEventListener('click', e => {
  const b = e.target.closest('.k'); if (!b || !S) return;
  if (S.mode === 'pendu') { if (canAct()) intent('letter', { l: b.dataset.l }); } else typeLetter(b.dataset.l);
});
$('ok').onclick = () => S && S.mode === 'roue' ? submitWheel() : submitTiles();
$('clear').onclick = () => {
  if (S && S.mode === 'roue') { V.wsel = []; renderWheel(canAct()); return say('Touchez les lettres de la roue.', 'info'); }
  V.sel = -1; V.pend = ''; render(); say('Touchez la lettre à changer.', 'info');
};
$('msg').addEventListener('click', e => { if (e.target.id === 'accept') acceptOwnWord(); });
$('typeForm').addEventListener('submit', e => {
  e.preventDefault(); if (!canAct()) return;
  const parts = $('word').value.split(/[^A-Za-zÀ-ÿœŒæÆ]+/).filter(Boolean); $('word').value = '';
  intent(S.mode === 'roue' ? 'word' : S.mode === 'pendu' ? 'guess' : 'move', { w: parts[parts.length - 1] || '' });
});
$('hint').onclick = () => intent('hint');
$('pass').onclick = () => intent('pass');
$('undo').onclick = () => intent('undo');
$('giveup').onclick = () => intent('giveup');
$('showCount').onchange = e => { cfg.showCount = e.target.checked; saveCfg(); render(); };
$('win').addEventListener('click', e => {
  if (e.target.id === 'next') nextLevel();
  if (e.target.id === 'same') startLocal(S.a, S.b);
});
document.addEventListener('keydown', e => {
  if ($('game').classList.contains('hidden') || !canAct()) return;
  if (e.target.closest('input,textarea,select') || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = E.norm(e.key), letter = k.length === 1 && e.key.length === 1;
  if (S.mode === 'pendu') { if (letter) { e.preventDefault(); intent('letter', { l: k }); } return; }
  if (S.mode === 'roue') {
    if (letter) { e.preventDefault(); const i = S.letters.findIndex((l, j) => l === k && !V.wsel.includes(j)); if (i >= 0) wheelAdd(i); }
    else if (e.key === 'Enter') { e.preventDefault(); submitWheel(); }
    else if (e.key === 'Backspace') { e.preventDefault(); V.wsel.pop(); renderWheel(true); }
    else if (e.key === 'Escape') { e.preventDefault(); $('clear').click(); }
    return;
  }
  if (e.key === 'Enter') { if (e.target.closest('button') && !e.target.closest('.k,.cur .t')) return; e.preventDefault(); submitTiles(); }
  else if (e.key === 'Escape' || e.key === 'Backspace') { e.preventDefault(); $('clear').click(); }
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); const d = e.key === 'ArrowLeft' ? -1 : 1; selectTile(((V.sel < 0 ? (d > 0 ? -1 : 0) : V.sel) + d + S.len) % S.len); }
  else if (letter) { e.preventDefault(); typeLetter(k); }
});

// Minuteur : l'hôte (ou le téléphone en local) décide ; l'invité affiche
setInterval(() => {
  if (!S || $('game').classList.contains('hidden')) return;
  const bar = $('timer');
  if (!S.time || S.over) { bar.classList.add('hidden'); $('turn').textContent = $('turnTop').textContent = turnText(); return; }
  bar.classList.remove('hidden');
  const dl = V.mode === 'guest' ? V.guestDeadline : S.deadline, left = Math.max(0, dl - Date.now());
  bar.firstElementChild.style.width = (left / (S.time * 1000) * 100) + '%'; bar.classList.toggle('low', left < 10000);
  $('turn').textContent = $('turnTop').textContent = turnText() + ` · ${Math.ceil(left / 1000)} s`;
  if (V.mode !== 'guest' && S.deadline && left <= 0) {
    const was = P().name; E.advance(S); S.note = { k: 'info', t: `Temps écoulé pour ${was}. À ${P().name} !` }; changed();
  }
}, 250);

// ---------- écran anti-veille pendant une partie en ligne ----------
async function wake(on) {
  try { if (on && 'wakeLock' in navigator) V.lock = await navigator.wakeLock.request('screen'); else if (!on && V.lock) { await V.lock.release(); V.lock = null; } } catch (e) {}
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && (H || G)) wake(true); });

// ---------- autorisation « Réseau local » ----------
async function refreshLan() {
  const st = await N.lanPermission();
  for (const box of document.querySelectorAll('[data-lan]')) {
    box.classList.toggle('hidden', st !== 'prompt' && st !== 'denied');
    const p = box.querySelector('[data-lantext]'), b = box.querySelector('[data-asklan]');
    if (st === 'denied') { p.textContent = 'L\'accès au réseau local a été refusé : deux téléphones Android de la maison ne pourront pas se connecter. Pour le réactiver : touchez l\'icône à gauche de l\'adresse du site (ou Paramètres du navigateur → Paramètres des sites), puis « Réseau local » → Autoriser. Rechargez ensuite la page.'; b.classList.add('hidden'); }
    else { p.textContent = 'Sans cette autorisation, deux téléphones Android (Chrome, Brave…) dans la même maison ne peuvent pas se connecter entre eux.'; b.classList.remove('hidden'); }
  }
  return st;
}
document.addEventListener('click', async e => {
  if (!e.target.closest('[data-asklan]')) return;
  const st = await N.askLan(); await refreshLan();
  toast(st === 'granted' ? 'Accès au réseau local autorisé.' : st === 'denied' ? 'Accès refusé : voir la marche à suivre.' : 'Si une fenêtre s\'affiche, touchez « Autoriser ».');
});
// À l'ouverture ou à la jonction d'une salle (un appui sur bouton), on demande l'autorisation si besoin
async function lanBeforeOnline() { const st = await N.lanPermission(); if (st === 'prompt') { await N.askLan(); } refreshLan(); }

// ---------- diagnostic réseau ----------
function friendlyError(d) {
  const e = String(d && (d.error && (d.error.message || d.error)) || d || '').toLowerCase();
  if (e.includes('password') || e.includes('decrypt')) return 'Les deux téléphones n\'utilisent pas le même code.';
  if (N.rtcDiag.lan === 'prompt' || N.rtcDiag.lan === 'denied') return 'Les deux téléphones se sont trouvés, mais ce navigateur n\'a pas l\'autorisation « Réseau local ». Autorisez-la (encadré orange) sur les deux téléphones, puis recommencez.';
  return 'Les deux téléphones se sont trouvés, mais le réseau bloque la connexion directe entre eux (souvent en 4G). La solution : activer un relais TURN (voir le README, « Ajouter un relais TURN »).';
}
function onNetError(d) {
  const m = friendlyError(d);
  if (H) { H.lastErr = m; renderLobby(); toast('Connexion impossible avec un téléphone : voir le message.'); }
  if (G) { G.lastErr = m; renderJoin(m); }
}
N.rtcDiag.onFail = () => {
  const net = (H && H.net) || (G && G.net);
  // Un nouvel essai automatique (au plus une fois par minute), seulement si personne n'est connecté
  if (net && net.relayReady()) { toast('Lien direct bloqué : passage par le relais de secours…'); return; }
  if (net && net.peerCount() === 0 && (!net.retried || Date.now() - net.retried > 60000)) {
    net.retried = Date.now(); toast('Connexion difficile : nouvel essai…'); setTimeout(() => net.refresh(), 1000); return;
  }
  onNetError({ error: 'ice failed' });
};
function diagText(net) {
  const r = net.relays(), n = net.peerCount();
  const m = net.mqtt(), rt = net.routes(), nr = rt.filter(x => x === 'relais').length;
  const parts = [r ? `${r.open}/${r.total} relais joignables` : 'relais : état inconnu', `${n} téléphone${n > 1 ? 's' : ''} connecté${n > 1 ? 's' : ''}${nr ? ` (dont ${nr} par le relais de secours)` : ''}`];
  if (m) parts.push(`secours ${m.open}/${m.total}`);
  if (net.turn) parts.push('relais TURN activé');
  return { t: 'Réseau : ' + parts.join(' · '), bad: !!(r && r.total && r.open === 0) && !(m && m.open) };
}
setInterval(() => {
  const net = (H && H.net) || (G && G.net);
  for (const id of ['diagH', 'diagG', 'diagGame']) {
    const el = $(id); if (!net) { el.textContent = ''; continue; }
    const d = diagText(net); el.textContent = d.bad ? d.t + ' — vérifiez la connexion internet.' : d.t; el.classList.toggle('bad', d.bad);
  }
  $('diagGame').classList.toggle('hidden', !net);
  if (!$('join').classList.contains('hidden') || !$('hostLobby').classList.contains('hidden')) refreshLan();
  const rep = net ? `Version ${APP_VERSION} (protocole ${N.PROTO})\n` + N.rtcReport(net) : '';
  for (const el of document.querySelectorAll('.techOut')) el.textContent = rep;
  for (const el of document.querySelectorAll('details.tech')) el.classList.toggle('hidden', !net);
}, 1500);
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-copydiag]'); if (!b) return;
  const t = b.parentElement.querySelector('.techOut').textContent;
  toast(await copyText(t) ? 'Diagnostic copié : collez-le dans votre message.' : 'Copie impossible : faites une capture d\'écran.');
});
// Au retour dans l'application (après être passé sur WhatsApp, par exemple) : on relance les relais
// et, s'ils sont tous coupés, on se reconnecte à la salle.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const net = (H && H.net) || (G && G.net); if (!net) return;
  net.wake();
  setTimeout(() => { const r = net.relays(); if (r && r.total && r.open === 0) { net.refresh(); toast('Reconnexion au réseau…'); } }, 2500);
});

// =====================================================================
// HÔTE
// =====================================================================
const inviteUrl = () => location.origin + location.pathname + '#' + N.fmtCode(H.code);
const inviteText = () => `Rejoins ma partie de « ${E.MODES[H.mode]} » ! Touche ce lien : ${inviteUrl()}\nOu ouvre le jeu, choisis « Rejoindre » et entre le code : ${N.fmtCode(H.code)}`;

async function createRoom() {
  const name = cleanName($('hostName').value);
  if (!name) { $('createMsg').textContent = 'Indiquez votre prénom.'; $('hostName').focus(); return; }
  $('createMsg').textContent = ''; cfg.myName = name; saveCfg();
  H = { code: N.genCode(), name, max: cfg.hMax, mode: cfg.hMode, lens: cfg.hLens.slice(), diff: cfg.hDiff, time: cfg.hTime, shuffle: cfg.hShuffle, scores: cfg.hScores,
    net: null, selfId: '', peers: new Map(), seats: [{ name, id: '' }], started: false, pendingWord: null, copied: false };
  $('codeShow').innerHTML = N.fmtCode(H.code).split('-').map(g => `<span>${g}</span>`).join('');
  $('shareInvite').classList.toggle('hidden', !navigator.share);
  show('hostLobby'); renderLobby('Ouverture de la salle…');
  try { H.net = await N.openRoom(H.code); }
  catch (e) { H = null; info('Connexion impossible', 'Le module de jeu en ligne n\'a pas pu se charger. Vérifiez votre connexion internet puis réessayez.'); return; }
  H.selfId = H.net.selfId; H.seats[0].id = H.selfId;
  H.net.onJoin(hostJoin); H.net.onLeave(hostLeave); H.net.onMessage(hostMsg); H.net.onError(onNetError);
  netPill('En ligne · hôte'); wake(true); renderLobby();
}
function hostJoin(id) {
  if (!H || typeof id !== 'string') return;
  if (!H.peers.has(id)) H.peers.set(id, { st: 'new', name: '', emo: undefined, times: [], back: false });
  H.net.send({ t: 'host', v: N.PROTO, name: H.name, max: H.max, n: H.seats.length, started: H.started }, id);
}
function hostLeave(id) {
  if (!H) return; const r = H.peers.get(id); if (!r) return;
  if (r.st === 'ok' && H.started && S) {
    r.st = 'gone'; const i = S.players.findIndex(p => p.id === id);
    if (i >= 0 && S.players[i].on) {
      S.players[i].on = false; if (S.turn === i && !S.over) E.advance(S);
      S.note = { k: 'err', t: `${S.players[i].name} a perdu la connexion : retour possible avec le même lien.` }; changed();
    }
  } else if (r.st === 'ok') { H.seats = H.seats.filter(s => s.id !== id); H.peers.delete(id); lobbyBroadcast(); }
  else H.peers.delete(id);
  renderLobby(); renderApprove();
}
async function hostMsg(d, id) {
  if (!H || typeof id !== 'string' || !d || typeof d !== 'object' || typeof d.t !== 'string') return;
  let r = H.peers.get(id); if (!r) { r = { st: 'new', name: '', emo: undefined, times: [], back: false }; H.peers.set(id, r); }
  // anti-inondation : 12 messages par seconde maximum, au-delà on bloque ce téléphone
  const now = Date.now(); r.times = r.times.filter(t => now - t < 1000); r.times.push(now);
  if (r.times.length > 12) { if (r.st !== 'ok') r.st = 'refused'; return; }
  try { if (JSON.stringify(d).length > 500) return; } catch (e) { return; }
  if (r.st === 'refused') return;
  if (d.t === 'hello') {
    if (r.st === 'ok') { H.net.send({ t: 'acc' }, id); if (H.started && S) H.net.send(stateMsg(), id); else lobbyBroadcast(); return; }
    if (r.st === 'pending') return;
    const name = cleanName(d.name) || 'Invité';
    if (H.started) { if (!S || !S.players.some(p => !p.on)) return refusePeer(id, 'La partie a déjà commencé.'); }
    else if (H.seats.length >= H.max) return refusePeer(id, 'La partie est complète.');
    if ([...H.peers.values()].filter(x => x.st === 'pending').length >= 3) return refusePeer(id, 'Trop de demandes en attente, réessayez dans un instant.');
    H.lastErr = ''; r.back = r.st === 'gone' || H.started; r.st = 'pending'; r.name = name; r.emo = undefined;
    H.net.send({ t: 'wait' }, id); renderLobby(); renderApprove();
    r.emo = await N.safetyEmojis(H.net, id); renderLobby(); renderApprove();
    alertHost(`${name} ${r.back ? 'veut revenir' : 'veut rejoindre'} : vérifiez les émojis.`);
    return;
  }
  if (r.st !== 'ok' || !H.started || !S) return;
  if (d.t === 'bye') return hostLeave(id);
  const seat = S.players.findIndex(p => p.id === id); if (seat < 0) return;
  if (!['move', 'word', 'guess', 'letter', 'hint', 'pass'].includes(d.t)) return;
  if ((d.t === 'move' || d.t === 'word' || d.t === 'guess') && (typeof d.w !== 'string' || d.w.length > 12)) return;
  if (d.t === 'letter' && (typeof d.l !== 'string' || d.l.length > 2)) return;
  const res = handle(seat, d.t, { w: d.w, l: d.l });
  if (res && res.err) H.net.send({ t: 'err', m: res.err.slice(0, 300) }, id);
}
function alertHost(t) {
  toast(t); try { navigator.vibrate && navigator.vibrate([120, 60, 120]); } catch (e) {}
  const box = $('game').classList.contains('hidden') ? $('invites') : $('approve');
  const el = box.lastElementChild; if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
}
function acceptPeer(id) {
  const r = H && H.peers.get(id); if (!r || r.st !== 'pending') return;
  if (!H.started) {
    if (H.seats.length >= H.max) return refusePeer(id, 'La partie est complète.');
    r.st = 'ok'; H.seats.push({ name: r.name, id }); H.net.send({ t: 'acc' }, id); lobbyBroadcast();
    if (H.seats.length >= H.max) for (const [pid, x] of H.peers) if (x.st === 'pending') refusePeer(pid, 'La partie est complète.');
    toast(`${r.name} a rejoint la partie.`);
  } else {
    let i = S.players.findIndex(p => !p.on && p.name === r.name); if (i < 0) i = S.players.findIndex(p => !p.on);
    if (i < 0) return refusePeer(id, 'La partie est complète.');
    const old = S.players[i].id; if (old && old !== id) H.peers.delete(old);
    S.players[i].id = id; S.players[i].on = true; r.st = 'ok'; H.net.send({ t: 'acc' }, id);
    S.note = { k: 'info', t: `${S.players[i].name} est de retour !` }; changed();
  }
  renderLobby(); renderApprove();
}
function refusePeer(id, why) {
  const r = H && H.peers.get(id); if (r) r.st = 'refused';
  H.net.send({ t: 'ref', why }, id); renderLobby(); renderApprove();
}
function lobbyBroadcast() {
  for (const [id, r] of H.peers) if (r.st === 'ok') H.net.send({ t: 'lobby', seats: H.seats.map(s => s.name), max: H.max }, id);
}
const stateMsg = () => ({ t: 'st', s: S, left: S.deadline ? Math.max(0, S.deadline - Date.now()) : 0 });
function hostBroadcast() {
  if (!H || !H.net) return; const m = stateMsg();
  // uniquement aux joueurs acceptés (jamais en diffusion générale)
  for (const [id, r] of H.peers) if (r.st === 'ok') H.net.send(m, id);
}
function invitesHTML() {
  return [...H.peers].filter(([, r]) => r.st === 'pending').map(([id, r]) => `<div class="invite">
    <h3>${esc(r.name)} ${r.back ? 'veut revenir' : 'veut rejoindre'}</h3>
    ${r.emo === undefined ? '<p class="small">Calcul des émojis de vérification…</p>' : r.emo ? `<p class="small">Demandez-lui s'il voit exactement ces 3 émojis :</p>${emoHTML(r.emo)}` : '<p class="small">Vérification par émojis impossible sur ce réseau. N\'acceptez que si vous êtes sûr de la personne.</p>'}
    <div class="row" style="justify-content:center"><button class="okb" data-acc="${esc(id)}"${r.emo === undefined ? ' disabled' : ''}>✓ ${r.emo ? 'Mêmes émojis : accepter' : 'Accepter'}</button><button class="danger" data-ref="${esc(id)}">Refuser</button></div></div>`).join('');
}
function renderLobby(status) {
  if (!H) return;
  const pending = [...H.peers.values()].some(r => r.st === 'pending'), n = H.seats.length, full = n >= H.max;
  const st = { 1: H.copied ? 'done' : 'now', 2: pending || n > 1 ? 'done' : H.copied ? 'now' : '', 3: pending ? 'now' : n > 1 ? 'done' : '', 4: pending ? 'now' : n > 1 ? 'done' : '', 5: !pending && n > 1 ? 'now' : '' };
  for (const li of $('hSteps').children) li.className = st[li.dataset.s] || '';
  $('invites').innerHTML = H.started ? '' : invitesHTML();
  $('seatTitle').textContent = `Joueurs (${n}/${H.max})`;
  $('seats').innerHTML = Array.from({ length: H.max }, (_, i) => H.seats[i] ? `<div class="seat full" style="--pc:${COLORS[i]}"><span class="dot"></span>${esc(H.seats[i].name)}${i === 0 ? ' (vous, hôte)' : H.net && H.net.via(H.seats[i].id) === 'relais' ? ' · par le relais' : ''}</div>` : '<div class="seat">Place libre</div>').join('');
  $('lobbyNote').textContent = status || (H.lastErr && n < 2 && !pending ? H.lastErr : null) || (!H.net ? '' : full ? 'Partie complète : les nouvelles demandes sont refusées automatiquement.' : `${H.max - n} place${H.max - n > 1 ? 's' : ''} libre${H.max - n > 1 ? 's' : ''}. Vous pouvez aussi lancer sans attendre.`);
  $('startOnline').disabled = !H.net || n < 2;
  $('copyInvite').disabled = $('copyCode').disabled = !H.net;
}
function renderApprove() {
  const box = $('approve');
  if (!H || V.mode !== 'host' || !S) { box.innerHTML = ''; return; }
  let h = invitesHTML();
  if (H.pendingWord) { const p = H.pendingWord; h += `<div class="invite"><h3>${esc(S.players[p.seat].name)} propose « ${esc(E.U(p.w))} »</h3><p class="small">Ce mot n'est pas dans le dictionnaire. Est-ce un vrai mot ?</p><div class="row" style="justify-content:center"><button class="okb" id="wordYes">Accepter le mot</button><button class="danger" id="wordNo">Refuser</button></div></div>`; }
  box.innerHTML = h;
}
function onInviteClick(e) {
  const a = e.target.closest('[data-acc]'), r = e.target.closest('[data-ref]');
  if (a) acceptPeer(a.dataset.acc); if (r) refusePeer(r.dataset.ref, 'L\'hôte a refusé la demande.');
  if (e.target.id === 'wordYes' && H.pendingWord) {
    const p = H.pendingWord; H.pendingWord = null;
    if (!S.over && S.chain.length === p.n && S.turn === p.seat) { const c = E.check(S, E.setFor(S, dico), p.w); if (!c.err) { if (!S.extra.includes(p.w)) S.extra.push(p.w); remember(p.w); E.play(S, p.w, p.seat); changed(true); return; } }
    renderApprove();
  }
  if (e.target.id === 'wordNo' && H.pendingWord) {
    const p = H.pendingWord; H.pendingWord = null; const pid = S.players[p.seat].id;
    if (pid) H.net.send({ t: 'err', m: `${H.name} a refusé « ${E.U(p.w)} ».` }, pid); renderApprove();
  }
}
$('invites').addEventListener('click', onInviteClick);
$('approve').addEventListener('click', onInviteClick);
function startOnline() {
  if (!H || H.seats.length < 2) return;
  H.started = true;
  for (const [id, r] of H.peers) if (r.st === 'pending') refusePeer(id, 'La partie a commencé.');
  V.mode = 'host';
  const r = E.newLevel({ ...levelOpts(), players: H.seats.map(s => ({ name: s.name, id: s.id })), extra: allExtra() }, null);
  if (r.err) { H.started = false; return toast(r.err); }
  H.pendingWord = null; applyLevel(r, 'host');
}
function closeRoom() {
  if (H && H.net) { for (const [id, r] of H.peers) if (r.st === 'ok' || r.st === 'pending') H.net.send({ t: 'close' }, id); const n = H.net; setTimeout(() => n.leave(), 300); }
  H = null; S = null; wake(false); netPill(''); show('home');
}
$('copyInvite').onclick = async () => { if (!H) return; if (await copyText(inviteText())) { H.copied = true; toast('Invitation copiée ! Collez-la dans WhatsApp ou un SMS.'); } else toast('Copie impossible : recopiez le code affiché.'); renderLobby(); };
$('copyCode').onclick = async () => { if (!H) return; if (await copyText(N.fmtCode(H.code))) { H.copied = true; toast('Code copié.'); } renderLobby(); };
$('shareInvite').onclick = async () => { if (!H) return; try { await navigator.share({ title: 'L\'échelle des mots', text: inviteText() }); H.copied = true; } catch (e) {} renderLobby(); };
$('startOnline').onclick = startOnline;
$('closeRoom').onclick = closeRoom;
$('doCreate').onclick = () => { lanBeforeOnline(); createRoom(); };

// =====================================================================
// INVITÉ
// =====================================================================
async function joinGame() {
  const code = extractCode($('codeIn').value), name = cleanName($('guestName').value);
  if (!code) { $('joinMsg').textContent = N.codeProblem($('codeIn').value.replace(/^.*#/s, '')); return; }
  if (!name) { $('joinMsg').textContent = 'Indiquez votre prénom.'; $('guestName').focus(); return; }
  $('joinMsg').textContent = ''; cfg.myName = name; saveCfg();
  G = { code, name, net: null, hostId: null, hostName: '', st: 'search', emo: undefined, seats: [], max: 0, timer: 0 };
  $('joinForm').classList.add('hidden'); $('joinWait').classList.remove('hidden'); renderJoin();
  try { G.net = await N.openRoom(code); }
  catch (e) { G = null; info('Connexion impossible', 'Le module de jeu en ligne n\'a pas pu se charger. Vérifiez votre connexion internet puis réessayez.'); return; }
  G.net.onJoin(() => {}); G.net.onLeave(guestLeave); G.net.onMessage(guestMsg); G.net.onError(onNetError);
  netPill('En ligne'); wake(true);
  G.timer = setTimeout(() => { if (G && !G.hostId) renderJoin(G.lastErr || 'Toujours personne… Vérifiez le code, et que la personne qui vous invite a bien la salle ouverte à l\'écran (pas seulement WhatsApp). Si ça ne vient toujours pas, essayez avec les deux téléphones sur le même Wi-Fi.'); }, 25000);
}
async function guestMsg(d, from) {
  if (!G || !d || typeof d !== 'object' || typeof d.t !== 'string') return;
  if (d.t === 'host') {
    if (G.hostId && G.hostId !== from) return;     // une seule autorité : le premier hôte rencontré
    if (d.v !== N.PROTO) return guestEnd('Versions différentes', 'Les deux téléphones n\'ont pas la même version du jeu. Sur les deux, fermez complètement l\'application puis rouvrez-la (elle se met à jour toute seule), vérifiez que le numéro de version en bas de l\'accueil est le même, et recommencez.');
    G.hostId = from; G.hostName = cleanName(d.name) || 'l\'hôte'; G.st = 'pending'; G.emo = undefined; G.lastErr = '';
    renderJoin(); G.net.send({ t: 'hello', name: G.name }, from);
    G.emo = await N.safetyEmojis(G.net, from); renderJoin();
    return;
  }
  if (from !== G.hostId) return;                    // on n'écoute que l'hôte
  switch (d.t) {
    case 'wait': G.st = 'pending'; renderJoin(); break;
    case 'acc': G.st = 'ok'; $('netBanner').classList.add('hidden'); renderJoin(); break;
    case 'ref': guestEnd('Entrée refusée', typeof d.why === 'string' ? d.why.slice(0, 200) : 'Refusé.'); break;
    case 'close': guestEnd('Partie terminée', `${G.hostName} a fermé la partie.`); break;
    case 'lobby':
      if (Array.isArray(d.seats) && d.seats.length <= 4 && Number.isInteger(d.max) && d.max <= 4) { G.seats = d.seats.map(cleanName); G.max = d.max; renderJoin(); }
      break;
    case 'st': {
      if (!E.validState(d.s)) return;
      const key = s => [s.turn, s.over, (s.chain || s.found || []).length, s.tried || ''].join('|');
      const prev = S && S.gid === d.s.gid ? key(S) : '';
      S = d.s; SECRET = ''; V.mode = 'guest'; V.me = S.players.findIndex(p => p.id === G.net.selfId); G.st = 'ok';
      V.guestDeadline = Date.now() + Math.max(0, Math.min(+d.left || 0, 600000));
      const ladderHint = () => { if (S.mode === 'echelle' && S.hint.lvl > 0 && canAct()) { V.sel = S.hint.idx; V.pend = ''; } };
      if ($('game').classList.contains('hidden') || !prev) { enterGame(); ladderHint(); render(); break; }
      $('netBanner').classList.add('hidden');
      if (prev !== key(S)) { V.sel = -1; V.pend = ''; V.wsel = []; }
      ladderHint();
      say(S.note.t, S.note.k); render(true);
      if (S.over) finish(); else { $('win').classList.add('hidden'); $('playZone').classList.remove('hidden'); }
      break;
    }
    case 'err': if (typeof d.m === 'string') { say(d.m.slice(0, 300), 'err'); shake(); } break;
  }
}
function guestLeave(id) {
  if (!G || id !== G.hostId) return;
  if (!$('game').classList.contains('hidden')) { const b = $('netBanner'); b.textContent = `Connexion perdue avec ${G.hostName}… On attend son retour.`; b.classList.remove('hidden'); }
  else renderJoin(`Connexion perdue avec ${G.hostName}… On attend son retour.`);
}
function guestEnd(title, text) { if (G) { clearTimeout(G.timer); G.net && G.net.leave(); } G = null; S = null; wake(false); info(title, text); }
function renderJoin(note) {
  if (!G) return;
  const st = { 1: 'done', 2: 'done', 3: G.st === 'pending' ? 'now' : G.st === 'ok' ? 'done' : '', 4: G.st === 'ok' ? 'done' : G.st === 'pending' && G.emo ? 'now' : '' };
  if (G.st === 'search') st[3] = 'now';
  for (const li of $('gSteps').children) li.className = st[li.dataset.s] || '';
  let status, help = '', emo = '';
  if (G.st === 'search') { status = 'Recherche de la partie…'; help = 'La personne qui vous invite doit avoir la salle ouverte à l\'écran.'; }
  else if (G.st === 'pending') {
    status = `Partie de ${G.hostName} trouvée !`;
    if (G.emo === undefined) help = 'Préparation des émojis de vérification…';
    else if (G.emo) { emo = emoHTML(G.emo); help = `Dites ces 3 émojis à ${G.hostName} : il doit voir exactement les mêmes pour vous accepter.`; }
    else help = `Vérification par émojis impossible sur ce réseau. ${G.hostName} peut quand même vous accepter.`;
  } else { status = 'C\'est bon, vous êtes dans la partie !'; help = `En attente que ${G.hostName} lance la partie.` + (G.net && G.net.via(G.hostId) === 'relais' ? ' (connexion par le relais de secours)' : ''); }
  $('joinStatus').textContent = status; $('myEmo').innerHTML = emo; $('joinHelp').textContent = note || help;
  $('gSeats').innerHTML = G.st === 'ok' && G.max ? Array.from({ length: G.max }, (_, i) => G.seats[i] ? `<div class="seat full" style="--pc:${COLORS[i]}"><span class="dot"></span>${esc(G.seats[i])}${G.seats[i] === G.name && i > 0 ? ' (vous)' : ''}</div>` : '<div class="seat">Place libre</div>').join('') : '';
  // reconnexion pendant une partie : les émojis s'affichent au-dessus du jeu
  if (!$('game').classList.contains('hidden') && G.st === 'pending') {
    const b = $('netBanner'); b.innerHTML = `Reconnexion : dites ces émojis à ${esc(G.hostName)} pour revenir dans la partie.${emoHTML(G.emo)}`; b.classList.remove('hidden');
  }
}
$('doJoin').onclick = () => { lanBeforeOnline(); joinGame(); };
$('cancelJoin').onclick = () => { if (G && G.net && G.hostId) G.net.send({ t: 'bye' }, G.hostId); guestEnd('Demande annulée', 'Vous pouvez rejoindre une autre partie quand vous voulez.'); show('home'); netPill(''); };
$('pasteCode').onclick = async () => {
  try { const t = await navigator.clipboard.readText(); const c = extractCode(t); if (c) { $('codeIn').value = N.fmtCode(c); $('guestName').focus(); } else toast('Aucun code trouvé dans le presse-papiers.'); }
  catch (e) { toast('Faites un appui long dans la case puis « Coller ».'); $('codeIn').focus(); }
};
$('codeIn').addEventListener('input', () => { const c = extractCode($('codeIn').value); if (c) $('codeIn').value = N.fmtCode(c); });

// ---------- quitter ----------
$('quit').onclick = () => {
  if (V.mode === 'local') { show('local'); drawLocalSetup(); return; }
  if (!V.quitArmed) { V.quitArmed = true; $('quit').textContent = V.mode === 'host' ? 'Confirmer : fermer la partie pour tous' : 'Confirmer : quitter la partie'; return; }
  if (V.mode === 'host') closeRoom();
  else { if (G && G.net && G.hostId) G.net.send({ t: 'bye' }, G.hostId); guestEnd('Vous avez quitté la partie', 'À bientôt !'); show('home'); netPill(''); }
};
window.addEventListener('beforeunload', e => { if (H || (G && G.st === 'ok')) { e.preventDefault(); e.returnValue = ''; } });

// ---------- accueil : choix du jeu ----------
function drawGames() {
  for (const b of $('games').children) b.setAttribute('aria-pressed', b.dataset.mode === cfg.mode);
  document.body.dataset.mode = cfg.mode;
}
$('games').onclick = e => { const b = e.target.closest('.game'); if (!b) return; cfg.mode = cfg.hMode = b.dataset.mode; saveCfg(); drawGames(); };
drawGames();

// ---------- navigation ----------
$('goLocal').onclick = () => { drawLocalSetup(); show('local'); };
$('goCreate').onclick = () => { cfg.hMode = cfg.mode; drawCreate(); show('create'); refreshLan(); };
$('goJoin').onclick = () => openJoin('');
$('go').onclick = () => { const a = $('cs').value.trim(), b = $('ce').value.trim(); startLocal(a, b); };
document.addEventListener('click', e => { if (!e.target.closest('[data-home]')) return; if (H || (G && G.net)) return toast('Quittez d\'abord la partie en ligne (bouton en bas).'); show('home'); drawGames(); });
function openJoin(code) {
  if (H || G) return;
  $('joinForm').classList.remove('hidden'); $('joinWait').classList.add('hidden');
  for (const li of $('gSteps').children) li.className = li.dataset.s === '1' && !code ? 'now' : li.dataset.s === '1' ? 'done' : li.dataset.s === '2' && code ? 'now' : '';
  $('codeIn').value = code ? N.fmtCode(code) : ''; $('guestName').value = cfg.myName; $('joinMsg').textContent = '';
  show('join'); refreshLan(); (code ? $('guestName') : $('codeIn')).focus();
}
// Lien d'invitation : on lit le code puis on l'efface de la barre d'adresse et de l'historique
function readHash() {
  if (!location.hash) return;
  const c = extractCode(location.hash); history.replaceState(null, '', location.pathname + location.search);
  if (c) openJoin(c);
}
window.addEventListener('hashchange', readHash);
readHash();

// ---------- PWA ----------
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; $('installBtn').classList.remove('hidden'); });
$('installBtn').onclick = async () => { if (!deferredPrompt) return; deferredPrompt.prompt(); try { await deferredPrompt.userChoice; } catch (e) {} deferredPrompt = null; $('installBtn').classList.add('hidden'); };
if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) $('installHelp').textContent = 'L\'application est installée sur ce téléphone.';
const hadSW = 'serviceWorker' in navigator && !!navigator.serviceWorker.controller;   // première installation : pas de rechargement
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('controllerchange', () => {
  if (!hadSW) return;
  // nouvelle version installée : on recharge tout de suite si aucune partie n'est en cours
  if (!H && !G && !S && !sessionStorage.getItem('echelle-reloaded')) { try { sessionStorage.setItem('echelle-reloaded', '1'); } catch (e) {} location.reload(); }
});
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost') && !window.__TRYSTERO_MOCK__) navigator.serviceWorker.register('sw.js').catch(() => {});
