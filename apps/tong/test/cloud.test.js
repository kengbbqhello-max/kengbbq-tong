// Chạy: npm run test:cloud. Kiểm thử bản Cloudflare + Postgres (PGlite), các trang con được giả bằng fetch.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { citext } from '@electric-sql/pglite/contrib/citext';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { wrapPglite, pgliteParsers } from '../src/cloud/pg.js';
import { handle } from '../src/cloud/hub.js';
import { totpAt } from '../src/cloud/crypto.js';

const sites = [
  { id: 'kho', name: 'Kho Tổng', desc: 'k', icon: 'store', url: 'https://kho.test', summary_url: 'https://kho.test', scope: 'hq' },
  { id: 'nhansu', name: 'QL Nhân Sự', desc: 'n', icon: 'users', url: 'https://ns.test', sync_url: 'https://ns.test' },
  { id: 'kiemkho', name: 'KIỂM KHO CN', desc: 'k', icon: 'box', url: 'https://kk.test', sync_url: 'https://kk.test' },
];
const env = { SYNC_SECRET: 's3cret' }, realFetch = globalThis.fetch;
let pg, db, calls, reply, cookie;
before(async () => {
  pg = new PGlite({ extensions: { citext, pgcrypto }, parsers: pgliteParsers });
  await pg.exec('create schema extensions; set search_path = public, extensions;');
  await pg.exec(readFileSync(new URL('../supabase/01-tao-bang-hub.sql', import.meta.url), 'utf8'));
  await pg.exec(readFileSync(new URL('../supabase/09-ma-pin.sql', import.meta.url), 'utf8'));
  await pg.query("insert into hub_users (username, name, pass) values ('tong', 'Admin tổng', extensions.crypt('matkhau1', extensions.gen_salt('bf', 4)))");
  db = wrapPglite(pg); calls = []; reply = { status: 200, body: { ok: true } }; cookie = '';
  globalThis.fetch = async (u, init) => { calls.push({ url: String(u), secret: init?.headers?.['X-Sync-Secret'], body: init?.body ? JSON.parse(init.body) : null }); return Response.json(reply.body, { status: reply.status }); };
});
after(() => { globalThis.fetch = realFetch; return pg.close(); });
const call = async (method, p, body, ck = cookie) => {
  const res = await handle(new Request('https://hub.test' + p, { method, headers: { 'Content-Type': 'application/json', cookie: ck }, body: body ? JSON.stringify(body) : undefined }), { env, db, sites });
  const sc = res.headers.get('set-cookie'); if (sc && ck === cookie) cookie = sc.split(';')[0];
  return { status: res.status, data: await res.json().catch(() => ({})) };
};

test('cần đăng nhập, sai mật khẩu bị chặn, không lộ địa chỉ đồng bộ', async () => {
  assert.equal((await call('GET', '/api/me')).status, 401);
  assert.equal((await call('GET', '/api/branches')).status, 401);
  assert.equal((await call('POST', '/api/login', { username: 'tong', password: 'sai' })).status, 401);
  assert.equal((await call('POST', '/api/login', { username: 'TONG', password: 'matkhau1' })).status, 200);
  const me = (await call('GET', '/api/me')).data;
  assert.deepEqual(me.sites.map(s => s.id), ['kho', 'nhansu', 'kiemkho']); assert.ok(me.sites.every(s => !('sync_url' in s)));
});

test('chi nhánh: đẩy sang trang con bằng khóa bí mật, trang từ chối thì không lưu', async () => {
  const ok = await call('POST', '/api/branches', { name: 'Kẻng BBQ Quận 7', address: '1 Nguyễn Thị Thập' });
  assert.equal(ok.status, 200); assert.equal(calls[0].url, 'https://ns.test/internal/sync'); assert.equal(calls[0].secret, 's3cret');
  assert.ok(calls[0].body.branches.some(b => b.id === ok.data.id && b.name === 'Kẻng BBQ Quận 7'));
  assert.equal((await call('POST', '/api/branches', { name: 'Kẻng BBQ Quận 7' })).status, 400);
  reply = { status: 403, body: { error: 'Khóa bí mật không đúng' } };
  const fail = await call('POST', '/api/branches', { name: 'Kẻng BBQ Quận 9' });
  assert.ok(fail.status >= 400); assert.match(fail.data.error, /từ chối/);
  assert.deepEqual((await call('GET', '/api/branches')).data.map(b => b.name), ['Kẻng BBQ Quận 7']);
  reply = { status: 200, body: { ok: true } };
});

