import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHub } from '../server.js';

// Trang QL Nhân Sự giả: ghi lại những gì trang tổng đẩy sang, và có thể giả vờ từ chối.
async function boot(kh = false) {
  const calls = []; let reply = { status: 200, body: { ok: true } };
  const fake = http.createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c);
    calls.push({ url: req.url, secret: req.headers['x-sync-secret'], body: JSON.parse(Buffer.concat(chunks).toString() || '{}') });
    res.writeHead(reply.status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(reply.body));
  });
  await new Promise(r => fake.listen(0, r));
  const sitesFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hub-')), 'sites.json');
  fs.writeFileSync(sitesFile, JSON.stringify([{ id: 'kho', name: 'Kho Tổng', desc: 'k', icon: 'store', url: 'http://x' }, { id: 'nhansu', name: 'QL Nhân Sự', desc: 'n', icon: 'users', url: 'http://y', sync_url: `http://localhost:${fake.address().port}` }, ...(kh ? [{ id: 'khachhang', name: 'QL Khách Hàng', desc: 'k', icon: 'contact', url: 'http://z', sync_url: `http://localhost:${fake.address().port}` }, { id: 'kiemkho', name: 'KIỂM KHO CN', desc: 'k', icon: 'box', url: 'http://w', sync_url: `http://localhost:${fake.address().port}` }] : [])]));
  const { server, db } = createHub({ demo: true, sitesFile, syncSecret: 's3cret' });
  await new Promise(r => server.listen(0, r));
  const base = `http://localhost:${server.address().port}`; let cookie = '';
  const call = async (method, p, body) => { const res = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json', cookie }, body: body ? JSON.stringify(body) : undefined }); const sc = res.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; return { status: res.status, data: await res.json().catch(() => ({})) }; };
  const close = () => { for (const s of [server, fake]) { s.closeAllConnections(); s.close(); } db.close(); };
  return { calls, call, close, setReply: r => (reply = r) };
}

test('KẺNG BBQ TỔNG: cần đăng nhập, sai mật khẩu bị chặn, không lộ địa chỉ đồng bộ', async () => {
  const { call, close } = await boot();
  assert.equal((await call('GET', '/api/me')).status, 401);
  assert.equal((await call('GET', '/api/branches')).status, 401);
  assert.equal((await call('POST', '/api/login', { username: 'tong', password: 'sai' })).status, 401);
  assert.equal((await call('POST', '/api/login', { username: 'tong', password: 'demo1234' })).status, 200);
  const me = (await call('GET', '/api/me')).data;
  assert.deepEqual(me.sites.map(s => s.id), ['kho', 'nhansu']); assert.ok(me.sites.every(s => !('sync_url' in s))); assert.equal(me.sites[1].can_sync, true);
  close();
});

test('tạo chi nhánh: đẩy sang QL Nhân Sự bằng khóa bí mật, lỗi thì không lưu', async () => {
  const { call, calls, close, setReply } = await boot(); await call('POST', '/api/login', { username: 'tong', password: 'demo1234' });
  const ok = await call('POST', '/api/branches', { name: 'Kẻng BBQ Quận 7', address: '1 Nguyễn Thị Thập' });
  assert.equal(ok.status, 200); assert.equal(calls.length, 1); assert.equal(calls[0].url, '/internal/sync'); assert.equal(calls[0].secret, 's3cret');
  assert.ok(calls[0].body.branches.some(b => b.name === 'Kẻng BBQ Quận 7' && b.id === ok.data.id));
  assert.equal((await call('POST', '/api/branches', { name: 'Kẻng BBQ Quận 7' })).status, 400);              // trùng tên
  setReply({ status: 403, body: { error: 'Khóa bí mật không đúng' } });
  const fail = await call('POST', '/api/branches', { name: 'Kẻng BBQ Quận 9' });
  assert.ok(fail.status >= 400); assert.match(fail.data.error, /từ chối/);
  assert.deepEqual((await call('GET', '/api/branches')).data.map(b => b.name), ['Kẻng BBQ Quận 7']);           // không lưu khi trang con từ chối
  close();
});

