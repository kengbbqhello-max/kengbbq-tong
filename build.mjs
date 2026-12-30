// Build hợp nhất 8 phân hệ Kẻng BBQ (100% code 6 repo GitHub) vào 1 thư mục dist/ duy nhất cho Cloudflare Pages.
// Mỗi phân hệ nằm ở đường dẫn + PWA manifest + icon + Service Worker scope riêng -> cài độc lập trên cả iPhone & Android.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIST = resolve(__dirname, 'dist');

export const TARGETS = [
  { app: 'tong',      args: [],        dir: 'tong',     prefix: '/tong' },
  { app: 'taichinh',  args: [],        dir: 'tc',       prefix: '/tc' },
  { app: 'kiemkho',   args: [],        dir: 'kk',       prefix: '/kk' },
  { app: 'khachhang', args: [],        dir: 'kh',       prefix: '/kh' },
  { app: 'nhansu',    args: ['admin'], dir: 'nhansu',   prefix: '/nhansu' },
  { app: 'nhansu',    args: ['staff'], dir: 'nv',       prefix: '/nv' },
  { app: 'order',     args: ['admin'], dir: 'tong-kho', prefix: '/tong-kho' },
  { app: 'order',     args: ['shop'],  dir: 'order',    prefix: '/order' },
  { app: 'bep',       args: ['menu'],  dir: 'menu',     prefix: '/menu' },
  { app: 'bep',       args: ['bep'],   dir: 'bep',      prefix: '/bep' },
];

const SPA_PREFIXES = new Set(['/tong', '/tc', '/kk', '/kh', '/nhansu', '/nv', '/menu', '/bep']);

const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function makeShim(prefix) {
  const baseShim = `const B=${JSON.stringify(prefix)},P=x=>{if(typeof x!=="string")return x;if(!x.startsWith("/")||x.startsWith("//")||x===B||x.startsWith(B+"/"))return x;return x==="/"?B+"/":B+x;};window.__KENG_BASE=B;window.__KENG_URL=P;const F=window.fetch.bind(window);window.fetch=(i,o)=>{if(typeof i==="string"&&/^\\/(api|internal|assets|fonts|vendor|img|audio)(\\/|$)|^\\/sso(\\?|$)/.test(i))i=P(i);else if(i instanceof URL&&i.origin===location.origin&&/^\\/(api|internal|assets|fonts|vendor|img|audio)(\\/|$)|^\\/sso(\\?|$)/.test(i.pathname))i=new URL(P(i.pathname)+i.search+i.hash,i.origin);return F(i,o);};`;
  const cleanUrlShim = SPA_PREFIXES.has(prefix)
    ? `const C=s=>{let p=String(s||"").split("?")[0];if(p.startsWith(B))p=p.slice(B.length);p=p.replace(/^#?\\/+/,"").replace(/\\/+$/,"").replace(/\\.html$/,"");return p;};`
      + `if(location.hash&&location.hash.startsWith("#/")){const h=location.hash.slice(2).replace(/^\\/+/,"");history.replaceState(null,"",h?B+"/"+h:B+"/");}`
      + `window.__KENG_PATH=()=>C(location.pathname);`
      + `window.__KENG_HASH=()=>{const p=C(location.pathname);return p?"#/"+p:"";};`
      + `window.__KENG_GO=(t,rep)=>{const raw=String(t||""),qi=raw.indexOf("?"),qs=qi>=0?raw.slice(qi):"",cl=C(raw),nx=(cl?B+"/"+cl:B+"/")+qs;if(location.pathname+location.search!==nx||location.hash){history[rep?"replaceState":"pushState"](null,"",nx);window.dispatchEvent(new Event("hashchange"));}};`
      + `addEventListener("popstate",()=>window.dispatchEvent(new Event("hashchange")));`
      + `document.addEventListener("click",e=>{if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;const a=e.target.closest&&e.target.closest("a[href]");if(!a||a.target||a.hasAttribute("download"))return;const h=a.getAttribute("href")||"";if(h.startsWith("#/")){e.preventDefault();window.__KENG_GO(h);return;}if((h===B||h.startsWith(B+"/"))&&!/^\\/(api|internal|assets|fonts|vendor|img|audio)(\\/|$)|^\\/(sso|sw\\.js)(\\?|$)|\\.(png|svg|html|webmanifest|js|css|xlsx|csv|pdf)(\\?|$)/i.test(h.slice(B.length)||"/")){e.preventDefault();window.__KENG_GO(h);}});`
    : '';
  return `<script>(()=>{${baseShim}${cleanUrlShim}})();</script>`;
}