test('tài khoản: mật khẩu chỉ đẩy sang, không lưu ở hub; quản lý chỉ vào được trang được cấp, SSO ký đúng', async () => {
  const b = (await call('GET', '/api/branches')).data[0].id;
  assert.equal((await call('POST', '/api/accounts', { username: 'nvx1', name: 'X', password: '123', branch_id: b })).status, 400);
  const ac = await call('POST', '/api/accounts', { username: 'nvx1', name: 'X', password: 'abcdef', branch_id: b }); assert.equal(ac.status, 200, JSON.stringify(ac.data));
  assert.equal(calls.at(-1).body.account.password, 'abcdef');
  assert.ok(!JSON.stringify((await call('GET', '/api/accounts')).data).includes('abcdef'));
  // vai Leader của QL Nhân Sự: bắt buộc chi nhánh, đẩy vai trò và hồ sơ nhân viên gắn kèm sang, đặt lại mật khẩu không làm mất liên kết
  assert.equal((await call('POST', '/api/accounts', { site: 'nhansu', username: 'ldx1', name: 'L', password: 'abcdef', role: 'leader' })).status, 400);
  assert.equal((await call('POST', '/api/accounts', { site: 'nhansu', username: 'ldx1', name: 'L', password: 'abcdef', branch_id: b, role: 'leader', link_username: 'Thao' })).status, 200);
  assert.equal(calls.at(-1).body.account.role, 'leader'); assert.equal(calls.at(-1).body.account.link_username, 'thao');
  assert.equal((await call('POST', '/api/accounts', { site: 'nhansu', username: 'ldx1', name: 'L', password: 'newpass1', branch_id: b, role: 'leader' })).status, 200);
  assert.equal(calls.at(-1).body.account.link_username, 'thao');
  assert.equal((await call('POST', '/api/managers', { username: 'ql7', name: 'QL 7', password: 'abcdef', branch_id: b, sites: ['kiemkho'] })).status, 200);
  assert.equal(calls.at(-1).body.account.role, 'quanly');
  const mg = (await call('POST', '/api/login', { username: 'ql7', password: 'abcdef' }, 'x=1'));
  assert.equal(mg.status, 200);
  const owner = cookie, mck = await (async () => { const r = await handle(new Request('https://hub.test/api/login', { method: 'POST', body: JSON.stringify({ username: 'ql7', password: 'abcdef' }) }), { env, db, sites }); return r.headers.get('set-cookie').split(';')[0]; })();
  assert.equal((await call('GET', '/api/branches', null, mck)).status, 403); // quản lý không có quyền trang quản trị
  const me = (await call('GET', '/api/me', null, mck)).data; assert.deepEqual(me.sites.map(s => s.id), ['kiemkho']);
  assert.equal((await call('POST', '/api/sso', { site: 'nhansu' }, mck)).status, 404);
  const sso = (await call('POST', '/api/sso', { site: 'kiemkho' }, mck)).data.url; assert.match(sso, /^https:\/\/kk\.test\/sso\?code=/);
  const [body] = decodeURIComponent(sso.split('code=')[1]).split('.'), p = JSON.parse(Buffer.from(body, 'base64url').toString());
  assert.equal(p.s, 'kiemkho'); assert.equal(p.a, 'ql7'); assert.ok(p.exp - Date.now() <= 30_000);
  cookie = owner;
});

test('xác thực 2 bước: bật bằng mã đúng, đăng nhập phải có mã', async () => {
  const k = (await call('POST', '/api/totp/setup', {})).data.secret;
  assert.equal((await call('POST', '/api/totp/enable', { code: '000000' })).status, 400);
  assert.equal((await call('POST', '/api/totp/enable', { code: await totpAt(k) })).status, 200);
  const r = await call('POST', '/api/login', { username: 'tong', password: 'matkhau1' }, 'x=1'); assert.equal(r.status, 401); assert.equal(r.data.need_otp, true);
  assert.equal((await call('POST', '/api/login', { username: 'tong', password: 'matkhau1', otp: await totpAt(k) }, 'x=1')).status, 200);
});

