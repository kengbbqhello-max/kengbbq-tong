// Unified Gateway: gộp 100% code 6 repo GitHub (8 phân hệ) vào 1 Cloudflare Pages Worker duy nhất.
// - 0 HTTP hop giữa các phân hệ (mọi gọi /internal/* chạy thẳng trong RAM qua internalFetch, dùng chung 1 db pool).
// - Giữ nguyên 100% cookie riêng từng phân hệ (sid_hub, sid_tc, sid_kk, sid_kh, sid_admin, sid_staff, sid, ksid).
// - Không đụng globalThis.fetch nên an toàn tuyệt đối khi nhiều request chạy song song.
import { handle as hubHandle } from '../apps/tong/src/cloud/hub.js';
import { SITES as HUB_SITES } from '../apps/tong/src/cloud/sites.js';
import { createApp as createTcApp } from '../apps/taichinh/src/cloud/app.js';
import { createApp as createKkApp } from '../apps/kiemkho/src/cloud/app.js';
import { createApp as createKhApp } from '../apps/khachhang/src/cloud/app.js';
import { createApp as createNvApp } from '../apps/nhansu/src/cloud/app.js';
import { handle as orderHandle } from '../apps/order/src/cloud/handler.js';
import { createBepApp } from '../apps/bep/src/cloud/app.js';

export const INTERNAL_ORIGIN = 'https://internal.keng.local';

// Sắp xếp prefix dài trước để khớp chính xác nhất
export const MOUNTS = [
  { prefix: '/tong-kho', id: 'kho',       app: 'order',     mode: 'admin' },
  { prefix: '/nhansu',   id: 'nhansu',    app: 'nhansu',    mode: 'admin' },
  { prefix: '/order',    id: 'order',     app: 'order',     mode: 'shop'  },
  { prefix: '/tong',     id: 'tong',      app: 'tong',      mode: 'hub'   },
  { prefix: '/menu',     id: 'menu',      app: 'bep',       mode: 'guest' },
  { prefix: '/bep',      id: 'bep',       app: 'bep',       mode: 'admin' },
  { prefix: '/tc',       id: 'taichinh',  app: 'taichinh',  mode: 'app'   },
  { prefix: '/kk',       id: 'kiemkho',   app: 'kiemkho',   mode: 'app'   },
  { prefix: '/kh',       id: 'khachhang', app: 'khachhang', mode: 'app'   },
  { prefix: '/nv',       id: 'nv',        app: 'nhansu',    mode: 'staff' },
];

const SITE_PREFIX = {
  kho: '/tong-kho',
  nhansu: '/nhansu',
  khachhang: '/kh',
  kiemkho: '/kk',
  taichinh: '/tc',
};

function findMount(pathname) {
  for (const m of MOUNTS) {
    if (pathname === m.prefix || pathname.startsWith(m.prefix + '/')) return m;
  }
  return null;
}

function stripPrefixRequest(request, prefix) {
  const url = new URL(request.url);
  const subPath = url.pathname === prefix ? '/' : (url.pathname.slice(prefix.length) || '/');
  const nextUrl = `${url.origin}${subPath}${url.search}`;
  const init = { method: request.method, headers: request.headers };
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    init.body = request.body;
    init.duplex = 'half';
  }
  return new Request(nextUrl, init);
}

function wrapPrefixedAssets(assets, prefix) {
  if (typeof assets !== 'function') return null;
  return req => {
    const u = new URL(req.url);
    const p = u.pathname === '/' ? '/index.html' : u.pathname;
    const mapped = p.startsWith(prefix + '/') ? p : prefix + (p.startsWith('/') ? p : '/' + p);
    const nextUrl = new URL(mapped + u.search, u.origin);
    return assets(new Request(nextUrl, { method: req.method, headers: req.headers }));
  };
}

function prefixLocation(loc, prefix) {
  if (!loc || !loc.startsWith('/') || loc.startsWith('//')) return loc;
  if (loc === prefix || loc.startsWith(prefix + '/')) return loc;
  return loc === '/' ? `${prefix}/` : `${prefix}${loc}`;
}

