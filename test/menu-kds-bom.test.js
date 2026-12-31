// Kiểm thử E2E luồng mMenu: Khách quét QR xem Menu -> Đặt món (Duyệt 1 chạm / Đẩy thẳng) -> Bếp KDS bung Combo -> Tính tồn kho BOM & Hoàn kho khi hủy -> Gọi NV.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { initDemoDb } from '../demo.mjs';
import { createUnifiedApp } from '../src/gateway.js';

const ORIGIN = 'https://kengbbq.pages.dev';
const env = { SYNC_SECRET: 'test-sync', SESSION_SECRET: 'test-sess', DIRECT_PG: '1', SHEET_TEXT: '' };

let pg, db, app, staffCookie = '';

async function req(method, path, { body, cookie = '' } = {}) {
  const headers = new Headers();
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  if (cookie) headers.set('Cookie', cookie);
  return app.handle(new Request(ORIGIN + path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  }), { db, assets: () => new Response('ok', { status: 200 }), waitUntil: p => Promise.resolve(p).catch(() => {}) });
}

before(async () => {
  ({ pg, db } = await initDemoDb());
  app = createUnifiedApp(env);
  const login = await req('POST', '/bep/api/auth/login', { body: { username: 'tong', password: 'demo1234' } });
  assert.equal(login.status, 200);
  staffCookie = (login.headers.getSetCookie?.() || []).map(c => c.split(';')[0]).join('; ');
  assert.ok(staffCookie.includes('sid_bep='));
});

after(async () => {
  if (pg) await pg.close();
});

test('menu guest tải đủ 156 món / 8 Combo + modifier & upsell', async () => {
  const res = await req('GET', '/menu/api/table/cn1-b01');
  assert.equal(res.status, 200);
  const d = await res.json();
  assert.equal(d.table.qr_token, 'cn1-b01');
  assert.equal(d.menu.items.length, 156);
  const combo = d.menu.items.find(it => it.slug === 'combo-169k');
  assert.ok(combo?.is_combo);
  assert.ok(combo.modifier_groups.length > 0);
  assert.ok(combo.upsell_slugs.length > 0);
});

test('luồng duyệt 1 chạm (kiểu mMenu) -> bung Combo KDS -> trừ tồn BOM -> hủy món tự hoàn BOM', async () => {
  const mRes = await req('GET', '/menu/api/table/cn1-b01');
  const mData = await mRes.json();
  const combo = mData.menu.items.find(it => it.slug === 'combo-169k');
  const variantId = combo.variants[0].id;

  // Tồn kho BOM ban đầu của Ba chỉ heo (10 + 5 = 15 kg)
  const stock0 = await (await req('GET', '/bep/api/bom/stock?branch_id=1', { cookie: staffCookie })).json();
  const pork0 = stock0.items.find(x => x.code === 'NL-BA-CHI-HEO');
  assert.equal(pork0.kk_avail_qty, 15);
  assert.equal(pork0.bom_used_today, 0);

  // Khách gửi đơn (mặc định require_approval = true -> cho_duyet, chưa trừ BOM)
  const ordRes = await req('POST', '/menu/api/table/cn1-b01/order', {
    body: { items: [{ variant_id: variantId, qty: 2, modifiers: ['Ít cay', 'Thêm sốt phô mai'] }], note: 'Ra nhanh' },
  });
  assert.equal(ordRes.status, 201);
  const ord = await ordRes.json();
  assert.equal(ord.approval_status, 'cho_duyet');

  const stockPending = await (await req('GET', '/bep/api/bom/stock?branch_id=1', { cookie: staffCookie })).json();
  assert.equal(stockPending.items.find(x => x.code === 'NL-BA-CHI-HEO').bom_used_today, 0);

  // Nhân viên duyệt 1 chạm -> đẩy bếp + bung 7 dòng con Combo + trừ BOM (2 * 0.18 * 1.05 = 0.378 kg)
  const appRes = await req('POST', `/bep/api/rounds/${ord.round_id}/approve`, { cookie: staffCookie });
  assert.equal(appRes.status, 200);

  const kds = await (await req('GET', '/bep/api/kds/queue?branch_id=1', { cookie: staffCookie })).json();
  assert.equal(kds.items.length, 7, 'Combo 169K phải bung đủ 7 món con ra trạm bếp');
  assert.ok(kds.counts.bep_nuong > 0 && kds.counts.bep_nong > 0);

  const stockAfter = await (await req('GET', '/bep/api/bom/stock?branch_id=1', { cookie: staffCookie })).json();
  const porkAfter = stockAfter.items.find(x => x.code === 'NL-BA-CHI-HEO');
  assert.ok(Math.abs(porkAfter.bom_used_today - 0.378) < 0.002, `Expected 0.378 kg, got ${porkAfter.bom_used_today}`);
  assert.ok(Math.abs(porkAfter.est_remaining_qty - 14.622) < 0.002);

  // Chuyển trạng thái KDS (moi -> dang_lam -> da_len)
  const firstChild = kds.items[0];
  const stRes = await req('PATCH', `/bep/api/kds/items/${firstChild.id}/status`, { cookie: staffCookie, body: { status: 'dang_lam' } });
  assert.equal(stRes.status, 200);
  const parentRow = await db.get('SELECT kds_status FROM bep_order_items WHERE id = ?', firstChild.parent_order_item_id);
  assert.equal(parentRow.kds_status, 'dang_lam');

  // Hủy dòng cha Combo -> hủy hết dòng con + tự hoàn toàn bộ BOM
  const cRes = await req('POST', `/bep/api/kds/items/${firstChild.parent_order_item_id}/cancel`, {
    cookie: staffCookie,
    body: { reason: 'Khách đổi món' },
  });
  assert.equal(cRes.status, 200);
  const stockRestored = await (await req('GET', '/bep/api/bom/stock?branch_id=1', { cookie: staffCookie })).json();
  assert.equal(stockRestored.items.find(x => x.code === 'NL-BA-CHI-HEO').bom_used_today, 0);
});

