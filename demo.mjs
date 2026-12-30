// Chạy thử toàn bộ 8 phân hệ Kẻng BBQ trên máy bằng PGlite (trong RAM — KHÔNG chạm Supabase thật).
// Chạy: npm run build && npm run demo
import http from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { citext } from '@electric-sql/pglite/contrib/citext';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { wrapPglite, pgliteParsers } from './src/pg.js';
import { createUnifiedApp } from './src/gateway.js';
import { seedMenuCatalog, seedDemoBomAndStock } from './apps/bep/src/cloud/seed.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIST = resolve(__dirname, 'dist');
const PORT = Number(process.env.PORT || 3099);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
};

export const SQL_ORDER = [
  'apps/tong/supabase/01-tao-bang-hub.sql',
  'apps/tong/supabase/02-vai-leader.sql',
  'apps/tong/supabase/03-dash-targets.sql',
  'apps/order/supabase/01-tao-bang.sql',
  'apps/order/supabase/03-dat-mat-khau.sql',
  'apps/order/supabase/04-nhat-ky-xoa.sql',
  'apps/order/supabase/06-thu-chi.sql',
  'apps/order/supabase/07-so-luong-thap-phan.sql',
  'apps/order/supabase/09-sua-don.sql',
  'apps/order/supabase/10-qr-chi-nhanh.sql',
  'apps/order/supabase/11-bao-lech.sql',
  'apps/nhansu/supabase/01-tao-bang-nv.sql',
  'apps/nhansu/supabase/02-vai-leader.sql',
  'apps/khachhang/supabase/01-tao-bang-kh.sql',
  'apps/khachhang/supabase/02-thong-ke-khach.sql',
  'apps/kiemkho/supabase/01-tao-bang-kk.sql',
  'apps/kiemkho/supabase/02-ton-dau-ky.sql',
  'apps/kiemkho/supabase/03-bao-lech.sql',
  'apps/kiemkho/supabase/04-kiem-ton.sql',
  'apps/taichinh/supabase/01-tao-bang-tc.sql',
  'apps/taichinh/supabase/02-so-du-dau-ky.sql',
  'apps/taichinh/supabase/03-ke-toan-kho-tong.sql',
  'apps/taichinh/supabase/04-quy-chi-tieu-theo-chi-nhanh.sql',
  'apps/taichinh/supabase/05-tien-mat-chuyen-khoan.sql',
  'apps/taichinh/supabase/06-nguon-thu.sql',
  'apps/tong/supabase/06-toi-uu-index.sql',
  'apps/tong/supabase/07-toi-uu-index-va-timeout.sql',
  'apps/tong/supabase/08-sua-index-va-session-revoke.sql',
  'apps/tong/supabase/09-ma-pin.sql',
  'apps/bep/supabase/01-tao-bang-menu-kds-bom.sql',
];

export async function initDemoDb() {
  const pg = new PGlite({ extensions: { citext, pgcrypto }, parsers: pgliteParsers });
  await pg.exec('CREATE SCHEMA IF NOT EXISTS extensions; SET search_path = public, extensions;');
  await pg.exec(`DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'keng_hd') THEN CREATE ROLE keng_hd; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated; END IF;
  END $$;`);
  for (const rel of SQL_ORDER) {
    let sql = readFileSync(resolve(__dirname, rel), 'utf8');
    // PGlite executes multi-statement SQL inside an implicit transaction, where CONCURRENTLY is disallowed
    sql = sql.replace(/\bCONCURRENTLY\b/gi, '');
    await pg.exec(sql);
  }
  const db = wrapPglite(pg);
  const pw = (await db.get("SELECT extensions.crypt('demo1234', extensions.gen_salt('bf', 4)) AS h")).h;

  // Seed chi nhánh & tài khoản demo
  await db.run("INSERT INTO hub_branches (id, name, address, active) VALUES (1, 'Kẻng BBQ Quận 1', '12 Lê Lợi', 1) ON CONFLICT (id) DO NOTHING");
  for (const tbl of ['hub_branches', 'nv_branches', 'kh_branches', 'kk_branches', 'tc_branches']) {
    await db.run(`SELECT setval(pg_get_serial_sequence('${tbl}', 'id'), COALESCE((SELECT MAX(id) FROM ${tbl}), 1))`).catch(() => {});
  }
  await db.run("INSERT INTO hub_users (username, name, pass, kind, active) VALUES ('tong', 'Chủ quán Demo', ?, 'owner', 1) ON CONFLICT (username) DO NOTHING", pw);
  await db.run("INSERT INTO users (username, password_hash, full_name, role, active) VALUES ('admin', ?, 'Admin Kho Tổng', 'admin', 1) ON CONFLICT (username) DO NOTHING", pw);
  await db.run("INSERT INTO users (username, password_hash, full_name, role, active) VALUES ('cn1', ?, 'Chi nhánh Quận 1', 'khach', 1) ON CONFLICT (username) DO NOTHING", pw);
  await db.run("INSERT INTO nv_branches (id, name, address, active) VALUES (1, 'Kẻng BBQ Quận 1', '12 Lê Lợi', 1) ON CONFLICT (id) DO NOTHING");
  const nowIso = new Date().toISOString();
  await db.run("INSERT INTO nv_users (username, name, pass, role, active, pending, created_at) VALUES ('admin', 'Admin Nhân Sự', ?, 'admin', 1, 0, ?) ON CONFLICT (username) DO NOTHING", pw, nowIso);
  await db.run("INSERT INTO nv_users (username, name, pass, role, branch_id, active, pending, created_at) VALUES ('nv1', 'Nhân viên 1', ?, 'nhanvien', 1, 1, 0, ?) ON CONFLICT (username) DO NOTHING", pw, nowIso);
  await db.run("INSERT INTO kh_branches (id, name, address, active) VALUES (1, 'Kẻng BBQ Quận 1', '12 Lê Lợi', 1) ON CONFLICT (id) DO NOTHING");
  await db.run("INSERT INTO kh_users (username, name, pass, role, active) VALUES ('admin', 'Admin Khách Hàng', ?, 'quanly', 1) ON CONFLICT (username) DO NOTHING", pw);
  await db.run("INSERT INTO kk_branches (id, name, address, active) VALUES (1, 'Kẻng BBQ Quận 1', '12 Lê Lợi', 1) ON CONFLICT (id) DO NOTHING");
  await db.run("INSERT INTO kk_users (username, name, pass, role, active) VALUES ('admin', 'Admin Kiểm Kho', ?, 'quanly', 1) ON CONFLICT (username) DO NOTHING", pw);
  await db.run("INSERT INTO tc_branches (id, name, address, active) VALUES (1, 'Kẻng BBQ Quận 1', '12 Lê Lợi', 1) ON CONFLICT (id) DO NOTHING");
  await db.run("INSERT INTO tc_users (username, name, pass, role, active) VALUES ('admin', 'Admin Tài Chính', ?, 'quanly', 1) ON CONFLICT (username) DO NOTHING", pw);

  // Seed thực đơn QR 156 món / 198 biến thể / 8 Combo + bàn QR + nguyên liệu/BOM mẫu cho demo
  await seedMenuCatalog(db, { tablesPerBranch: 8 });
  await seedDemoBomAndStock(db, { branchId: 1 });

  return { pg, db };
}

