import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { citext } from '@electric-sql/pglite/contrib/citext';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { wrapPglite, pgliteParsers } from '../src/cloud/pg.js';
import { handle } from '../src/cloud/hub.js';
import { signSession, verifySession, markRevoked, isRevoked, clearRevokeCache, syncRevocations } from '../src/cloud/session-cookie.js';

const sites = [
  { id: 'nhansu', name: 'QL Nhân Sự', desc: 'n', icon: 'users', url: 'https://ns.test', sync_url: 'https://ns.test' },
];
const env = { SYNC_SECRET: 's3cret-hub-test-key' };
let pg, db;

before(async () => {
  pg = new PGlite({ extensions: { citext, pgcrypto }, parsers: pgliteParsers });
  await pg.exec('create schema extensions; set search_path = public, extensions;');
  await pg.exec(readFileSync(new URL('../supabase/01-tao-bang-hub.sql', import.meta.url), 'utf8'));
  await pg.exec(readFileSync(new URL('../supabase/09-ma-pin.sql', import.meta.url), 'utf8'));
  await pg.query("insert into hub_users (username, name, pass) values ('tong', 'Admin tổng', extensions.crypt('matkhau1', extensions.gen_salt('bf', 4)))");
  db = wrapPglite(pg);
});
after(() => pg.close());

test('session-cookie: sign/verify, tamper fail-closed, scope/token isolation, expiry, markRevoked', async () => {
  const secret = 'test-secret-0123456789abcdef';
  const sid = '0123456789abcdef9999';
  const tok = await signSession(secret, 'hub', sid, { id: 1, username: 'tong' }, 180);
  const ok = await verifySession(secret, 'hub', sid, tok);
  assert.equal(ok?.username, 'tong');
  // Tamper signature -> null
  const [p, sig] = tok.split('.');
  assert.equal(await verifySession(secret, 'hub', sid, p + '.' + sig.slice(0, -2) + 'AA'), null);
  // Wrong scope -> null
  assert.equal(await verifySession(secret, 'tc', sid, tok), null);
  // Wrong sid token -> null
  assert.equal(await verifySession(secret, 'hub', 'ffffffffffffffff0000', tok), null);
  // Expired -> null
  const expTok = await signSession(secret, 'hub', sid, { id: 1 }, -5);
  assert.equal(await verifySession(secret, 'hub', sid, expTok), null);
  // Revoked watermark -> isRevoked true for older iat
  const oldIat = Date.now() - 10_000;
  markRevoked('hub', 77);
  assert.equal(isRevoked('hub', 77, oldIat), true);
  assert.deepEqual(await verifySession(secret, 'hub', sid, tok), ok); // user 1 not revoked
});

test('Cụm 2 Hub: sc_hub giảm 1 DB query trên /api/branches & tamper tự fallback DB', async () => {
  const loginRes = await handle(new Request('https://hub.test/api/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'tong', password: 'matkhau1' }),
  }), { env, db, sites });
  assert.equal(loginRes.status, 200);
  const cookies = loginRes.headers.getSetCookie();
  const sidC = cookies.find(c => c.startsWith('sid_hub='))?.split(';')[0];
  const scC = cookies.find(c => c.startsWith('sc_hub='))?.split(';')[0];
  assert.ok(sidC && scC, 'login phải cấp cả sid_hub và sc_hub');

  let qCount = 0;
  const countedDb = {
    all: (...a) => { qCount++; return db.all(...a); },
    get: (...a) => { qCount++; return db.get(...a); },
    run: (...a) => { qCount++; return db.run(...a); },
    insert: (...a) => { qCount++; return db.insert(...a); },
    tx: fn => db.tx(fn),
  };

  qCount = 0;
  const rNoSc = await handle(new Request('https://hub.test/api/branches', { headers: { Cookie: sidC } }), { env, db: countedDb, sites });
  assert.equal(rNoSc.status, 200);
  const qWithout = qCount;

  qCount = 0;
  const rWithSc = await handle(new Request('https://hub.test/api/branches', { headers: { Cookie: `${sidC}; ${scC}` } }), { env, db: countedDb, sites });
  assert.equal(rWithSc.status, 200);
  const qWith = qCount;
  assert.equal(qWith, qWithout - 1, `có sc_hub phải giảm đúng 1 DB query (${qWithout} -> ${qWith})`);

  // Tampered sc_hub vẫn phải 200 nhờ fallback DB + re-mint
  const rTamper = await handle(new Request('https://hub.test/api/branches', { headers: { Cookie: `${sidC}; sc_hub=bad.sig` } }), { env, db: countedDb, sites });
  assert.equal(rTamper.status, 200);
  assert.ok(rTamper.headers.getSetCookie().some(c => c.startsWith('sc_hub=')), 'fallback DB phải cấp lại sc_hub');

  // Thu hồi phiên xuyên isolate trên Hub: tong khóa tong2 -> POST chặn ngay 401, GET chặn sau sync
  await pg.exec('create table if not exists app_session_revokes (scope text not null, user_id int not null default 0, revoked_at bigint not null, primary key (scope, user_id))');
  const mkOwn = await handle(new Request('https://hub.test/api/owners', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: sidC },
    body: JSON.stringify({ username: 'tong2', name: 'Tổng 2', password: 'matkhau2', active: true }),
  }), { env, db, sites });
  assert.equal(mkOwn.status, 200);
  const { id: ownId } = await mkOwn.json();
  const l2 = await handle(new Request('https://hub.test/api/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'tong2', password: 'matkhau2' }),
  }), { env, db, sites });
  const c2 = l2.headers.getSetCookie();
  const sid2 = c2.find(c => c.startsWith('sid_hub='))?.split(';')[0];
  const sc2 = c2.find(c => c.startsWith('sc_hub='))?.split(';')[0];
  const ban2 = await handle(new Request('https://hub.test/api/owners', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: sidC },
    body: JSON.stringify({ id: ownId, name: 'Tổng 2', active: false }),
  }), { env, db, sites });
  assert.equal(ban2.status, 200);
  clearRevokeCache();
  const postRev = await handle(new Request('https://hub.test/api/branches', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: `${sid2}; ${sc2}` },
    body: JSON.stringify({ name: 'CN lậu' }),
  }), { env, db, sites });
  assert.equal(postRev.status, 401);
  await syncRevocations(db, 'hub', { force: true });
  const getRev = await handle(new Request('https://hub.test/api/branches', { headers: { Cookie: `${sid2}; ${sc2}` } }), { env, db, sites });
  assert.equal(getRev.status, 401);
});
