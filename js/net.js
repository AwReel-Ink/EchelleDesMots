import { TURN } from './config.js';
// Couche réseau : code de partie, salle chiffrée (Trystero / Nostr), émojis de vérification.
// Les relais publics ne servent qu'à se trouver ; ils ne voient que des données chiffrées.
// Ensuite tout passe en direct entre téléphones (WebRTC, toujours chiffré).

const TRYSTERO_VERSION = '0.26.0';
const LOCAL_LIB = '../vendor/trystero-nostr.min.js';           // copie locale recommandée (voir README)
const CDN_LIB = `https://cdn.jsdelivr.net/npm/trystero@${TRYSTERO_VERSION}/+esm`; // secours
const APP_ID = 'echelle-des-mots-pwa-v1';

// Version du protocole : deux téléphones doivent avoir la même pour jouer ensemble
export const PROTO = 3;

// Alphabet sans caractères qui se confondent quand on recopie à la main :
// pas de 0/O, 1/I/L, 2/Z (on garde Z), 5/S (on garde S), 6/G (G), 8/B (B), V/U (U).
// 11 caractères au hasard + 1 caractère de contrôle (Luhn mod N) qui détecte les fautes de frappe.
export const ALPHA = 'ABCDEFGHJKMNPQRSTUWXYZ3479';
export const CODE_LEN = 12;
const TYPO = { '0': 'O', '1': 'I', '2': 'Z', '5': 'S', '6': 'G', '8': 'B', 'V': 'U' };

function checkChar(body) {
  const N = ALPHA.length; let factor = 2, sum = 0;
  for (let i = body.length - 1; i >= 0; i--) {
    let a = factor * ALPHA.indexOf(body[i]); factor = factor === 2 ? 1 : 2;
    sum += Math.floor(a / N) + (a % N);
  }
  return ALPHA[(N - (sum % N)) % N];
}
export function genCode() {
  const out = [], buf = new Uint8Array(1), lim = Math.floor(256 / ALPHA.length) * ALPHA.length;
  while (out.length < CODE_LEN - 1) { crypto.getRandomValues(buf); if (buf[0] < lim) out.push(ALPHA[buf[0] % ALPHA.length]); }
  const body = out.join(''); return body + checkChar(body);
}
export const fmtCode = c => c.match(/.{1,4}/g).join('-');
const clean = input => String(input || '').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/[0125 68V]/g, ch => TYPO[ch] || ch);
// Diagnostic d'un code saisi : '' si correct, sinon un message clair
export function codeProblem(input) {
  const c = clean(input);
  if (!c) return 'Entrez le code reçu.';
  if (c.length !== CODE_LEN) return `Le code fait 12 caractères (vous en avez tapé ${c.length}).`;
  if (![...c].every(ch => ALPHA.includes(ch))) return 'Le code contient un caractère impossible (O, I ou L) : vérifiez-le.';
  if (checkChar(c.slice(0, -1)) !== c[CODE_LEN - 1]) return 'Ce code a une faute de frappe : vérifiez-le caractère par caractère.';
  return '';
}
export function parseCode(input) { return codeProblem(input) ? null : clean(input); }

async function sha256(str) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str)));
}
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');

