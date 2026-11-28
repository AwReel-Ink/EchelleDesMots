// Mode relais : quand le lien direct entre deux téléphones est impossible (navigateurs Android
// sur un même Wi-Fi, certains réseaux 4G…), les messages passent par des relais publics MQTT.
//
// Sécurité :
//  - le sujet MQTT et la clé de chiffrement sont dérivés du code (jamais envoyé) : les relais ne
//    voient que des paquets chiffrés (AES-GCM) sur un sujet illisible ;
//  - chaque paire de téléphones convient en plus d'une clé secrète à elle (échange ECDH P-256) :
//    même quelqu'un qui connaîtrait le code ne peut pas lire les coups échangés ;
//  - les 3 émojis de vérification sont calculés à partir de ces clés ECDH : si quelqu'un
//    s'intercale, les deux téléphones n'affichent pas les mêmes émojis.

export const BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt'
];
const te = new TextEncoder(), td = new TextDecoder();
const rnd = n => crypto.getRandomValues(new Uint8Array(n));
const hexOf = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
const rid = () => hexOf(rnd(8));
const sha = async data => new Uint8Array(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? te.encode(data) : data));
function b64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

// ---------- client MQTT 3.1.1 minimal sur WebSocket ----------
const utf8 = s => { const b = te.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
function remLen(n) { const out = []; do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; out.push(d); } while (n > 0); return out; }
function packet(type, head, payload) {
  const body = payload ? new Uint8Array(head.length + payload.length) : new Uint8Array(head);
  if (payload) { body.set(head); body.set(payload, head.length); }
  const rl = remLen(body.length), out = new Uint8Array(1 + rl.length + body.length);
  out[0] = type; out.set(rl, 1); out.set(body, 1 + rl.length); return out;
}

class MqttClient {
  constructor(url, topic, onData, onReady) {
    Object.assign(this, { url, topic, onData, onReady, ready: false, closed: false, queue: [], delay: 2000, pid: 1, buf: new Uint8Array(0) });
    this.connect();
  }
  connect() {
    if (this.closed) return;
    let ws; try { ws = new WebSocket(this.url, ['mqtt']); } catch (e) { return this.retry(); }
    this.ws = ws; ws.binaryType = 'arraybuffer'; this.buf = new Uint8Array(0);
    ws.onopen = () => ws.send(packet(0x10, [...utf8('MQTT'), 4, 0x02, 0, 60, ...utf8('ech' + rid())]));
    ws.onmessage = e => { if (e.data instanceof ArrayBuffer) this.feed(new Uint8Array(e.data)); };
    ws.onclose = ws.onerror = () => {
      if (this.ws !== ws) return;
      this.ws = null; this.ready = false; clearInterval(this.ping); this.retry();
    };
  }
  retry() { if (this.closed) return; clearTimeout(this.rt); this.rt = setTimeout(() => this.connect(), this.delay); this.delay = Math.min(this.delay * 2, 30000); }
  feed(chunk) {
    const b = new Uint8Array(this.buf.length + chunk.length); b.set(this.buf); b.set(chunk, this.buf.length); this.buf = b;
    for (;;) {
      const buf = this.buf; if (buf.length < 2) return;
      let mult = 1, len = 0, i = 1, byte;
      do { if (i >= buf.length || i > 4) return; byte = buf[i++]; len += (byte & 127) * mult; mult *= 128; } while (byte & 128);
      if (buf.length < i + len) return;
      const first = buf[0], body = buf.slice(i, i + len); this.buf = buf.slice(i + len);
      this.handle(first >> 4, body, first);
    }
  }
  handle(type, body, first) {
    if (type === 2) {                          // CONNACK
      if (body[1] !== 0) { try { this.ws.close(); } catch (e) {} return; }
      const pid = (this.pid++ & 0xffff) || 1;
      this.ws.send(packet(0x82, [pid >> 8, pid & 255, ...utf8(this.topic), 0]));
    } else if (type === 9) {                   // SUBACK : prêt
      this.ready = true; this.delay = 2000;
      clearInterval(this.ping); this.ping = setInterval(() => { try { this.ws.send(new Uint8Array([0xC0, 0])); } catch (e) {} }, 30000);
      const q = this.queue; this.queue = []; for (const p of q) this.publish(p);
      this.onReady();
    } else if (type === 3) {                   // PUBLISH reçu
      const tl = (body[0] << 8) | body[1]; let off = 2 + tl; if ((first >> 1) & 3) off += 2;
      this.onData(body.slice(off));
    }
  }
  publish(payload) {
    if (!this.ready || !this.ws) { if (this.queue.length < 20) this.queue.push(payload); return; }
    try { this.ws.send(packet(0x30, utf8(this.topic), payload)); } catch (e) {}
  }
  close() {
    this.closed = true; clearTimeout(this.rt); clearInterval(this.ping);
    try { if (this.ws) { this.ws.send(new Uint8Array([0xE0, 0])); this.ws.close(); } } catch (e) {}
  }
}