function serveStatic(req) {
  const u = new URL(req.url);
  let rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
  if (!rel || rel.endsWith('/')) rel += 'index.html';
  let full = resolve(DIST, rel);
  if (!full.startsWith(DIST)) return new Response('Forbidden', { status: 403 });
  if (!existsSync(full) || statSync(full).isDirectory()) {
    if (existsSync(full + '.html')) full += '.html';
    else if (existsSync(join(full, 'index.html'))) full = join(full, 'index.html');
    else {
      const firstSeg = rel.split('/')[0];
      if (rel === 'tong/dashboard') full = join(DIST, 'tong/dashboard.html');
      else if (['tong', 'tc', 'kk', 'kh', 'nhansu', 'nv', 'menu', 'bep'].includes(firstSeg)) full = join(DIST, firstSeg, 'index.html');
      else return new Response('Not found', { status: 404 });
    }
  }
  const ext = extname(full).toLowerCase();
  const data = readFileSync(full);
  return new Response(data, {
    status: 200,
    headers: { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' },
  });
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  if (!existsSync(DIST)) {
    console.error('Chưa có thư mục dist/. Hãy chạy: npm run build');
    process.exit(1);
  }
  const { pg, db } = await initDemoDb();
  const app = createUnifiedApp({
    DEMO: '1',
    SYNC_SECRET: 'demo-sync-secret-local',
    SESSION_SECRET: 'demo-session-secret-local',
    DIRECT_PG: '1',
    SHEET_TEXT: '',
  });

  const server = http.createServer(async (req, res) => {
    try {
      const origin = `http://localhost:${PORT}`;
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      const webReq = new Request(origin + req.url, {
        method: req.method,
        headers: req.headers,
        body: (req.method === 'GET' || req.method === 'HEAD') ? undefined : body,
      });
      const webRes = await app.handle(webReq, { db, assets: serveStatic, waitUntil: p => Promise.resolve(p).catch(() => {}) });
      res.statusCode = webRes.status;
      for (const [k, v] of webRes.headers.entries()) {
        if (k.toLowerCase() === 'set-cookie') continue;
        res.setHeader(k, v);
      }
      const cookies = webRes.headers.getSetCookie?.() || [];
      if (cookies.length) res.setHeader('Set-Cookie', cookies);
      res.end(Buffer.from(await webRes.arrayBuffer()));
    } catch (e) {
      res.statusCode = 500;
      res.end('Internal error: ' + e.message);
    }
  });

  server.listen(PORT, () => {
    console.log(`\n✓ Kẻng BBQ Cloud Demo (PGlite — KHÔNG chạm Supabase thật) đang chạy tại http://localhost:${PORT}/`);
    console.log('  - Tổng / Dashboard : http://localhost:' + PORT + '/tong/  (tong / demo1234)');
    console.log('  - Tài Chính        : http://localhost:' + PORT + '/tc/    (admin / demo1234)');
    console.log('  - Kiểm Kho CN      : http://localhost:' + PORT + '/kk/    (admin / demo1234)');
    console.log('  - Khách Hàng       : http://localhost:' + PORT + '/kh/    (admin / demo1234)');
    console.log('  - QL Nhân Sự       : http://localhost:' + PORT + '/nhansu/ (admin / demo1234)');
    console.log('  - Kẻng NV          : http://localhost:' + PORT + '/nv/    (nv1 / demo1234)');
    console.log('  - Kho Tổng Admin   : http://localhost:' + PORT + '/tong-kho/ (admin / demo1234)');
    console.log('  - Đặt Hàng CN      : http://localhost:' + PORT + '/order/ (cn1 / demo1234)\n');
  });

  process.on('SIGINT', async () => {
    server.close();
    await pg.close();
    process.exit(0);
  });
}
