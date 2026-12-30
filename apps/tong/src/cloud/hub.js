// KẺNG BBQ TỔNG bản Cloudflare Pages Functions + Supabase Postgres. Nghiệp vụ giống server.js (chạy trên máy), chỉ đổi cách chạy:
// Request/Response thay http, Postgres thay SQLite (bảng hub_*), bcrypt băm trong Postgres, Web Crypto cho SSO/TOTP.
import { signSso, newSecret, totpOk, otpUri, randomHex } from './crypto.js';
import { SITES } from './sites.js';
import { edgeCacheJson } from './pg.js';
import { signSession, verifySession, persistRevoke, syncRevocations, cookieStr } from './session-cookie.js';
import { buildInsight, addNotes, DEFAULTS, KEYS } from '../../insight.js';

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const bad = (m, s = 400) => new HttpError(s, m);
const str = (v, name, max = 100, req = true) => { const s = String(v ?? '').trim(); if (req && !s) throw bad(`Thiếu ${name}`); if (s.length > max) throw bad(`${name} quá dài`); return s; };
const SITE_ROLES = { nhansu: ['leader'], khachhang: ['cskh', 'lead'], kiemkho: ['quanly', 'leader', 'nhanvien'], taichinh: ['quanly', 'leader', 'ketoan'] };
const MGR_ROLE = { kiemkho: 'quanly', taichinh: 'quanly' };
const USERNAME = /^[a-z0-9._-]{3,30}$/;
const HASH = "extensions.crypt(?, extensions.gen_salt('bf', 10))"; // băm trong Postgres: Worker gói Free chỉ có 10ms CPU
const fails = new Map(); // shortcut: đếm đăng nhập sai trong RAM từng isolate Cloudflare, mất khi bị thu hồi; muốn chặt hơn thì bật Rate limiting của Cloudflare

