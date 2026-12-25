// KẺNG BBQ TỔNG v7 (v6 + quản lý chi nhánh đăng nhập ở hub, chỉ thấy và vào thẳng trang được cấp, bảng hub_grants). Từ v6: cửa vào của chuỗi. Admin tổng đăng nhập một lần để chọn trang quản trị (Kho Tổng, QL Nhân Sự, ...).
// Từ v6: bấm vào một trang là tự đăng nhập vào trang đó bằng tài khoản quản lý chuỗi của trang (đăng nhập một lần, POST /api/sso, mã 30 giây dùng một lần ký bằng SYNC_SECRET),
// và admin tổng có thể bật xác thực 2 bước (mã 6 số từ app Authenticator). Quản lý chi nhánh vẫn đăng nhập riêng ở từng trang như cũ.
// Từ v2: tạo chi nhánh và tạo tài khoản quản lý cho từng trang (chọn chi nhánh cho tài khoản). Dữ liệu được đẩy sang trang con qua một khóa bí mật chung (SYNC_SECRET);
// mật khẩu chỉ đi qua trang tổng một lần rồi trang con tự băm, trang tổng không lưu mật khẩu.
// Thêm trang quản trị mới: thêm một dòng vào sites.json, không cần sửa code. Trang nào có "sync_url" thì tạo được tài khoản cho trang đó.
//   node server.js           → dữ liệu ở data/hub.db
//   node server.js --demo    → dữ liệu trong bộ nhớ
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { dashboardHtml } from './pwa.js';
import { signSso } from './sso.js';
import { buildInsight, addNotes, DEFAULTS, KEYS } from './insight.js';
import { newSecret, totpOk, otpUri } from './totp.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url)), PUBLIC = path.join(ROOT, 'public');
const hashPw = pw => { const salt = crypto.randomBytes(16).toString('hex'); return salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex'); };
const checkPw = (pw, h) => { const [salt, key] = String(h).split(':'); if (!salt || !key) return false; const a = crypto.scryptSync(pw, salt, 32), b = Buffer.from(key, 'hex'); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const bad = (m, s = 400) => new HttpError(s, m);
const str = (v, name, max = 100, req = true) => { const s = String(v ?? '').trim(); if (req && !s) throw bad(`Thiếu ${name}`); if (s.length > max) throw bad(`${name} quá dài`); return s; };
const SITE_ROLES = { nhansu: ['leader'], khachhang: ['cskh', 'lead'], kiemkho: ['quanly', 'leader', 'nhanvien'], taichinh: ['quanly', 'leader', 'ketoan'] }; // vai trò hợp lệ của từng trang con (trang nhân sự không có vai trò)
const USERNAME = /^[a-z0-9._-]{3,30}$/;

export function createHub({ dbPath = ':memory:', demo = false, sitesFile = path.join(ROOT, 'sites.json'), syncSecret = '', seed } = {}) {
  const db = new DatabaseSync(dbPath);
  db.exec(`create table if not exists hub_users (id integer primary key autoincrement, username text unique not null, name text not null, pass text not null, active integer not null default 1);
    create table if not exists sessions (token text primary key, user_id integer not null, created_at text not null);
    create table if not exists branches (id integer primary key autoincrement, name text unique not null, address text default '', active integer not null default 1);
    create table if not exists accounts (id integer primary key autoincrement, site text not null, username text not null, name text not null, branch_id integer, active integer not null default 1, unique (site, username));`);
  try { db.exec("alter table hub_users add column kind text not null default 'owner'"); } catch {} // v7: 'owner' = admin tổng, 'manager' = quản lý chi nhánh đăng nhập ở hub
  try { db.exec('alter table hub_users add column branch_id integer'); } catch {}
  db.exec('create table if not exists dash_targets (branch_id integer not null, key text not null, value real not null, primary key (branch_id, key))'); // mục tiêu và ngưỡng cảnh báo của Dashboard, riêng từng chi nhánh; thiếu thì dùng mặc định
  db.exec('create table if not exists hub_grants (user_id integer not null, site text not null, primary key (user_id, site))'); // quản lý nào được vào trang nào
  try { db.exec("alter table hub_users add column totp text not null default ''"); } catch {} // v6: khóa xác thực 2 bước đã bật (trống = chưa bật)
  try { db.exec("alter table hub_users add column totp_new text not null default ''"); } catch {} // khóa đang chờ xác nhận
  try { db.exec("alter table accounts add column link text not null default ''"); } catch {} // QL Nhân Sự: tên đăng nhập hồ sơ nhân viên của Leader (để Leader tự chấm điểm mình)
  try { db.exec("alter table accounts add column role text not null default ''"); } catch {} // v3: vai trò tài khoản (QL Khách Hàng: quản lý / NV CSKH)
  const q = (sql, ...a) => db.prepare(sql).all(...a), q1 = (sql, ...a) => db.prepare(sql).get(...a), run = (sql, ...a) => db.prepare(sql).run(...a);
  const fails = new Map(); // shortcut: đếm đăng nhập sai trong RAM, mất khi khởi động lại; đủ chặn dò mật khẩu/mã, nâng cấp khi chạy nhiều bản sao
  let firstNote = '';
  if (!q1('select 1 from hub_users')) {
    const pw = demo ? 'demo1234' : crypto.randomBytes(5).toString('hex');
    run("insert into hub_users (username, name, pass) values ('tong', 'Admin tổng', ?)", hashPw(pw)); if (!demo) firstNote = pw;
  }
  if (seed) seed({ run, hashPw });
  const sites = () => JSON.parse(fs.readFileSync(sitesFile, 'utf8'));
  const syncSite = id => { const s = sites().find(x => x.id === id && x.sync_url); if (!s) throw bad('Trang này chưa cấu hình đồng bộ'); return s; };
  const allBranches = () => q('select id, name, address, active from branches order by id');
  const targetsMap = () => { const m = new Map(); for (const r of q('select * from dash_targets')) m.set(r.branch_id, { ...(m.get(r.branch_id) || {}), [r.key]: r.value }); return m; };

  // Đẩy chi nhánh (và một tài khoản) sang trang con. Lỗi thì báo rõ, không lưu gì ở trang tổng.
  async function push(siteId, account) {
    const s = syncSite(siteId);
    if (!syncSecret) throw bad('Chưa cài khóa bí mật SYNC_SECRET cho trang tổng', 503);
    let res; try {
      res = await fetch(s.sync_url.replace(/\/$/, '') + '/internal/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Sync-Secret': syncSecret }, body: JSON.stringify({ branches: allBranches(), account }), signal: AbortSignal.timeout(8000) });
    } catch { throw bad(`Không kết nối được tới ${s.name}. Hãy kiểm tra trang đó đang chạy rồi thử lại.`, 502); }
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw bad(`${s.name} từ chối: ${d.error || res.status}`, res.status === 403 || res.status === 503 ? 502 : 400);
  }

  // Các trang quản trị khác (QL Khách Hàng...) nhận danh sách chi nhánh sau QL Nhân Sự; trang đó đang tắt thì bỏ qua, bấm "Gửi lại" sau.
  const pushOthers = async () => { for (const s of sites()) if (s.sync_url && s.id !== 'nhansu') await push(s.id).catch(() => {}); };
  const cookie = req => Object.fromEntries(String(req.headers.cookie || '').split(';').map(s => s.trim().split('=')).filter(x => x[0]).map(([k, ...v]) => [k, v.join('=')])).sid_hub;
  const userOf = req => { const t = cookie(req); return t && q1("select u.id, u.username, u.name, u.kind, u.branch_id, u.totp <> '' as otp from sessions s join hub_users u on u.id = s.user_id where s.token = ? and u.active = 1", t); };
  const json = (res, status, data, headers = {}) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers }); res.end(JSON.stringify(data)); };
  const readBody = async req => { const chunks = []; let size = 0; for await (const c of req) { size += c.length; if (size > 20e3) throw bad('Dữ liệu quá lớn', 413); chunks.push(c); } try { return JSON.parse(Buffer.concat(chunks).toString() || '{}'); } catch { throw bad('Dữ liệu gửi lên không đúng'); } };


  // Lưu (tạo/sửa/khóa) một tài khoản ở trang con rồi ghi lại ở hub. Trang con nhận được rồi mới lưu ở hub.
  async function saveAccount(body) {
        const site = str(body.site || 'nhansu', 'trang', 40); syncSite(site); const role = (SITE_ROLES[site] || []).includes(body.role) ? body.role : ''; if (['kiemkho', 'taichinh'].includes(site) && !role) throw bad('Hãy chọn vai trò'); if (['kiemkho', 'taichinh'].includes(site) && role !== 'quanly' && !(site === 'taichinh' && role === 'ketoan') && !body.branch_id) throw bad('Leader và nhân viên phải thuộc một chi nhánh');
        const username = str(body.username, 'tên đăng nhập', 30).toLowerCase(), name = str(body.name, 'họ tên', 80), active = body.active === false ? 0 : 1, password = String(body.password ?? '');
        if (!USERNAME.test(username)) throw bad('Tên đăng nhập 3 đến 30 ký tự, chỉ gồm chữ không dấu, số, . _ -');
        const branchId = body.branch_id ? Number(body.branch_id) : null; if (branchId && !q1('select 1 from branches where id = ? and active = 1', branchId)) throw bad('Chi nhánh không tồn tại hoặc đã tắt');
        const old = q1('select * from accounts where site = ? and username = ?', site, username);
        if (site === 'nhansu' && role === 'leader' && !body.branch_id) throw bad('Leader phải thuộc một chi nhánh');
        const link = site === 'nhansu' && role === 'leader' ? (body.link_username === undefined ? old?.link || '' : str(body.link_username, 'tên đăng nhập nhân viên', 30, false).toLowerCase()) : '';
        if (!old && password.length < 6) throw bad('Mật khẩu tối thiểu 6 ký tự');
        if (password && password.length < 6) throw bad('Mật khẩu tối thiểu 6 ký tự');
        await push(site, { username, name, password: password || undefined, branch_id: branchId, active: !!active, role, link_username: link }); // trang con nhận được rồi mới lưu ở trang tổng
        if (old) run('update accounts set name = ?, branch_id = ?, active = ?, role = ?, link = ? where id = ?', name, branchId, active, role, link, old.id);
        else run('insert into accounts (site, username, name, branch_id, active, role, link) values (?, ?, ?, ?, ?, ?, ?)', site, username, name, branchId, active, role, link);
  }
  // Quản lý chi nhánh đăng nhập ngay ở hub: chỉ thấy và vào được các trang được cấp (bảng hub_grants), vào bằng đúng tài khoản cùng tên ở trang đó.
  const MGR_ROLE = { kiemkho: 'quanly', taichinh: 'quanly' }; // vai trò của quản lý chi nhánh ở từng trang (các trang khác không có vai trò)
  const grantsOf = id => q('select site from hub_grants where user_id = ?', id).map(r => r.site);
  const managers = () => q("select id, username, name, active, branch_id from hub_users where kind = 'manager' order by name").map(m => ({ ...m, sites: grantsOf(m.id), branch_name: q1('select name from branches where id = ?', m.branch_id)?.name || '' }));
  async function saveManager(body) {
    const id = Number(body.id) || 0, old = id ? q1("select * from hub_users where id = ? and kind = 'manager'", id) : null; if (id && !old) throw bad('Không tìm thấy quản lý', 404);
    const username = old ? old.username : str(body.username, 'tên đăng nhập', 30).toLowerCase(), name = str(body.name, 'họ tên', 80), password = String(body.password ?? ''), active = body.active === false ? 0 : 1;
    if (!USERNAME.test(username) || ['admin', 'tong'].includes(username)) throw bad('Tên đăng nhập 3 đến 30 ký tự, chữ không dấu, số, . _ -; không dùng "admin" hay "tong"');
    if (!old && q1('select 1 from hub_users where username = ?', username)) throw bad('Đã có người dùng tên đăng nhập này');
    if ((!old || password) && password.length < 6) throw bad('Mật khẩu tối thiểu 6 ký tự');
    const branchId = Number(body.branch_id) || 0; if (!q1('select 1 from branches where id = ? and active = 1', branchId)) throw bad('Hãy chọn một chi nhánh đang hoạt động');
    const want = [...new Set(Array.isArray(body.sites) ? body.sites : [])], had = old ? grantsOf(old.id) : [];
    if (!want.length) throw bad('Hãy chọn ít nhất một trang cho quản lý');
    for (const x of want) { syncSite(x); if (!password && !q1('select 1 from accounts where site = ? and username = ?', x, username)) throw bad('Nhập mật khẩu để cấp thêm trang mới cho quản lý này'); }
    for (const x of want) await saveAccount({ site: x, username, name, password: password || undefined, branch_id: branchId, active: !!active, role: MGR_ROLE[x] || '' });
    for (const x of had.filter(h => !want.includes(h))) await saveAccount({ site: x, username, name, branch_id: branchId, active: false, role: MGR_ROLE[x] || '' }); // rút quyền: khóa tài khoản ở trang đó
    let uid = id;
    if (old) { run('update hub_users set name = ?, branch_id = ?, active = ? where id = ?', name, branchId, active, id); if (password) run('update hub_users set pass = ? where id = ?', hashPw(password), id); }
    else uid = Number(run("insert into hub_users (username, name, pass, kind, branch_id, active) values (?, ?, ?, 'manager', ?, ?)", username, name, hashPw(password), branchId, active).lastInsertRowid);
    run('delete from hub_grants where user_id = ?', uid); for (const x of want) run('insert into hub_grants values (?, ?)', uid, x);
    if (password || !active) run('delete from sessions where user_id = ?', uid);
    return uid;
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    if (!url.pathname.startsWith('/api/')) {
      if (url.pathname === '/dashboard.html') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' }); return res.end(dashboardHtml(fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8'))); }
      const p = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname), file = path.join(PUBLIC, path.normalize(p));
      if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('Không tìm thấy'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
      return fs.createReadStream(file).pipe(res);
    }
    try {
      const { pathname: P } = url, M = req.method;
      let body = {};
      if (M === 'POST') { const origin = req.headers.origin; if (origin && new URL(origin).host !== req.headers.host) throw bad('Nguồn gửi không hợp lệ', 403); body = await readBody(req); }
      if (P === '/api/login' && M === 'POST') {
        const name = String(body.username ?? '').trim().toLowerCase(), f = fails.get(name);
        if (f && f.n >= 5 && f.until > Date.now()) throw bad('Nhập sai quá nhiều lần, thử lại sau 1 phút', 429);
        const fail = m => { fails.set(name, { n: (f && f.until > Date.now() ? f.n : 0) + 1, until: Date.now() + 60_000 }); return bad(m, 401); };
        const u = q1('select * from hub_users where username = ?', name);
        if (!u || !u.active || !checkPw(String(body.password ?? ''), u.pass)) throw fail('Sai tên đăng nhập hoặc mật khẩu');
        if (u.totp) { // đã bật xác thực 2 bước: mật khẩu đúng rồi còn phải nhập mã 6 số
          if (!body.otp) return json(res, 401, { error: 'Nhập mã xác thực 6 số từ app Authenticator', need_otp: true });
          if (!totpOk(u.totp, body.otp)) throw fail('Mã xác thực không đúng hoặc đã hết hạn');
        }
        fails.delete(name);
        const token = crypto.randomBytes(24).toString('hex'); run('insert into sessions values (?, ?, ?)', token, u.id, new Date().toISOString());
        return json(res, 200, { ok: true }, { 'Set-Cookie': `sid_hub=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${30 * 86400}` });
      }
      if (P === '/api/logout' && M === 'POST') { const t = cookie(req); if (t) run('delete from sessions where token = ?', t); return json(res, 200, { ok: true }, { 'Set-Cookie': 'sid_hub=; HttpOnly; Path=/; Max-Age=0' }); }
      const user = userOf(req);
      const hint = demo ? 'Tài khoản demo: tong · Mật khẩu: demo1234' : '';
      if (!user) {
        if (P === '/api/session' && M === 'GET') return json(res, 200, { authenticated: false, user: null, hint });
        return json(res, 401, { error: 'Vui lòng đăng nhập', hint });
      }
      const mgr = user.kind === 'manager', granted = mgr ? grantsOf(user.id) : null;
      if (mgr && !['/api/me', '/api/session', '/api/sso'].includes(P)) throw bad('Tài khoản quản lý chi nhánh không có quyền này', 403);
      const meSites = () => sites().filter(s => !mgr || granted.includes(s.id)).map(({ sync_url, summary_url, ...s }) => ({ ...s, can_sync: !!sync_url }));
      if (P === '/api/session' && M === 'GET') return json(res, 200, { authenticated: true, user, sites: meSites() });
      if (P === '/api/me' && M === 'GET') return json(res, 200, { user, sites: meSites() });
      if (P === '/api/sso' && M === 'POST') { // đăng nhập một lần: cấp mã 30 giây cho đúng trang được chọn, trang đó tự đăng nhập bằng tài khoản quản lý chuỗi của nó
        const s = sites().find(x => x.id === body.site && (!mgr || granted.includes(x.id))); if (!s) throw bad('Không tìm thấy trang này', 404);
        if (!syncSecret) throw bad('Chưa cài khóa bí mật SYNC_SECRET cho trang tổng', 503);
        return json(res, 200, { url: s.url.replace(/\/$/, '') + '/sso?code=' + encodeURIComponent(signSso(syncSecret, s.id, mgr ? user.username : '')) });
      }
      if (P === '/api/totp/setup' && M === 'POST') { const k = newSecret(); run('update hub_users set totp_new = ? where id = ?', k, user.id); return json(res, 200, { secret: k, uri: otpUri(k, user.username) }); }
      if (P === '/api/totp/enable' && M === 'POST') {
        const u = q1('select totp_new from hub_users where id = ?', user.id); if (!u.totp_new) throw bad('Hãy bấm "Bật xác thực 2 bước" trước');
        if (!totpOk(u.totp_new, body.code)) throw bad('Mã chưa đúng. Kiểm tra giờ trên điện thoại rồi thử lại'); run("update hub_users set totp = totp_new, totp_new = '' where id = ?", user.id); return json(res, 200, { ok: true });
      }
      if (P === '/api/totp/disable' && M === 'POST') {
        const u = q1('select * from hub_users where id = ?', user.id); if (!u.totp) throw bad('Chưa bật xác thực 2 bước');
        if (!checkPw(String(body.password ?? ''), u.pass) || !totpOk(u.totp, body.code)) throw bad('Sai mật khẩu hoặc mã xác thực', 403); run("update hub_users set totp = '' where id = ?", user.id); return json(res, 200, { ok: true });
      }
      if (P === '/api/backup' && M === 'POST') { // xuất toàn bộ dữ liệu cho tong gốc; trình duyệt tự mã hóa bằng mật khẩu rồi mới lưu file
        if (user.username !== 'tong') throw bad('Chỉ tài khoản tong gốc sao lưu được', 403);
        const tables = {}, so_dong = {}; for (const { name } of q("select name from sqlite_master where type = 'table' and name not like 'sqlite_%' and name not like '%sessions' order by name")) { tables[name] = q(`select * from "${name}"`); so_dong[name] = tables[name].length; }
        return json(res, 200, { xuat_luc: new Date().toISOString(), nguon: 'hub-may', ghi_chu: 'Sao lưu đầy đủ mọi bảng (không gồm phiên đăng nhập). Chứa mã băm mật khẩu: giữ kín.', tables, so_dong });
      }
      if (P === '/api/owners') { // tài khoản Tổng phụ (toàn quyền như tong): chỉ tong gốc tạo/khóa/đặt lại mật khẩu
        if (user.username !== 'tong') throw bad('Chỉ tài khoản tong gốc quản lý các tài khoản Tổng', 403);
        if (M === 'GET') return json(res, 200, q("select id, username, name, active from hub_users where kind = 'owner' and username <> 'tong' order by name"));
        const id = Number(body.id) || 0, old = id ? q1("select * from hub_users where id = ? and kind = 'owner' and username <> 'tong'", id) : null; if (id && !old) throw bad('Không tìm thấy tài khoản', 404);
        const username = old ? old.username : str(body.username, 'tên đăng nhập', 30).toLowerCase(), name = str(body.name, 'họ tên', 80), password = String(body.password ?? ''), active = body.active === false ? 0 : 1;
        if (!USERNAME.test(username)) throw bad('Tên đăng nhập 3 đến 30 ký tự, chữ không dấu, số, . _ -');
        if (!old && q1('select 1 from hub_users where username = ?', username)) throw bad('Đã có người dùng tên đăng nhập này');
        if ((!old || password) && password.length < 8) throw bad('Mật khẩu tối thiểu 8 ký tự');
        let uid = id;
        if (old) { run('update hub_users set name = ?, active = ? where id = ?', name, active, id); if (password) run('update hub_users set pass = ? where id = ?', hashPw(password), id); }
        else uid = Number(run("insert into hub_users (username, name, pass, kind, active) values (?, ?, ?, 'owner', ?)", username, name, hashPw(password), active).lastInsertRowid);
        if (password || !active) run('delete from sessions where user_id = ?', uid);
        return json(res, 200, { id: uid });
      }
      if (P === '/api/managers' && M === 'GET') return json(res, 200, managers());
      if (P === '/api/managers' && M === 'POST') return json(res, 200, { id: await saveManager(body) });
      if (P === '/api/branches' && M === 'GET') return json(res, 200, allBranches());
      if (P === '/api/branches' && M === 'POST') {
        const name = str(body.name, 'tên chi nhánh', 80), address = str(body.address, 'địa chỉ', 200, false), active = body.active === false ? 0 : 1;
        if (q1('select 1 from branches where name = ? and id <> ?', name, Number(body.id) || 0)) throw bad('Đã có chi nhánh trùng tên');
        let id = Number(body.id) || 0;
        if (id) { const old = q1('select * from branches where id = ?', id); if (!old) throw bad('Không tìm thấy chi nhánh', 404); run('update branches set name = ?, address = ?, active = ? where id = ?', name, address, active, id);
          try { await push('nhansu'); } catch (e) { run('update branches set name = ?, address = ?, active = ? where id = ?', old.name, old.address, old.active, id); throw e; } await pushOthers(); }
        else { id = Number(run('insert into branches (name, address, active) values (?, ?, ?)', name, address, active).lastInsertRowid);
          try { await push('nhansu'); } catch (e) { run('delete from branches where id = ?', id); throw e; } await pushOthers(); }
        return json(res, 200, { id });
      }
      if (P === '/api/dashboard' && M === 'GET') { // Dashboard Tổng: gọi song song /internal/summary của từng trang con (chỉ đọc). Trang nào lỗi thì chỉ mục đó báo lỗi.
        const days = Math.min(Math.max(Number(url.searchParams.get('days')) || 7, 1), 90), bp = url.searchParams.get('branch'), hq = bp === 'kho', branch = hq ? 0 : Number(bp) || 0; // 'kho' = chỉ xem Kho Tổng (như một chi nhánh riêng)
        const list = sites().filter(s => s.summary_url && (s.scope === 'hq' ? hq || !branch : !hq)); // chọn một chi nhánh thì ẩn Kho Tổng; chọn Kho Tổng thì ẩn các trang chi nhánh
        const got = await Promise.all(list.map(async s => {
          const head = { id: s.id, name: s.name, icon: s.icon, url: s.url };
          if (!syncSecret) return { ...head, ok: false, error: 'Chưa cài khóa bí mật SYNC_SECRET cho trang tổng' };
          try {
            const r = await fetch(s.summary_url.replace(/\/$/, '') + '/internal/summary?days=' + days + '&branch=' + branch, { headers: { 'X-Sync-Secret': syncSecret }, signal: AbortSignal.timeout(8000) });
            const d = await r.json().catch(() => ({})); if (!r.ok) return { ...head, ok: false, error: d.error || 'Lỗi ' + r.status };
            return { ...head, ok: true, data: d };
          } catch { return { ...head, ok: false, error: 'Chưa kết nối được. Kiểm tra trang này đang chạy.' }; }
        }));
        got.forEach(addNotes); const ins = buildInsight({ sites: got, targets: targetsMap(), days }); // mục Nhận định ghép từ số của TÀI CHÍNH và KIỂM KHO CN, đặt đầu trang
        return json(res, 200, { at: new Date().toISOString(), days, branch: hq ? 'kho' : branch, branches: allBranches().filter(b => b.active), sites: ins ? [ins, ...got] : got });
      }
      if (P === '/api/targets' && M === 'GET') return json(res, 200, { defaults: DEFAULTS, branches: allBranches().filter(b => b.active).map(b => ({ id: b.id, name: b.name, values: targetsMap().get(b.id) || {} })), kho: { id: 9001, name: 'Kho Tổng', values: targetsMap().get(9001) || {} } });
      if (P === '/api/targets' && M === 'POST') { // chỉ admin tổng (quản lý chi nhánh đã bị chặn ở trên); giá trị trống = quay về mặc định
        const id = Number(body.branch_id); if (!Number.isInteger(id) || id < 1 || (id !== 9001 && !allBranches().some(b => b.id === id))) throw bad('Chi nhánh không hợp lệ');
        for (const k of KEYS) { if (!(k in (body.values || {}))) continue; const raw = body.values[k]; if (raw === null || raw === '') { run('delete from dash_targets where branch_id = ? and key = ?', id, k); continue; } const v = Number(raw); if (!Number.isFinite(v) || v < 0 || v > (k === 'rev_day' ? 1e11 : 100)) throw bad('Giá trị không hợp lệ: ' + k); run('insert into dash_targets (branch_id, key, value) values (?,?,?) on conflict(branch_id, key) do update set value = excluded.value', id, k, v); }
        return json(res, 200, { ok: true });
      }
      if (P === '/api/accounts' && M === 'GET') return json(res, 200, q('select a.*, b.name branch_name from accounts a left join branches b on b.id = a.branch_id order by a.site, a.name'));
      if (P === '/api/accounts' && M === 'POST') { await saveAccount(body); return json(res, 200, { ok: true }); }
      if (P === '/api/sync' && M === 'POST') { const id = str(body.site || 'nhansu', 'trang', 40); await push(id); if (id === 'nhansu') await pushOthers(); return json(res, 200, { ok: true }); }
      return json(res, 404, { error: 'Không tìm thấy' });
    } catch (e) { if (e instanceof HttpError) return json(res, e.status, { error: e.message }); console.error(e); return json(res, 500, { error: 'Lỗi máy chủ' }); }
  });
  return { server, db, firstNote };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const demo = process.argv.includes('--demo'), port = Number(process.env.PORT) || (demo ? 3200 : 3220);
  if (!demo) fs.mkdirSync(path.join(ROOT, 'data'), { recursive: true });
  const seed = demo ? ({ run, hashPw }) => {
    const pw = hashPw('demo1234'); // quản lý chi nhánh đăng nhập ở hub: ql1 được vào 3 trang, ql2 chỉ được vào KIỂM KHO CN (vào thẳng)
    run("insert into hub_users (username, name, pass, kind, branch_id) values ('ql1', 'Phạm Quản Lý Q1', ?, 'manager', 1), ('ql2', 'Hoàng Quản Lý Q3', ?, 'manager', 2)", pw, pw);
    run("insert into hub_grants select id, 'nhansu' from hub_users where username = 'ql1' union all select id, 'khachhang' from hub_users where username = 'ql1' union all select id, 'kiemkho' from hub_users where username in ('ql1', 'ql2') union all select id, 'taichinh' from hub_users where username in ('ql1', 'ql2')");
    run("insert into branches (id, name, address) values (1, 'Kẻng BBQ Quận 1', '12 Lê Lợi, Quận 1'), (2, 'Kẻng BBQ Quận 3', '88 Võ Văn Tần, Quận 3')");
    run("insert into accounts (site, username, name, branch_id) values ('nhansu', 'admin', 'Quản lý chuỗi', null), ('nhansu', 'ql1', 'Phạm Quản Lý Q1', 1), ('nhansu', 'ql2', 'Hoàng Quản Lý Q3', 2)");
    run("insert into accounts (site, username, name, branch_id, role) values ('khachhang', 'admin', 'Quản lý chuỗi', null, ''), ('khachhang', 'ql1', 'Phạm Quản Lý Q1', 1, ''), ('khachhang', 'ql2', 'Hoàng Quản Lý Q3', 2, ''), ('khachhang', 'cskh', 'Mai CSKH', null, 'cskh'), ('khachhang', 'lead', 'Trần Lead Q1', 1, 'lead')");
    run("insert into accounts (site, username, name, branch_id, role) values ('kiemkho', 'admin', 'Quản lý chuỗi (TỔNG)', null, 'quanly'), ('kiemkho', 'ql1', 'Phạm Quản Lý Q1', 1, 'quanly'), ('kiemkho', 'lead1', 'Lê Leader Q1', 1, 'leader'), ('kiemkho', 'nv1', 'Nguyễn Nhân Viên Q1', 1, 'nhanvien'), ('kiemkho', 'ql2', 'Hoàng Quản Lý Q3', 2, 'quanly'), ('kiemkho', 'nv2', 'Trần Nhân Viên Q3', 2, 'nhanvien')");
    run("insert into accounts (site, username, name, branch_id, role) values ('taichinh', 'admin', 'Quản lý chuỗi (TỔNG)', null, 'quanly'), ('taichinh', 'ql1', 'Phạm Quản Lý Q1', 1, 'quanly'), ('taichinh', 'lead1', 'Lê Leader Q1', 1, 'leader'), ('taichinh', 'ql2', 'Hoàng Quản Lý Q3', 2, 'quanly'), ('taichinh', 'lead2', 'Trần Leader Q3', 2, 'leader'), ('taichinh', 'ketoan1', 'Nguyễn Kế Toán', null, 'ketoan')");
  } : null;
  const { server, firstNote } = createHub({ dbPath: demo ? ':memory:' : path.join(ROOT, 'data', 'hub.db'), demo, syncSecret: process.env.SYNC_SECRET || (demo ? 'demo-sync-secret' : ''), seed });
  if (firstNote) { fs.writeFileSync(path.join(ROOT, 'data', 'MAT-KHAU-ADMIN-TONG.txt'), `Tài khoản: tong\nMật khẩu: ${firstNote}\nĐăng nhập xong hãy đổi mật khẩu rồi xóa file này.\n`); console.log('Lần chạy đầu: mật khẩu admin tổng nằm trong data/MAT-KHAU-ADMIN-TONG.txt'); }
  server.listen(port, () => console.log(`KẺNG BBQ TỔNG${demo ? ' (DEMO)' : ''}: http://localhost:${port}`));
}