// 64 émojis faciles à nommer au téléphone
export const EMOJIS = [
  ['🍎','pomme'],['🍌','banane'],['🍇','raisin'],['🍓','fraise'],['🍒','cerise'],['🍋','citron'],['🍉','pastèque'],['🥕','carotte'],
  ['🌽','maïs'],['🍄','champignon'],['🧀','fromage'],['🍕','pizza'],['🎂','gâteau'],['🍩','beignet'],['🍪','biscuit'],['🥐','croissant'],
  ['🐶','chien'],['🐱','chat'],['🐭','souris'],['🐰','lapin'],['🦊','renard'],['🐻','ours'],['🐼','panda'],['🐯','tigre'],
  ['🦁','lion'],['🐮','vache'],['🐷','cochon'],['🐸','grenouille'],['🐵','singe'],['🐔','poule'],['🐧','manchot'],['🦉','hibou'],
  ['🐝','abeille'],['🐢','tortue'],['🐙','pieuvre'],['🐬','dauphin'],['🐳','baleine'],['🦋','papillon'],['🐌','escargot'],['🦀','crabe'],
  ['🚗','voiture'],['🚲','vélo'],['🚀','fusée'],['⛵','voilier'],['🏠','maison'],['⏰','réveil'],['🔑','clé'],['🎈','ballon'],
  ['🎁','cadeau'],['⚽','foot'],['🎸','guitare'],['🎺','trompette'],['🥁','tambour'],['📚','livres'],['🔔','cloche'],['💡','ampoule'],
  ['🌙','lune'],['⭐','étoile'],['🌈','arc-en-ciel'],['🔥','feu'],['🌵','cactus'],['🌻','tournesol'],['🌲','sapin'],['⚓','ancre']
];


// ---------- diagnostic des connexions directes (WebRTC) ----------
// On observe chaque tentative de connexion pour savoir si les téléphones se trouvent,
// quels chemins réseau ils proposent (local, public, relais) et pourquoi ça échoue.
export const rtcDiag = { pcs: [], onFail: null, joinedAt: 0 };
function countCand(o, cand) {
  const m = / typ (\w+)/.exec(cand || ''); if (!m) return;
  const addr = String(cand).trim().split(/\s+/)[4] || '';
  let k = m[1]; if (k === 'host') k = /\.local$/.test(addr) ? 'local masqué' : 'local';
  if (k === 'srflx') k = 'public'; if (k === 'prflx') k = 'découvert'; if (k === 'relay') k = 'relais TURN';
  if (!/\.local$/.test(addr)) k += addr.includes(':') ? ' IPv6' : ' IPv4';
  o[k] = (o[k] || 0) + 1;
}
function instrument() {
  const Native = window.RTCPeerConnection;
  if (!Native || Native.__echelle) return Native;
  class PC extends Native {
    constructor(cfg, ...rest) {
      super(cfg, ...rest);
      const r = { t: Date.now(), conn: 'new', ice: 'new', local: {}, remote: {}, failed: false };
      this.__r = r; rtcDiag.pcs.push(r); if (rtcDiag.pcs.length > 12) rtcDiag.pcs.shift();
      this.addEventListener('icecandidate', e => { if (e.candidate) countCand(r.local, e.candidate.candidate); });
      r.log = [];
      const upd = () => {
        r.conn = this.connectionState || r.conn; r.ice = this.iceConnectionState || r.ice;
        const s = r.ice + (r.conn !== r.ice ? '/' + r.conn : ''), last = r.log[r.log.length - 1];
        if (!last || last.s !== s) r.log.push({ s, t: (Date.now() - r.t) / 1000 });
        if (!r.failed && (r.conn === 'failed' || r.ice === 'failed')) { r.failed = true; rtcDiag.onFail && rtcDiag.onFail(r); }
      };
      this.addEventListener('connectionstatechange', upd); this.addEventListener('iceconnectionstatechange', upd);
    }
    addIceCandidate(c, ...a) { try { countCand(this.__r.remote, c && (c.candidate ?? c)); } catch (e) {} return super.addIceCandidate(c, ...a); }
    setRemoteDescription(d, ...a) { try { for (const l of String(d && d.sdp || '').split(/\r?\n/)) if (l.startsWith('a=candidate:')) countCand(this.__r.remote, l.slice(2)); } catch (e) {} return super.setRemoteDescription(d, ...a); }
  }
  PC.__echelle = true;
  try { window.RTCPeerConnection = PC; } catch (e) {}
  return PC;
}

let lib = null;
async function loadLib() {
  if (lib) return lib;
  if (window.__TRYSTERO_MOCK__) return (lib = window.__TRYSTERO_MOCK__); // tests uniquement
  try { lib = await import(LOCAL_LIB); }
  catch (e) { lib = await import(CDN_LIB); }
  return lib;
}

