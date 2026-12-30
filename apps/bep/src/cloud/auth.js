// Xác thực app /bep/: tái dùng trực tiếp hub_users (owner/manager) và kk_users (quanly/leader/nhanvien).
// Cookie độc lập sid_bep + sc_bep, KHÔNG ảnh hưởng 6 app cũ.
import { parseCookies, cookieStr, signSession, verifySession, randomToken } from './session-cookie.js';

export const BEP_COOKIE = 'sid_bep';
export const BEP_SC_COOKIE = 'sc_bep';

async function checkBcrypt(db, plain, hash) {
  if (!/^\$2[aby]\$/.test(String(hash || ''))) return false;
  const r = await db.get('SELECT extensions.crypt(?, ?) = ? AS ok', String(plain), String(hash), String(hash));
  return !!r?.ok;
}

export async function getBepUser(db, req, secret, hdr = null) {
  const ck = parseCookies(req.headers.get('Cookie'));
  const token = ck[BEP_COOKIE];
  if (!token) return null;

  if (secret && ck[BEP_SC_COOKIE]) {
    const cached = await verifySession(secret, token, ck[BEP_SC_COOKIE]);
    if (cached) return cached;
  }

  const row = await db.get(
    'SELECT token, user_source, user_id, username, name, role, branch_id FROM bep_sessions WHERE token = ?',
    token,
  );
  if (!row) return null;

  const user = {
    source: row.user_source,
    id: row.user_id,
    username: row.username,
    name: row.name,
    role: row.role,
    branch_id: row.branch_id ?? null,
  };
  if (secret && hdr) {
    const sc = await signSession(secret, token, user, 300);
    if (sc) hdr.append('Set-Cookie', cookieStr(BEP_SC_COOKIE, sc, { maxAge: 300 }));
  }
  return user;
}

export async function loginBepUser(db, username, password, secret) {
  const uname = String(username || '').trim().toLowerCase();
  const pw = String(password || '');
  if (!uname || !pw) return null;

  // 1. Kiểm tra hub_users trước (tài khoản Chủ quán / Quản lý Tổng)
  const hasHub = await db.get("SELECT to_regclass('public.hub_users') AS t");
  let found = null;
  if (hasHub?.t) {
    const hu = await db.get('SELECT id, username, name, pass, kind, active FROM hub_users WHERE lower(username) = ? AND active = 1', uname);
    if (hu && await checkBcrypt(db, pw, hu.pass)) {
      found = {
        source: 'hub',
        id: hu.id,
        username: hu.username,
        name: hu.name || hu.username,
        role: hu.kind === 'owner' ? 'quanly' : 'quanly',
        branch_id: null,
      };
    }
  }

  // 2. Kiểm tra kk_users (tài khoản Kiểm kho / Quản lý chi nhánh / Leader / NV)
  if (!found) {
    const hasKk = await db.get("SELECT to_regclass('public.kk_users') AS t");
    if (hasKk?.t) {
      const ku = await db.get('SELECT id, username, name, pass, role, branch_id, active FROM kk_users WHERE lower(username) = ? AND active = 1', uname);
      if (ku && await checkBcrypt(db, pw, ku.pass)) {
        found = {
          source: 'kk',
          id: ku.id,
          username: ku.username,
          name: ku.name || ku.username,
          role: ku.role || 'nhanvien',
          branch_id: ku.branch_id ?? null,
        };
      }
    }
  }

  if (!found) return null;

  const token = randomToken(24);
  await db.run(
    `INSERT INTO bep_sessions (token, user_source, user_id, username, name, role, branch_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    token, found.source, found.id, found.username, found.name, found.role, found.branch_id,
  );
  const cookies = [cookieStr(BEP_COOKIE, token, { maxAge: 14 * 86400 })];
  if (secret) {
    const sc = await signSession(secret, token, found, 300);
    if (sc) cookies.push(cookieStr(BEP_SC_COOKIE, sc, { maxAge: 300 }));
  }
  return { user: found, cookies };
}

export async function logoutBepUser(db, req) {
  const ck = parseCookies(req.headers.get('Cookie'));
  const token = ck[BEP_COOKIE];
  if (token) {
    await db.run('DELETE FROM bep_sessions WHERE token = ?', token);
  }
  return [
    cookieStr(BEP_COOKIE, '', { maxAge: 0 }),
    cookieStr(BEP_SC_COOKIE, '', { maxAge: 0 }),
  ];
}

export function resolveBranchId(user, requested) {
  if (user?.branch_id) return Number(user.branch_id);
  const n = Number(requested);
  return Number.isInteger(n) && n > 0 ? n : 1;
}