// ---------- canal chiffré par-dessus les relais ----------
export class Relay {
  static async open(code, selfId, brokers) { const r = new Relay(); await r.init(code, selfId, brokers || BROKERS); return r; }
  async init(code, selfId, brokers) {
    this.self = selfId; this.peers = new Map(); this.seen = new Map(); this.closed = false;
    this.h = { presence() {}, gone() {}, msg() {} };
    this.key = await crypto.subtle.importKey('raw', await sha('echelle|relais-cle|' + code), 'AES-GCM', false, ['encrypt', 'decrypt']);
    this.topic = 'echelle/v1/' + hexOf(await sha('echelle|relais-sujet|' + code)).slice(0, 32);
    this.salt = await sha('echelle|relais-paire|' + code);
    this.kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
    this.pub = b64(new Uint8Array(await crypto.subtle.exportKey('raw', this.kp.publicKey)));
    this.clients = brokers.map(u => new MqttClient(u, this.topic, d => this.onData(d), () => this.announce()));
    this.timer = setInterval(() => { this.announce(); this.sweep(); }, 10000);
  }
  on(ev, fn) { this.h[ev] = fn; }
  status() { return { open: this.clients.filter(c => c.ready).length, total: this.clients.length }; }
  ready() { return this.clients.some(c => c.ready); }
  has(id) { return this.peers.has(id) && !!this.peers.get(id).key; }
  async post(obj) {
    if (this.closed && obj.k !== 'bye') return;
    obj.from = this.self; obj.id = rid(); obj.t = Date.now();
    const iv = rnd(12), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, te.encode(JSON.stringify(obj))));
    const p = new Uint8Array(12 + ct.length); p.set(iv); p.set(ct, 12);
    for (const c of this.clients) c.publish(p);
  }
  announce() { this.post({ k: 'hi', pub: this.pub }); }
  async onData(buf) {
    if (this.closed || buf.length < 29 || buf.length > 200000) return;
    let m; try { m = JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, this.key, buf.slice(12)))); } catch (e) { return; }
    if (!m || typeof m !== 'object' || typeof m.from !== 'string' || m.from.length > 64 || m.from === this.self || typeof m.id !== 'string') return;
    if (this.seen.has(m.id)) return;                       // reçu par plusieurs relais : on ne garde qu'une copie
    this.seen.set(m.id, 1); if (this.seen.size > 1000) { let i = 0; for (const k of this.seen.keys()) { this.seen.delete(k); if (++i >= 500) break; } }
    if (!Number.isFinite(m.t) || Math.abs(Date.now() - m.t) > 300000) return;   // paquet trop vieux : rejeu refusé
    if (m.to && m.to !== this.self) return;
    if (m.k === 'hi' || m.k === 'hi2') return this.upsert(m.from, m.pub, m.k === 'hi');
    const p = this.peers.get(m.from); if (!p || !p.key) return;
    p.last = Date.now();
    if (m.k === 'bye') { this.peers.delete(m.from); this.h.gone(m.from); return; }
    if (m.k === 'm' && typeof m.iv === 'string' && typeof m.ct === 'string' && Number.isInteger(m.n)) {
      if (m.n <= p.inN) return;                              // message plus ancien que le dernier reçu
      let body; try { body = JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(m.iv) }, p.key, unb64(m.ct)))); } catch (e) { return; }
      p.inN = m.n; this.h.msg(body, m.from);
    }
  }
  async upsert(id, pub, isHi) {
    if (typeof pub !== 'string' || pub.length > 200) return;
    const known = this.peers.get(id);
    if (known) { if (known.pub === pub) known.last = Date.now(); return; }   // une clé connue ne peut pas être remplacée
    const p = { pub, key: null, last: Date.now(), inN: -1, outN: 0 }; this.peers.set(id, p);
    try {
      const pk = await crypto.subtle.importKey('raw', unb64(pub), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
      const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: pk }, this.kp.privateKey, 256));
      const mat = new Uint8Array(64); mat.set(bits); mat.set(this.salt, 32);
      p.key = await crypto.subtle.importKey('raw', await sha(mat), 'AES-GCM', false, ['encrypt', 'decrypt']);
    } catch (e) { this.peers.delete(id); return; }
    if (isHi) this.post({ k: 'hi2', to: id, pub: this.pub });
    this.h.presence(id);
  }
  sweep() { const now = Date.now(); for (const [id, p] of this.peers) if (now - p.last > 35000) { this.peers.delete(id); this.h.gone(id); } }
  async send(to, body) {
    const p = this.peers.get(to); if (!p || !p.key) return;
    const iv = rnd(12), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, p.key, te.encode(JSON.stringify(body))));
    this.post({ k: 'm', to, n: p.outN++, iv: b64(iv), ct: b64(ct) });
  }
  // Matière des émojis de vérification pour ce téléphone
  sas(id) { const p = this.peers.get(id); return p && p.key ? 'relais|' + [this.pub, p.pub].sort().join('|') : null; }
  close() {
    this.closed = true; clearInterval(this.timer);
    this.post({ k: 'bye' }).finally(() => setTimeout(() => this.clients.forEach(c => c.close()), 400));
  }
}