test('chế độ đẩy thẳng bếp + gọi nhân viên (Đổi vỉ) + báo hết món real-time', async () => {
  // Tắt require_approval -> đẩy thẳng bếp
  const sRes = await req('PUT', '/bep/api/settings', { cookie: staffCookie, body: { require_approval: false } });
  assert.equal(sRes.status, 200);

  const mData = await (await req('GET', '/menu/api/table/cn1-b02')).json();
  const pepsi = mData.menu.items.find(it => it.slug === 'pepsi');
  const ordRes = await req('POST', '/menu/api/table/cn1-b02/order', {
    body: { items: [{ variant_id: pepsi.variants[0].id, qty: 2 }] },
  });
  assert.equal(ordRes.status, 201);
  const ord = await ordRes.json();
  assert.equal(ord.approval_status, 'da_duyet');

  // Gọi nhân viên đổi vỉ nướng
  const callRes = await req('POST', '/menu/api/table/cn1-b02/call', { body: { call_type: 'doi_vi' } });
  assert.equal(callRes.status, 201);
  const ov = await (await req('GET', '/bep/api/overview?branch_id=1', { cookie: staffCookie })).json();
  assert.ok(ov.open_calls.some(c => c.call_type === 'doi_vi'));

  // Xử lý xong yêu cầu
  const callId = ov.open_calls.find(c => c.call_type === 'doi_vi').id;
  assert.equal((await req('POST', `/bep/api/calls/${callId}/resolve`, { cookie: staffCookie })).status, 200);

  // Báo hết món -> khách không đặt được nữa
  await req('PATCH', `/bep/api/menu-manage/items/${pepsi.id}/stock`, { cookie: staffCookie, body: { in_stock: false } });
  const blocked = await req('POST', '/menu/api/table/cn1-b02/order', { body: { items: [{ variant_id: pepsi.variants[0].id, qty: 1 }] } });
  assert.equal(blocked.status, 409);

  // Đối chiếu hao hụt BOM vs kk_closes
  const varRes = await (await req('GET', '/bep/api/bom/variance?branch_id=1', { cookie: staffCookie })).json();
  assert.equal(varRes.kk_closes_connected, true);
  assert.ok(varRes.rows.length > 0);
});

