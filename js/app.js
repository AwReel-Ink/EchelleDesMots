import { W4, W5 } from './words.js';
import * as E from './game.js';
import * as N from './net.js';

// ---------- outils ----------
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
// Prénoms : pas de caractères de contrôle ni d'inversion de sens d'écriture, 20 caractères max
const cleanName = s => String(s || '').replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, '').trim().slice(0, 20);
const APP_VERSION = '7';
const COLORS = ['var(--p0)', 'var(--p1)', 'var(--p2)', 'var(--p3)'];
const KB = ['azertyuiop', 'qsdfghjklm', 'wxcvbn'];
const SCREENS = ['home', 'local', 'create', 'hostLobby', 'join', 'info', 'game'];
const show = id => { for (const s of SCREENS) $(s).classList.toggle('hidden', s !== id); window.scrollTo(0, 0); };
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
const dico = E.makeDico(W4, W5);
const cleanList = a => Array.isArray(a) ? a.filter(w => typeof w === 'string' && /^[a-z]{4,5}$/.test(w)).slice(0, E.MAX_EXTRA) : [];
const ex0 = store.get('echelle-extra', {});
const localExtra = { 4: cleanList(ex0[4]).filter(w => w.length === 4), 5: cleanList(ex0[5]).filter(w => w.length === 5) };
function remember(w) { const l = localExtra[w.length]; if (!l.includes(w) && l.length < E.MAX_EXTRA) { l.push(w); store.set('echelle-extra', localExtra); } }
const cfg = Object.assign({ n: 2, names: ['Joueur 1', 'Joueur 2', 'Joueur 3', 'Joueur 4'], len: 4, diff: 'moyen', time: 0, shuffle: false, showCount: false,
  hMax: 2, hLen: 4, hDiff: 'moyen', hTime: 60, hShuffle: true, myName: '' }, store.get('echelle-cfg', {}));
const saveCfg = () => store.set('echelle-cfg', cfg);
const rec = store.get('echelle-record', { won: 0, stars: 0, played: 0 });
$('dicoInfo').textContent = `Dictionnaire : ${dico.base[4].size} mots de 4 lettres et ${dico.base[5].size} mots de 5 lettres.`;
const drawRecord = () => { $('record').textContent = rec.played ? `Sur ce téléphone : ${rec.won} échelle${rec.won > 1 ? 's' : ''} gravie${rec.won > 1 ? 's' : ''} sur ${rec.played}, ${rec.stars} étoile${rec.stars > 1 ? 's' : ''}.` : ''; };
drawRecord();
$('appVersion').textContent = `L'échelle des mots · version ${APP_VERSION}`;

function seg(el, items, key, cb) {
  el.innerHTML = items.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${cfg[key] == v}">${l}</button>`).join('');
  el.onclick = e => { const b = e.target.closest('button'); if (!b) return; cfg[key] = isNaN(+b.dataset.v) ? b.dataset.v : +b.dataset.v; for (const x of el.children) x.setAttribute('aria-pressed', x === b); saveCfg(); cb && cb(); };
}
const LEN = [[4, '4 lettres'], [5, '5 lettres']], DIF = [['facile', 'Facile'], ['moyen', 'Moyen'], ['difficile', 'Difficile']];
function drawNames() { $('names').innerHTML = cfg.names.slice(0, cfg.n).map((n, i) => `<input data-i="${i}" value="${esc(n)}" maxlength="20" aria-label="Nom du joueur ${i + 1}" style="border-left:6px solid ${COLORS[i]}">`).join(''); }
$('names').oninput = e => { cfg.names[+e.target.dataset.i] = e.target.value; saveCfg(); };
function drawLocalSetup() {
  seg($('nbP'), [[1, 'Solo'], [2, '2'], [3, '3'], [4, '4']], 'n', drawNames);
  seg($('lenSeg'), LEN, 'len'); seg($('diffSeg'), DIF, 'diff');
  seg($('timeSeg'), [[0, 'Sans limite'], [30, '30 s'], [60, '60 s']], 'time');
  $('shuffleL').checked = cfg.shuffle; $('showCountSetup').checked = cfg.showCount; drawNames();
}
function drawCreate() {
  $('hostName').value = cfg.myName;
  seg($('maxSeg'), [[2, '2'], [3, '3'], [4, '4']], 'hMax');
  seg($('lenSegH'), [[4, '4 lettres'], [5, '5 lettres']], 'hLen'); seg($('diffSegH'), DIF, 'hDiff');
  seg($('timeSegH'), [[30, '30 s'], [60, '60 s'], [90, '90 s'], [0, 'Sans limite']], 'hTime');
  $('shuffleH').checked = cfg.hShuffle;
}
$('shuffleL').onchange = e => { cfg.shuffle = e.target.checked; saveCfg(); };
$('shuffleH').onchange = e => { cfg.hShuffle = e.target.checked; saveCfg(); };
$('showCountSetup').onchange = e => { cfg.showCount = e.target.checked; saveCfg(); };