test('tạo tài khoản quản lý chọn chi nhánh: mật khẩu chỉ đẩy sang, không lưu ở trang tổng', async () => {
  const { call, calls, close, setReply } = await boot(); await call('POST', '/api/login', { username: 'tong', password: 'demo1234' });
  const b = (await call('POST', '/api/branches', { name: 'Kẻng BBQ Quận 7' })).data.id;
  assert.equal((await call('POST', '/api/accounts', { username: 'ql7', name: 'Quản lý Q7', password: '123', branch_id: b })).status, 400);       // mật khẩu ngắn
  assert.equal((await call('POST', '/api/accounts', { username: 'ql7', name: 'Quản lý Q7', password: 'abcdef', branch_id: 999 })).status, 400);    // chi nhánh không có
  const ok = await call('POST', '/api/accounts', { username: 'ql7', name: 'Quản lý Q7', password: 'abcdef', branch_id: b });
  assert.equal(ok.status, 200);
  const pushed = calls.at(-1).body.account; assert.equal(pushed.password, 'abcdef'); assert.equal(pushed.branch_id, b);
  const list = (await call('GET', '/api/accounts')).data; assert.equal(list[0].branch_name, 'Kẻng BBQ Quận 7'); assert.ok(!JSON.stringify(list).includes('abcdef'));
  assert.equal((await call('POST', '/api/accounts', { username: 'chu', name: 'Chủ chuỗi', password: 'abcdef', branch_id: null })).status, 200);       // tất cả chi nhánh
  assert.equal((await call('GET', '/api/accounts')).data.find(a => a.username === 'chu').branch_id, null);
  // đổi chi nhánh, không gửi mật khẩu
  await call('POST', '/api/accounts', { username: 'ql7', name: 'Quản lý Q7', branch_id: null, active: true }); assert.equal(calls.at(-1).body.account.password, undefined);
  // trang con từ chối thì không lưu tài khoản mới
  setReply({ status: 409, body: { error: 'Tên đăng nhập này đã là của một nhân viên' } });
  assert.equal((await call('POST', '/api/accounts', { username: 'lan', name: 'x', password: 'abcdef', branch_id: b })).status, 400);
  assert.ok(!(await call('GET', '/api/accounts')).data.some(a => a.username === 'lan'));
  close();
});

test('QL Khách Hàng: tài khoản có vai trò CSKH, chi nhánh mới được gửi sang cả hai trang', async () => {
  const { call, calls, close } = await boot(true); await call('POST', '/api/login', { username: 'tong', password: 'demo1234' });
  const b = (await call('POST', '/api/branches', { name: 'Kẻng BBQ Quận 7' })).data.id; assert.equal(calls.length, 3); // QL Nhân Sự + QL Khách Hàng + KIỂM KHO CN
  assert.equal((await call('POST', '/api/accounts', { site: 'khachhang', username: 'cs7', name: 'CS Q7', password: 'abcdef', branch_id: b, role: 'cskh' })).status, 200);
  assert.equal(calls.at(-1).body.account.role, 'cskh');
  const list = (await call('GET', '/api/accounts')).data; assert.equal(list.find(a => a.username === 'cs7').role, 'cskh'); assert.equal(list.find(a => a.username === 'cs7').site, 'khachhang');
  await call('POST', '/api/accounts', { site: 'khachhang', username: 'cs7', name: 'CS Q7', branch_id: b, role: '' }); assert.equal(calls.at(-1).body.account.role, '');
  close();
});

test('KIỂM KHO CN: vai trò quản lý/leader/nhân viên, leader và nhân viên bắt buộc có chi nhánh', async () => {
  const { call, calls, close } = await boot(true); await call('POST', '/api/login', { username: 'tong', password: 'demo1234' });
  const b = (await call('POST', '/api/branches', { name: 'Kẻng BBQ Quận 9' })).data.id;
  assert.equal((await call('POST', '/api/accounts', { site: 'kiemkho', username: 'ld9', name: 'Leader Q9', password: 'abcdef', branch_id: b, role: 'leader' })).status, 200); assert.equal(calls.at(-1).body.account.role, 'leader');
  assert.equal((await call('POST', '/api/accounts', { site: 'kiemkho', username: 'ld8', name: 'x', password: 'abcdef', role: 'leader' })).status, 400); // thiếu chi nhánh
  assert.equal((await call('POST', '/api/accounts', { site: 'kiemkho', username: 'ld7', name: 'x', password: 'abcdef', branch_id: b, role: '' })).status, 400); // thiếu vai trò
  assert.equal((await call('POST', '/api/accounts', { site: 'kiemkho', username: 'chu9', name: 'Chủ', password: 'abcdef', role: 'quanly' })).status, 200); // TỔNG
  assert.equal((await call('GET', '/api/accounts')).data.find(a => a.username === 'ld9').role, 'leader');
  close();
});