test('overview trả về all_tables cho Sơ đồ bàn và batch-status cập nhật KDS theo mẻ', async () => {
  const ov = await (await req('GET', '/bep/api/overview?branch_id=1', { cookie: staffCookie })).json();
  assert.ok(Array.isArray(ov.all_tables));
  assert.equal(ov.all_tables.length, 8);
  const b02 = ov.all_tables.find(t => t.qr_token === 'cn1-b02');
  assert.ok(b02);
  assert.equal(b02.session_status, 'open');
  assert.equal(b02.open_calls_count, 0);

  // Mở lại chế độ đẩy thẳng và đặt 2 món mới để test batch-status
  const mData = await (await req('GET', '/menu/api/table/cn1-b03')).json();
  const combo = mData.menu.items.find(it => it.slug === 'combo-169k');
  const ord = await (await req('POST', '/menu/api/table/cn1-b03/order', {
    body: { items: [{ variant_id: combo.variants[0].id, qty: 1 }] },
  })).json();
  assert.equal(ord.approval_status, 'da_duyet');

  const kds = await (await req('GET', '/bep/api/kds/queue?branch_id=1&station=bep_nuong', { cookie: staffCookie })).json();
  const targetIds = kds.items.slice(0, 2).map(x => x.id);
  const parentId = kds.items[0].parent_order_item_id;
  assert.ok(targetIds.length >= 2);

  const bRes = await req('POST', '/bep/api/kds/items/batch-status', {
    cookie: staffCookie,
    body: { ids: targetIds, status: 'dang_lam' },
  });
  assert.equal(bRes.status, 200);
  const bd = await bRes.json();
  assert.equal(bd.updated_count, targetIds.length);
  const pRow = await db.get('SELECT kds_status FROM bep_order_items WHERE id = ?', parentId);
  assert.equal(pRow.kds_status, 'dang_lam');
});

test('đánh giá 5 sao tại bàn (bep_feedback) chấp nhận 1–5 và chặn ngoài phạm vi', async () => {
  const bad = await req('POST', '/menu/api/table/cn1-b01/feedback', { body: { rating: 6, comment: 'invalid' } });
  assert.equal(bad.status, 400);
  const ok = await req('POST', '/menu/api/table/cn1-b01/feedback', { body: { rating: 5, comment: 'Nướng ngon, đổi vỉ nhanh!' } });
  assert.equal(ok.status, 201);
  const d = await ok.json();
  assert.equal(d.feedback.rating, 5);
  assert.equal(d.feedback.comment, 'Nướng ngon, đổi vỉ nhanh!');
});

test('Fresh KDS Hold/Fire theo trạm (Lẩu), Bump cả phiếu và Recall hoàn tác', async () => {
  const mData = await (await req('GET', '/menu/api/table/cn1-b04')).json();
  const combo359 = mData.menu.items.find(it => it.slug === 'combo-359k');
  assert.ok(combo359);
  const ord = await (await req('POST', '/menu/api/table/cn1-b04/order', {
    body: { items: [{ variant_id: combo359.variants[0].id, qty: 1 }] },
  })).json();
  assert.equal(ord.approval_status, 'da_duyet');

  // Hold riêng trạm Lẩu
  const holdRes = await req('POST', `/bep/api/kds/rounds/${ord.round_id}/hold`, {
    cookie: staffCookie,
    body: { hold: true, station: 'bep_lau' },
  });
  assert.equal(holdRes.status, 200);
  const hd = await holdRes.json();
  assert.ok(hd.updated_count >= 1);

  const qHeld = await (await req('GET', '/bep/api/kds/queue?branch_id=1', { cookie: staffCookie })).json();
  assert.ok(qHeld.held_count >= 1);
  const heldLau = qHeld.items.filter(x => x.round_id === ord.round_id && x.station === 'bep_lau');
  assert.ok(heldLau.length >= 1 && heldLau.every(x => x.is_held === true));

  // Fire lại trạm Lẩu
  const fireRes = await req('POST', `/bep/api/kds/rounds/${ord.round_id}/hold`, {
    cookie: staffCookie,
    body: { hold: false, station: 'bep_lau' },
  });
  assert.equal(fireRes.status, 200);
  const qFired = await (await req('GET', '/bep/api/kds/queue?branch_id=1', { cookie: staffCookie })).json();
  const firedLau = qFired.items.filter(x => x.round_id === ord.round_id && x.station === 'bep_lau');
  assert.ok(firedLau.length >= 1 && firedLau.every(x => x.is_held === false && x.fired_at));

  // Bump cả phiếu qua batch-status
  const roundItemIds = qFired.items.filter(x => x.round_id === ord.round_id).map(x => x.id);
  const bump = await req('POST', '/bep/api/kds/items/batch-status', {
    cookie: staffCookie,
    body: { ids: roundItemIds, status: 'da_len' },
  });
  assert.equal(bump.status, 200);

  // Kiểm tra Recall list & Metrics
  const qAfterBump = await (await req('GET', '/bep/api/kds/queue?branch_id=1', { cookie: staffCookie })).json();
  assert.ok(qAfterBump.metrics.completed_today >= roundItemIds.length);
  const rec = await (await req('GET', '/bep/api/kds/recall?branch_id=1', { cookie: staffCookie })).json();
  assert.ok(rec.rounds.some(r => r.round_id === ord.round_id));

  // Recall lại phiếu về bếp
  const recPost = await req('POST', `/bep/api/kds/rounds/${ord.round_id}/recall`, { cookie: staffCookie });
  assert.equal(recPost.status, 200);
  const rp = await recPost.json();
  assert.equal(rp.recalled_count, roundItemIds.length);

  const qRecalled = await (await req('GET', '/bep/api/kds/queue?branch_id=1', { cookie: staffCookie })).json();
  const backItems = qRecalled.items.filter(x => x.round_id === ord.round_id);
  assert.equal(backItems.length, roundItemIds.length);
  assert.ok(backItems.every(x => x.kds_status === 'dang_lam'));
});