// Ouvre la salle associée au code. Le nom de salle et le mot de passe sont dérivés du code
// (deux empreintes différentes) : le code lui-même ne circule jamais sur le réseau.
const hook = (room, name, fn) => {
  try { if (typeof room[name] === 'function' && room[name].length >= 1) room[name](fn); } catch (e) {}
  try { room[name] = fn; } catch (e) {}
};
export async function openRoom(code) {
  const PCclass = instrument(); rtcDiag.joinedAt = Date.now();
  const T = await loadLib();
  const roomId = hex(await sha256('echelle|salle|' + code)).slice(0, 40);
  const password = hex(await sha256('echelle|secret|' + code));
  const h = { msg() {}, join() {}, leave() {}, err() {} };
  let room = null, send = () => {}, gen = 0;
  // 30 s pour établir la connexion directe (10 s par défaut) : sur un réseau avec beaucoup
  // d'adresses (IPv4 + IPv6, Wi-Fi + 4G), les vérifications prennent du temps.
  const config = { appId: APP_ID, password, relayConfig: { redundancy: 6 }, handshakeTimeoutMs: 30000 };
  if (TURN.length) config.turnConfig = TURN;
  if (PCclass) config.rtcPolyfill = PCclass;
  function connect() {
    const g = ++gen, live = fn => (...a) => { if (g === gen) fn(...a); };
    config.onJoinError = live(d => h.err(d));
    room = T.joinRoom(config, roomId);
    const a = room.makeAction('m');
    if (Array.isArray(a)) { send = (d, to) => a[0](d, to ? [to] : null); a[1](live((d, pid) => h.msg(d, pid))); }
    else { send = (d, to) => a.send(d, to ? { target: to } : undefined); a.onMessage = live((d, meta) => h.msg(d, typeof meta === 'string' ? meta : meta && meta.peerId)); }
    hook(room, 'onPeerJoin', live(id => h.join(id)));
    hook(room, 'onPeerLeave', live(id => h.leave(id)));
    hook(room, 'onJoinError', live(d => h.err(d)));
  }
  connect();
  return {
    selfId: T.selfId,
    send(d, to) { try { send(d, to); } catch (e) {} },
    onMessage(fn) { h.msg = fn; }, onJoin(fn) { h.join = fn; }, onLeave(fn) { h.leave = fn; }, onError(fn) { h.err = fn; },
    pc(id) { const p = room.getPeers(); return p instanceof Map ? p.get(id) : p && p[id]; },
    peerCount() { try { const p = room.getPeers(); return p instanceof Map ? p.size : Object.keys(p || {}).length; } catch (e) { return 0; } },
    // État des relais publics (null si la bibliothèque ne le fournit pas)
    relays() {
      try { const s = T.getRelaySockets && T.getRelaySockets(); if (!s) return null; const v = Object.values(s); return { open: v.filter(w => w && w.readyState === 1).length, total: v.length }; }
      catch (e) { return null; }
    },
    wake() { try { T.resumeRelayReconnection && T.resumeRelayReconnection(); } catch (e) {} },
    // Repart de zéro dans la même salle (après une mise en veille, par exemple), sans signaler de départ
    refresh() { const old = room; gen++; try { old.leave(); } catch (e) {} connect(); },
    turn: TURN.length > 0,
    leave() { gen++; try { room.leave(); } catch (e) {} }
  };
}