test('Dashboard Tổng: cần đăng nhập, gọi từng trang con kèm khóa, một trang lỗi không làm hỏng trang khác, không lộ summary_url', async () => {
  const seen = [];
  const ok = http.createServer((req, res) => { seen.push({ url: req.url, secret: req.headers['x-sync-secret'] }); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ site: 'kho', kpis: [{ label: 'A', value: 1 }], charts: [], tables: [], alerts: [] })); });
  const bad = http.createServer((req, res) => { res.writeHead(403, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'Khóa bí mật không đúng' })); });
  await Promise.all([ok, bad].map(s => new Promise(r => s.listen(0, r))));
  const u = s => `http://localhost:${s.address().port}`;
  const sitesFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hub-')), 'sites.json');
  fs.writeFileSync(sitesFile, JSON.stringify([{ id: 'kho', name: 'Kho Tổng', desc: 'k', icon: 'store', url: 'http://x', scope: 'hq', summary_url: u(ok) }, { id: 'nhansu', name: 'QL Nhân Sự', desc: 'n', icon: 'users', url: 'http://y', summary_url: u(bad) }, { id: 'khac', name: 'Không có dashboard', desc: 'z', icon: 'box', url: 'http://z' }]));
  const { server, db } = createHub({ demo: true, sitesFile, syncSecret: 's3cret' });
  await new Promise(r => server.listen(0, r));
  const base = `http://localhost:${server.address().port}`;
  try {
    assert.equal((await fetch(base + '/api/dashboard')).status, 401);
    const login = await fetch(base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'tong', password: 'demo1234' }) });
    const cookie = login.headers.get('set-cookie').split(';')[0], get = p => fetch(base + p, { headers: { cookie } }).then(r => r.json());
    const d = await get('/api/dashboard?days=30&branch=0');
    assert.equal(d.sites.length, 2); assert.equal(d.sites[0].ok, true); assert.equal(d.sites[0].data.kpis[0].value, 1);
    assert.equal(d.sites[1].ok, false); assert.match(d.sites[1].error, /Khóa bí mật/);
    assert.deepEqual(seen, [{ url: '/internal/summary?days=30&branch=0', secret: 's3cret' }]);
    assert.deepEqual((await get('/api/dashboard?branch=2')).sites.map(s => s.id), ['nhansu']); // chọn chi nhánh: ẩn Kho Tổng
    const k = await get('/api/dashboard?branch=kho'); assert.deepEqual(k.sites.map(s => s.id), ['kho']); assert.equal(k.branch, 'kho'); // chọn Kho Tổng: chỉ Kho Tổng
    assert.equal((await get('/api/dashboard?days=9999')).days, 90);
    assert.ok(!JSON.stringify(await get('/api/me')).includes('summary_url'));
  } finally { for (const s of [server, ok, bad]) { s.closeAllConnections(); s.close(); } db.close(); }
});

test('đăng nhập một lần: cần đăng nhập hub, cấp mã đúng trang, trang lạ bị từ chối', async () => {
  const { call, close } = await boot();
  assert.equal((await call('POST', '/api/sso', { site: 'nhansu' })).status, 401);
  await call('POST', '/api/login', { username: 'tong', password: 'demo1234' });
  assert.equal((await call('POST', '/api/sso', { site: 'khong-co' })).status, 404);
  const { status, data } = await call('POST', '/api/sso', { site: 'nhansu' });
  assert.equal(status, 200); const u = new URL(data.url); assert.equal(u.origin + u.pathname, 'http://y/sso');
  const { verifySso } = await import('../sso.js');
  assert.ok(verifySso(u.searchParams.get('code'), 's3cret', 'nhansu'));
  assert.throws(() => verifySso(new URL((await_url(data)).href).searchParams.get('code'), 's3cret', 'nhansu'), /đã được dùng/);
  close();
});
const await_url = d => new URL(d.url);

