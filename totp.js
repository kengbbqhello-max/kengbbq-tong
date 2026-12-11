// Mã xác thực 6 số (TOTP, RFC 6238) cho tài khoản admin tổng: dùng được với Google Authenticator, Authy, Microsoft Authenticator.
import crypto from 'node:crypto';
const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const newSecret = () => { let s = '', bits = ''; for (const b of crypto.randomBytes(20)) bits += b.toString(2).padStart(8, '0'); for (let i = 0; i < bits.length; i += 5) s += A[parseInt(bits.slice(i, i + 5), 2)]; return s; };
const unb32 = s => { let bits = ''; for (const c of s) bits += A.indexOf(c).toString(2).padStart(5, '0'); const out = []; for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(out); };
export function totpAt(secret, t = Date.now()) {
  const c = Buffer.alloc(8); c.writeBigUInt64BE(BigInt(Math.floor(t / 30000)));
  const h = crypto.createHmac('sha1', unb32(secret)).update(c).digest(), o = h[19] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1e6)).padStart(6, '0');
}
export const totpOk = (secret, code, now = Date.now()) => /^\d{6}$/.test(String(code).trim()) && [-1, 0, 1].some(d => crypto.timingSafeEqual(Buffer.from(totpAt(secret, now + d * 30000)), Buffer.from(String(code).trim())));
export const otpUri = (secret, user) => `otpauth://totp/${encodeURIComponent('KẺNG BBQ TỔNG')}:${encodeURIComponent(user)}?secret=${secret}&issuer=${encodeURIComponent('KẺNG BBQ TỔNG')}`;
