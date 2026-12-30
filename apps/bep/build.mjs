// Build script cho /menu (guest) và /bep (admin/KDS/BOM).
// Chạy bởi root build.mjs: node build.mjs menu | node build.mjs bep
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const __dirname = dirname(fileURLToPath(import.meta.url));
const mode = process.argv[2] === 'menu' ? 'menu' : 'bep';
const DIST = resolve(__dirname, 'dist');

rmSync(DIST, { recursive: true, force: true });
mkdirSync(join(DIST, 'assets'), { recursive: true });

const hash8 = buf => createHash('sha256').update(buf).digest('hex').slice(0, 8);

const jsEntry = join(__dirname, 'src/client', mode === 'menu' ? 'menu.js' : 'bep.js');
const cssEntry = join(__dirname, 'src/client', mode === 'menu' ? 'menu.css' : 'bep.css');

const jsOut = await build({
  entryPoints: [jsEntry],
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
  write: false,
});
const jsBytes = jsOut.outputFiles[0].contents;
const jsName = `${mode}-${hash8(jsBytes)}.js`;
writeFileSync(join(DIST, 'assets', jsName), jsBytes);

const cssOut = await build({
  entryPoints: [cssEntry],
  bundle: true,
  minify: true,
  target: 'es2022',
  external: ['/fonts/*'],
  write: false,
});
const cssBytes = cssOut.outputFiles[0].contents;
const cssName = `${mode}-${hash8(cssBytes)}.css`;
writeFileSync(join(DIST, 'assets', cssName), cssBytes);

const title = mode === 'menu' ? 'Kẻng BBQ — Thực đơn & Đặt món' : 'Kẻng BBQ — Duyệt đơn, Bếp KDS & BOM';
const themeColor = mode === 'menu' ? '#0E0D0C' : '#1C1917';
const bgColor = mode === 'menu' ? '#0E0D0C' : '#141210';
const shortName = mode === 'menu' ? 'Kẻng Menu' : 'Kẻng Bếp';

const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect width="128" height="128" rx="28" fill="${themeColor}"/><path d="M64 26L98 92H30L64 26Z" fill="none" stroke="#FAF6F1" stroke-width="7" stroke-linejoin="round"/><path d="M64 52c8 10 12 18 12 24a12 12 0 1 1-24 0c0-6 4-14 12-24Z" fill="#FAF6F1"/></svg>`;
writeFileSync(join(DIST, 'favicon.svg'), iconSvg, 'utf8');

const manifest = {
  id: '/',
  name: title,
  short_name: shortName,
  start_url: '/',
  scope: '/',
  display: 'standalone',
  background_color: bgColor,
  theme_color: themeColor,
  icons: [{ src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }],
};
writeFileSync(join(DIST, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2), 'utf8');

const swCode = `const C='keng-${mode}-v18';
const isHtml=r=>(r.headers.get('content-type')||'').includes('text/html');
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('keng-${mode}-')&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const p=new URL(r.url).pathname;
  if(p.includes('/api/'))return;
  if(r.mode==='navigate'){
    e.respondWith(caches.open(C).then(async ca=>{
      try{
        const res=await fetch(r,{cache:'no-cache'});
        if(res.ok&&res.type==='basic'&&!res.redirected&&isHtml(res))ca.put('/',res.clone());
        return res;
      }catch{
        return (await ca.match(r))||(await ca.match('/'));
      }
    }));
    return;
  }
  if(p.includes('/assets/')||p.includes('/img/')||p.includes('/fonts/')){
    e.respondWith(caches.open(C).then(async ca=>{
      const hit=await ca.match(r);if(hit)return hit;
      const res=await fetch(r);if(res.ok&&res.type==='basic')ca.put(r,res.clone());return res;
    }));
  }
});`;
writeFileSync(join(DIST, 'sw.js'), swCode, 'utf8');

if (mode === 'menu' && existsSync(join(__dirname, 'public/img'))) {
  cpSync(join(__dirname, 'public/img'), join(DIST, 'img'), { recursive: true });
}
if (mode === 'menu' && existsSync(join(__dirname, 'public/fonts'))) {
  cpSync(join(__dirname, 'public/fonts'), join(DIST, 'fonts'), { recursive: true });
}

const html = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,maximum-scale=1">
<meta name="theme-color" content="${themeColor}">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="${mode === 'menu' ? 'default' : 'black-translucent'}">
<title>${title}</title>
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="preload" href="/fonts/plus-jakarta-sans-vietnamese-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
${mode === 'menu' ? '<link rel="preload" href="/fonts/playfair-display-vietnamese-wght-normal.woff2" as="font" type="font/woff2" crossorigin>\n<link rel="preload" href="/fonts/playfair-display-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>' : ''}
<link rel="stylesheet" href="/assets/${cssName}">
</head>
<body>
<div id="app"></div>
<script type="module" src="/assets/${jsName}"></script>
<script>if('serviceWorker' in navigator){addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));}</script>
</body>
</html>`;
writeFileSync(join(DIST, 'index.html'), html, 'utf8');
console.log(`  Built ${mode}: assets/${jsName}, assets/${cssName}`);