// ---------- état ----------
let S = null;                       // état de la partie (fait foi chez l'hôte / en local)
const V = { mode: 'local', me: -1, sel: -1, pend: '', guestDeadline: 0, pendingLocal: null, recorded: '', lock: null, quitArmed: false };
let H = null, G = null;             // hôte, invité

const canAct = () => !!S && !S.over && (V.mode === 'local' || S.turn === V.me);
const cur = () => E.cur(S);
const P = () => S.players[S.turn];
function say(t, k, html) { const m = $('msg'); m.className = 'msg ' + (k || ''); if (html) m.innerHTML = html; else m.textContent = t || ''; }

// ---------- partie locale ----------
function startLocal(ca, cb) {
  let a, b, len = cfg.len;
  const err = t => { $('setupMsg').textContent = t; };
  if (ca || cb) {
    a = E.norm(ca); b = E.norm(cb);
    if (!a || !b) return err('Indiquez le mot de départ et le mot d\'arrivée, ou laissez les deux vides.');
    if (a.length !== b.length) return err('Les deux mots doivent avoir la même longueur.');
    if (a.length !== 4 && a.length !== 5) return err('Les mots doivent faire 4 ou 5 lettres.');
    len = a.length; const s = dico.set(len, localExtra[len]);
    for (const w of [a, b]) if (!s.has(w)) return err(`« ${E.U(w)} » n'est pas dans le dictionnaire.`);
    if (a === b) return err('Choisissez deux mots différents.');
  } else { const p = E.pickPuzzle(dico.base[len], cfg.diff); if (!p) return err('Aucune partie trouvée, réessayez.'); [a, b] = p; }
  const players = cfg.names.slice(0, cfg.n).map((n, i) => ({ name: cleanName(n) || `Joueur ${i + 1}` }));
  const st = E.newGame({ a, b, players, time: cfg.time, custom: !!(ca || cb), extra: localExtra[len], shuffleOrder: cfg.shuffle && cfg.n > 1, dico });
  if (!st) return err(`Impossible de relier ${E.U(a)} à ${E.U(b)} avec le dictionnaire actuel.`);
  err(''); S = st; S.gid = N.genCode(); V.mode = 'local'; V.me = -1;
  S.note = { k: 'info', t: orderNote() || 'Touchez la lettre à changer, puis choisissez la nouvelle lettre.' };
  enterGame();
}
const orderNote = () => S.players.length > 1 && (V.mode === 'local' ? cfg.shuffle : H && H.shuffle) ? `Ordre tiré au sort : ${S.players.map(p => p.name).join(', ')}. ${S.players[0].name} commence !` : '';