// Émojis de vérification : calculés à partir des empreintes des clés de chiffrement des deux
// téléphones. Si quelqu'un s'intercale, les deux côtés ne voient pas les mêmes émojis.
const fp = sdp => { const m = /a=fingerprint:\S+ ([0-9A-Fa-f:]+)/.exec(sdp || ''); return m && m[1].toUpperCase(); };
export async function safetyEmojis(net, peerId) {
  for (let t = 0; t < 25; t++) {
    const pc = net.pc(peerId);
    const l = fp(pc && pc.localDescription && pc.localDescription.sdp), r = fp(pc && pc.remoteDescription && pc.remoteDescription.sdp);
    if (l && r) {
      const h = await sha256('echelle|verif|' + [l, r].sort().join('|'));
      return [h[0] & 63, h[1] & 63, h[2] & 63].map(i => EMOJIS[i]);
    }
    await new Promise(res => setTimeout(res, 200));
  }
  return null;
}

// Rapport de diagnostic (texte simple, à copier pour le support)
export function rtcReport(net) {
  const now = Date.now(), ua = navigator.userAgent;
  const browser = navigator.brave ? 'Brave' : /Firefox\//.test(ua) ? 'Firefox' : /SamsungBrowser/.test(ua) ? 'Samsung' : /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'autre';
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '?';
  const r = net && net.relays(), fmt = o => Object.entries(o).map(([k, v]) => `${k} ${v}`).join(', ') || 'aucun';
  const lines = [`${browser} / ${os} · en ligne depuis ${Math.round((now - rtcDiag.joinedAt) / 1000)} s`,
    `Relais : ${r ? r.open + '/' + r.total : 'inconnu'} · TURN : ${net && net.turn ? 'oui' : 'non'} · téléphones connectés : ${net ? net.peerCount() : 0}`,
    `Accès au réseau local : ${rtcDiag.lan || 'inconnu'}`,
    `Tentatives de connexion directe : ${rtcDiag.pcs.length}`];
  rtcDiag.pcs.forEach((p, i) => lines.push(`#${i + 1} il y a ${Math.round((now - p.t) / 1000)} s · état ${p.conn}/${p.ice} · ici : ${fmt(p.local)} · en face : ${fmt(p.remote)}` + (p.log && p.log.length ? `\n   déroulé : ${p.log.map(x => `${x.s} ${x.t.toFixed(1)} s`).join(' → ')}` : '')));
  // Conclusion en clair
  let verdict;
  const ok = rtcDiag.pcs.some(p => p.conn === 'connected' || p.ice === 'connected' || p.ice === 'completed');
  const bad = rtcDiag.pcs.some(p => p.failed) || rtcDiag.pcs.some(p => now - p.t > 15000 && (p.ice === 'checking' || p.ice === 'new'));
  if (ok) verdict = 'Connexion directe réussie.';
  else if (bad) verdict = 'Les téléphones se trouvent, mais la connexion directe échoue : il faut un relais TURN (ou changer de réseau).';
  else if (!rtcDiag.pcs.length && now - rtcDiag.joinedAt > 20000) verdict = 'Aucune tentative de connexion : les téléphones ne se sont pas trouvés par les relais (code ou versions différents, ou l\'autre téléphone n\'est pas dans la salle).';
  else verdict = 'En cours…';
  lines.push('Conclusion : ' + verdict);
  return lines.join('\n');
}

// ---------- autorisation « Réseau local » de Chrome / Brave ----------
// Chrome bloque les connexions vers les adresses de la maison tant que le site n'a pas
// l'autorisation « Réseau local ». Entre deux Android sous Chrome/Brave, plus rien ne passe.
export async function lanPermission() {
  try { const s = await navigator.permissions.query({ name: 'local-network' }); rtcDiag.lan = s.state; return s.state; }
  catch (e) { rtcDiag.lan = 'non concerné'; return null; }   // navigateur sans cette règle (Firefox, Safari…)
}
// Déclenche la demande d'autorisation (doit venir d'un appui sur un bouton)
export async function askLan() {
  try {
    const c = new AbortController(); setTimeout(() => c.abort(), 4000);
    await fetch('http://192.168.1.1/', { mode: 'no-cors', cache: 'no-store', targetAddressSpace: 'local', signal: c.signal });
  } catch (e) {}
  return lanPermission();
}