test('dashboard gọi /internal/summary của từng trang, trang lỗi chỉ báo lỗi mục đó', async () => {
  calls.length = 0; const d = (await call('GET', '/api/dashboard?days=7')).data;
  assert.equal(d.sites.length, 1); assert.equal(calls[0].url, 'https://kho.test/internal/summary?days=7&branch=0'); assert.equal(d.sites[0].ok, true);
});

test('đổi mật khẩu: sai mật khẩu cũ bị chặn, mật khẩu mới ngắn bị chặn, đổi xong đăng nhập bằng mật khẩu mới và phiên khác bị đăng xuất', async () => {
  const other = (await handle(new Request('https://hub.test/api/login', { method: 'POST', body: JSON.stringify({ username: 'tong', password: 'matkhau1', otp: await totpAt((await pg.query("select totp from hub_users where username = 'tong'")).rows[0].totp) }) }), { env, db, sites })).headers.get('set-cookie').split(';')[0];
  assert.equal((await call('GET', '/api/me', null, other)).status, 200);
  assert.equal((await call('POST', '/api/password', { old: 'sai', password: 'matkhaumoi1' })).status, 403);
  assert.equal((await call('POST', '/api/password', { old: 'matkhau1', password: 'ngan' })).status, 400);
  assert.equal((await call('POST', '/api/password', { old: 'matkhau1', password: 'matkhaumoi1' })).status, 200);
  assert.equal((await call('GET', '/api/me')).status, 200);               // phiên đang dùng giữ nguyên
  assert.equal((await call('GET', '/api/me', null, other)).status, 401);  // phiên khác bị đăng xuất
  const otp = await totpAt((await pg.query("select totp from hub_users where username = 'tong'")).rows[0].totp);
  assert.equal((await call('POST', '/api/login', { username: 'tong', password: 'matkhau1', otp }, 'x=1')).status, 401);
  assert.equal((await call('POST', '/api/login', { username: 'tong', password: 'matkhaumoi1', otp }, 'x=1')).status, 200);
});

test('tài khoản Tổng phụ: chỉ tong tạo; phụ toàn quyền như tong nhưng không quản lý tài khoản Tổng', async () => {
  const tong = cookie, mk = b => call('POST', '/api/owners', { username: 'tong2', name: 'Tổng phụ', password: 'abcdefgh', ...b }, tong);
  assert.equal((await mk({ password: 'abc' })).status, 400);
  const id = (await mk()).data.id; assert.ok(id);
  assert.equal((await mk()).status, 400, 'trùng tên');
  const login = async () => (await handle(new Request('https://hub.test/api/login', { method: 'POST', body: JSON.stringify({ username: 'tong2', password: 'abcdefgh' }) }), { env, db, sites }));
  const r = await login(); assert.equal(r.status, 200); const sub = r.headers.get('set-cookie').split(';')[0];
  assert.equal((await call('GET', '/api/branches', null, sub)).status, 200);
  assert.equal((await call('GET', '/api/owners', null, sub)).status, 403);
  assert.equal((await mk({ id, active: false })).status, 200);
  assert.equal((await login()).status, 401, 'đã khóa');
});

test('sao lưu: xuất mọi bảng public (trừ phiên) cho tong gốc', async () => {
  const d = (await call('POST', '/api/backup', {}, cookie)).data;
  assert.ok(d.tables.hub_users.length >= 1 && d.tables.hub_branches && !('hub_sessions' in d.tables), Object.keys(d.tables).join());
  assert.equal((await call('POST', '/api/backup', {}, '')).status, 401);
});