test('Fresh KDS Strike-Through từng món giữ item trong round_done_items và hỗ trợ bỏ gạch', async () => {
  const mData = await (await req('GET', '/menu/api/table/cn1-b05')).json();
  const combo = mData.menu.items.find(it => it.slug === 'combo-169k');
  const ord = await (await req('POST', '/menu/api/table/cn1-b05/order', {
    body: { items: [{ variant_id: combo.variants[0].id, qty: 1 }] },
  })).json();

  const q0 = await (await req('GET', '/bep/api/kds/queue?branch_id=1', { cookie: staffCookie })).json();
  const rItems = q0.items.filter(x => x.round_id === ord.round_id);
  assert.equal(rItems.length, 7);
  const target = rItems[0];

  // Gạch ngang 1 món
  const s1 = await req('PATCH', `/bep/api/kds/items/${target.id}/status`, {
    cookie: staffCookie,
    body: { status: 'da_len' },
  });
  assert.equal(s1.status, 200);

  const q1 = await (await req('GET', '/bep/api/kds/queue?branch_id=1', { cookie: staffCookie })).json();
  assert.equal(q1.items.filter(x => x.round_id === ord.round_id).length, 6);
  assert.ok(q1.round_done_items.some(x => x.id === target.id));

  // Bỏ gạch (trả lại dang_lam)
  const s2 = await req('PATCH', `/bep/api/kds/items/${target.id}/status`, {
    cookie: staffCookie,
    body: { status: 'dang_lam' },
  });
  assert.equal(s2.status, 200);

  const q2 = await (await req('GET', '/bep/api/kds/queue?branch_id=1', { cookie: staffCookie })).json();
  assert.equal(q2.items.filter(x => x.round_id === ord.round_id).length, 7);
  assert.ok(!q2.round_done_items.some(x => x.id === target.id));
});

test('Quản lý kho (/kk/api/bom/*) trả về tồn BOM real-time, công thức & hao hụt bằng cookie sid_kk', async () => {
  const kkLogin = await req('POST', '/kk/api/auth/login', { body: { username: 'admin', password: 'demo1234' } });
  assert.equal(kkLogin.status, 200);
  const kkCookie = (kkLogin.headers.getSetCookie?.() || []).map(c => c.split(';')[0]).join('; ');
  assert.ok(kkCookie.includes('sid_kk='));

  const stRes = await req('GET', '/kk/api/bom/stock', { cookie: kkCookie });
  assert.equal(stRes.status, 200);
  const st = await stRes.json();
  assert.equal(st.ready, true);
  assert.ok(Array.isArray(st.items) && st.items.length > 0);

  const recRes = await req('GET', '/kk/api/bom/recipes', { cookie: kkCookie });
  assert.equal(recRes.status, 200);
  const rec = await recRes.json();
  assert.equal(rec.ready, true);
  assert.ok(rec.total_variants >= 156);
  assert.ok(rec.ingredients.length > 0);

  const varRes = await req('GET', '/kk/api/bom/variance', { cookie: kkCookie });
  assert.equal(varRes.status, 200);
  const vr = await varRes.json();
  assert.equal(vr.ready, true);
  assert.equal(vr.kk_closes_connected, true);
});
