// Helper ký/xác thực session cookie HMAC cho /bep/ (độc lập, 0 HTTP hop, tái dùng chuẩn Web Crypto của Cloudflare Workers).
const enc = new TextEncoder();

function toB64u(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64u(str) {
  const pad = '='.repeat((4 - (str.length % 4)) % 4);
  const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function hmacKey(secret) {
  return crypto.subtle.importKey('raw', enc.encode(String(secret || '')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export function parseCookies(cookieHeader) {
  const out = {};
  for (const part of String(cookieHeader || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    out[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
  }
  return out;
}

export function cookieStr(name, value, { maxAge = 0, path = '/' } = {}) {
  return `${name}=${value}; HttpOnly; SameSite=Lax; Path=${path}; Max-Age=${maxAge}`;
}

export async function signSession(secret, token, user, ttlSec = 300) {
  if (!secret || !token || !user) return '';
  const payload = {
    t: token.slice(0, 12),
    u: user,
    exp: Math.floor(Date.now() / 1000) + ttlSec,
  };
  const body = toB64u(enc.encode(JSON.stringify(payload)));
  const key = await hmacKey(secret);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(body)));
  return `${body}.${toB64u(sig)}`;
}

export async function verifySession(secret, token, scValue) {
  if (!secret || !token || !scValue) return null;
  const dot = scValue.indexOf('.');
  if (dot <= 0) return null;
  const body = scValue.slice(0, dot);
  const sigB64 = scValue.slice(dot + 1);
  try {
    const key = await hmacKey(secret);
    const ok = await crypto.subtle.verify('HMAC', key, fromB64u(sigB64), enc.encode(body));
    if (!ok) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromB64u(body)));
    if (payload.t !== token.slice(0, 12)) return null;
    if ((payload.exp || 0) < Math.floor(Date.now() / 1000)) return null;
    return payload.u || null;
  } catch {
    return null;
  }
}

export function randomToken(bytes = 24) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return [...arr].map(b => b.toString(16).padStart(2, '0')).join('');
}
