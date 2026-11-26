// Couche réseau : code de partie, salle chiffrée (Trystero / Nostr), émojis de vérification.
// Les relais publics ne servent qu'à se trouver ; ils ne voient que des données chiffrées.
// Ensuite tout passe en direct entre téléphones (WebRTC, toujours chiffré).

const TRYSTERO_VERSION = '0.26.0';
const LOCAL_LIB = '../vendor/trystero-nostr.min.js';           // copie locale recommandée (voir README)
const CDN_LIB = `https://cdn.jsdelivr.net/npm/trystero@${TRYSTERO_VERSION}/+esm`; // secours
const APP_ID = 'echelle-des-mots-pwa-v1';

// Alphabet sans caractères ambigus (pas de 0/O, 1/I/L) : 31 symboles, 12 caractères ≈ 59 bits
export const ALPHA = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const CODE_LEN = 12;

export function genCode() {
  const out = [], buf = new Uint8Array(1), lim = Math.floor(256 / ALPHA.length) * ALPHA.length;
  while (out.length < CODE_LEN) { crypto.getRandomValues(buf); if (buf[0] < lim) out.push(ALPHA[buf[0] % ALPHA.length]); }
  return out.join('');
}
export const fmtCode = c => c.match(/.{1,4}/g).join('-');
export function parseCode(input) {
  const c = String(input || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
  return c.length === CODE_LEN && [...c].every(ch => ALPHA.includes(ch)) ? c : null;
}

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
export async function openRoom(code) {
  const T = await loadLib();
  const roomId = hex(await sha256('echelle|salle|' + code)).slice(0, 40);
  const password = hex(await sha256('echelle|secret|' + code));
  const room = T.joinRoom({ appId: APP_ID, password }, roomId);
  return wrap(room, T.selfId);
}

// Adaptateur : accepte l'ancienne API (tableaux, méthodes) et la nouvelle (objets, propriétés)
function wrap(room, selfId) {
  const a = room.makeAction('m');
  let send, setOn;
  if (Array.isArray(a)) {
    send = (d, to) => a[0](d, to ? [to] : null);
    setOn = fn => a[1]((d, pid) => fn(d, pid));
  } else {
    send = (d, to) => a.send(d, to ? { target: to } : undefined);
    setOn = fn => { a.onMessage = (d, meta) => fn(d, typeof meta === 'string' ? meta : meta && meta.peerId); };
  }
  const hook = (name, fn) => {
    try { if (typeof room[name] === 'function' && room[name].length >= 1) room[name](fn); } catch (e) {}
    try { room[name] = fn; } catch (e) {}
  };
  return {
    selfId,
    send(d, to) { try { send(d, to); } catch (e) {} },
    onMessage: setOn,
    onJoin: fn => hook('onPeerJoin', fn),
    onLeave: fn => hook('onPeerLeave', fn),
    pc(id) { const p = room.getPeers(); return p instanceof Map ? p.get(id) : p && p[id]; },
    leave() { try { room.leave(); } catch (e) {} }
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