test('xác thực 2 bước: bật bằng mã đúng, đăng nhập phải có mã, sai mã bị chặn, tắt cần mật khẩu + mã', async () => {
  const { call, close } = await boot(); await call('POST', '/api/login', { username: 'tong', password: 'demo1234' });
  const { totpAt } = await import('../totp.js');
  assert.equal((await call('POST', '/api/totp/enable', { code: '123456' })).status, 400, 'chưa setup');
  const { data: { secret } } = await call('POST', '/api/totp/setup', {});
  assert.equal((await call('POST', '/api/totp/enable', { code: '000000' })).status, 400, 'mã sai');
  assert.equal((await call('POST', '/api/totp/enable', { code: totpAt(secret) })).status, 200);
  assert.equal((await call('GET', '/api/me')).data.user.otp, 1);
  await call('POST', '/api/logout', {});
  let r = await call('POST', '/api/login', { username: 'tong', password: 'demo1234' }); assert.equal(r.status, 401); assert.equal(r.data.need_otp, true);
  assert.equal((await call('POST', '/api/login', { username: 'tong', password: 'demo1234', otp: '000000' })).status, 401);
  assert.equal((await call('POST', '/api/login', { username: 'tong', password: 'demo1234', otp: totpAt(secret) })).status, 200);
  assert.equal((await call('POST', '/api/totp/disable', { password: 'sai', code: totpAt(secret) })).status, 403);
  assert.equal((await call('POST', '/api/totp/disable', { password: 'demo1234', code: totpAt(secret) })).status, 200);
  assert.equal((await call('GET', '/api/me')).data.user.otp, 0);
  close();
});

test('đăng nhập sai 5 lần thì khóa 1 phút', async () => {
  const { call, close } = await boot();
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/api/login', { username: 'tong', password: 'sai' })).status, 401);
  assert.equal((await call('POST', '/api/login', { username: 'tong', password: 'demo1234' })).status, 429);
  close();
});

test('quản lý chi nhánh đăng nhập ở hub: chỉ thấy/vào trang được cấp, bị chặn mọi chức năng của admin tổng, rút quyền thì khóa ở trang đó', async () => {
  const { call, calls, close } = await boot(true);
  await call('POST', '/api/login', { username: 'tong', password: 'demo1234' });
  const br = (await call('POST', '/api/branches', { name: 'Kẻng Q1' })).data.id;
  const mk = b => call('POST', '/api/managers', { username: 'qlx', name: 'Quản lý X', password: 'abcdef', branch_id: br, sites: ['nhansu', 'kiemkho'], ...b });
  assert.equal((await mk({ username: 'admin' })).status, 400, 'tên bị cấm');
  assert.equal((await mk({ sites: [] })).status, 400, 'phải chọn trang');
  assert.equal((await mk({ sites: ['kho'] })).status, 400, 'Kho Tổng chưa đồng bộ được');
  assert.equal((await mk({ password: '123' })).status, 400, 'mật khẩu ngắn');
  calls.length = 0;
  assert.equal((await mk()).status, 200);
  const pushed = calls.filter(c => c.body.account).map(c => c.body.account); assert.equal(pushed.length, 2);
  assert.ok(pushed.every(a => a.username === 'qlx' && a.password === 'abcdef' && a.branch_id === br && a.active === true));
  assert.deepEqual(pushed.map(a => a.role).sort(), ['', 'quanly']);
  assert.deepEqual((await call('GET', '/api/managers')).data[0].sites.sort(), ['kiemkho', 'nhansu']);

  await call('POST', '/api/logout', {});
  assert.equal((await call('POST', '/api/login', { username: 'qlx', password: 'abcdef' })).status, 200);
  const me = (await call('GET', '/api/me')).data; assert.equal(me.user.kind, 'manager'); assert.deepEqual(me.sites.map(s => s.id).sort(), ['kiemkho', 'nhansu']);
  for (const p of ['/api/branches', '/api/managers', '/api/accounts', '/api/dashboard']) assert.equal((await call('GET', p)).status, 403, p);
  assert.equal((await call('POST', '/api/managers', { username: 'x2', name: 'x', password: 'abcdef', branch_id: br, sites: ['nhansu'] })).status, 403);
  assert.equal((await call('POST', '/api/totp/setup', {})).status, 403);
  assert.equal((await call('POST', '/api/sso', { site: 'khachhang' })).status, 404, 'trang không được cấp');
  const { verifySso } = await import('../sso.js'), sso = (await call('POST', '/api/sso', { site: 'nhansu' })).data.url;
  assert.equal(verifySso(new URL(sso).searchParams.get('code'), 's3cret', 'nhansu').a, 'qlx', 'mã gắn đúng tài khoản của quản lý');

  await call('POST', '/api/logout', {}); await call('POST', '/api/login', { username: 'tong', password: 'demo1234' });
  const id = (await call('GET', '/api/managers')).data[0].id; calls.length = 0;
  assert.equal((await call('POST', '/api/managers', { id, name: 'Quản lý X', branch_id: br, sites: ['nhansu', 'khachhang'] })).status, 400, 'cấp thêm trang mới cần mật khẩu');
  assert.equal((await call('POST', '/api/managers', { id, name: 'Quản lý X', branch_id: br, sites: ['nhansu'] })).status, 200);
  const off = calls.map(c => c.body.account).filter(a => a && a.active === false); assert.equal(off.length, 1, 'kiemkho bị khóa');
  assert.deepEqual((await call('GET', '/api/managers')).data[0].sites, ['nhansu']);
  assert.equal((await call('POST', '/api/managers', { id, name: 'Quản lý X', branch_id: br, sites: ['nhansu'], active: false })).status, 200);
  await call('POST', '/api/logout', {}); assert.equal((await call('POST', '/api/login', { username: 'qlx', password: 'abcdef' })).status, 401, 'bị khóa');
  close();
});