async function rewriteMountResponse(res, prefix, isSsoPath) {
  const status = res.status;
  const headers = new Headers(res.headers);

  if (status >= 300 && status < 400) {
    const loc = headers.get('Location');
    if (loc) headers.set('Location', prefixLocation(loc, prefix));
    return new Response(res.body, { status, statusText: res.statusText, headers });
  }

  if (isSsoPath && status === 200 && (headers.get('Content-Type') || '').includes('text/html')) {
    const html = await res.text();
    const rewritten = html.replace(
      /history\.replaceState\(null,\s*"",\s*"(\/[^"]*)"\)/g,
      (_, target) => `history.replaceState(null,"","${prefixLocation(target, prefix)}")`,
    );
    return new Response(rewritten, { status, statusText: res.statusText, headers });
  }

  return res;
}

export function createUnifiedApp(env = {}) {
  const syncSecret = env.SYNC_SECRET || '';
  const sessionSecret = env.SESSION_SECRET || syncSecret;
  const directPg = env.DIRECT_PG !== '0';
  const demo = env.DEMO === '1';

  let tcApp = null;
  let kkApp = null;
  let khApp = null;
  let nvStaffApp = null;
  let bepApp = null;
  const getBep = () => (bepApp ??= createBepApp({ syncSecret, sessionSecret }));
  const nvAdminByOrigin = new Map();
  const orderCacheByOrigin = new Map();

  const getTc = () => (tcApp ??= createTcApp({
    demo, syncSecret, sessionSecret,
    khoUrl: `${INTERNAL_ORIGIN}/kk`,
    khoTongUrl: `${INTERNAL_ORIGIN}/tong-kho`,
    directPg,
  }));

  const getKk = () => (kkApp ??= createKkApp({
    demo, syncSecret, sessionSecret,
    khoUrl: `${INTERNAL_ORIGIN}/tong-kho`,
    directPg,
  }));

  const getKh = () => (khApp ??= createKhApp({
    demo, syncSecret, sessionSecret,
    nvUrl: `${INTERNAL_ORIGIN}/nhansu`,
    sheetText: env.SHEET_TEXT,
    directPg,
  }));

  const getNvAdmin = origin => {
    let a = nvAdminByOrigin.get(origin);
    if (!a) {
      a = createNvApp({
        demo, syncSecret, sessionSecret, site: 'admin',
        staffUrl: `${origin}/nv`,
        khUrl: `${INTERNAL_ORIGIN}/kh`,
        directPg,
      });
      if (nvAdminByOrigin.size > 4) nvAdminByOrigin.clear();
      nvAdminByOrigin.set(origin, a);
    }
    return a;
  };

  const getNvStaff = () => (nvStaffApp ??= createNvApp({
    demo, syncSecret, sessionSecret, site: 'staff',
    khUrl: `${INTERNAL_ORIGIN}/kh`,
    directPg,
  }));

  const getOrderCache = origin => {
    let c = orderCacheByOrigin.get(origin);
    if (!c) {
      c = new Map();
      if (orderCacheByOrigin.size > 4) orderCacheByOrigin.clear();
      orderCacheByOrigin.set(origin, c);
    }
    return c;
  };

  const buildHubSites = origin => HUB_SITES.map(s => {
    const pfx = SITE_PREFIX[s.id];
    if (!pfx) return s;
    const out = { ...s, url: `${origin}${pfx}` };
    if (s.summary_url) out.summary_url = `${INTERNAL_ORIGIN}${pfx}`;
    if (s.sync_url) out.sync_url = `${INTERNAL_ORIGIN}${pfx}`;
    return out;
  });

  async function dispatchMounted(mount, strippedReq, ctx, origin) {
    const { db, assets, waitUntil, internalFetch } = ctx;
    const prefixedAssets = wrapPrefixedAssets(assets, mount.prefix);
    const subUrl = new URL(strippedReq.url);
    const isSso = subUrl.pathname === '/sso';
    let res;

    switch (mount.app) {
      case 'tong': {
        res = await hubHandle(strippedReq, {
          env, db, assets: prefixedAssets, waitUntil,
          sites: buildHubSites(origin),
          fetcher: internalFetch,
        });
        break;
      }
      case 'taichinh':
        res = await getTc().handle(strippedReq, { db, assets: prefixedAssets, waitUntil, fetchFn: internalFetch });
        break;
      case 'kiemkho':
        res = await getKk().handle(strippedReq, { db, assets: prefixedAssets, waitUntil, fetchFn: internalFetch });
        break;
      case 'khachhang':
        res = await getKh().handle(strippedReq, { db, assets: prefixedAssets, waitUntil, fetchFn: internalFetch });
        break;
      case 'nhansu':
        res = mount.mode === 'staff'
          ? await getNvStaff().handle(strippedReq, { db, assets: prefixedAssets, waitUntil, fetchFn: internalFetch })
          : await getNvAdmin(origin).handle(strippedReq, { db, assets: prefixedAssets, waitUntil, fetchFn: internalFetch });
        break;
      case 'order': {
        const orderEnv = {
          ...env,
          APP_MODE: mount.mode,
          KIEMKHO_URL: `${INTERNAL_ORIGIN}/kk`,
          SHOP_URL: `${origin}/order`,
        };
        res = await orderHandle(strippedReq, {
          env: orderEnv, db, assets: prefixedAssets,
          cache: getOrderCache(origin),
          waitUntil, fetchFn: internalFetch,
        });
        break;
      }
      case 'bep':
        res = await getBep().handle(strippedReq, { db, assets: prefixedAssets, waitUntil }, mount.mode);
        break;
      default:
        return new Response('Not found', { status: 404 });
    }
    return rewriteMountResponse(res, mount.prefix, isSso);
  }

  return {
    async handle(request, { db, assets = null, waitUntil = null, externalFetch = fetch } = {}) {
      const url = new URL(request.url);
      const origin = env.APP_ORIGIN || url.origin;

      // Trang gốc -> chuyển về Kẻng BBQ Tổng
      if (url.pathname === '/') {
        return new Response(null, { status: 302, headers: { Location: '/tong/', 'Cache-Control': 'no-store' } });
      }

      const mount = findMount(url.pathname);
      if (!mount) {
        return typeof assets === 'function' ? assets(request) : new Response('Không tìm thấy', { status: 404 });
      }

      // Chuẩn hóa đường dẫn không có dấu "/" cuối cho các yêu cầu trình duyệt (giữ đúng PWA scope)
      if (url.pathname === mount.prefix && (request.method === 'GET' || request.method === 'HEAD')) {
        return new Response(null, {
          status: 302,
          headers: { Location: `${mount.prefix}/${url.search}`, 'Cache-Control': 'no-store' },
        });
      }

      // Shortcut Dashboard Tổng PWA (/tong/dashboard -> /tong/dashboard.html)
      if (url.pathname === '/tong/dashboard' && (request.method === 'GET' || request.method === 'HEAD')) {
        if (typeof assets === 'function') {
          return assets(new Request(new URL('/tong/dashboard.html' + url.search, url.origin), { method: request.method, headers: request.headers }));
        }
      }

      const ctx = { db, assets, waitUntil, internalFetch: null };
      ctx.internalFetch = async (input, init) => {
        const reqUrl = typeof input === 'string' ? input : (input instanceof URL ? input.href : input.url);
        if (reqUrl.startsWith(INTERNAL_ORIGIN + '/')) {
          const iUrl = new URL(reqUrl);
          const iMount = findMount(iUrl.pathname);
          if (!iMount) return Response.json({ error: 'Internal route not found' }, { status: 404 });
          const reqObj = input instanceof Request ? input : new Request(reqUrl, init);
          const stripped = stripPrefixRequest(reqObj, iMount.prefix);
          return dispatchMounted(iMount, stripped, ctx, origin);
        }
        return externalFetch(input, init);
      };

      const stripped = stripPrefixRequest(request, mount.prefix);
      return dispatchMounted(mount, stripped, ctx, origin);
    },
  };
}
