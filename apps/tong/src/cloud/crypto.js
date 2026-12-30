// SSO + TOTP bản Cloudflare (Web Crypto). Cùng định dạng với sso.js / totp.js (bản Node) nên các trang con xác minh được như cũ.
const enc = new TextEncoder(), A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const hmac = async (hash, keyBytes, data) => new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash }, false, ['sign']), data));
const hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
export const randomHex = hex;

export async function signSso(secret, site, account = '', now = Date.now()) {
  const body = b64u(enc.encode(JSON.stringify({ s: site, a: account, exp: now + 30_000, n: hex(12) })));
  return body + '.' + b64u(await hmac('SHA-256', enc.encode(secret), enc.encode('sso:' + body)));
}

export const newSecret = () => { let bits = '', s = ''; for (const b of crypto.getRandomValues(new Uint8Array(20))) bits += b.toString(2).padStart(8, '0'); for (let i = 0; i < bits.length; i += 5) s += A[parseInt(bits.slice(i, i + 5), 2)]; return s; };
const unb32 = s => { let bits = ''; for (const c of s) bits += A.indexOf(c).toString(2).padStart(5, '0'); const out = []; for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return new Uint8Array(out); };
export async function totpAt(secret, t = Date.now()) {
  const c = new Uint8Array(8); new DataView(c.buffer).setBigUint64(0, BigInt(Math.floor(t / 30000)));
  const h = await hmac('SHA-1', unb32(secret), c), o = h[19] & 15;
  return String(((new DataView(h.buffer).getUint32(o) & 0x7fffffff) % 1e6)).padStart(6, '0');
}
export const totpOk = async (secret, code, now = Date.now()) => { const c = String(code ?? '').trim(); if (!/^\d{6}$/.test(c)) return false; for (const d of [-1, 0, 1]) if (await totpAt(secret, now + d * 30000) === c) return true; return false; };
export const otpUri = (secret, user) => `otpauth://totp/${encodeURIComponent('KẺNG BBQ TỔNG')}:${encodeURIComponent(user)}?secret=${secret}&issuer=${encodeURIComponent('KẺNG BBQ TỔNG')}`;
