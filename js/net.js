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
  const T = await loadLib();
  const roomId = hex(await sha256('echelle|salle|' + code)).slice(0, 40);
  const password = hex(await sha256('echelle|secret|' + code));
  const h = { msg() {}, join() {}, leave() {}, err() {} };
  let room = null, send = () => {}, gen = 0;
  const config = { appId: APP_ID, password, relayConfig: { redundancy: 6 } };
  if (TURN.length) config.turnConfig = TURN;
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