// ---------- écran de jeu ----------
function enterGame() {
  show('game'); $('showCount').checked = cfg.showCount; V.sel = -1; V.pend = ''; V.pendingLocal = null; V.quitArmed = false; $('quit').textContent = 'Quitter la partie';
  $('win').classList.add('hidden'); $('playZone').classList.remove('hidden'); $('netBanner').classList.add('hidden');
  say(S.note.t, S.note.k); render(true); if (S.over) finish();
}
function turnText() {
  if (S.over) return S.won ? 'Échelle gravie !' : 'Partie terminée';
  if (V.mode === 'local') return S.players.length > 1 ? `Au tour de ${P().name}` : 'À vous de jouer';
  return S.turn === V.me ? `À vous de jouer, ${P().name} !` : `Au tour de ${P().name}`;
}
function render(pop) {
  if (!S) return;
  const c = cur(), act = canAct();
  document.documentElement.style.setProperty('--pc', S.over ? 'var(--ok)' : COLORS[S.turn]);
  $('stage').style.setProperty('--n', S.len);
  $('goal').innerHTML = [...S.b].map((l, i) => `<span class="t${c[i] === l ? ' got' : ''}">${esc(l)}</span>`).join('');
  $('cur').className = 'tiles cur' + (pop ? ' pop' : '') + (act ? '' : ' wait');
  $('cur').innerHTML = [...c].map((l, i) => {
    const sel = act && i === V.sel, pend = sel && V.pend, shown = pend ? V.pend : l;
    const cls = ['t', S.won ? 'won' : '', !S.won && !pend && l === S.b[i] ? 'match' : '', sel ? 'sel' : '', pend ? 'pend' : '', !S.over && S.hint.lvl > 0 && i === S.hint.idx ? 'hint' : ''].filter(Boolean).join(' ');
    return `<button type="button" class="${cls}" data-i="${i}" aria-label="Lettre ${i + 1} : ${esc(E.U(l))}${pend ? ', remplacée par ' + esc(E.U(V.pend)) : ''}"${act ? '' : ' disabled'}>${esc(shown)}</button>`;
  }).join('');
  const last = S.chain[S.chain.length - 1];
  $('curLbl').innerHTML = S.won ? '<b>Mot atteint !</b>' : last.p < 0 ? 'Mot de départ' : `Dernier mot, joué par <b style="color:${COLORS[last.p]}">${esc(S.players[last.p].name)}</b>`;
  // échelle
  const R = S.over ? { n: 0 } : E.remaining(S, E.setFor(S, dico)), lad = $('ladder');
  let rungs, txt, cls = 'ladder';
  if (S.won) { rungs = 1; txt = 'Arrivés !'; cls += ' close'; }
  else if (S.over) { rungs = 1; txt = 'Partie terminée'; cls += ' unknown'; }
  else if (R.n === null) { rungs = 2; txt = R.dead ? 'Plus de chemin connu : annulez' : 'Impasse : annulez un coup'; cls += ' unknown'; }
  else if ($('showCount').checked) { rungs = Math.min(Math.max(R.n, 1), 7); txt = R.n === 1 ? 'Plus qu\'un coup !' : `Encore ${R.n} coups minimum`; if (R.n <= 2) cls += ' close'; }
  else { rungs = 3; txt = '? coups restants'; cls += ' unknown'; }
  lad.className = cls; lad.innerHTML = '<div class="rung"></div>'.repeat(rungs) + `<span class="count">${esc(txt)}</span>`;
  // équipe
  $('turn').textContent = $('turnTop').textContent = turnText();
  for (const id of ['turn', 'turnTop']) $(id).style.setProperty('--pc', S.over ? 'var(--ok)' : COLORS[S.turn]);
  $('team').innerHTML = S.players.map((p, i) => `<span class="mate${i === S.turn && !S.over ? ' on' : ''}${p.on ? '' : ' gone'}" style="--pc:${COLORS[i]}"><span class="dot${p.on ? '' : ' off'}"></span>${esc(p.name)}${i === V.me ? ' (vous)' : ''}</span>`).join('');
  $('sMoves').textContent = S.chain.length - 1; $('sHints').textContent = S.hints; $('sOpt').textContent = S.opt;
  $('trail').innerHTML = S.chain.map((s, i) => `${i ? '<span class="sep">›</span>' : ''}<span class="chip" style="${s.p >= 0 ? '--pc:' + COLORS[s.p] : ''}">${esc(s.w)}</span>`).join('') + (S.won ? '' : `<span class="sep">› … ›</span><span class="chip" style="--pc:var(--red);border-style:dashed">${esc(S.b)}</span>`);
  $('kb').innerHTML = KB.map(r => `<div class="kr">${[...r].map(l => `<button type="button" class="k${act && S.hint.lvl > 1 && l === S.hint.l ? ' hint' : ''}" data-l="${l}"${act ? '' : ' disabled'}>${E.U(l)}</button>`).join('')}</div>`).join('');
  for (const id of ['ok', 'clear', 'hint']) $(id).disabled = !act;
  $('word').disabled = !act;
  $('pass').disabled = !act; $('pass').classList.toggle('hidden', S.players.length < 2);
  $('undo').classList.toggle('hidden', V.mode === 'guest'); $('giveup').classList.toggle('hidden', V.mode === 'guest');
  $('undo').disabled = S.over || S.chain.length < 2; $('giveup').disabled = S.over;
  renderApprove();
}
function finish() {
  const moves = S.chain.length - 1, st = E.stars(S);
  if (V.recorded !== S.gid) { V.recorded = S.gid; rec.played++; if (S.won) { rec.won++; rec.stars += st; } store.set('echelle-record', rec); drawRecord(); }
  $('playZone').classList.add('hidden'); const w = $('win'); w.classList.remove('hidden'); w.classList.toggle('lost', !S.won);
  const s = E.path(S.a, S.b, E.setFor(S, dico)), same = S.won && s && s.join() === S.chain.map(x => x.w).join();
  let btns = '';
  if (V.mode === 'local') btns = `<button id="again">Nouvelle échelle</button>${S.custom ? '<button class="ghost" id="same">Rejouer la même</button>' : ''}`;
  else if (V.mode === 'host') btns = '<button id="againOnline">Nouvelle échelle pour tous</button>';
  else btns = `<p class="small">En attente de ${esc(G ? G.hostName : 'l\'hôte')} pour la prochaine échelle…</p>`;
  w.innerHTML = (S.won ? `<h3>Bravo l'équipe !</h3><div class="stars" aria-label="${st} étoiles sur 3">${'★'.repeat(st)}<span class="off">${'★'.repeat(3 - st)}</span></div>
    <p>${E.U(S.a)} → ${E.U(S.b)} en <b>${moves}</b> coup${moves > 1 ? 's' : ''} (minimum ${S.opt})${S.hints ? `, avec ${S.hints} indice${S.hints > 1 ? 's' : ''}` : ', sans indice'}.${st === 3 ? ' Un chemin parfait !' : ''}</p>`
    : `<h3>Partie abandonnée</h3><p>Il fallait relier ${E.U(S.a)} à ${E.U(S.b)}.</p>`) +
    (same ? '' : `<p class="small">${S.won && moves === S.opt ? 'Un autre chemin parfait' : 'Un chemin le plus court'} :</p><p class="sol">${esc((s || []).join(' → '))}</p>`) +
    `<div class="row" style="justify-content:center">${btns}</div>`;
}