function prefixPath(p, prefix) {
  if (!p || !p.startsWith('/') || p.startsWith('//')) return p;
  if (p.startsWith('/fonts/plus-jakarta-sans-')) return p; // font dùng chung toàn bộ 8 app
  if (p === prefix || p.startsWith(prefix + '/')) return p;
  return p === '/' ? prefix + '/' : prefix + p;
}

function shareCommonFonts(str, prefix) {
  const re = new RegExp(`${escRe(prefix)}/fonts/(plus-jakarta-sans-[^"'\\s)]+)`, 'g');
  return str.replace(re, '/fonts/$1');
}

function prefixHtml(raw, prefix) {
  let html = raw;
  // Rewrite hash links #/... -> Clean URL <prefix>/... cho 6 SPA app
  if (SPA_PREFIXES.has(prefix)) {
    html = html.replace(/\bhref=(["'])#\/([^"']*)\1/gi, (_, q, rest) => `href=${q}${prefix}/${rest}${q}`);
  }
  // Rewrite các thuộc tính URL gốc: href="/...", src="/...", data-href="/..."
  html = html.replace(/\b(href|src|data-href)=(["'])(\/(?!\/)[^"']*)\2/gi, (_, attr, q, val) => {
    return `${attr}=${q}${prefixPath(val, prefix)}${q}`;
  });
  // Gắn scope cho Service Worker
  html = html.replace(
    /navigator\.serviceWorker\.register\((["'])\/(?:[a-z0-9-]+\/)?sw\.js\1\)/gi,
    `navigator.serviceWorker.register("${prefix}/sw.js",{scope:"${prefix}/"})`,
  );
  // Chèn fetch/url shim ngay sau <meta charset=...> (hoặc <head>)
  const shim = makeShim(prefix);
  if (/<meta\s+charset=["']?utf-8["']?\s*\/?>/i.test(html)) {
    html = html.replace(/(<meta\s+charset=["']?utf-8["']?\s*\/?>)/i, `$1${shim}`);
  } else {
    html = html.replace(/(<head[^>]*>)/i, `$1${shim}`);
  }
  return html;
}

function prefixJs(raw, prefix) {
  let js = raw;
  // Static asset directories trong quotes hoặc url()
  js = js.replace(/(['"(])\/(assets|fonts|vendor|img|audio)\//g, `$1${prefix}/$2/`);
  // Root static icon/logo files trong quotes hoặc url()
  js = js.replace(/(['"(])\/(logo\.png|favicon\.svg|apple-touch-icon\.png|icon-[a-z0-9-]+\.png)/g, `$1${prefix}/$2`);
  // Thuộc tính src="/api/..." hoặc href="/api/..." trong template string HTML
  js = js.replace(/\b(src|href)=(["'])\/api\//g, `$1=$2${prefix}/api/`);
  // Speculation rules (href_matches: "/*" | "/dang-nhap*" | "/api/*" | "/sso*" | "/internal/*" | "/")
  js = js.replace(/href_matches\s*:\s*(["'])(\/(?!\/)[^"']*)\1/g, (_, q, val) => {
    return `href_matches:${q}${prefixPath(val, prefix)}${q}`;
  });
  // Rewrite href="#/..." trong template string JS sang Clean URL <prefix>/... cho 6 SPA app
  if (SPA_PREFIXES.has(prefix)) {
    js = js.replace(/\bhref=(["'])#\//g, `href=$1${prefix}/`);
  }
  // Chặn double-prefix nếu có file đã prefix sẵn
  const dbl = new RegExp(`${escRe(prefix)}${escRe(prefix)}/`, 'g');
  js = js.replace(dbl, `${prefix}/`);
  return js;
}

function prefixCss(raw, prefix) {
  let css = raw;
  css = css.replace(/url\(\s*(['"]?)\/(fonts|img|audio|vendor|assets)\//gi, `url($1${prefix}/$2/`);
  css = css.replace(/url\(\s*(['"]?)\/(logo\.png|favicon\.svg|apple-touch-icon\.png|icon-[a-z0-9-]+\.png)/gi, `url($1${prefix}/$2`);
  return shareCommonFonts(css, prefix);
}

function prefixManifest(raw, prefix, fileName) {
  const m = JSON.parse(raw);
  if (prefix === '/tong' && fileName === 'manifest-dashboard.webmanifest') {
    m.id = '/tong/dashboard';
    m.start_url = '/tong/dashboard';
    m.scope = '/tong/dashboard';
  } else {
    m.id = `${prefix}/`;
    m.start_url = `${prefix}/`;
    m.scope = `${prefix}/`;
  }
  if (Array.isArray(m.icons)) {
    m.icons = m.icons.map(ic => ({ ...ic, src: prefixPath(ic.src, prefix) }));
  }
  if (Array.isArray(m.shortcuts)) {
    m.shortcuts = m.shortcuts.map(sc => ({
      ...sc,
      url: sc.url ? prefixPath(sc.url, prefix) : sc.url,
      icons: Array.isArray(sc.icons) ? sc.icons.map(ic => ({ ...ic, src: prefixPath(ic.src, prefix) })) : sc.icons,
    }));
  }
  return JSON.stringify(m, null, 2);
}

function prefixSw(raw, prefix) {
  let sw = raw;
  // Prefix mảng precache P=[...], AP=[...], KEEP=new Set([...])
  const mapArr = arrJson => {
    try {
      return JSON.stringify(JSON.parse(arrJson).map(u => prefixPath(u, prefix)));
    } catch {
      return arrJson;
    }
  };
  sw = sw.replace(/\b(P|AP)=(\[[^\]]*\])/g, (_, name, arrJson) => `${name}=${mapArr(arrJson)}`);
  sw = sw.replace(/\bKEEP=new Set\((\[[^\]]*\])\)/g, (_, arrJson) => `KEEP=new Set(${mapArr(arrJson)})`);
  // Prefix các đường dẫn kiểm tra trong sw.js
  for (const p of ['/api/', '/internal/', '/sso', '/sw.js', '/assets/', '/fonts/', '/vendor/', '/img/', '/audio/', '/favicon.svg', '/manifest.webmanifest', '/icon-', '/apple-touch-icon.png']) {
    sw = sw.replace(new RegExp(`'${escRe(p)}'`, 'g'), `'${prefix}${p}'`);
  }
  sw = sw.replace(/new Request\('\/',/g, `new Request('${prefix}/',`);
  sw = sw.replace(/\.put\('\/',/g, `.put('${prefix}/',`);
  sw = sw.replace(/match\('\/'\)/g, `match('${prefix}/')`);
  sw = sw.replace(/u==='\/'/g, `u==='${prefix}/'`);
  sw = sw.replace(/pathname==='\/'/g, `pathname==='${prefix}/'`);
  // Cho phép SW cache font dùng chung /fonts/* ở root
  sw = sw.replace(
    `p.startsWith('${prefix}/fonts/')`,
    `(p.startsWith('${prefix}/fonts/')||p.startsWith('/fonts/'))`,
  );
  // Nâng cấp kh/sw.js từ network-first 4s sang Stale-While-Revalidate (mở lại tức thì)
  if (prefix === '/kh') {
    sw = sw.replace(
      /if\(r\.mode==='navigate'\)\{e\.respondWith\(caches\.open\(SHELL\)\.then\(async ca=>\{[\s\S]*?\}\)\);\}/,
      `if(r.mode==='navigate'){e.respondWith(caches.open(SHELL).then(async ca=>{const hit=(await ca.match(r))||(await ca.match('/kh/'));const net=fetch(r,{cache:'no-cache'}).then(res=>{if(res.ok&&res.type==='basic'&&!res.redirected&&isHtml(res))ca.put('/kh/',res.clone());return res;}).catch(()=>hit);return hit||net;}));}`,
    );
  }
  // Nâng cấp nhansu/sw.js & nv/sw.js từ network-first sang Stale-While-Revalidate + bump cache v3
  if (prefix === '/nhansu' || prefix === '/nv') {
    sw = sw.replace(/PFX\+'v2-/g, "PFX+'v3-");
    sw = sw.replace(
      /if\(r\.mode==='navigate'\)\{e\.respondWith\(caches\.open\(C\)\.then\(async ca=>\{[\s\S]*?\}\)\);\}/,
      `if(r.mode==='navigate'){e.respondWith(caches.open(C).then(async ca=>{const hit=(await ca.match(r.url))||(await ca.match('${prefix}/'));const net=fetch(r.url,{cache:'no-cache'}).then(res=>{if(res.ok&&res.type==='basic'&&!res.redirected)ca.put(r.url,res.clone());return res;}).catch(()=>hit);return hit||net;}));}`,
    );
  }
  // Cho SPA app (tong, tc, kk, kh, nhansu, nv): fallback cache shell theo prefix để deep-link Clean URL luôn mở tức thì
  if (SPA_PREFIXES.has(prefix) && prefix !== '/kh' && prefix !== '/nhansu' && prefix !== '/nv') {
    sw = sw.replace(
      /if\(r\.mode==='navigate'\)\{e\.respondWith\(caches\.open\(C\)\.then\(async ca=>\{const hit=await ca\.match\(r\),net=fetch\(r,\{cache:'no-cache'\}\)\.then\(res=>\{if\(res\.ok&&res\.type==='basic'&&!res\.redirected\)ca\.put\(r,res\.clone\(\)\);return res;\}\)\.catch\(\(\)=>hit\);return hit\|\|net;\}\)\);\}/,
      `if(r.mode==='navigate'){const sk=(p==='${prefix}/dashboard'&&'${prefix}'==='/tong')?'/tong/dashboard.html':'${prefix}/';e.respondWith(caches.open(C).then(async ca=>{const hit=(await ca.match(r))||(await ca.match(sk));const net=fetch(r,{cache:'no-cache'}).then(res=>{if(res.ok&&res.type==='basic'&&!res.redirected)ca.put(sk,res.clone());return res;}).catch(()=>hit);return hit||net;}));}`,
    );
  }
  return sw;
}

function processSubDist(subDir, prefix) {
  const entries = readdirSync(subDir, { withFileTypes: true });
  for (const e of entries) {
    if (!e.isFile()) continue;
    const fp = join(subDir, e.name);
    if (e.name.endsWith('.html')) {
      writeFileSync(fp, prefixHtml(readFileSync(fp, 'utf8'), prefix), 'utf8');
    } else if (e.name.endsWith('.webmanifest')) {
      writeFileSync(fp, prefixManifest(readFileSync(fp, 'utf8'), prefix, e.name), 'utf8');
    } else if (e.name === 'sw.js') {
      writeFileSync(fp, prefixSw(readFileSync(fp, 'utf8'), prefix), 'utf8');
    }
  }
  const assetsDir = join(subDir, 'assets');
  if (existsSync(assetsDir)) {
    for (const e of readdirSync(assetsDir, { withFileTypes: true })) {
      if (!e.isFile()) continue;
      const fp = join(assetsDir, e.name);
      if (e.name.endsWith('.js')) {
        writeFileSync(fp, prefixJs(readFileSync(fp, 'utf8'), prefix), 'utf8');
      } else if (e.name.endsWith('.css')) {
        writeFileSync(fp, prefixCss(readFileSync(fp, 'utf8'), prefix), 'utf8');
      }
    }
  }
}

export function buildAll() {
  rmSync(DIST, { recursive: true, force: true });
  mkdirSync(DIST, { recursive: true });

  for (const t of TARGETS) {
    const appDir = resolve(__dirname, 'apps', t.app);
    console.log(`→ Build ${t.app} ${t.args.join(' ')} → dist/${t.dir}`);
    execFileSync(process.execPath, ['build.mjs', ...t.args], { cwd: appDir, stdio: 'inherit' });
    const outSub = join(DIST, t.dir);
    cpSync(join(appDir, 'dist'), outSub, { recursive: true });
    for (const meta of ['_routes.json', '_headers', 'robots.txt']) {
      rmSync(join(outSub, meta), { force: true });
    }
    processSubDist(outSub, t.prefix);
    // Dọn bản sao font Plus Jakarta Sans trùng lặp trong từng app con (dùng chung dist/fonts/)
    const subFonts = join(outSub, 'fonts');
    if (existsSync(subFonts)) {
      for (const f of readdirSync(subFonts)) {
        if (f.startsWith('plus-jakarta-sans-')) rmSync(join(subFonts, f), { force: true });
      }
    }
    rmSync(join(appDir, 'dist'), { recursive: true, force: true });
    rmSync(join(appDir, 'wrangler.toml'), { force: true });
  }

  // Tạo thư mục font dùng chung /fonts/ (cache immutable 1 năm cho cả 8 app)
  const sharedFontsOut = join(DIST, 'fonts');
  mkdirSync(sharedFontsOut, { recursive: true });
  const srcFonts = resolve(__dirname, 'apps', 'tong', 'public', 'fonts');
  for (const f of readdirSync(srcFonts)) {
    if (f.startsWith('plus-jakarta-sans-')) cpSync(join(srcFonts, f), join(sharedFontsOut, f));
  }

  // Tạo shell dự phòng ngoài prefix để Cloudflare Pages _redirects không bị loop khi rewrite Clean URL (0 Worker, 100% CDN)
  const spaDir = join(DIST, '_spa');
  for (const spa of ['tong', 'tc', 'kk', 'kh', 'nhansu', 'nv', 'menu', 'bep']) {
    const targetDir = join(spaDir, spa);
    mkdirSync(targetDir, { recursive: true });
    cpSync(join(DIST, spa, 'index.html'), join(targetDir, 'index.html'));
  }
  mkdirSync(join(spaDir, 'tong-dash'), { recursive: true });
  cpSync(join(DIST, 'tong', 'dashboard.html'), join(spaDir, 'tong-dash', 'index.html'));

  // Danh sách chính xác mọi Clean URL route của 6 SPA app (KHÔNG dùng wildcard /tong/* để khỏi đè file tĩnh .webmanifest, .js, .svg...)
  const SPA_ROUTES = {
    tong: ['trang', 'chi-nhanh', 'tai-khoan', 'quan-ly-cn', 'quan-tri', 'sao-luu'],
    tc: ['tong-quan', 'doanh-thu', 'chi-phi', 'chi-tieu', 'tien-mat-ck', 'bao-cao', 'so-du', 'phan-quyen'],
    kk: ['tong-quan', 'nhap-hang', 'can-nhap', 'kiem-kho', 'huy-hang', 'ton-kho', 'xuat-dung', 'san-pham', 'ton-dau', 'lich-su', 'kiem-ton'],
    kh: ['tong-quan', 'booking', 'feedback', 'thong-ke', 'cai-dat'],
    nhansu: ['tong-quan', 'duyet', 'xep-ca', 'bang-cong', 'bang-luong', 'nhan-vien', 'danh-gia', 'feedback-khach', 'gop-y', 'ca', 'cai-dat'],
    nv: ['trang-chu', 'dang-ky-ca', 'lich-ca', 'xin-duyet', 'danh-gia', 'feedback-khach', 'danh-gia-nhan-su', 'booking', 'gop-y'],
    bep: ['duyet', 'kds', 'bom', 'menu-ban'],
  };
  const redirectLines = [
    '/ /tong/ 302',
    '/tong/dashboard /_spa/tong-dash/ 200',
    '/menu/t/* /_spa/menu/ 200',
  ];
  for (const [spa, routes] of Object.entries(SPA_ROUTES)) {
    for (const r of routes) {
      redirectLines.push(`/${spa}/${r} /_spa/${spa}/ 200`);
    }
  }

  // Root Cloudflare Pages files
  writeFileSync(join(DIST, 'robots.txt'), 'User-agent: *\nDisallow: /\n', 'utf8');
  writeFileSync(join(DIST, '_redirects'), redirectLines.join('\n') + '\n', 'utf8');
  writeFileSync(join(DIST, '_routes.json'), JSON.stringify({
    version: 1,
    include: [
      '/tong/api/*', '/tong/sso',
      '/tc/api/*', '/tc/internal/*', '/tc/sso',
      '/kk/api/*', '/kk/internal/*', '/kk/sso',
      '/kh/api/*', '/kh/internal/*', '/kh/sso',
      '/nhansu/api/*', '/nhansu/internal/*', '/nhansu/sso',
      '/nv/api/*',
      '/tong-kho/api/*', '/tong-kho/internal/*', '/tong-kho/sso',
      '/order/api/*',
      '/menu/api/*',
      '/bep/api/*',
    ],
    exclude: [],
  }, null, 2), 'utf8');

  // Cloudflare Pages _headers KHÔNG hỗ trợ wildcard ở giữa (/*/assets/*),
  // nên sinh rõ từng prefix /<dir>/... để asset có hash được cache 1 năm immutable.
  const perPrefixHeaders = TARGETS.map(t => `/${t.dir}/assets/*
  Cache-Control: public, max-age=31536000, immutable
/${t.dir}/fonts/*
  Cache-Control: public, max-age=31536000, immutable
/${t.dir}/vendor/*
  Cache-Control: public, max-age=2592000
/${t.dir}/img/*
  Cache-Control: public, max-age=2592000
/${t.dir}/audio/*
  Cache-Control: public, max-age=2592000
/${t.dir}/logo.png
  Cache-Control: public, max-age=2592000
/${t.dir}/favicon.svg
  Cache-Control: public, max-age=2592000
/${t.dir}/apple-touch-icon.png
  Cache-Control: public, max-age=2592000
/${t.dir}/icon-*.png
  Cache-Control: public, max-age=2592000
/${t.dir}/sw.js
  Cache-Control: no-cache
/${t.dir}/*.html
  Cache-Control: public, max-age=0, must-revalidate
/${t.dir}/
  Cache-Control: public, max-age=0, must-revalidate`).join('\n');

  writeFileSync(join(DIST, '_headers'), `/*
  X-Robots-Tag: noindex, nofollow
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()
/nhansu/*
  ! Permissions-Policy
  Permissions-Policy: camera=(), microphone=(), geolocation=(self), payment=()
/nv/*
  ! Permissions-Policy
  Permissions-Policy: camera=(), microphone=(), geolocation=(self), payment=()
/tong-kho/*
  ! Permissions-Policy
  Permissions-Policy: camera=(self), microphone=(), geolocation=(), payment=()
/fonts/*
  Cache-Control: public, max-age=31536000, immutable
${perPrefixHeaders}
`, 'utf8');

  const cfHost = (process.env.CF_PAGES_URL || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  const hostMatch = /\.([a-z0-9-]+)\.pages\.dev$/i.exec(cfHost);
  const projectName = process.env.CF_PAGES_PROJECT_NAME || hostMatch?.[1] || 'kengbbq';
  writeFileSync(resolve(__dirname, 'wrangler.toml'), `# Tạo tự động bởi build.mjs (không sửa tay, không đưa lên GitHub)
name = "${projectName}"
pages_build_output_dir = "dist"
compatibility_date = "2026-04-01"
compatibility_flags = ["nodejs_compat"]

# Chạy Worker gần Supabase Singapore
[placement]
mode = "smart"

# Hyperdrive dùng chung với hệ thống hiện tại
[[hyperdrive]]
binding = "HYPERDRIVE"
id = "070088671a13463d8c348a61fa56b50b"
`, 'utf8');

  console.log('✓ Hoàn tất build hợp nhất 8 phân hệ vào dist/');
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) buildAll();
