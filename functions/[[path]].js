// Cloudflare Pages Functions: chỉ các đường /api/* đi qua đây (xem build.mjs → _routes.json). Bí mật (SYNC_SECRET) đặt trên Cloudflare, không để trong code.
import { handle } from '../src/cloud/hub.js';
import { connectPostgres, readCache } from '../src/cloud/pg.js';

export async function onRequest({ request, env, waitUntil }) {
  const url = env.HYPERDRIVE?.connectionString || env.DATABASE_URL;
  if (!url) return Response.json({ error: 'Chưa cấu hình kết nối database (Hyperdrive hoặc DATABASE_URL)' }, { status: 500 });
  const { db: raw, close } = connectPostgres(url, { ssl: !env.HYPERDRIVE }), db = request.method === 'GET' ? readCache(raw) : raw;
  try { return await handle(request, { env, db, assets: r => env.ASSETS.fetch(r) }); } finally { waitUntil(close()); }
}