const PIN_MS = 15 * 60_000, PIN_TRIES = 5; // mở khóa 15 phút; sai 5 lần khóa 15 phút
const dbCache = new Map();
export async function handle(request, { env, db, assets, sites = SITES, waitUntil, fetcher = fetch }) {
  const url = new URL(request.url), P = url.pathname, M = request.method, syncSecret = env.SYNC_SECRET || '', sessionSecret = env.SESSION_SECRET || syncSecret, demo = env.DEMO === '1';
  if (!P.startsWith('/api/')) return assets ? assets(request) : new Response('Không tìm thấy', { status: 404 });
  const json = (status, data, headers = {}, cookies = []) => {
    const h = headers instanceof Headers ? new Headers(headers) : new Headers(headers);
    h.set('Cache-Control', 'no-store');
    for (const c of cookies) if (c) h.append('Set-Cookie', c);
    return Response.json(data, { status, headers: h });
  };
  const cookieMap = Object.fromEntries((request.headers.get('cookie') || '').split(';').map(s => s.trim().split('=')).filter(x => x[0]).map(([k, ...v]) => [k, v.join('=')]));
  const cookie = cookieMap.sid_hub, scCookie = cookieMap.sc_hub;
  const isSecure = url.protocol === 'https:';
  const secure = isSecure ? '; Secure' : '';
  const allBranches = () => db.all('select id, name, address, active from hub_branches order by id');
  const syncSite = id => { const s = sites.find(x => x.id === id && x.sync_url); if (!s) throw bad('Trang này chưa cấu hình đồng bộ'); return s; };
  // Mục tiêu và ngưỡng cảnh báo riêng từng chi nhánh (bảng hub_dash_targets, SQL 03). Chưa chạy SQL 03 thì coi như chưa đặt, Dashboard vẫn chạy với mức mặc định.
  const targetsMap = async () => { const m = new Map(); try { for (const r of await db.all('select branch_id, key, value from hub_dash_targets')) m.set(r.branch_id, { ...(m.get(r.branch_id) || {}), [r.key]: Number(r.value) }); } catch {} return m; };
  const grantsOf = async id => (await db.all('select site from hub_grants where user_id = ?', id)).map(r => r.site);

  async function push(siteId, account) {
    const s = syncSite(siteId);
    if (!syncSecret) throw bad('Chưa cài khóa bí mật SYNC_SECRET cho trang tổng', 503);
    let res; try {
      res = await fetcher(s.sync_url.replace(/\/$/, '') + '/internal/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Sync-Secret': syncSecret }, body: JSON.stringify({ branches: await allBranches(), account }), signal: AbortSignal.timeout(8000) });
    } catch { throw bad(`Không kết nối được tới ${s.name}. Hãy kiểm tra trang đó đang chạy rồi thử lại.`, 502); }
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw bad(`${s.name} từ chối: ${d.error || res.status}`, res.status === 403 || res.status === 503 ? 502 : 400);
  }
  const pushOthers = async () => {
    const targets = sites.filter(s => s.sync_url && s.id !== 'nhansu');
    await Promise.allSettled(targets.map(s => push(s.id)));
  };

  async function saveAccount(body) {
    const site = str(body.site || 'nhansu', 'trang', 40); syncSite(site); const role = (SITE_ROLES[site] || []).includes(body.role) ? body.role : '';
    if (['kiemkho', 'taichinh'].includes(site) && !role) throw bad('Hãy chọn vai trò');
    if (['kiemkho', 'taichinh'].includes(site) && !['quanly', 'ketoan'].includes(role) && !body.branch_id) throw bad('Leader và nhân viên phải thuộc một chi nhánh');
    const username = str(body.username, 'tên đăng nhập', 30).toLowerCase(), name = str(body.name, 'họ tên', 80), active = body.active === false ? 0 : 1, password = String(body.password ?? '');
    if (!USERNAME.test(username)) throw bad('Tên đăng nhập 3 đến 30 ký tự, chỉ gồm chữ không dấu, số, . _ -');
    const branchId = (site === 'taichinh' && role === 'ketoan') ? null : (body.branch_id ? Number(body.branch_id) : null); if (branchId && !await db.get('select 1 from hub_branches where id = ? and active = 1', branchId)) throw bad('Chi nhánh không tồn tại hoặc đã tắt');
    const old = await db.get('select * from hub_accounts where site = ? and username = ?', site, username);
    if (site === 'nhansu' && role === 'leader' && !body.branch_id) throw bad('Leader phải thuộc một chi nhánh');
    const link = site === 'nhansu' && role === 'leader' ? (body.link_username === undefined ? old?.link || '' : str(body.link_username, 'tên đăng nhập nhân viên', 30, false).toLowerCase()) : '';
    if (!old && password.length < 6) throw bad('Mật khẩu tối thiểu 6 ký tự');
    if (password && password.length < 6) throw bad('Mật khẩu tối thiểu 6 ký tự');
    await push(site, { username, name, password: password || undefined, branch_id: branchId, active: !!active, role, link_username: link }); // trang con nhận được rồi mới lưu ở trang tổng
    if (old) await db.run('update hub_accounts set name = ?, branch_id = ?, active = ?, role = ?, link = ? where id = ?', name, branchId, active, role, link, old.id);
    else await db.run('insert into hub_accounts (site, username, name, branch_id, active, role, link) values (?, ?, ?, ?, ?, ?, ?)', site, username, name, branchId, active, role, link);
  }
  const managers = async () => {
    const [list, grants, brs] = await Promise.all([
      db.all("select id, username, name, active, branch_id from hub_users where kind = 'manager' order by name"),
      db.all('select user_id, site from hub_grants'),
      allBranches(),
    ]);
    const gMap = new Map(), brMap = new Map(brs.map(b => [b.id, b.name]));
    for (const g of grants) (gMap.get(g.user_id) || gMap.set(g.user_id, []).get(g.user_id)).push(g.site);
    return list.map(m => ({ ...m, sites: gMap.get(m.id) || [], branch_name: brMap.get(m.branch_id) || '' }));
  };
  async function saveManager(body) {
    const id = Number(body.id) || 0, old = id ? await db.get("select * from hub_users where id = ? and kind = 'manager'", id) : null; if (id && !old) throw bad('Không tìm thấy quản lý', 404);
    const username = old ? old.username : str(body.username, 'tên đăng nhập', 30).toLowerCase(), name = str(body.name, 'họ tên', 80), password = String(body.password ?? ''), active = body.active === false ? 0 : 1;
    if (!USERNAME.test(username) || ['admin', 'tong'].includes(username)) throw bad('Tên đăng nhập 3 đến 30 ký tự, chữ không dấu, số, . _ -; không dùng "admin" hay "tong"');
    if (!old && await db.get('select 1 from hub_users where username = ?', username)) throw bad('Đã có người dùng tên đăng nhập này');
    if ((!old || password) && password.length < 6) throw bad('Mật khẩu tối thiểu 6 ký tự');
    const branchId = Number(body.branch_id) || 0; if (!await db.get('select 1 from hub_branches where id = ? and active = 1', branchId)) throw bad('Hãy chọn một chi nhánh đang hoạt động');
    const want = [...new Set(Array.isArray(body.sites) ? body.sites : [])], had = old ? await grantsOf(old.id) : [];
    if (!want.length) throw bad('Hãy chọn ít nhất một trang cho quản lý');
    for (const x of want) syncSite(x);
    if (!password) {
      const existingAccs = new Set((await db.all('select site from hub_accounts where username = ?', username)).map(r => r.site));
      if (want.some(x => !existingAccs.has(x))) throw bad('Nhập mật khẩu để cấp thêm trang mới cho quản lý này');
    }
    const revoke = had.filter(h => !want.includes(h));
    const tasks = [
      ...want.map(x => saveAccount({ site: x, username, name, password: password || undefined, branch_id: branchId, active: !!active, role: MGR_ROLE[x] || '' })),
      ...revoke.map(x => saveAccount({ site: x, username, name, branch_id: branchId, active: false, role: MGR_ROLE[x] || '' })),
    ];
    const settled = await Promise.allSettled(tasks);
    const failed = settled.find(r => r.status === 'rejected');
    if (failed) throw failed.reason;
    let uid = id;
    if (old) { await db.run('update hub_users set name = ?, branch_id = ?, active = ? where id = ?', name, branchId, active, id); if (password) await db.run(`update hub_users set pass = ${HASH} where id = ?`, password, id); }
    else uid = await db.insert(`insert into hub_users (username, name, pass, kind, branch_id, active) values (?, ?, ${HASH}, 'manager', ?, ?)`, username, name, password, branchId, active);
    await db.tx(async t => {
      await t.run('delete from hub_grants where user_id = ?', uid);
      if (want.length) await t.run('insert into hub_grants (user_id, site) select ?, u.s from unnest(?::text[]) as u(s)', uid, want);
    });
    if (password || !active) await db.run('delete from hub_sessions where user_id = ?', uid);
    await persistRevoke(db, 'hub', uid);
    return uid;
  }

  // Đếm lần thử ngay trong câu update (khóa dòng) nên bắn nhiều yêu cầu cùng lúc cũng không dò vượt được 5 lần
  async function checkPin(scope, pin) {
    const now = Date.now();
    const r = await db.get('update hub_pin set fails = case when fails >= ? then 1 else fails + 1 end, locked_until = case when fails = ? then ?::bigint else 0 end where id = ? and locked_until <= ? returning (hash = extensions.crypt(?, hash)) as ok', PIN_TRIES, PIN_TRIES - 1, now + PIN_MS, scope, now, String(pin ?? ''));
    if (!r) throw bad('Nhập sai mã PIN quá nhiều lần, thử lại sau 15 phút', 429);
    if (!r.ok) throw bad('Mã PIN không đúng', 403);
    await db.run('update hub_pin set fails = 0, locked_until = 0 where id = ?', scope);
  }
  const hasPin = async scope => !!await db.get('select 1 as x from hub_pin where id = ?', scope);

  try {
    let body = {};
    if (M === 'POST') {
      const origin = request.headers.get('origin'); if (origin && new URL(origin).host !== url.host) throw bad('Nguồn gửi không hợp lệ', 403);
      const text = await request.text(); if (text.length > 20e3) throw bad('Dữ liệu quá lớn', 413);
      try { body = JSON.parse(text || '{}'); } catch { throw bad('Dữ liệu gửi lên không đúng'); }
    }
    if (P === '/api/login' && M === 'POST') {
      const name = String(body.username ?? '').trim().toLowerCase(), f = fails.get(name);
      if (f && f.n >= 5 && f.until > Date.now()) throw bad('Nhập sai quá nhiều lần, thử lại sau 1 phút', 429);
      const fail = m => { fails.set(name, { n: (f && f.until > Date.now() ? f.n : 0) + 1, until: Date.now() + 60_000 }); return bad(m, 401); };
      const u = await db.get("select id, username, name, kind, branch_id, active, totp, (totp <> '') as otp, coalesce((select array_agg(g.site) from hub_grants g where g.user_id = hub_users.id), '{}'::text[]) as granted, (pass = extensions.crypt(?, pass)) as ok from hub_users where username = ?", String(body.password ?? ''), name);
      if (!u || !u.active || !u.ok) throw fail('Sai tên đăng nhập hoặc mật khẩu');
      if (u.totp) {
        if (!body.otp) return json(401, { error: 'Nhập mã xác thực 6 số từ app Authenticator', need_otp: true });
        if (!await totpOk(u.totp, body.otp)) throw fail('Mã xác thực không đúng hoặc đã hết hạn');
      }
      fails.delete(name);
      const token = randomHex(24); await db.run('insert into hub_sessions (token, user_id) values (?, ?)', token, u.id);
      const slim = { id: u.id, username: u.username, name: u.name, kind: u.kind, branch_id: u.branch_id ?? null, otp: !!u.otp, granted: Array.isArray(u.granted) ? u.granted : [] };
      const scVal = sessionSecret ? await signSession(sessionSecret, 'hub', token, slim, 180) : '';
      const cookies = [`sid_hub=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${30 * 86400}${secure}`];
      if (scVal) cookies.push(cookieStr('sc_hub', scVal, { maxAge: 180, secure: isSecure }));
      return json(200, { ok: true }, {}, cookies);
    }
    if (P === '/api/logout' && M === 'POST') {
      if (cookie) {
        const row = await db.get('delete from hub_sessions where token = ? returning user_id', cookie);
        if (row?.user_id) await persistRevoke(db, 'hub', row.user_id);
      }
      return json(200, { ok: true }, {}, [`sid_hub=; HttpOnly; Path=/; Max-Age=0${secure}`, cookieStr('sc_hub', '', { maxAge: 0, secure: isSecure })]);
    }
    const forceDb = (M !== 'GET' && M !== 'HEAD') || P === '/api/me' || P === '/api/session' || P === '/api/sso' || P === '/api/password' || P === '/api/backup' || P === '/api/pin' || P.startsWith('/api/totp/') || P.startsWith('/api/pin/');
    const respCookies = [];
    let userRow = null;
    if (cookie && !forceDb && sessionSecret && scCookie) {
      await syncRevocations(db, 'hub', { request, waitUntil });
      userRow = await verifySession(sessionSecret, 'hub', cookie, scCookie);
    }
    if (!userRow && cookie) {
      userRow = await db.get("select u.id, u.username, u.name, u.kind, u.branch_id, (u.totp <> '') as otp, coalesce((select array_agg(g.site) from hub_grants g where g.user_id = u.id), '{}'::text[]) as granted from hub_sessions s join hub_users u on u.id = s.user_id where s.token = ? and u.active = 1", cookie);
      if (userRow && sessionSecret) {
        const scVal = await signSession(sessionSecret, 'hub', cookie, { id: userRow.id, username: userRow.username, name: userRow.name, kind: userRow.kind, branch_id: userRow.branch_id ?? null, otp: !!userRow.otp, granted: Array.isArray(userRow.granted) ? userRow.granted : [] }, 180);
        if (scVal) {
          respCookies.push(`sid_hub=${cookie}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${30 * 86400}${secure}`);
          respCookies.push(cookieStr('sc_hub', scVal, { maxAge: 180, secure: isSecure }));
        }
      }
    }
    if (!userRow) {
      const clearSc = scCookie ? [cookieStr('sc_hub', '', { maxAge: 0, secure: isSecure })] : [];
      const hint = demo ? 'Tài khoản demo: tong · Mật khẩu: demo1234' : '';
      if (P === '/api/session' && M === 'GET') return json(200, { authenticated: false, user: null, hint }, {}, clearSc);
      return json(401, { error: 'Vui lòng đăng nhập', hint }, {}, clearSc);
    }
    const { granted: rawGranted, ...user } = userRow;
    const mgr = user.kind === 'manager', granted = mgr ? (Array.isArray(rawGranted) ? rawGranted : []) : null;
    const okJson = (status, data, headers = {}) => json(status, data, headers, respCookies);
    if (mgr && !['/api/me', '/api/session', '/api/sso'].includes(P)) throw bad('Tài khoản quản lý chi nhánh không có quyền này', 403);
    const meSites = () => sites.filter(s => !mgr || granted.includes(s.id)).map(({ sync_url, summary_url, ...s }) => ({ ...s, can_sync: !!sync_url }));
    if (P === '/api/session' && M === 'GET') return okJson(200, { authenticated: true, user, sites: meSites() });
    if (P === '/api/me' && M === 'GET') return okJson(200, { user, sites: meSites() });
    // Tài khoản cấp tổng: mở trang nào phải mở khóa PIN của trang đó; sửa tài khoản và sao lưu dùng PIN chung '*' (quản lý chi nhánh không bị hỏi)
    if (!mgr && M === 'POST' && ['/api/sso', '/api/accounts', '/api/managers', '/api/owners', '/api/backup'].includes(P)) {
      const scope = P === '/api/sso' ? String(body.site ?? '') : '*';
      const g = await db.get('select coalesce((s.unlocked ->> p.id)::bigint, 0) > ? as open from hub_pin p left join hub_sessions s on s.token = ? where p.id = ?', Date.now(), cookie, scope);
      if (g && !g.open) return okJson(423, { error: 'Cần nhập mã PIN', need_pin: scope });
    }
    if (P === '/api/sso' && M === 'POST') {
      const s = sites.find(x => x.id === body.site && (!mgr || granted.includes(x.id))); if (!s) throw bad('Không tìm thấy trang này', 404);
      if (!syncSecret) throw bad('Chưa cài khóa bí mật SYNC_SECRET cho trang tổng', 503);
      return okJson(200, { url: s.url.replace(/\/$/, '') + '/sso?code=' + encodeURIComponent(await signSso(syncSecret, s.id, mgr ? user.username : '')) });
    }
    if (P === '/api/pin' && M === 'GET') return okJson(200, { set: (await db.all('select id from hub_pin')).map(r => r.id) });
    if (P === '/api/pin' && M === 'POST') { // chỉ tong gốc đặt/đổi; đã có PIN chung thì mọi lần đặt/đổi đều phải nhập PIN chung
      if (user.username !== 'tong') throw bad('Chỉ tài khoản tong gốc đặt được mã PIN', 403);
      const scope = String(body.scope || '*'), pin = String(body.pin ?? '');
      if (scope !== '*' && !sites.some(s => s.id === scope)) throw bad('Không tìm thấy trang này', 404);
      if (!/^\d{6}$/.test(pin)) throw bad('Mã PIN phải gồm đúng 6 chữ số');
      if (await hasPin('*')) await checkPin('*', body.old);
      else if (scope !== '*') throw bad('Hãy đặt PIN chung trước, nếu không người khác tạo tài khoản mới để đi vòng được');
      await db.run(`insert into hub_pin (id, hash) values (?, ${HASH}) on conflict (id) do update set hash = excluded.hash, fails = 0, locked_until = 0`, scope, pin);
      await db.run('update hub_sessions set unlocked = unlocked - ?::text', scope); return okJson(200, { ok: true });
    }
    if (P === '/api/pin/unlock' && M === 'POST') {
      const scope = String(body.scope || '*'); if (!await hasPin(scope)) throw bad('Chưa đặt mã PIN này');
      await checkPin(scope, body.pin);
      await db.run('update hub_sessions set unlocked = unlocked || jsonb_build_object(?::text, ?::bigint) where token = ?', scope, Date.now() + PIN_MS, cookie); return okJson(200, { ok: true });
    }
    if (P === '/api/totp/setup' && M === 'POST') { const k = newSecret(); await db.run('update hub_users set totp_new = ? where id = ?', k, user.id); return okJson(200, { secret: k, uri: otpUri(k, user.username) }); }
    if (P === '/api/totp/enable' && M === 'POST') {
      const u = await db.get('select totp_new from hub_users where id = ?', user.id); if (!u.totp_new) throw bad('Hãy bấm "Bật xác thực 2 bước" trước');
      if (!await totpOk(u.totp_new, body.code)) throw bad('Mã chưa đúng. Kiểm tra giờ trên điện thoại rồi thử lại');
      await db.run("update hub_users set totp = totp_new, totp_new = '' where id = ?", user.id); await persistRevoke(db, 'hub', user.id); return okJson(200, { ok: true });
    }
    if (P === '/api/totp/disable' && M === 'POST') {
      const u = await db.get('select totp, (pass = extensions.crypt(?, pass)) as ok from hub_users where id = ?', String(body.password ?? ''), user.id); if (!u.totp) throw bad('Chưa bật xác thực 2 bước');
      if (!u.ok || !await totpOk(u.totp, body.code)) throw bad('Sai mật khẩu hoặc mã xác thực', 403);
      await db.run("update hub_users set totp = '' where id = ?", user.id); await persistRevoke(db, 'hub', user.id); return okJson(200, { ok: true });
    }
    if (P === '/api/password' && M === 'POST') { // đổi mật khẩu của chính mình; các phiên khác bị đăng xuất, phiên hiện tại giữ nguyên
      const pw = String(body.password ?? ''); if (pw.length < 8) throw bad('Mật khẩu mới tối thiểu 8 ký tự');
      const u = await db.get('select (pass = extensions.crypt(?, pass)) as ok from hub_users where id = ?', String(body.old ?? ''), user.id); if (!u.ok) throw bad('Mật khẩu hiện tại không đúng', 403);
      await db.run(`update hub_users set pass = ${HASH} where id = ?`, pw, user.id); await db.run('delete from hub_sessions where user_id = ? and token <> ?', user.id, cookie); await persistRevoke(db, 'hub', user.id); return okJson(200, { ok: true });
    }
    if (P === '/api/backup' && M === 'POST') { // xuất toàn bộ dữ liệu (mọi trang cùng database) cho tong gốc; trình duyệt tự mã hóa bằng mật khẩu rồi mới lưu file
      if (user.username !== 'tong') throw bad('Chỉ tài khoản tong gốc sao lưu được', 403);
      const tables = {}, so_dong = {}, loi = {};
      const tbls = (await db.all("select tablename from pg_tables where schemaname = 'public' and tablename not like '%sessions' order by tablename")).map(r => r.tablename);
      for (let i = 0; i < tbls.length; i += 4) {
        await Promise.all(tbls.slice(i, i + 4).map(async t => {
          try { tables[t] = await db.all(`select * from "${t.replaceAll('"', '""')}"`); so_dong[t] = tables[t].length; } catch (e) { loi[t] = String(e.message || e); }
        }));
      }
      return okJson(200, { xuat_luc: new Date().toISOString(), nguon: 'hub-cloud', ghi_chu: 'Sao lưu đầy đủ mọi bảng (không gồm phiên đăng nhập). Chứa mã băm mật khẩu: giữ kín.', tables, so_dong, ...(Object.keys(loi).length ? { loi } : {}) });
    }
    if (P === '/api/owners') { // tài khoản Tổng phụ (toàn quyền như tong): chỉ tong gốc tạo/khóa/đặt lại mật khẩu
      if (user.username !== 'tong') throw bad('Chỉ tài khoản tong gốc quản lý các tài khoản Tổng', 403);
      if (M === 'GET') return okJson(200, await db.all("select id, username, name, active from hub_users where kind = 'owner' and username <> 'tong' order by name"));
      const id = Number(body.id) || 0, old = id ? await db.get("select * from hub_users where id = ? and kind = 'owner' and username <> 'tong'", id) : null; if (id && !old) throw bad('Không tìm thấy tài khoản', 404);
      const username = old ? old.username : str(body.username, 'tên đăng nhập', 30).toLowerCase(), name = str(body.name, 'họ tên', 80), password = String(body.password ?? ''), active = body.active === false ? 0 : 1;
      if (!USERNAME.test(username)) throw bad('Tên đăng nhập 3 đến 30 ký tự, chữ không dấu, số, . _ -');
      if (!old && await db.get('select 1 from hub_users where username = ?', username)) throw bad('Đã có người dùng tên đăng nhập này');
      if ((!old || password) && password.length < 8) throw bad('Mật khẩu tối thiểu 8 ký tự');
      let uid = id;
      if (old) { await db.run('update hub_users set name = ?, active = ? where id = ?', name, active, id); if (password) await db.run(`update hub_users set pass = ${HASH} where id = ?`, password, id); }
      else uid = await db.insert(`insert into hub_users (username, name, pass, kind, active) values (?, ?, ${HASH}, 'owner', ?)`, username, name, password, active);
      if (password || !active) await db.run('delete from hub_sessions where user_id = ?', uid);
      await persistRevoke(db, 'hub', uid);
      return okJson(200, { id: uid });
    }
    if (P === '/api/managers' && M === 'GET') return okJson(200, await managers());
    if (P === '/api/managers' && M === 'POST') return okJson(200, { id: await saveManager(body) });
    if (P === '/api/branches' && M === 'GET') return okJson(200, await allBranches());
    if (P === '/api/branches' && M === 'POST') {
      const name = str(body.name, 'tên chi nhánh', 80), address = str(body.address, 'địa chỉ', 200, false), active = body.active === false ? 0 : 1;
      if (await db.get('select 1 from hub_branches where name = ? and id <> ?', name, Number(body.id) || 0)) throw bad('Đã có chi nhánh trùng tên');
      let id = Number(body.id) || 0;
      if (id) { const old = await db.get('select * from hub_branches where id = ?', id); if (!old) throw bad('Không tìm thấy chi nhánh', 404); await db.run('update hub_branches set name = ?, address = ?, active = ? where id = ?', name, address, active, id);
        try { await push('nhansu'); } catch (e) { await db.run('update hub_branches set name = ?, address = ?, active = ? where id = ?', old.name, old.address, old.active, id); throw e; } await pushOthers(); }
      else { id = await db.insert('insert into hub_branches (name, address, active) values (?, ?, ?)', name, address, active);
        try { await push('nhansu'); } catch (e) { await db.run('delete from hub_branches where id = ?', id); throw e; } await pushOthers(); }
      dbCache.clear();
      return okJson(200, { id });
    }
    if (P === '/api/dashboard' && M === 'GET') {
      const days = Math.min(Math.max(Number(url.searchParams.get('days')) || 7, 1), 90), bp = url.searchParams.get('branch'), hq = bp === 'kho', branch = hq ? 0 : Number(bp) || 0;
      const fresh = !!url.searchParams.get('fresh');
      const list = sites.filter(s => s.summary_url && (s.scope === 'hq' ? hq || !branch : !hq));
      const key = 'hub:db2:' + days + '|' + branch + '|' + list.map(s => s.summary_url).join();
      const fetchSite = async s => {
        const head = { id: s.id, name: s.name, icon: s.icon, url: s.url };
        if (!syncSecret) return { ...head, ok: false, error: 'Chưa cài khóa bí mật SYNC_SECRET cho trang tổng' };
        try {
          const r = await fetcher(s.summary_url.replace(/\/$/, '') + '/internal/summary?days=' + days + '&branch=' + branch + (fresh ? '&fresh=1' : ''), { headers: { 'X-Sync-Secret': syncSecret }, signal: AbortSignal.timeout(8000) });
          const d = await r.json().catch(() => ({})); if (!r.ok) return { ...head, ok: false, error: d.error || 'Lỗi ' + r.status };
          return { ...head, ok: true, data: d };
        } catch { return { ...head, ok: false, error: 'Chưa kết nối được. Kiểm tra trang này đang chạy.' }; }
      };
      const computeFanout = async () => {
        // Đợt 2B: taichinh đọc thẳng Shared Postgres nên tất cả 5 app con fan-out song song trong 1 đợt duy nhất.
        const [branches, resSites] = await Promise.all([
          allBranches().then(b => b.filter(x => x.active)),
          Promise.all(list.map(fetchSite)),
        ]);
        return { branches, sites: resSites };
      };
      const l1 = !fresh ? dbCache.get(key) : null;
      let payload, ts;
      if (l1 && Date.now() - l1.t < 30e3) {
        payload = l1.payload; ts = l1.t;
      } else {
        const okAll = x => x?.sites?.every(s => s.ok);
        const res = await edgeCacheJson(request, waitUntil, key, 300, computeFanout, {
          bypass: fresh,
          swrSec: 30,
          shouldCache: okAll,
          onRevalidate: (freshData, t) => { if (okAll(freshData)) dbCache.set(key, { t, payload: freshData }); },
        });
        payload = res.d; ts = res.t;
        if (okAll(payload)) dbCache.set(key, { t: ts, payload });
      }
      payload.sites.forEach(addNotes); const ins = buildInsight({ sites: payload.sites, targets: await targetsMap(), days }); // mục Nhận định ghép từ số của TÀI CHÍNH và KIỂM KHO CN, đặt đầu trang
      return okJson(200, { at: new Date(ts).toISOString(), days, branch: hq ? 'kho' : branch, branches: payload.branches, sites: ins ? [ins, ...payload.sites] : payload.sites });
    }
    if (P === '/api/targets' && M === 'GET') { const t = await targetsMap(), act = (await allBranches()).filter(b => b.active); return okJson(200, { defaults: DEFAULTS, branches: act.map(b => ({ id: b.id, name: b.name, values: t.get(b.id) || {} })), kho: { id: 9001, name: 'Kho Tổng', values: t.get(9001) || {} } }); }
    if (P === '/api/targets' && M === 'POST') { // chỉ admin tổng (quản lý chi nhánh đã bị chặn ở trên); giá trị trống = quay về mặc định
      const id = Number(body.branch_id); if (!Number.isInteger(id) || id < 1 || (id !== 9001 && !(await allBranches()).some(b => b.id === id))) throw bad('Chi nhánh không hợp lệ');
      for (const k of KEYS) { if (!(k in (body.values || {}))) continue; const raw = body.values[k]; if (raw === null || raw === '') { await db.run('delete from hub_dash_targets where branch_id = ? and key = ?', id, k); continue; } const v = Number(raw); if (!Number.isFinite(v) || v < 0 || v > (k === 'rev_day' ? 1e11 : 100)) throw bad('Giá trị không hợp lệ: ' + k); await db.run('insert into hub_dash_targets (branch_id, key, value) values (?,?,?) on conflict (branch_id, key) do update set value = excluded.value', id, k, v); }
      return okJson(200, { ok: true });
    }
    if (P === '/api/accounts' && M === 'GET') return okJson(200, await db.all('select a.*, b.name branch_name from hub_accounts a left join hub_branches b on b.id = a.branch_id order by a.site, a.name'));
    if (P === '/api/accounts' && M === 'POST') { await saveAccount(body); return okJson(200, { ok: true }); }
    if (P === '/api/sync' && M === 'POST') { const id = str(body.site || 'nhansu', 'trang', 40); await push(id); if (id === 'nhansu') await pushOthers(); dbCache.clear(); return okJson(200, { ok: true }); }
    return okJson(404, { error: 'Không tìm thấy' });
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, { error: e.message });
    console.error(e); return json(500, { error: 'Lỗi máy chủ', code: String(e?.code ?? e?.name ?? '').slice(0, 40) });
  }
}