test('tài khoản Tổng phụ: chỉ tong tạo; phụ có toàn quyền như tong nhưng không quản lý được tài khoản Tổng', async () => {
  const { call, close } = await boot(true);
  await call('POST', '/api/login', { username: 'tong', password: 'demo1234' });
  const mk = b => call('POST', '/api/owners', { username: 'tong2', name: 'Tổng phụ', password: 'abcdefgh', ...b });
  assert.equal((await mk({ password: 'abc' })).status, 400, 'mật khẩu ngắn');
  assert.equal((await mk({ username: 'tong' })).status, 400, 'trùng tên');
  const id = (await mk()).data.id; assert.ok(id);
  assert.deepEqual((await call('GET', '/api/owners')).data.map(o => o.username), ['tong2']);
  const sub = await call('POST', '/api/login', { username: 'tong2', password: 'abcdefgh' }); assert.equal(sub.status, 200);
  assert.equal((await call('GET', '/api/branches')).status, 200, 'toàn quyền như tong');
  assert.equal((await call('GET', '/api/managers')).status, 200);
  assert.equal((await call('GET', '/api/owners')).status, 403, 'tài khoản phụ không quản lý tài khoản Tổng');
  assert.equal((await call('POST', '/api/owners', { username: 'tong3', name: 'x', password: 'abcdefgh' })).status, 403);
  await call('POST', '/api/login', { username: 'tong', password: 'demo1234' });
  assert.equal((await mk({ id, active: false })).status, 200);
  assert.equal((await call('POST', '/api/login', { username: 'tong2', password: 'abcdefgh' })).status, 401, 'đã khóa');
  close();
});

test('sao lưu: chỉ tong gốc xuất được, có đủ bảng, không lộ bảng phiên', async () => {
  const { call, close } = await boot(true);
  await call('POST', '/api/login', { username: 'tong', password: 'demo1234' });
  const d = (await call('POST', '/api/backup', {})).data;
  assert.ok(d.tables.hub_users.length >= 1 && d.tables.branches && !d.tables.sessions, Object.keys(d.tables).join());
  assert.equal(d.so_dong.hub_users, d.tables.hub_users.length);
  await call('POST', '/api/owners', { username: 'tong2', name: 'P', password: 'abcdefgh' });
  await call('POST', '/api/login', { username: 'tong2', password: 'abcdefgh' });
  assert.equal((await call('POST', '/api/backup', {})).status, 403);
  close();
});