test('P1-6 & Wave 2: ?fresh=1 vẫn cập nhật Edge Cache; taichinh không chờ nhansu; POST /api/branches xóa dbCache', async () => {
  const store = new Map();
  const prevCaches = globalThis.caches;
  const prevFetch = globalThis.fetch;
  globalThis.caches = {
    default: {
      async match(req) { const v = store.get(req.url); return v ? v.clone() : undefined; },
      async put(req, res) { store.set(req.url, res.clone()); },
    },
  };
  try {
    const waveSites = [
      { id: 'kho', name: 'Kho Tổng', desc: 'k', icon: 'store', url: 'https://kho.test', summary_url: 'https://kho.test', scope: 'hq' },
      { id: 'kiemkho', name: 'Kiểm Kho', desc: 'kk', icon: 'box', url: 'https://kk.test', summary_url: 'https://kk.test' },
      { id: 'nhansu', name: 'Nhân Sự', desc: 'ns', icon: 'users', url: 'https://ns.test', summary_url: 'https://ns.test', sync_url: 'https://ns.test' },
      { id: 'taichinh', name: 'Tài Chính', desc: 'tc', icon: 'cash', url: 'https://tc.test', summary_url: 'https://tc.test' },
    ];
    let ver = 0, tcStart = 0, nsDone = 0;
    const t0 = Date.now();
    globalThis.fetch = async (u, init) => {
      const s = String(u);
      if (s.includes('/internal/sync')) return Response.json({ ok: true });
      if (s.startsWith('https://ns.test/internal/summary')) {
        await new Promise(r => setTimeout(r, 220));
        nsDone = Date.now() - t0;
        return Response.json({ kpis: [], charts: [], tables: [], alerts: [], v: ver });
      }
      if (s.startsWith('https://tc.test/internal/summary')) {
        tcStart = Date.now() - t0;
        return Response.json({ kpis: [], charts: [], tables: [], alerts: [], v: ver });
      }
      return Response.json({ kpis: [], charts: [], tables: [], alerts: [], v: ver });
    };
    const pending = [];
    const waitUntil = p => pending.push(Promise.resolve(p));
    const req = path => handle(new Request('https://hub.test' + path, { method: 'GET', headers: { cookie } }), { env, db, sites: waveSites, waitUntil });

    ver = 1;
    const r1 = await (await req('/api/dashboard?days=14')).json();
    await Promise.all(pending.splice(0));
    assert.equal(r1.sites.find(s => s.id === 'taichinh').data.v, 1);
    assert.ok(tcStart < nsDone, `taichinh (${tcStart}ms) phải chạy trước khi nhansu xong (${nsDone}ms)`);

    // P1-6: ?fresh=1 phải tính mới VÀ ghi đè Edge Cache
    ver = 2;
    const r2 = await (await req('/api/dashboard?days=14&fresh=1')).json();
    await Promise.all(pending.splice(0));
    assert.equal(r2.sites.find(s => s.id === 'kho').data.v, 2);
    const cachedEntry = [...store.values()][0];
    assert.ok(cachedEntry, 'phải có entry trong Edge Cache sau ?fresh=1');
    const parsed = await cachedEntry.clone().json();
    assert.equal(parsed.d.sites.find(s => s.id === 'kho').data.v, 2);

    // POST /api/branches phải xóa L1 dbCache -> dashboard thấy chi nhánh mới
    const brRes = await handle(new Request('https://hub.test/api/branches', {
      method: 'POST', headers: { 'Content-Type': 'application/json', cookie },
      body: JSON.stringify({ name: 'Kẻng BBQ Quận 2', address: 'Thảo Điền' }),
    }), { env, db, sites: waveSites, waitUntil });
    assert.equal(brRes.status, 200);
    store.clear(); // giả lập POP mới / hết TTL Edge Cache, chỉ còn kiểm tra L1 dbCache đã bị xóa
    const r3 = await (await req('/api/dashboard?days=14')).json();
    assert.ok(r3.branches.some(b => b.name === 'Kẻng BBQ Quận 2'), 'dbCache phải được xóa sau POST /api/branches');
  } finally {
    globalThis.caches = prevCaches;
    globalThis.fetch = prevFetch;
  }
});

