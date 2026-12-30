// Kiểm thử tích hợp Unified Gateway trên PGlite (0 HTTP hop nội bộ, SSO, PIN v10.5, branch sync, cookie isolation).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { initDemoDb } from '../demo.mjs';
import { createUnifiedApp } from '../src/gateway.js';

const ORIGIN = 'https://kengbbq-cloud.pages.dev';
const env = {
  SYNC_SECRET: 'test-sync-secret',
  SESSION_SECRET: 'test-session-secret',
  DIRECT_PG: '1',
  SHEET_TEXT: '',
};

let pg, db, app;
let externalCalls = 0;
const realExternalFetch = async () => {
  externalCalls++;
  throw new Error('KHÔNG được gọi HTTP ra ngoài khi giao tiếp nội bộ giữa các phân hệ!');
};

const fakeAssets = req => {
  const p = new URL(req.url).pathname;
  return new Response(`<!doctype html><html><head><title>${p}</title></head><body>ok:${p}</body></html>`, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
};

async function req(method, path, { body, cookie = '', accept = '' } = {}) {
  const headers = new Headers();
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  if (cookie) headers.set('Cookie', cookie);
  if (accept) headers.set('Accept', accept);
  const r = new Request(ORIGIN + path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return app.handle(r, {
    db,
    assets: fakeAssets,
    waitUntil: p => Promise.resolve(p).catch(() => {}),
    externalFetch: realExternalFetch,
  });
}

function mergeCookies(jar, res) {
  const setCookies = res.headers.getSetCookie?.() || [];
  for (const sc of setCookies) {
    const pair = sc.split(';')[0];
    const eq = pair.indexOf('=');
    if (eq > 0) {
      const k = pair.slice(0, eq).trim();
      const v = pair.slice(eq + 1);
      if (!v) delete jar[k];
      else jar[k] = v;
    }
  }
}

const cookieHeader = jar => Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');

before(async () => {
  ({ pg, db } = await initDemoDb());
  app = createUnifiedApp(env);
});

after(async () => {
  if (pg) await pg.close();
});

test('điều hướng gốc / -> /tong/ và các prefix thiếu / -> thêm /', async () => {
  const r0 = await req('GET', '/');
  assert.equal(r0.status, 302);
  assert.equal(r0.headers.get('Location'), '/tong/');

  for (const p of ['/tong', '/tc', '/kk', '/kh', '/nhansu', '/nv', '/tong-kho', '/order']) {
    const r = await req('GET', p);
    assert.equal(r.status, 302, `Expected 302 for ${p}`);
    assert.equal(r.headers.get('Location'), `${p}/`);
  }

  const rDash = await req('GET', '/tong/dashboard');
  assert.equal(rDash.status, 200);
  assert.match(await rDash.text(), /\/tong\/dashboard\.html/);
});

test('tong: login + Dashboard Tổng 5 trang con chạy 100% in-memory (0 HTTP hop)', async () => {
  const jar = {};
  const loginRes = await req('POST', '/tong/api/login', { body: { username: 'tong', password: 'demo1234' } });
  assert.equal(loginRes.status, 200);
  mergeCookies(jar, loginRes);
  assert.ok(jar.sid_hub, 'Phải cấp cookie sid_hub');

  const dRes = await req('GET', '/tong/api/dashboard?days=7&fresh=1', { cookie: cookieHeader(jar) });
  assert.equal(dRes.status, 200);
  const d = await dRes.json();
  const childIds = d.sites.filter(s => !s.insight).map(s => s.id).sort();
  assert.deepEqual(childIds, ['khachhang', 'kho', 'kiemkho', 'nhansu', 'taichinh']);
  for (const s of d.sites.filter(x => !x.insight)) {
    assert.equal(s.ok, true, `Site ${s.id} failed: ${s.error}`);
  }
  assert.equal(externalCalls, 0, 'Dashboard Tổng không được bắn HTTP ra ngoài!');
});

test('tong: tính năng PIN v10.5 (đặt PIN chung + khóa/mở SSO)', async () => {
  const jar = {};
  const loginRes = await req('POST', '/tong/api/login', { body: { username: 'tong', password: 'demo1234' } });
  mergeCookies(jar, loginRes);

  const setGlobal = await req('POST', '/tong/api/pin', { cookie: cookieHeader(jar), body: { scope: '*', pin: '123456' } });
  assert.equal(setGlobal.status, 200);

  const setTc = await req('POST', '/tong/api/pin', { cookie: cookieHeader(jar), body: { scope: 'taichinh', pin: '654321', old: '123456' } });
  assert.equal(setTc.status, 200);

  const locked = await req('POST', '/tong/api/sso', { cookie: cookieHeader(jar), body: { site: 'taichinh' } });
  assert.equal(locked.status, 423);

  const unlock = await req('POST', '/tong/api/pin/unlock', { cookie: cookieHeader(jar), body: { scope: 'taichinh', pin: '654321' } });
  assert.equal(unlock.status, 200);

  const unlocked = await req('POST', '/tong/api/sso', { cookie: cookieHeader(jar), body: { site: 'taichinh' } });
  assert.equal(unlocked.status, 200);
});

test('tong: SSO vào cả 5 trang con, rewrite replaceState & giữ 5 cookie độc lập', async () => {
  const jar = {};
  const loginRes = await req('POST', '/tong/api/login', { body: { username: 'tong', password: 'demo1234' } });
  mergeCookies(jar, loginRes);

  const targets = [
    { site: 'taichinh',  prefix: '/tc',       cookie: 'sid_tc',    check: '/tc/api/auth/session' },
    { site: 'kiemkho',   prefix: '/kk',       cookie: 'sid_kk',    check: '/kk/api/auth/session' },
    { site: 'khachhang', prefix: '/kh',       cookie: 'sid_kh',    check: '/kh/api/auth/session' },
    { site: 'nhansu',    prefix: '/nhansu',   cookie: 'sid_admin', check: '/nhansu/api/auth/session' },
    { site: 'kho',       prefix: '/tong-kho', cookie: 'sid',       check: '/tong-kho/api/auth/session' },
  ];

  // Mở khóa PIN riêng cho taichinh nếu đã đặt ở test trước
  await req('POST', '/tong/api/pin/unlock', { cookie: cookieHeader(jar), body: { scope: 'taichinh', pin: '654321' } });

  for (const t of targets) {
    const ssoGen = await req('POST', '/tong/api/sso', { cookie: cookieHeader(jar), body: { site: t.site } });
    assert.equal(ssoGen.status, 200, `SSO gen failed for ${t.site}`);
    const { url } = await ssoGen.json();
    assert.ok(url.startsWith(`${ORIGIN}${t.prefix}/sso?code=`), `Bad SSO URL: ${url}`);

    const uObj = new URL(url);
    const ssoHit = await req('GET', uObj.pathname + uObj.search, { cookie: cookieHeader(jar), accept: 'text/html' });
    assert.equal(ssoHit.status, 200, `SSO hit failed for ${t.site}`);
    mergeCookies(jar, ssoHit);
    assert.ok(jar[t.cookie], `Thiếu cookie ${t.cookie} sau SSO ${t.site}`);

    const html = await ssoHit.text();
    assert.ok(html.includes(`history.replaceState(null,"","${t.prefix}/`), `Chưa rewrite replaceState cho ${t.site}`);

    const sessRes = await req('GET', t.check, { cookie: cookieHeader(jar) });
    assert.equal(sessRes.status, 200);
    const sess = await sessRes.json();
    assert.equal(sess.authenticated, true, `Session không authenticated cho ${t.site}`);
  }
  assert.equal(externalCalls, 0);
});

test('tong: đồng bộ chi nhánh mới sang cả 4 bảng con in-memory (0 HTTP hop)', async () => {
  const jar = {};
  const loginRes = await req('POST', '/tong/api/login', { body: { username: 'tong', password: 'demo1234' } });
  mergeCookies(jar, loginRes);

  const brRes = await req('POST', '/tong/api/branches', {
    cookie: cookieHeader(jar),
    body: { name: 'Kẻng BBQ Quận 7', address: '99 Nguyễn Văn Linh', active: true },
  });
  assert.equal(brRes.status, 200);
  const { id } = await brRes.json();
  assert.ok(id > 1);

  for (const tbl of ['nv_branches', 'kh_branches', 'kk_branches', 'tc_branches']) {
    const row = await db.get(`SELECT name FROM ${tbl} WHERE id = ?`, id);
    assert.equal(row?.name, 'Kẻng BBQ Quận 7', `Chưa đồng bộ sang ${tbl}`);
  }
  assert.equal(externalCalls, 0);
});

test('cô lập mode & cookie: /nhansu vs /nv và /tong-kho vs /order + gate redirect', async () => {
  // Chưa đăng nhập vào /tong-kho/dashboard phải 302 về /tong-kho/dang-nhap
  const gate = await req('GET', '/tong-kho/dashboard');
  assert.equal(gate.status, 302);
  assert.equal(gate.headers.get('Location'), '/tong-kho/dang-nhap');

  const nvJar = {};
  const nvLogin = await req('POST', '/nv/api/auth/login', { body: { username: 'nv1', password: 'demo1234' } });
  assert.equal(nvLogin.status, 200);
  mergeCookies(nvJar, nvLogin);
  assert.ok(nvJar.sid_staff, 'Phải cấp sid_staff ở /nv');
  assert.ok(!nvJar.sid_admin, 'Không được cấp sid_admin ở /nv');

  const shopJar = {};
  const shopLogin = await req('POST', '/order/api/auth/login', { body: { username: 'cn1', password: 'demo1234' } });
  assert.equal(shopLogin.status, 200);
  mergeCookies(shopJar, shopLogin);
  assert.ok(shopJar.ksid, 'Phải cấp ksid ở /order');
  assert.ok(!shopJar.sid, 'Không được cấp sid admin ở /order');
});

test('order admin đồng bộ sản phẩm sang kiemkho (/internal/products) in-memory (0 HTTP hop)', async () => {
  const jar = {};
  const loginRes = await req('POST', '/tong-kho/api/auth/login', { body: { username: 'admin', password: 'demo1234' } });
  assert.equal(loginRes.status, 200);
  mergeCookies(jar, loginRes);

  await db.run("INSERT INTO categories (name, sort_order) VALUES ('Thịt nướng', 1) ON CONFLICT DO NOTHING");
  const cat = await db.get("SELECT id FROM categories WHERE name = 'Thịt nướng'");
  await db.run(
    "INSERT INTO products (sku, name, unit, price, cost, category_id, active, sort_order) VALUES ('SKU001', 'Ba chỉ bò Mỹ', 'kg', 180000, 140000, ?, 1, 1) ON CONFLICT (sku) DO NOTHING",
    cat.id,
  );

  const syncRes = await req('POST', '/tong-kho/api/kiemkho/dong-bo', { cookie: cookieHeader(jar) });
  assert.equal(syncRes.status, 200);
  const d = await syncRes.json();
  assert.equal(d.ok, true);
  assert.ok(d.count >= 1);

  const kkProd = await db.get("SELECT name FROM kk_products WHERE code = 'SKU001'");
  assert.equal(kkProd?.name, 'Ba chỉ bò Mỹ');
  assert.equal(externalCalls, 0);
});
