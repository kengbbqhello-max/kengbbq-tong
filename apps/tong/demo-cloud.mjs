// Chạy thử bản cloud của KẺNG BBQ TỔNG ngay trên máy: npm run demo:cloud  → http://localhost:3210  (tong / demo1234)
// Dùng ĐÚNG code của web thật (src/cloud/hub.js) với Postgres giả lập trong bộ nhớ (PGlite); không đụng Supabase. Các trang con lấy từ sites.json (localhost) như bản demo cũ.
import http from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { citext } from '@electric-sql/pglite/contrib/citext';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { wrapPglite, pgliteParsers } from './src/cloud/pg.js';
import { handle } from './src/cloud/hub.js';

const pg = new PGlite({ extensions: { citext, pgcrypto }, parsers: pgliteParsers });
await pg.exec('create schema extensions; set search_path = public, extensions;');
await pg.exec(readFileSync('supabase/01-tao-bang-hub.sql', 'utf8'));
await pg.exec(readFileSync('supabase/09-ma-pin.sql', 'utf8'));
const h = `extensions.crypt('demo1234', extensions.gen_salt('bf', 4))`;
await pg.exec(`insert into hub_users (username, name, pass) values ('tong', 'Admin tổng', ${h});
  insert into hub_users (username, name, pass, kind, branch_id) values ('ql1', 'Phạm Quản Lý Q1', ${h}, 'manager', 1), ('ql2', 'Hoàng Quản Lý Q3', ${h}, 'manager', 2);
  insert into hub_grants select id, 'nhansu' from hub_users where username = 'ql1' union all select id, 'khachhang' from hub_users where username = 'ql1' union all select id, 'kiemkho' from hub_users where username in ('ql1', 'ql2') union all select id, 'taichinh' from hub_users where username in ('ql1', 'ql2');
  insert into hub_branches (id, name, address) overriding system value values (1, 'Kẻng BBQ Quận 1', '12 Lê Lợi, Quận 1'), (2, 'Kẻng BBQ Quận 3', '88 Võ Văn Tần, Quận 3');
  select setval(pg_get_serial_sequence('hub_branches', 'id'), 2);
  insert into hub_accounts (site, username, name, branch_id, role) values ('nhansu', 'admin', 'Quản lý chuỗi', null, ''), ('nhansu', 'ql1', 'Phạm Quản Lý Q1', 1, ''), ('nhansu', 'ql2', 'Hoàng Quản Lý Q3', 2, ''),
    ('khachhang', 'admin', 'Quản lý chuỗi', null, ''), ('khachhang', 'ql1', 'Phạm Quản Lý Q1', 1, ''), ('khachhang', 'ql2', 'Hoàng Quản Lý Q3', 2, ''), ('khachhang', 'cskh', 'Mai CSKH', null, 'cskh'),
    ('kiemkho', 'admin', 'Quản lý chuỗi (TỔNG)', null, 'quanly'), ('kiemkho', 'ql1', 'Phạm Quản Lý Q1', 1, 'quanly'), ('kiemkho', 'lead1', 'Lê Leader Q1', 1, 'leader'), ('kiemkho', 'nv1', 'Nguyễn Nhân Viên Q1', 1, 'nhanvien'),
    ('taichinh', 'admin', 'Quản lý chuỗi (TỔNG)', null, 'quanly'), ('taichinh', 'ql1', 'Phạm Quản Lý Q1', 1, 'quanly'), ('taichinh', 'lead1', 'Lê Leader Q1', 1, 'leader');`);
const db = wrapPglite(pg), sites = JSON.parse(readFileSync('sites.json', 'utf8')), env = { SYNC_SECRET: 'demo-sync-secret', DEMO: '1' };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const assets = async req => { const p = new URL(req.url).pathname, f = normalize(join('public', p === '/' ? 'index.html' : decodeURIComponent(p))); return f.startsWith('public') && existsSync(f) && statSync(f).isFile() ? new Response(readFileSync(f), { headers: { 'content-type': TYPES[extname(f)] || 'application/octet-stream' } }) : new Response('Không tìm thấy', { status: 404 }); };
http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const r = await handle(new Request('http://' + req.headers.host + req.url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }), { env, db, assets, sites });
  const headers = {}; r.headers.forEach((v, k) => { headers[k] = k === 'set-cookie' ? r.headers.getSetCookie() : v; });
  res.writeHead(r.status, headers); res.end(Buffer.from(await r.arrayBuffer()));
}).listen(3210, () => console.log('KẺNG BBQ TỔNG (bản cloud, DEMO): http://localhost:3210  tong / demo1234  (ql1, ql2 cũng demo1234)'));