test('Đợt 2B: fan-out 1 đợt song song (taichinh không chờ kho), Edge Cache SWR nền 300s/30s + inflightSwr chống đúp', async () => {
  const { edgeCacheJson } = await import('../src/cloud/pg.js');
  const store = new Map();
  const prevCaches = globalThis.caches;
  const prevFetch = globalThis.fetch;
  globalThis.caches = {
    default: {
      async match(req) { const v = store.get(req.url); return v ? v.clone() : undefined; },
      async put(req, res) { store.set(req.url, res.clone()); },
    },
  };
  try {
    // 1. 1-wave fan-out: taichinh bắt đầu ngay cả khi kho mất 150ms
    const waveSites = [
      { id: 'kho', name: 'Kho Tổng', desc: 'k', icon: 'store', url: 'https://kho2.test', summary_url: 'https://kho2.test', scope: 'hq' },
      { id: 'taichinh', name: 'Tài Chính', desc: 'tc', icon: 'cash', url: 'https://tc2.test', summary_url: 'https://tc2.test' },
    ];
    let tcStart = 0, khoDone = 0;
    const t0 = Date.now();
    globalThis.fetch = async u => {
      if (String(u).startsWith('https://kho2.test')) {
        await new Promise(r => setTimeout(r, 150));
        khoDone = Date.now() - t0;
      }
      if (String(u).startsWith('https://tc2.test')) tcStart = Date.now() - t0;
      return Response.json({ kpis: [], charts: [], tables: [], alerts: [] });
    };
    const bg = [];
    const r = await handle(new Request('https://hub.test/api/dashboard?days=21', { headers: { cookie } }), { env, db, sites: waveSites, waitUntil: p => bg.push(Promise.resolve(p)) });
    assert.equal(r.status, 200);
    await Promise.allSettled(bg.splice(0));
    assert.ok(tcStart < khoDone, `taichinh (${tcStart}ms) phải chạy song song không chờ kho (${khoDone}ms)`);

    // 2. SWR nền + inflightSwr + onRevalidate
    const req = new Request('https://hub.test/api/dashboard?days=21');
    store.set('https://hub.test/__edge_cache/hub_swr_test', new Response(JSON.stringify({ t: Date.now() - 40_000, d: { v: 1 } }), {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' },
    }));
    let calls = 0, reval = null;
    const compute = async () => { calls++; await new Promise(r => setTimeout(r, 15)); return { v: 2 }; };
    const [a, b] = await Promise.all([
      edgeCacheJson(req, p => bg.push(p), 'hub_swr_test', 300, compute, { swrSec: 30, onRevalidate: d => { reval = d; } }),
      edgeCacheJson(req, p => bg.push(p), 'hub_swr_test', 300, compute, { swrSec: 30, onRevalidate: d => { reval = d; } }),
    ]);
    assert.equal(a.d.v, 1); assert.equal(b.d.v, 1); assert.equal(a.hit, true);
    while (bg.length) await Promise.allSettled(bg.splice(0));
    assert.equal(calls, 1, 'inflightSwr phải chống chạy trùng');
    assert.deepEqual(reval, { v: 2 });
    const c = await edgeCacheJson(req, p => bg.push(p), 'hub_swr_test', 300, async () => ({ v: 9 }), { swrSec: 30 });
    assert.equal(c.d.v, 2);
  } finally {
    globalThis.caches = prevCaches;
    globalThis.fetch = prevFetch;
  }
});

test('Hub cho phép tạo tài khoản Kế Toán (taichinh) không cần chi nhánh và tự đặt branch_id = null', async () => {
  const tcSites = [...sites, { id: 'taichinh', name: 'TÀI CHÍNH', desc: 't', icon: 'cash', url: 'https://tc.test', sync_url: 'https://tc.test' }];
  const postAcc = body => handle(new Request('https://hub.test/api/accounts', {
    method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify(body),
  }), { env, db, sites: tcSites });
  const r1 = await postAcc({ site: 'taichinh', username: 'kt_new1', name: 'Kế Toán 1', password: 'demo1234', branch_id: null, role: 'ketoan' });
  assert.equal(r1.status, 200);
  assert.equal(calls.at(-1).body.account.branch_id, null);
  assert.equal(calls.at(-1).body.account.role, 'ketoan');

  // Kể cả khi client gửi kèm branch_id=1 thì vẫn tự chuẩn hóa về null cho ketoan
  const r2 = await postAcc({ site: 'taichinh', username: 'kt_new2', name: 'Kế Toán 2', password: 'demo1234', branch_id: 1, role: 'ketoan' });
  assert.equal(r2.status, 200);
  assert.equal(calls.at(-1).body.account.branch_id, null);
  const saved = await db.get("select branch_id, role from hub_accounts where site = 'taichinh' and username = 'kt_new2'");
  assert.equal(saved.branch_id, null);
  assert.equal(saved.role, 'ketoan');
});