// ---------- actions (local / hôte : seule autorité) ----------
function intent(type, data = {}) {
  if (!S) return;
  if (V.mode === 'guest') {
    if (!G || !G.hostId) return;
    G.net.send({ t: type, w: data.w }, G.hostId);
    if (type === 'move') say('Envoyé…', 'info');
    return;
  }
  const seat = V.mode === 'local' ? S.turn : V.me;
  const r = handle(seat, type, data);
  if (r) say(r.err, 'err', r.html);
}
function handle(seat, type, d) {
  if (!S || S.over) return { err: 'La partie est terminée.' };
  const set = E.setFor(S, dico);
  if ((type === 'move' || type === 'hint' || type === 'pass') && seat !== S.turn) return { err: 'Ce n\'est pas votre tour.' };
  switch (type) {
    case 'move': {
      const w = E.norm(typeof d.w === 'string' ? d.w.slice(0, 12) : '');
      const c = E.check(S, set, w); if (c.err) return { err: c.err };
      if (c.unknown) {
        if (V.mode === 'local' || seat === V.me) { V.pendingLocal = w; return { html: `« ${esc(E.U(w))} » n'est pas dans le dictionnaire.<br><button type="button" class="ghost" id="accept">${S.players.length > 1 ? 'L\'équipe accepte ce mot' : 'Accepter ce mot'}</button>` }; }
        H.pendingWord = { w, seat, n: S.chain.length }; renderApprove(); alertHost(`${S.players[seat].name} propose « ${E.U(w)} » : à vous de décider.`);
        return { err: `« ${E.U(w)} » n'est pas dans le dictionnaire : ${H.name} décide.` };
      }
      E.play(S, w, seat); break;
    }
    case 'hint': { const r = E.hint(S, set); if (r.err) return { err: r.err }; S.note = { k: 'info', t: (S.players.length > 1 ? S.players[seat].name + ' demande un indice. ' : '') + r.msg }; break; }
    case 'pass': { const was = S.players[seat].name; E.advance(S); S.note = { k: 'info', t: `${was} passe la main à ${P().name}.` }; break; }
    case 'undo': if (!E.undo(S)) return { err: 'Rien à annuler.' }; break;
    case 'giveup': S.over = true; S.won = false; S.deadline = 0; S.note = { k: 'err', t: 'Partie abandonnée.' }; break;
    default: return { err: 'Action inconnue.' };
  }
  changed(true); return null;
}
function changed(pop) {
  V.sel = -1; V.pend = ''; V.pendingLocal = null;
  if (H && H.pendingWord && (S.chain.length !== H.pendingWord.n || S.turn !== H.pendingWord.seat || S.over)) H.pendingWord = null;
  if (S.hint.lvl > 0 && canAct()) V.sel = S.hint.idx;
  say(S.note.t, S.note.k); render(pop);
  if (S.over) finish(); else { $('win').classList.add('hidden'); $('playZone').classList.remove('hidden'); }
  if (V.mode === 'host') hostBroadcast();
}
function acceptOwnWord() {
  const w = V.pendingLocal; if (!w || !canAct()) return;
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
$('kb').addEventListener('click', e => { const b = e.target.closest('.k'); if (b) typeLetter(b.dataset.l); });
$('ok').onclick = submitTiles;
$('clear').onclick = () => { V.sel = -1; V.pend = ''; render(); say('Touchez la lettre à changer.', 'info'); };
$('msg').addEventListener('click', e => { if (e.target.id === 'accept') acceptOwnWord(); });
$('typeForm').addEventListener('submit', e => { e.preventDefault(); if (!canAct()) return; const parts = $('word').value.split(/[^A-Za-zÀ-ÿœŒæÆ]+/).filter(Boolean); $('word').value = ''; intent('move', { w: parts[parts.length - 1] || '' }); });
$('hint').onclick = () => intent('hint');
$('pass').onclick = () => intent('pass');
$('undo').onclick = () => intent('undo');
$('giveup').onclick = () => intent('giveup');
$('showCount').onchange = e => { cfg.showCount = e.target.checked; saveCfg(); render(); };
$('win').addEventListener('click', e => {
  if (e.target.id === 'again') startLocal();
  if (e.target.id === 'same') startLocal(S.a, S.b);
  if (e.target.id === 'againOnline') hostRound();
});
document.addEventListener('keydown', e => {
  if ($('game').classList.contains('hidden') || !canAct()) return;
  if (e.target.closest('input,textarea,select') || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = E.norm(e.key);
  if (e.key === 'Enter') { if (e.target.closest('button') && !e.target.closest('.k,.cur .t')) return; e.preventDefault(); submitTiles(); }
  else if (e.key === 'Escape' || e.key === 'Backspace') { e.preventDefault(); $('clear').click(); }
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); const d = e.key === 'ArrowLeft' ? -1 : 1; selectTile(((V.sel < 0 ? (d > 0 ? -1 : 0) : V.sel) + d + S.len) % S.len); }
  else if (k.length === 1 && e.key.length === 1) { e.preventDefault(); typeLetter(k); }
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
const inviteText = () => `Rejoins ma partie de « L'échelle des mots » ! Touche ce lien : ${inviteUrl()}\nOu ouvre le jeu, choisis « Rejoindre » et entre le code : ${N.fmtCode(H.code)}`;

async function createRoom() {
  const name = cleanName($('hostName').value);
  if (!name) { $('createMsg').textContent = 'Indiquez votre prénom.'; $('hostName').focus(); return; }
  $('createMsg').textContent = ''; cfg.myName = name; saveCfg();
  H = { code: N.genCode(), name, max: cfg.hMax, len: cfg.hLen, diff: cfg.hDiff, time: cfg.hTime, shuffle: cfg.hShuffle,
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
  if (d.t !== 'move' && d.t !== 'hint' && d.t !== 'pass') return;
  if (d.t === 'move' && (typeof d.w !== 'string' || d.w.length > 12)) return;
  const res = handle(seat, d.t, { w: d.w });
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
function hostRound(first) {
  const players = first ? H.seats.map(s => ({ name: s.name, id: s.id })) : S.players.map(p => ({ name: p.name, id: p.id }));
  const off = first ? [] : S.players.filter(p => !p.on).map(p => p.id);
  const p = E.pickPuzzle(dico.base[H.len], H.diff); if (!p) return toast('Aucune partie trouvée, réessayez.');
  S = E.newGame({ a: p[0], b: p[1], players, time: H.time, extra: localExtra[H.len], shuffleOrder: H.shuffle, dico });
  for (const pl of S.players) if (off.includes(pl.id)) pl.on = false;
  if (!S.players[S.turn].on) E.advance(S);
  S.gid = N.genCode(); V.mode = 'host'; V.me = S.players.findIndex(x => x.id === H.selfId); H.pendingWord = null;
  S.note = { k: 'info', t: orderNote() || `C'est parti ! ${S.players[S.turn].name} commence.` };
  enterGame(); hostBroadcast();
}
function startOnline() {
  if (!H || H.seats.length < 2) return;
  H.started = true;
  for (const [id, r] of H.peers) if (r.st === 'pending') refusePeer(id, 'La partie a commencé.');
  hostRound(true);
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
      if (!E.validState(d.s) || (d.s.gid !== undefined && typeof d.s.gid !== 'string')) return;
      const prev = S && S.gid === d.s.gid ? S.chain.length + '|' + S.turn : '';
      S = d.s; V.mode = 'guest'; V.me = S.players.findIndex(p => p.id === G.net.selfId); G.st = 'ok';
      V.guestDeadline = Date.now() + Math.max(0, Math.min(+d.left || 0, 600000));
      if ($('game').classList.contains('hidden') || !prev) { enterGame(); if (S.hint.lvl > 0 && canAct()) { V.sel = S.hint.idx; render(); } break; }
      $('netBanner').classList.add('hidden');
      if (prev !== S.chain.length + '|' + S.turn) { V.sel = -1; V.pend = ''; }
      if (S.hint.lvl > 0 && canAct()) { V.sel = S.hint.idx; V.pend = ''; }
      say(S.note.t, S.note.k); render(true);
      if (S.over) finish(); else { $('win').classList.add('hidden'); $('playZone').classList.remove('hidden'); }
      break;
    }
    case 'err': if (typeof d.m === 'string') say(d.m.slice(0, 300), 'err'); break;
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

// ---------- navigation ----------
$('goLocal').onclick = () => { drawLocalSetup(); show('local'); };
$('goCreate').onclick = () => { drawCreate(); show('create'); refreshLan(); };
$('goJoin').onclick = () => openJoin('');
$('go').onclick = () => { const a = $('cs').value.trim(), b = $('ce').value.trim(); startLocal(a, b); };
document.addEventListener('click', e => { if (e.target.closest('[data-home]')) show('home'); });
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
