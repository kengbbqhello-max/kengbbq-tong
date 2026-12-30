// Kiểm thử tính toàn vẹn bản build hợp nhất dist/ (8 phân hệ Multi-PWA, 0 POS/BOM, Worker bundle size).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';
import { TARGETS } from '../build.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');

test('không chứa code HĐĐT/thuế/VietQR của kengbbq-app', () => {
  for (const forbidden of ['einvoice', 'vietqr', 'tax']) {
    assert.ok(!existsSync(join(ROOT, 'src', forbidden)), `Không được có ${forbidden}`);
  }
  const appDirs = readdirSync(join(ROOT, 'apps'));
  assert.deepEqual(appDirs.sort(), ['bep', 'khachhang', 'kiemkho', 'nhansu', 'order', 'taichinh', 'tong']);
});

test('dist/ chứa đủ 8 phân hệ và mọi HTML đều có prefix + asset tồn tại', () => {
  assert.ok(existsSync(DIST), 'Chưa có dist/ — hãy chạy npm run build');
  for (const t of TARGETS) {
    const sub = join(DIST, t.dir);
    assert.ok(existsSync(sub), `Thiếu thư mục dist/${t.dir}`);
    assert.ok(!existsSync(join(sub, '_routes.json')), `Không được còn _routes.json trong dist/${t.dir}`);
    assert.ok(!existsSync(join(sub, '_headers')), `Không được còn _headers trong dist/${t.dir}`);
    assert.ok(existsSync(join(sub, 'sw.js')), `Thiếu sw.js trong dist/${t.dir}`);

    const htmlFiles = readdirSync(sub).filter(f => f.endsWith('.html'));
    assert.ok(htmlFiles.length > 0, `Thiếu file HTML trong dist/${t.dir}`);
    for (const hf of htmlFiles) {
      const html = readFileSync(join(sub, hf), 'utf8');
      assert.ok(html.includes(`const B=${JSON.stringify(t.prefix)}`) && html.includes('__KENG_BASE=B'), `Thiếu shim __KENG_BASE trong ${t.dir}/${hf}`);
      assert.ok(!/(?:href|src)="\/(?:assets|vendor|img)\//.test(html), `Còn đường dẫn chưa prefix trong ${t.dir}/${hf}`);
      assert.ok(!/(?:href|src)="\/fonts\/(?!plus-jakarta-sans-)/.test(html), `Còn font riêng chưa prefix trong ${t.dir}/${hf}`);
      for (const m of html.matchAll(new RegExp(`${t.prefix}/assets/[A-Za-z0-9_.-]+`, 'g'))) {
        assert.ok(existsSync(join(DIST, m[0].slice(1))), `Thiếu asset đích ${m[0]} từ ${t.dir}/${hf}`);
      }
    }
  }
});

test('11 PWA manifest có id/scope/start_url độc lập và icon tồn tại', () => {
  const manifestPaths = [
    'tong/manifest.webmanifest',
    'tong/manifest-dashboard.webmanifest',
    'tc/manifest.webmanifest',
    'kk/manifest.webmanifest',
    'kh/manifest.webmanifest',
    'nhansu/manifest.webmanifest',
    'nv/manifest.webmanifest',
    'tong-kho/manifest.webmanifest',
    'order/manifest.webmanifest',
    'menu/manifest.webmanifest',
    'bep/manifest.webmanifest',
  ];
  const ids = new Set();
  for (const rel of manifestPaths) {
    const fp = join(DIST, rel);
    assert.ok(existsSync(fp), `Thiếu manifest ${rel}`);
    const m = JSON.parse(readFileSync(fp, 'utf8'));
    assert.ok(m.id && m.start_url && m.scope, `Manifest ${rel} thiếu id/start_url/scope`);
    assert.ok(!ids.has(m.id), `Trùng manifest id: ${m.id}`);
    ids.add(m.id);
    assert.ok(m.start_url.startsWith(m.scope), `start_url không nằm trong scope tại ${rel}`);
    assert.ok(Array.isArray(m.icons) && m.icons.length > 0, `Manifest ${rel} thiếu icons`);
    for (const ic of m.icons) {
      assert.ok(ic.src.startsWith('/'), `Icon phải bắt đầu bằng / tại ${rel}`);
      assert.ok(existsSync(join(DIST, ic.src.slice(1))), `Thiếu file icon ${ic.src} trong ${rel}`);
    }
  }
});

test('_headers bật geolocation=(self) cho nhansu/nv, camera=(self) cho tong-kho và cache immutable rõ từng prefix', () => {
  const headers = readFileSync(join(DIST, '_headers'), 'utf8');
  assert.match(headers, /\/nhansu\/\*[\s\S]*?geolocation=\(self\)/);
  assert.match(headers, /\/nv\/\*[\s\S]*?geolocation=\(self\)/);
  assert.match(headers, /\/tong-kho\/\*[\s\S]*?camera=\(self\)/);
  assert.ok(!/^\/\*\//m.test(headers), 'Không được dùng wildcard giữa đường dẫn /*/ trong _headers');
  assert.match(headers, /\/fonts\/\*[\s\S]*?max-age=31536000, immutable/);
  assert.match(headers, /\/tc\/assets\/\*[\s\S]*?max-age=31536000, immutable/);
  assert.ok(existsSync(join(DIST, 'fonts/plus-jakarta-sans-vietnamese-wght-normal.woff2')), 'Thiếu font dùng chung dist/fonts/');
  const khSw = readFileSync(join(DIST, 'kh/sw.js'), 'utf8');
  assert.ok(khSw.includes('"/kh/favicon.svg"') && !khSw.includes('"/favicon.svg"'), 'kh/sw.js chưa prefix /favicon.svg');
  assert.ok(!khSw.includes('"/assets/'), 'kh/sw.js còn /assets/ chưa prefix');
  assert.ok(khSw.includes('hit||net'), 'kh/sw.js phải dùng Stale-While-Revalidate');
  for (const swPath of ['nhansu/sw.js', 'nv/sw.js']) {
    const sw = readFileSync(join(DIST, swPath), 'utf8');
    assert.ok(sw.includes("PFX+'v3-") && sw.includes('hit||net'), `${swPath} phải dùng SWR + v3-`);
  }
  const routes = JSON.parse(readFileSync(join(DIST, '_routes.json'), 'utf8'));
  for (const staticPath of ['/', '/tong', '/tong/dashboard', '/tc', '/kk', '/kh', '/nhansu', '/nv', '/tong-kho/*', '/order/*']) {
    assert.ok(!routes.include.includes(staticPath), `_routes.json không nên đẩy trang tĩnh ${staticPath} qua Worker`);
  }
  const redirects = readFileSync(join(DIST, '_redirects'), 'utf8');
  for (const rule of ['/tong/dashboard /_spa/tong-dash/ 200', '/tong/chi-nhanh /_spa/tong/ 200', '/tc/doanh-thu /_spa/tc/ 200', '/kk/ton-kho /_spa/kk/ 200', '/kh/booking /_spa/kh/ 200', '/nhansu/bang-cong /_spa/nhansu/ 200', '/nv/lich-ca /_spa/nv/ 200', '/menu/t/* /_spa/menu/ 200', '/bep/kds /_spa/bep/ 200']) {
    assert.ok(redirects.includes(rule), `Thiếu SPA fallback rule: ${rule}`);
  }
  assert.ok(!/^\/(tong|tc|kk|kh|nhansu|nv)\/\*/m.test(redirects), 'Không dùng wildcard /* đè lên file tĩnh');
  for (const sd of ['tong', 'tong-dash', 'tc', 'kk', 'kh', 'nhansu', 'nv']) {
    assert.ok(existsSync(join(DIST, '_spa', sd, 'index.html')), `Thiếu dist/_spa/${sd}/index.html`);
  }
  const dashManifest = JSON.parse(readFileSync(join(DIST, 'tong/manifest-dashboard.webmanifest'), 'utf8'));
  assert.equal(dashManifest.start_url, '/tong/dashboard', 'Dashboard manifest không được chứa #');
  assert.ok(!dashManifest.start_url.includes('#'));
  for (const spa of ['tong', 'tc', 'kk', 'kh', 'nhansu', 'nv']) {
    const assetsDir = join(DIST, spa, 'assets');
    for (const f of readdirSync(assetsDir).filter(x => x.endsWith('.js'))) {
      const js = readFileSync(join(assetsDir, f), 'utf8');
      assert.ok(!/\bhref=["']#\//.test(js), `Còn href="#/" trong ${spa}/assets/${f}`);
    }
  }
  assert.ok(existsSync(join(DIST, '_redirects')));
  assert.ok(existsSync(join(DIST, 'robots.txt')));
});

test('Cloudflare Worker bundle (functions/[[path]].js) nhỏ hơn xa giới hạn 3 MB gói Free', async () => {
  const res = await build({
    entryPoints: [join(ROOT, 'functions/[[path]].js')],
    bundle: true,
    minify: true,
    format: 'esm',
    platform: 'node',
    target: 'es2022',
    external: ['node:*', 'cloudflare:*', 'pg-native', 'pg-cloudflare'],
    write: false,
  });
  const code = res.outputFiles[0].contents;
  const gz = gzipSync(code);
  const rawKb = Math.round(code.length / 1024);
  const gzKb = Math.round(gz.length / 1024);
  assert.ok(gz.length < 500 * 1024, `Worker gzipped quá lớn: ${gzKb} KB`);
  console.log(`  Worker bundle: ${rawKb} KB raw / ${gzKb} KB gzipped`);
});