test('mục tiêu Dashboard: SQL 03, lưu riêng từng chi nhánh, trống = mặc định, giá trị sai bị từ chối; chưa có bảng thì Dashboard vẫn chạy', async () => {
  await pg.query("insert into hub_branches (name) values ('Q1')"); const bid = (await pg.query("select id from hub_branches where name = 'Q1'")).rows[0].id;
  await pg.query("insert into hub_sessions (token, user_id) select 'tok-targets', id from hub_users where username = 'tong'"); const ck = 'sid_hub=tok-targets';
  assert.equal((await call('GET', '/api/dashboard?days=7', null, ck)).status, 200); // chưa chạy SQL 03: vẫn chạy với mức mặc định
  await pg.exec(readFileSync(new URL('../supabase/03-dash-targets.sql', import.meta.url), 'utf8'));
  assert.equal((await call('POST', '/api/targets', { branch_id: bid, values: { food_max: 30, rev_day: 5000000 } }, ck)).status, 200);
  let t = (await call('GET', '/api/targets', null, ck)).data; assert.deepEqual(t.branches.find(b => b.id === bid).values, { food_max: 30, rev_day: 5000000 }); assert.equal(t.defaults.labor_max, 25);
  await call('POST', '/api/targets', { branch_id: bid, values: { food_max: null } }, ck);
  t = (await call('GET', '/api/targets', null, ck)).data; assert.deepEqual(t.branches.find(b => b.id === bid).values, { rev_day: 5000000 });
  assert.equal((await call('POST', '/api/targets', { branch_id: bid, values: { food_max: 500 } }, ck)).status, 400);
  assert.equal((await call('POST', '/api/targets', { branch_id: 9999, values: { food_max: 30 } }, ck)).status, 400);
});

test('mã PIN: chặn vào trang con và sửa tài khoản tới khi mở khóa; sai 5 lần thì khóa', async () => {
  await pg.query("update hub_users set totp = '', pass = extensions.crypt('matkhau1', extensions.gen_salt('bf', 4)) where username = 'tong'");
  cookie = ''; assert.equal((await call('POST', '/api/login', { username: 'tong', password: 'matkhau1' })).status, 200);
  const sso = () => call('POST', '/api/sso', { site: 'kiemkho' });
  assert.equal((await sso()).status, 200); // chưa đặt PIN thì như cũ
  const set = b => call('POST', '/api/pin', b), open = b => call('POST', '/api/pin/unlock', b);
  assert.equal((await set({ scope: 'kiemkho', pin: '222222' })).status, 400); // phải có PIN chung trước
  assert.equal((await set({ pin: '12ab' })).status, 400);
  assert.equal((await set({ pin: '123456' })).status, 200);
  assert.equal((await set({ scope: 'kiemkho', pin: '222222' })).status, 403); // thiếu PIN chung
  assert.equal((await set({ scope: 'kiemkho', old: '123456', pin: '222222' })).status, 200);
  assert.equal((await set({ scope: 'nhansu', old: '123456', pin: '333333' })).status, 200);
  for (const p of ['/api/accounts', '/api/managers', '/api/owners', '/api/backup']) assert.equal((await call('POST', p, {})).status, 423, p);
  assert.equal((await sso()).data.need_pin, 'kiemkho');
  assert.equal((await open({ scope: 'kiemkho', pin: '123456' })).status, 403); // PIN chung không mở trang
  assert.equal((await open({ scope: 'kiemkho', pin: '222222' })).status, 200);
  assert.equal((await sso()).status, 200);
  assert.equal((await call('POST', '/api/sso', { site: 'nhansu' })).status, 423); // mở trang này không mở trang khác
  assert.equal((await call('POST', '/api/accounts', {})).status, 423);
  assert.equal((await call('POST', '/api/sso', { site: 'kho' })).status, 200); // trang chưa đặt PIN
  await pg.query("update hub_sessions set unlocked = '{}'");
  for (let i = 0; i < 5; i++) assert.equal((await open({ scope: 'kiemkho', pin: '000000' })).status, 403);
  assert.equal((await open({ scope: 'kiemkho', pin: '222222' })).status, 429);
  assert.equal((await open({ scope: 'nhansu', pin: '333333' })).status, 200); // khóa theo từng PIN
  assert.equal((await sso()).status, 423);
});
