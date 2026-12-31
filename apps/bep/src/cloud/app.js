// Backend hợp nhất cho:
//  - /menu (mode='guest'): Khách xem thực đơn, chọn size/topping/upsell, đặt món, gọi nhân viên (Đổi vỉ, Thêm than...)
//  - /bep  (mode='admin'): Duyệt đơn 1 chạm (kiểu mMenu), Bếp KDS 4 trạm có đồng hồ SLA, Định lượng BOM & Tồn kho real-time
import { getBepUser, loginBepUser, logoutBepUser, resolveBranchId } from './auth.js';
import {
  calcRecipeLineMetrics,
  resolveEffectiveBomByVariant,
  recordBomForOrderItemsTx,
  reverseBomForOrderItemTx,
  computeRealtimeBomStock,
  getBomVariance,
  syncIngredientsFromKk,
} from './bom.js';
import { seedMenuCatalog, getStaticPreviewCatalog } from './seed.js';
import { CALL_TYPES, getBusinessDate } from '../shared/modifiers.js';

const VALID_STATIONS = new Set(['bep_nuong', 'bep_nong', 'bep_lau', 'bar']);
const VALID_CALL_TYPES = new Set(CALL_TYPES.map(c => c.id));
const VALID_KDS_STATUS = new Set(['moi', 'dang_lam', 'da_len']);

class HttpError extends Error {
  constructor(status, message, code = '') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const json = (data, status = 200, extraHeaders = null) => {
  const h = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  if (extraHeaders) {
    if (extraHeaders instanceof Headers) {
      for (const [k, v] of extraHeaders.entries()) {
        if (k.toLowerCase() === 'set-cookie') continue;
        h.set(k, v);
      }
      for (const sc of extraHeaders.getSetCookie?.() || []) h.append('Set-Cookie', sc);
    } else if (Array.isArray(extraHeaders)) {
      for (const [k, v] of extraHeaders) h.append(k, v);
    }
  }
  return new Response(JSON.stringify(data), { status, headers: h });
};

async function readJson(req) {
  try { return await req.json(); } catch { return {}; }
}

const optStr = (v, max = 200) => String(v ?? '').trim().slice(0, max);

async function getBranchSettings(db, branchId) {
  const row = await db.get('SELECT * FROM bep_branch_settings WHERE branch_id = ?', branchId);
  if (row) return {
    branch_id: row.branch_id,
    require_approval: !!row.require_approval,
    require_pin: !!row.require_pin,
    auto_86_from_bom: !!row.auto_86_from_bom,
  };
  return { branch_id: branchId, require_approval: true, require_pin: false, auto_86_from_bom: false };
}

async function loadPublicMenu(db) {
  const [categories, items, variants] = await Promise.all([
    db.all('SELECT id, slug, name, sort_order FROM bep_categories WHERE active = true ORDER BY sort_order, id'),
    db.all(
      `SELECT id, category_id, slug, name, badge, description, photo, station, is_combo, in_stock,
              modifier_groups, upsell_slugs, sort_order
       FROM bep_items WHERE active = true ORDER BY sort_order, id`,
    ),
    db.all(
      `SELECT id, item_id, label, price_vnd, sku, in_stock, sort_order
       FROM bep_item_variants WHERE active = true ORDER BY sort_order, id`,
    ),
  ]);
  const byItem = new Map();
  for (const v of variants) {
    if (!byItem.has(v.item_id)) byItem.set(v.item_id, []);
    byItem.get(v.item_id).push(v);
  }
  return {
    categories,
    items: items.map(it => ({
      ...it,
      in_stock: !!it.in_stock,
      is_combo: !!it.is_combo,
      modifier_groups: Array.isArray(it.modifier_groups) ? it.modifier_groups : [],
      upsell_slugs: Array.isArray(it.upsell_slugs) ? it.upsell_slugs : [],
      variants: (byItem.get(it.id) || []).map(v => ({ ...v, in_stock: !!v.in_stock, price_vnd: Number(v.price_vnd) || 0 })),
    })),
  };
}

async function expandComboItemTx(tx, { parentItem, roundId, sessionId, branchId, qty, note }) {
  const comps = await tx.all(
    'SELECT * FROM bep_combo_components WHERE combo_item_id = ? ORDER BY id',
    parentItem.combo_item_id,
  );
  const children = [];
  for (const comp of comps) {
    const childQty = Math.max(1, Math.round((Number(comp.qty) || 1) * qty));
    const childId = await tx.insert(
      `INSERT INTO bep_order_items
        (round_id, session_id, branch_id, variant_id, item_name, variant_label, unit_price_vnd,
         modifier_text, modifier_price_vnd, qty, note, station, kds_status, parent_order_item_id, is_combo_child)
       VALUES (?, ?, ?, ?, ?, ?, 0, '', 0, ?, ?, ?, 'moi', ?, true)`,
      roundId, sessionId, branchId, comp.component_variant_id || null,
      comp.component_name, `Trong ${parentItem.item_name}`, childQty, note || '',
      comp.station || 'bep_nuong', parentItem.id,
    );
    const childRow = await tx.get('SELECT * FROM bep_order_items WHERE id = ?', childId);
    children.push(childRow);
  }
  return children;
}

async function buildGuestSessionPayload(db, table) {
  const activeSession = await db.get(
    `SELECT * FROM bep_table_sessions
     WHERE table_id = ? AND status IN ('open','payment_requested')
     ORDER BY id DESC LIMIT 1`,
    table.id,
  );
  const openCalls = await db.all(
    `SELECT id, call_type, note, status, created_at
     FROM bep_service_calls
     WHERE table_id = ? AND status = 'open'
     ORDER BY created_at DESC`,
    table.id,
  );
  if (!activeSession) {
    return { session_open: false, session: null, rounds: [], items: [], subtotal_vnd: 0, open_calls: openCalls };
  }
  const [rounds, items] = await Promise.all([
    db.all('SELECT * FROM bep_order_rounds WHERE session_id = ? ORDER BY round_no ASC', activeSession.id),
    db.all('SELECT * FROM bep_order_items WHERE session_id = ? ORDER BY id ASC', activeSession.id),
  ]);
  const billable = items.filter(it => it.kds_status !== 'da_huy' && !it.is_combo_child);
  const subtotal = billable.reduce((s, it) => s + (Number(it.unit_price_vnd) + Number(it.modifier_price_vnd)) * Number(it.qty), 0);
  return {
    session_open: true,
    session: {
      id: activeSession.id,
      status: activeSession.status,
      guest_count: activeSession.guest_count,
      opened_at: activeSession.opened_at,
    },
    rounds,
    items,
    subtotal_vnd: subtotal,
    item_count: billable.reduce((s, it) => s + Number(it.qty), 0),
    open_calls: openCalls,
  };
}

function calcModifiersFromRequest(item, selectedMods) {
  if (!Array.isArray(selectedMods) || !selectedMods.length) return { text: '', price: 0 };
  const groups = Array.isArray(item.modifier_groups) ? item.modifier_groups : [];
  const allowed = new Map();
  for (const g of groups) {
    for (const opt of (g.options || [])) {
      allowed.set(String(opt.label), Number(opt.price_vnd) || 0);
    }
  }
  const labels = [];
  let price = 0;
  for (const m of selectedMods) {
    const lbl = typeof m === 'string' ? m.trim() : String(m?.label || '').trim();
    if (!lbl) continue;
    if (allowed.has(lbl)) {
      labels.push(lbl);
      price += allowed.get(lbl);
    }
  }
  return { text: [...new Set(labels)].join(', '), price };
}

export function createBepApp({ sessionSecret = '', syncSecret = '' } = {}) {
  const secret = sessionSecret || syncSecret || 'keng-bep-local-secret';
  const previewSessions = new Map();
  let previewSeq = 1;

  async function requireAuth(db, req, hdr) {
    const u = await getBepUser(db, req, secret, hdr);
    if (!u) throw new HttpError(401, 'Chưa đăng nhập', 'UNAUTHORIZED');
    return u;
  }

  function handleGuestPreview(req, url, method, branches) {
    const path = url.pathname;
    const { menu, tables, variantById } = getStaticPreviewCatalog();
    const br = branches[0] || { id: 1, name: 'Kẻng BBQ Quận 1', address: '' };
    const getSess = qr => {
      const s = previewSessions.get(qr);
      if (!s) return { session_open: false, session: null, rounds: [], items: [], subtotal_vnd: 0, item_count: 0, open_calls: [] };
      const subtotal = s.items.reduce((sum, it) => sum + (Number(it.unit_price_vnd) + Number(it.modifier_price_vnd)) * Number(it.qty), 0);
      return {
        session_open: true,
        session: { id: s.id, status: s.status, guest_count: 2, opened_at: s.opened_at },
        rounds: s.rounds,
        items: s.items,
        subtotal_vnd: subtotal,
        item_count: s.items.reduce((sum, it) => sum + Number(it.qty), 0),
        open_calls: s.calls,
      };
    };

    if (method === 'GET' && path === '/api/tables') {
      return json({
        branches: [br],
        tables: tables.map(t => ({ ...t, branch_id: br.id, is_open: previewSessions.has(t.qr_token) })),
        preview_mode: true,
      });
    }

    let m = /^\/api\/table\/([^/]+)$/.exec(path);
    if (method === 'GET' && m) {
      const qr = decodeURIComponent(m[1]);
      const tbl = tables.find(t => t.qr_token === qr) || tables[0];
      return json({
        table: { ...tbl, branch_id: br.id, branch_name: br.name },
        settings: { branch_id: br.id, require_approval: true, require_pin: false, auto_86_from_bom: false },
        menu,
        preview_mode: true,
        ...getSess(tbl.qr_token),
      });
    }

    m = /^\/api\/session\/([^/]+)$/.exec(path);
    if (method === 'GET' && m) {
      const qr = decodeURIComponent(m[1]);
      return json({ preview_mode: true, ...getSess(qr) });
    }

    m = /^\/api\/table\/([^/]+)\/order$/.exec(path);
    if (method === 'POST' && m) {
      const qr = decodeURIComponent(m[1]);
      return readJson(req).then(body => {
        const reqItems = Array.isArray(body.items) ? body.items : [];
        if (!reqItems.length) throw new HttpError(400, 'Giỏ hàng đang trống');
        let s = previewSessions.get(qr);
        if (!s) {
          s = { id: previewSeq++, status: 'open', opened_at: new Date().toISOString(), rounds: [], items: [], calls: [] };
          previewSessions.set(qr, s);
        }
        const roundNo = s.rounds.length + 1;
        const roundId = previewSeq++;
        const nowIso = new Date().toISOString();
        s.rounds.push({ id: roundId, session_id: s.id, round_no: roundNo, approval_status: 'cho_duyet', note: optStr(body.note, 250), created_at: nowIso });
        for (const ri of reqItems) {
          const v = variantById.get(Number(ri.variant_id));
          if (!v) continue;
          const mod = calcModifiersFromRequest(v, ri.modifiers);
          s.items.push({
            id: previewSeq++,
            round_id: roundId,
            session_id: s.id,
            variant_id: v.id,
            item_name: v.item_name,
            variant_label: v.label,
            unit_price_vnd: v.price_vnd,
            modifier_text: mod.text,
            modifier_price_vnd: mod.price,
            qty: Math.max(1, Math.min(50, Number(ri.qty) || 1)),
            note: optStr(ri.note, 200),
            station: v.station,
            kds_status: 'cho_duyet',
            is_combo_child: false,
            created_at: nowIso,
          });
        }
        return json({ session_id: s.id, round_id: roundId, round_no: roundNo, approval_status: 'cho_duyet', preview_mode: true }, 201);
      });
    }

    m = /^\/api\/table\/([^/]+)\/call$/.exec(path);
    if (method === 'POST' && m) {
      const qr = decodeURIComponent(m[1]);
      return readJson(req).then(body => {
        const callType = String(body.call_type || '').trim();
        if (!VALID_CALL_TYPES.has(callType)) throw new HttpError(400, 'Loại yêu cầu không hợp lệ');
        const call = { id: previewSeq++, call_type: callType, note: optStr(body.note, 200), status: 'open', created_at: new Date().toISOString() };
        const s = previewSessions.get(qr);
        if (s) s.calls.unshift(call);
        return json({ call, preview_mode: true }, 201);
      });
    }

    m = /^\/api\/table\/([^/]+)\/feedback$/.exec(path);
    if (method === 'POST' && m) {
      return readJson(req).then(body => {
        const rating = Number(body.rating);
        if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new HttpError(400, 'Số sao đánh giá phải từ 1 đến 5');
        return json({ feedback: { id: previewSeq++, rating, comment: optStr(body.comment, 400) }, preview_mode: true }, 201);
      });
    }

    throw new HttpError(404, 'Không tìm thấy API');
  }

  async function handleGuest(req, url, method, db) {
    const path = url.pathname;
    const hasBep = !!(await db.get("SELECT to_regclass('public.bep_tables') AS t"))?.t;
    if (!hasBep) {
      const hasHubBr = await db.get("SELECT to_regclass('public.hub_branches') AS t");
      const branches = hasHubBr?.t
        ? await db.all('SELECT id, name, address FROM hub_branches WHERE active = 1 ORDER BY id')
        : [{ id: 1, name: 'Kẻng BBQ Quận 1', address: '' }];
      return await handleGuestPreview(req, url, method, branches);
    }

    // GET /api/tables -> danh sách bàn theo chi nhánh cho trang chủ /menu/
    if (method === 'GET' && path === '/api/tables') {
      const hasHubBr = await db.get("SELECT to_regclass('public.hub_branches') AS t");
      const branches = hasHubBr?.t
        ? await db.all('SELECT id, name, address FROM hub_branches WHERE active = 1 ORDER BY id')
        : [{ id: 1, name: 'Kẻng BBQ Quận 1', address: '' }];
      const tables = await db.all(
        `SELECT t.id, t.branch_id, t.table_code, t.name, t.area, t.qr_token,
                EXISTS (SELECT 1 FROM bep_table_sessions s WHERE s.table_id = t.id AND s.status IN ('open','payment_requested')) AS is_open
         FROM bep_tables t WHERE t.active = true ORDER BY t.branch_id, t.table_code`,
      );
      return json({ branches, tables });
    }

    // GET /api/table/:qrToken
    let m = /^\/api\/table\/([^/]+)$/.exec(path);
    if (method === 'GET' && m) {
      const qrToken = decodeURIComponent(m[1]);
      const table = await db.get('SELECT * FROM bep_tables WHERE qr_token = ? AND active = true', qrToken);
      if (!table) throw new HttpError(404, 'Không tìm thấy bàn tương ứng với mã QR này');
      const hasHubBr = await db.get("SELECT to_regclass('public.hub_branches') AS t");
      const br = hasHubBr?.t
        ? await db.get('SELECT id, name, address FROM hub_branches WHERE id = ?', table.branch_id)
        : null;
      const [settings, menu, sessData] = await Promise.all([
        getBranchSettings(db, table.branch_id),
        loadPublicMenu(db),
        buildGuestSessionPayload(db, table),
      ]);
      return json({
        table: {
          id: table.id,
          branch_id: table.branch_id,
          branch_name: br?.name || `Chi nhánh ${table.branch_id}`,
          table_code: table.table_code,
          name: table.name,
          area: table.area,
          qr_token: table.qr_token,
        },
        settings,
        menu,
        ...sessData,
      });
    }

    // GET /api/session/:qrToken (polling nhẹ 8s để cập nhật tiến độ bếp real-time)
    m = /^\/api\/session\/([^/]+)$/.exec(path);
    if (method === 'GET' && m) {
      const qrToken = decodeURIComponent(m[1]);
      const table = await db.get('SELECT * FROM bep_tables WHERE qr_token = ? AND active = true', qrToken);
      if (!table) throw new HttpError(404, 'Mã QR bàn không hợp lệ');
      return json(await buildGuestSessionPayload(db, table));
    }

    // POST /api/table/:qrToken/order
    m = /^\/api\/table\/([^/]+)\/order$/.exec(path);
    if (method === 'POST' && m) {
      const qrToken = decodeURIComponent(m[1]);
      const table = await db.get('SELECT * FROM bep_tables WHERE qr_token = ? AND active = true', qrToken);
      if (!table) throw new HttpError(404, 'Mã QR bàn không hợp lệ');

      const body = await readJson(req);
      const reqItems = Array.isArray(body.items) ? body.items : [];
      if (!reqItems.length) throw new HttpError(400, 'Giỏ hàng đang trống');
      const roundNote = optStr(body.note, 250);
      const settings = await getBranchSettings(db, table.branch_id);
      const today = getBusinessDate();

      const result = await db.tx(async tx => {
        let session = await tx.get(
          `SELECT * FROM bep_table_sessions WHERE table_id = ? AND status IN ('open','payment_requested') ORDER BY id DESC LIMIT 1`,
          table.id,
        );
        if (!session) {
          const sid = await tx.insert(
            `INSERT INTO bep_table_sessions (branch_id, table_id, status, guest_count, business_date)
             VALUES (?, ?, 'open', ?, ?)`,
            table.branch_id, table.id, Math.max(1, Math.min(30, Number(body.guest_count) || 2)), today,
          );
          session = await tx.get('SELECT * FROM bep_table_sessions WHERE id = ?', sid);
        }

        if (settings.require_pin && session.session_pin) {
          if (String(body.pin || '').trim() !== String(session.session_pin)) {
            throw new HttpError(403, 'Vui lòng nhập đúng mã PIN 4 số từ nhân viên phục vụ', 'INVALID_PIN');
          }
        }

        const maxR = await tx.get('SELECT COALESCE(MAX(round_no), 0)::int AS m FROM bep_order_rounds WHERE session_id = ?', session.id);
        const roundNo = (maxR?.m || 0) + 1;
        const needApproval = settings.require_approval;
        const approvalStatus = needApproval ? 'cho_duyet' : 'da_duyet';
        const initialKdsStatus = needApproval ? 'cho_duyet' : 'moi';

        const roundId = await tx.insert(
          `INSERT INTO bep_order_rounds (session_id, branch_id, round_no, source, approval_status, note)
           VALUES (?, ?, ?, 'guest', ?, ?)`,
          session.id, table.branch_id, roundNo, approvalStatus, roundNote,
        );

        const parentRows = [];
        for (const ri of reqItems) {
          const variantId = Number(ri.variant_id);
          const qty = Number(ri.qty ?? 1);
          if (!Number.isInteger(variantId) || variantId <= 0) throw new HttpError(400, 'Biến thể món không hợp lệ');
          if (!Number.isInteger(qty) || qty < 1 || qty > 50) throw new HttpError(400, 'Số lượng không hợp lệ (1–50)');

          const v = await tx.get(
            `SELECT v.id, v.item_id, v.label, v.price_vnd, v.in_stock AS v_stock, v.active AS v_active,
                    i.name AS item_name, i.station, i.is_combo, i.in_stock AS i_stock, i.active AS i_active, i.modifier_groups
             FROM bep_item_variants v
             JOIN bep_items i ON i.id = v.item_id
             WHERE v.id = ?`,
            variantId,
          );
          if (!v || !v.v_active || !v.i_active) throw new HttpError(400, 'Món không tồn tại hoặc đã ngừng bán');
          if (!v.v_stock || !v.i_stock) throw new HttpError(409, `Món "${v.item_name}" hiện đang tạm hết`);

          const mod = calcModifiersFromRequest(v, ri.modifiers);
          const itemNote = optStr(ri.note, 200);
          const itemId = await tx.insert(
            `INSERT INTO bep_order_items
              (round_id, session_id, branch_id, variant_id, item_name, variant_label, unit_price_vnd,
               modifier_text, modifier_price_vnd, qty, note, station, kds_status, is_combo_child)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, false)`,
            roundId, session.id, table.branch_id, v.id, v.item_name, v.label, Number(v.price_vnd) || 0,
            mod.text, mod.price, qty, itemNote, v.station, initialKdsStatus,
          );
          const row = await tx.get('SELECT * FROM bep_order_items WHERE id = ?', itemId);
          parentRows.push({ ...row, is_combo: !!v.is_combo, combo_item_id: v.item_id });

          if (!needApproval && v.is_combo) {
            await expandComboItemTx(tx, {
              parentItem: { id: row.id, item_name: row.item_name, combo_item_id: v.item_id },
              roundId, sessionId: session.id, branchId: table.branch_id, qty, note: [mod.text, itemNote].filter(Boolean).join(' · '),
            });
          }
        }

        let bomResult = { logged: 0, auto_locked_items: [] };
        if (!needApproval) {
          bomResult = await recordBomForOrderItemsTx(tx, {
            sessionId: session.id, branchId: table.branch_id, businessDate: today, orderItems: parentRows,
          });
        }

        return {
          session_id: session.id,
          round_id: roundId,
          round_no: roundNo,
          approval_status: approvalStatus,
          bom: bomResult,
        };
      });

      return json(result, 201);
    }

    // POST /api/table/:qrToken/call (Đổi vỉ, Thêm than, Chén đũa, Nước chấm, Gọi NV, Thanh toán)
    m = /^\/api\/table\/([^/]+)\/call$/.exec(path);
    if (method === 'POST' && m) {
      const qrToken = decodeURIComponent(m[1]);
      const table = await db.get('SELECT * FROM bep_tables WHERE qr_token = ? AND active = true', qrToken);
      if (!table) throw new HttpError(404, 'Mã QR bàn không hợp lệ');
      const body = await readJson(req);
      const callType = String(body.call_type || '').trim();
      if (!VALID_CALL_TYPES.has(callType)) throw new HttpError(400, 'Loại yêu cầu không hợp lệ');
      const note = optStr(body.note, 200);

      const activeSession = await db.get(
        `SELECT id FROM bep_table_sessions WHERE table_id = ? AND status IN ('open','payment_requested') ORDER BY id DESC LIMIT 1`,
        table.id,
      );
      const id = await db.insert(
        `INSERT INTO bep_service_calls (session_id, branch_id, table_id, call_type, note, status)
         VALUES (?, ?, ?, ?, ?, 'open')`,
        activeSession?.id || null, table.branch_id, table.id, callType, note,
      );
      if (callType === 'thanh_toan' && activeSession) {
        await db.run("UPDATE bep_table_sessions SET status = 'payment_requested' WHERE id = ?", activeSession.id);
      }
      const created = await db.get('SELECT * FROM bep_service_calls WHERE id = ?', id);
      return json({ call: created }, 201);
    }

    // POST /api/table/:qrToken/feedback (Đánh giá 5 sao kiểu FineDine / Hayde)
    m = /^\/api\/table\/([^/]+)\/feedback$/.exec(path);
    if (method === 'POST' && m) {
      const qrToken = decodeURIComponent(m[1]);
      const table = await db.get('SELECT * FROM bep_tables WHERE qr_token = ? AND active = true', qrToken);
      if (!table) throw new HttpError(404, 'Mã QR bàn không hợp lệ');
      const body = await readJson(req);
      const rating = Number(body.rating);
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        throw new HttpError(400, 'Số sao đánh giá phải từ 1 đến 5');
      }
      const comment = optStr(body.comment, 400);
      const activeSession = await db.get(
        `SELECT id FROM bep_table_sessions WHERE table_id = ? AND status IN ('open','payment_requested') ORDER BY id DESC LIMIT 1`,
        table.id,
      );
      const id = await db.insert(
        `INSERT INTO bep_feedback (session_id, branch_id, table_id, rating, comment)
         VALUES (?, ?, ?, ?, ?)`,
        activeSession?.id || null, table.branch_id, table.id, rating, comment,
      );
      return json({ feedback: await db.get('SELECT * FROM bep_feedback WHERE id = ?', id) }, 201);
    }

    throw new HttpError(404, 'Không tìm thấy API');
  }

  async function handleAdmin(req, url, method, db) {
    const path = url.pathname;
    const hdr = new Headers();

    // Auth endpoints
    if (method === 'GET' && path === '/api/auth/session') {
      const user = await getBepUser(db, req, secret, hdr);
      const hasHubBr = await db.get("SELECT to_regclass('public.hub_branches') AS t");
      const branches = hasHubBr?.t
        ? await db.all('SELECT id, name FROM hub_branches WHERE active = 1 ORDER BY id')
        : [{ id: 1, name: 'Kẻng BBQ Quận 1' }];
      return json({ authenticated: !!user, user: user || null, branches }, 200, hdr);
    }

    if (method === 'POST' && path === '/api/auth/login') {
      const body = await readJson(req);
      const res = await loginBepUser(db, body.username, body.password, secret);
      if (!res) throw new HttpError(401, 'Sai tài khoản hoặc mật khẩu');
      for (const sc of res.cookies) hdr.append('Set-Cookie', sc);
      return json({ authenticated: true, user: res.user }, 200, hdr);
    }

    if (method === 'POST' && path === '/api/auth/logout') {
      const cookies = await logoutBepUser(db, req);
      for (const sc of cookies) hdr.append('Set-Cookie', sc);
      return json({ ok: true }, 200, hdr);
    }

    const user = await requireAuth(db, req, hdr);
    const branchId = resolveBranchId(user, url.searchParams.get('branch_id'));
    const today = getBusinessDate();

    // GET /api/pulse (1 query nhẹ cho polling 8s)
    if (method === 'GET' && path === '/api/pulse') {
      const [row, stock] = await Promise.all([
        db.get(
          `SELECT
            (SELECT count(*)::int FROM bep_order_rounds WHERE branch_id = ? AND approval_status = 'cho_duyet') AS pending_approvals,
            (SELECT count(*)::int FROM bep_service_calls WHERE branch_id = ? AND status = 'open') AS open_calls,
            (SELECT count(*)::int FROM bep_order_items oi JOIN bep_table_sessions s ON s.id = oi.session_id
              WHERE oi.branch_id = ? AND s.status IN ('open','payment_requested') AND oi.kds_status IN ('moi','dang_lam')
                AND (oi.is_combo_child = true OR NOT EXISTS (SELECT 1 FROM bep_order_items ch WHERE ch.parent_order_item_id = oi.id))
            ) AS kds_pending,
            (SELECT COALESCE(MAX(updated_at), '1970-01-01'::timestamptz) FROM bep_order_items WHERE branch_id = ?) AS last_item_at,
            (SELECT COALESCE(MAX(created_at), '1970-01-01'::timestamptz) FROM bep_service_calls WHERE branch_id = ?) AS last_call_at`,
          branchId, branchId, branchId, branchId, branchId,
        ),
        computeRealtimeBomStock(db, branchId, today),
      ]);
      const lowStockCount = stock.out_count + stock.low_count;
      const rev = `${row.pending_approvals}:${row.open_calls}:${row.kds_pending}:${lowStockCount}:${row.last_item_at}:${row.last_call_at}`;
      return json({ branch_id: branchId, ...row, low_stock_count: lowStockCount, out_stock_count: stock.out_count, rev }, 200, hdr);
    }

    // GET /api/overview (Duyệt & Sơ đồ Bàn)
    if (method === 'GET' && path === '/api/overview') {
      const [settings, calls, pendingRounds, sessions, rawTables] = await Promise.all([
        getBranchSettings(db, branchId),
        db.all(
          `SELECT c.*, t.table_code, t.name AS table_name, t.area
           FROM bep_service_calls c
           JOIN bep_tables t ON t.id = c.table_id
           WHERE c.branch_id = ? AND c.status = 'open'
           ORDER BY c.created_at ASC`,
          branchId,
        ),
        db.all(
          `SELECT r.*, t.table_code, t.name AS table_name, t.area
           FROM bep_order_rounds r
           JOIN bep_table_sessions s ON s.id = r.session_id
           JOIN bep_tables t ON t.id = s.table_id
           WHERE r.branch_id = ? AND r.approval_status = 'cho_duyet'
           ORDER BY r.created_at ASC`,
          branchId,
        ),
        db.all(
          `SELECT s.*, t.table_code, t.name AS table_name, t.area, t.qr_token,
                  COALESCE((SELECT SUM((oi.unit_price_vnd + oi.modifier_price_vnd) * oi.qty)::bigint
                    FROM bep_order_items oi WHERE oi.session_id = s.id AND oi.is_combo_child = false AND oi.kds_status NOT IN ('da_huy')), 0) AS subtotal_vnd,
                  COALESCE((SELECT SUM(oi.qty)::int
                    FROM bep_order_items oi WHERE oi.session_id = s.id AND oi.is_combo_child = false AND oi.kds_status NOT IN ('da_huy')), 0) AS item_count,
                  COALESCE((SELECT count(*)::int FROM bep_order_rounds r WHERE r.session_id = s.id AND r.approval_status = 'cho_duyet'), 0) AS pending_rounds_count
           FROM bep_table_sessions s
           JOIN bep_tables t ON t.id = s.table_id
           WHERE s.branch_id = ? AND s.status IN ('open','payment_requested')
           ORDER BY s.opened_at ASC`,
          branchId,
        ),
        db.all(
          `SELECT t.id, t.table_code, t.name, t.area, t.qr_token,
                  (SELECT count(*)::int FROM bep_service_calls c WHERE c.table_id = t.id AND c.status = 'open') AS open_calls_count
           FROM bep_tables t
           WHERE t.branch_id = ? AND t.active = true
           ORDER BY t.area, t.table_code`,
          branchId,
        ),
      ]);

      const sessByTableId = new Map(sessions.map(s => [s.table_id, s]));
      const allTables = rawTables.map(t => {
        const s = sessByTableId.get(t.id);
        return {
          id: t.id,
          table_code: t.table_code,
          name: t.name,
          area: t.area,
          qr_token: t.qr_token,
          session_id: s?.id || null,
          session_status: s?.status || null,
          subtotal_vnd: Number(s?.subtotal_vnd) || 0,
          item_count: Number(s?.item_count) || 0,
          pending_rounds_count: Number(s?.pending_rounds_count) || 0,
          open_calls_count: Number(t.open_calls_count) || 0,
        };
      });

      let pendingItems = [];
      if (pendingRounds.length) {
        const roundIds = pendingRounds.map(r => r.id);
        pendingItems = await db.all(
          'SELECT * FROM bep_order_items WHERE round_id = ANY(?) AND is_combo_child = false ORDER BY id ASC',
          roundIds,
        );
      }
      const itemsByRound = new Map();
      for (const it of pendingItems) {
        if (!itemsByRound.has(it.round_id)) itemsByRound.set(it.round_id, []);
        itemsByRound.get(it.round_id).push(it);
      }

      return json({
        branch_id: branchId,
        settings,
        open_calls: calls,
        pending_rounds: pendingRounds.map(r => ({ ...r, items: itemsByRound.get(r.id) || [] })),
        active_sessions: sessions.map(s => ({ ...s, subtotal_vnd: Number(s.subtotal_vnd) || 0 })),
        all_tables: allTables,
      }, 200, hdr);
    }

    // POST /api/rounds/:id/approve (Duyệt 1 chạm -> bung Combo + đẩy bếp KDS + ghi tiêu hao BOM)
    let m = /^\/api\/rounds\/(\d+)\/approve$/.exec(path);
    if (method === 'POST' && m) {
      const roundId = Number(m[1]);
      const out = await db.tx(async tx => {
        const round = await tx.get('SELECT * FROM bep_order_rounds WHERE id = ? FOR UPDATE', roundId);
        if (!round) throw new HttpError(404, 'Không tìm thấy đợt gọi món');
        if (round.approval_status === 'da_duyet') return { already_approved: true, round_id: roundId };
        if (round.approval_status === 'tu_choi') throw new HttpError(409, 'Đợt gọi món này đã bị từ chối');

        await tx.run(
          "UPDATE bep_order_rounds SET approval_status = 'da_duyet', approved_by = ?, approved_at = now() WHERE id = ?",
          user.name || user.username, roundId,
        );
        const items = await tx.all(
          `SELECT oi.*, v.item_id AS menu_item_id, it.is_combo
           FROM bep_order_items oi
           LEFT JOIN bep_item_variants v ON v.id = oi.variant_id
           LEFT JOIN bep_items it ON it.id = v.item_id
           WHERE oi.round_id = ? AND oi.is_combo_child = false AND oi.kds_status = 'cho_duyet'`,
          roundId,
        );
        for (const it of items) {
          await tx.run("UPDATE bep_order_items SET kds_status = 'moi', updated_at = now() WHERE id = ?", it.id);
          if (it.is_combo && it.menu_item_id) {
            await expandComboItemTx(tx, {
              parentItem: { id: it.id, item_name: it.item_name, combo_item_id: it.menu_item_id },
              roundId, sessionId: round.session_id, branchId: round.branch_id, qty: it.qty,
              note: [it.modifier_text, it.note].filter(Boolean).join(' · '),
            });
          }
        }
        const bom = await recordBomForOrderItemsTx(tx, {
          sessionId: round.session_id, branchId: round.branch_id, businessDate: today,
          orderItems: items.map(it => ({ ...it, kds_status: 'moi' })),
        });
        return { round_id: roundId, approved_count: items.length, bom };
      });
      return json(out, 200, hdr);
    }

    // POST /api/rounds/:id/reject
    m = /^\/api\/rounds\/(\d+)\/reject$/.exec(path);
    if (method === 'POST' && m) {
      const roundId = Number(m[1]);
      const body = await readJson(req);
      const reason = optStr(body.reason, 200) || 'Từ chối tại quầy';
      await db.tx(async tx => {
        const round = await tx.get('SELECT * FROM bep_order_rounds WHERE id = ? FOR UPDATE', roundId);
        if (!round) throw new HttpError(404, 'Không tìm thấy đợt gọi món');
        if (round.approval_status === 'da_duyet') throw new HttpError(409, 'Đợt gọi món đã duyệt xuống bếp, hãy hủy từng món trên KDS');
        await tx.run(
          "UPDATE bep_order_rounds SET approval_status = 'tu_choi', reject_reason = ?, approved_by = ?, approved_at = now() WHERE id = ?",
          reason, user.name || user.username, roundId,
        );
        await tx.run(
          "UPDATE bep_order_items SET kds_status = 'da_huy', cancel_reason = ?, updated_at = now() WHERE round_id = ?",
          reason, roundId,
        );
      });
      return json({ ok: true, round_id: roundId }, 200, hdr);
    }

    // POST /api/calls/:id/resolve
    m = /^\/api\/calls\/(\d+)\/resolve$/.exec(path);
    if (method === 'POST' && m) {
      const id = Number(m[1]);
      await db.run(
        "UPDATE bep_service_calls SET status = 'done', resolved_at = now(), resolved_by = ? WHERE id = ?",
        user.name || user.username, id,
      );
      return json({ ok: true, id }, 200, hdr);
    }

    // POST /api/sessions/:id/close
    m = /^\/api\/sessions\/(\d+)\/close$/.exec(path);
    if (method === 'POST' && m) {
      const id = Number(m[1]);
      await db.run("UPDATE bep_table_sessions SET status = 'closed', closed_at = now() WHERE id = ?", id);
      return json({ ok: true, id }, 200, hdr);
    }

    // GET /api/kds/queue
    if (method === 'GET' && path === '/api/kds/queue') {
      const station = optStr(url.searchParams.get('station'), 20);
      const includeDone = url.searchParams.get('include_done') === '1';
      const conds = [
        'oi.branch_id = ?',
        "s.status IN ('open','payment_requested')",
        "r.approval_status = 'da_duyet'",
        "oi.kds_status <> 'da_huy'",
        '(oi.is_combo_child = true OR NOT EXISTS (SELECT 1 FROM bep_order_items ch WHERE ch.parent_order_item_id = oi.id))',
      ];
      const args = [branchId];
      if (!includeDone) conds.push("oi.kds_status IN ('moi','dang_lam')");

      const [allRows, metricRow] = await Promise.all([
        db.all(
          `SELECT oi.id, oi.round_id, oi.session_id, oi.item_name, oi.variant_label, oi.modifier_text, oi.qty, oi.note,
                  oi.station, oi.kds_status, oi.is_combo_child, oi.parent_order_item_id,
                  oi.is_held, oi.held_at, oi.fired_at, oi.completed_at, oi.created_at, oi.updated_at,
                  r.round_no, r.note AS round_note, t.table_code, t.name AS table_name, t.area
           FROM bep_order_items oi
           JOIN bep_order_rounds r ON r.id = oi.round_id
           JOIN bep_table_sessions s ON s.id = oi.session_id
           JOIN bep_tables t ON t.id = s.table_id
           WHERE ${conds.join(' AND ')}
           ORDER BY oi.is_held ASC, CASE oi.kds_status WHEN 'moi' THEN 0 WHEN 'dang_lam' THEN 1 ELSE 2 END, COALESCE(oi.fired_at, oi.created_at) ASC, oi.id ASC`,
          ...args,
        ),
        db.get(
          `SELECT
             COUNT(*)::int AS completed_today,
             COALESCE(ROUND(AVG(GREATEST(0, EXTRACT(EPOCH FROM (oi.completed_at - COALESCE(oi.fired_at, oi.created_at)))))), 0)::int AS avg_ticket_sec,
             COUNT(DISTINCT oi.round_id)::int AS recall_rounds_count
           FROM bep_order_items oi
           JOIN bep_table_sessions s ON s.id = oi.session_id
           WHERE oi.branch_id = ?
             AND s.business_date = ?
             AND oi.kds_status = 'da_len'
             AND oi.completed_at IS NOT NULL
             AND (oi.is_combo_child = true OR NOT EXISTS (SELECT 1 FROM bep_order_items ch WHERE ch.parent_order_item_id = oi.id))`,
          branchId, today,
        ),
      ]);

      const counts = { bep_nuong: 0, bep_nong: 0, bep_lau: 0, bar: 0, total: 0 };
      let heldCount = 0;
      let overdueCount = 0;
      const nowMs = Date.now();
      for (const r of allRows) {
        if (r.kds_status !== 'da_len') {
          if (r.station in counts) counts[r.station]++;
          counts.total++;
          if (r.is_held) heldCount++;
          else if (nowMs - Date.parse(r.fired_at || r.created_at) >= 900_000) overdueCount++;
        }
      }
      const isFilteredStation = station && station !== 'all' && station !== 'expo' && VALID_STATIONS.has(station);
      const items = isFilteredStation
        ? allRows.filter(r => r.station === station)
        : allRows;

      let roundDoneItems = [];
      const activeRoundIds = [...new Set(items.map(r => r.round_id))];
      if (activeRoundIds.length) {
        const doneConds = [
          'oi.round_id = ANY(?)',
          "oi.kds_status = 'da_len'",
          '(oi.is_combo_child = true OR NOT EXISTS (SELECT 1 FROM bep_order_items ch WHERE ch.parent_order_item_id = oi.id))',
        ];
        const doneArgs = [activeRoundIds];
        if (isFilteredStation) {
          doneConds.push('oi.station = ?');
          doneArgs.push(station);
        }
        roundDoneItems = await db.all(
          `SELECT oi.id, oi.round_id, oi.session_id, oi.item_name, oi.variant_label, oi.modifier_text, oi.qty, oi.note,
                  oi.station, oi.kds_status, oi.is_combo_child, oi.parent_order_item_id,
                  oi.is_held, oi.held_at, oi.fired_at, oi.completed_at, oi.created_at, oi.updated_at,
                  r.round_no, r.note AS round_note, t.table_code, t.name AS table_name, t.area
           FROM bep_order_items oi
           JOIN bep_order_rounds r ON r.id = oi.round_id
           JOIN bep_table_sessions s ON s.id = oi.session_id
           JOIN bep_tables t ON t.id = s.table_id
           WHERE ${doneConds.join(' AND ')}
           ORDER BY oi.id ASC`,
          ...doneArgs,
        );
      }

      return json({
        branch_id: branchId,
        station: station || 'all',
        counts,
        held_count: heldCount,
        items,
        round_done_items: roundDoneItems,
        metrics: {
          completed_today: Number(metricRow?.completed_today) || 0,
          avg_ticket_sec: Number(metricRow?.avg_ticket_sec) || 0,
          overdue_count: overdueCount,
          recall_rounds_count: Number(metricRow?.recall_rounds_count) || 0,
        },
        server_now: new Date().toISOString(),
      }, 200, hdr);
    }

    // POST /api/kds/rounds/:roundId/hold (Fresh KDS Hold & Fire — giữ cả phiếu hoặc riêng 1 trạm như Bếp Lẩu)
    m = /^\/api\/kds\/rounds\/(\d+)\/hold$/.exec(path);
    if (method === 'POST' && m) {
      const roundId = Number(m[1]);
      const body = await readJson(req);
      const hold = Boolean(body.hold);
      const station = optStr(body.station, 20);
      const filterStation = station && station !== 'all' && station !== 'expo' && VALID_STATIONS.has(station);

      const out = await db.tx(async tx => {
        const conds = [
          'oi.round_id = ?',
          'oi.branch_id = ?',
          "oi.kds_status IN ('moi','dang_lam')",
          '(oi.is_combo_child = true OR NOT EXISTS (SELECT 1 FROM bep_order_items ch WHERE ch.parent_order_item_id = oi.id))',
        ];
        const args = [roundId, branchId];
        if (!hold) conds.push('oi.is_held = true');
        if (filterStation) {
          conds.push('oi.station = ?');
          args.push(station);
        }
        const rows = await tx.all(
          `SELECT oi.id FROM bep_order_items oi WHERE ${conds.join(' AND ')} FOR UPDATE`,
          ...args,
        );
        if (!rows.length) return { ok: true, round_id: roundId, hold, updated_count: 0 };
        const ids = rows.map(r => r.id);
        if (hold) {
          await tx.run(
            'UPDATE bep_order_items SET is_held = true, held_at = now(), updated_at = now() WHERE id = ANY(?)',
            ids,
          );
        } else {
          await tx.run(
            'UPDATE bep_order_items SET is_held = false, held_at = NULL, fired_at = now(), updated_at = now() WHERE id = ANY(?)',
            ids,
          );
        }
        return { ok: true, round_id: roundId, hold, updated_count: ids.length };
      });
      return json(out, 200, hdr);
    }

    // GET /api/kds/recall (Fresh KDS lịch sử 20 phiếu vừa hoàn thành để gọi lại)
    if (method === 'GET' && path === '/api/kds/recall') {
      const doneRows = await db.all(
        `SELECT oi.id, oi.round_id, oi.item_name, oi.variant_label, oi.modifier_text, oi.note, oi.qty,
                oi.station, oi.fired_at, oi.created_at, oi.completed_at,
                r.round_no, t.table_code, t.name AS table_name, t.area
         FROM bep_order_items oi
         JOIN bep_order_rounds r ON r.id = oi.round_id
         JOIN bep_table_sessions s ON s.id = oi.session_id
         JOIN bep_tables t ON t.id = s.table_id
         WHERE oi.branch_id = ?
           AND oi.kds_status = 'da_len'
           AND oi.completed_at IS NOT NULL
           AND (oi.is_combo_child = true OR NOT EXISTS (SELECT 1 FROM bep_order_items ch WHERE ch.parent_order_item_id = oi.id))
         ORDER BY oi.completed_at DESC, oi.id DESC
         LIMIT 200`,
        branchId,
      );
      const byRound = new Map();
      for (const r of doneRows) {
        if (!byRound.has(r.round_id)) {
          byRound.set(r.round_id, {
            round_id: r.round_id,
            round_no: r.round_no,
            table_code: r.table_code,
            table_name: r.table_name,
            area: r.area,
            completed_at: r.completed_at,
            _minStart: Date.parse(r.fired_at || r.created_at),
            _maxDone: Date.parse(r.completed_at),
            items: [],
          });
        }
        const g = byRound.get(r.round_id);
        const startMs = Date.parse(r.fired_at || r.created_at);
        const doneMs = Date.parse(r.completed_at);
        if (startMs < g._minStart) g._minStart = startMs;
        if (doneMs > g._maxDone) { g._maxDone = doneMs; g.completed_at = r.completed_at; }
        g.items.push({
          id: r.id,
          item_name: r.item_name,
          variant_label: r.variant_label,
          modifier_text: r.modifier_text,
          note: r.note,
          qty: r.qty,
          station: r.station,
          completed_at: r.completed_at,
        });
      }
      const rounds = [...byRound.values()]
        .sort((a, b) => b._maxDone - a._maxDone)
        .slice(0, 20)
        .map(({ _minStart, _maxDone, ...rest }) => ({
          ...rest,
          duration_sec: Math.max(0, Math.round((_maxDone - _minStart) / 1000)),
        }));
      return json({ branch_id: branchId, rounds }, 200, hdr);
    }

    // POST /api/kds/rounds/:roundId/recall (Gọi lại phiếu đã hoàn thành về màn bếp)
    m = /^\/api\/kds\/rounds\/(\d+)\/recall$/.exec(path);
    if (method === 'POST' && m) {
      const roundId = Number(m[1]);
      const body = await readJson(req);
      const reqIds = Array.isArray(body.item_ids)
        ? [...new Set(body.item_ids.map(Number).filter(n => Number.isInteger(n) && n > 0))]
        : [];

      const out = await db.tx(async tx => {
        const conds = [
          'oi.round_id = ?',
          'oi.branch_id = ?',
          "oi.kds_status = 'da_len'",
          '(oi.is_combo_child = true OR NOT EXISTS (SELECT 1 FROM bep_order_items ch WHERE ch.parent_order_item_id = oi.id))',
        ];
        const args = [roundId, branchId];
        if (reqIds.length) {
          conds.push('oi.id = ANY(?)');
          args.push(reqIds);
        }
        const rows = await tx.all(
          `SELECT oi.id, oi.parent_order_item_id FROM bep_order_items oi WHERE ${conds.join(' AND ')} FOR UPDATE`,
          ...args,
        );
        if (!rows.length) return { ok: true, round_id: roundId, recalled_count: 0 };
        const ids = rows.map(r => r.id);
        await tx.run(
          "UPDATE bep_order_items SET kds_status = 'dang_lam', completed_at = NULL, is_held = false, updated_at = now() WHERE id = ANY(?)",
          ids,
        );
        const parentIds = [...new Set(rows.map(r => r.parent_order_item_id).filter(Boolean))];
        for (const pid of parentIds) {
          await tx.run(
            "UPDATE bep_order_items SET kds_status = 'dang_lam', completed_at = NULL, updated_at = now() WHERE id = ? AND kds_status <> 'da_huy'",
            pid,
          );
        }
        return { ok: true, round_id: roundId, recalled_count: ids.length };
      });
      return json(out, 200, hdr);
    }

    // POST /api/kds/items/batch-status (Gom theo món / Bump cả phiếu -> 1 chạm cập nhật cả mẻ)
    if (method === 'POST' && path === '/api/kds/items/batch-status') {
      const body = await readJson(req);
      const nextStatus = optStr(body.status || body.kds_status, 20);
      if (!VALID_KDS_STATUS.has(nextStatus)) throw new HttpError(400, 'Trạng thái không hợp lệ');
      const ids = Array.isArray(body.ids)
        ? [...new Set(body.ids.map(Number).filter(n => Number.isInteger(n) && n > 0))]
        : [];
      if (!ids.length) throw new HttpError(400, 'Thiếu danh sách ID món');

      const out = await db.tx(async tx => {
        const rows = await tx.all(
          `SELECT oi.id, oi.parent_order_item_id, oi.kds_status, r.approval_status
           FROM bep_order_items oi
           JOIN bep_order_rounds r ON r.id = oi.round_id
           WHERE oi.id = ANY(?) FOR UPDATE`,
          ids,
        );
        const valid = rows.filter(r => r.approval_status === 'da_duyet' && r.kds_status !== 'da_huy' && r.kds_status !== 'cho_duyet');
        if (!valid.length) return { updated_count: 0, status: nextStatus };

        const validIds = valid.map(r => r.id);
        await tx.run(
          `UPDATE bep_order_items
           SET kds_status = ?,
               completed_at = CASE WHEN ?::text = 'da_len' THEN now() ELSE NULL END,
               is_held = CASE WHEN ?::text = 'da_len' THEN false ELSE is_held END,
               updated_at = now()
           WHERE id = ANY(?)`,
          nextStatus, nextStatus, nextStatus, validIds,
        );

        const parentIds = [...new Set(valid.map(r => r.parent_order_item_id).filter(Boolean))];
        for (const pid of parentIds) {
          const sibs = await tx.all(
            "SELECT kds_status FROM bep_order_items WHERE parent_order_item_id = ? AND kds_status <> 'da_huy'",
            pid,
          );
          if (sibs.length) {
            const allDone = sibs.every(s => s.kds_status === 'da_len');
            const anyWork = sibs.some(s => s.kds_status === 'dang_lam' || s.kds_status === 'da_len');
            const pSt = allDone ? 'da_len' : (anyWork ? 'dang_lam' : 'moi');
            await tx.run(
              `UPDATE bep_order_items
               SET kds_status = ?,
                   completed_at = CASE WHEN ?::text = 'da_len' THEN now() ELSE NULL END,
                   updated_at = now()
               WHERE id = ?`,
              pSt, pSt, pid,
            );
          }
        }
        return { updated_count: validIds.length, status: nextStatus };
      });
      return json(out, 200, hdr);
    }

    // PATCH /api/kds/items/:id/status (Gạch ngang từng món / Bỏ gạch / Đổi trạng thái)
    m = /^\/api\/kds\/items\/(\d+)\/status$/.exec(path);
    if (method === 'PATCH' && m) {
      const id = Number(m[1]);
      const body = await readJson(req);
      const nextStatus = optStr(body.status || body.kds_status, 20);
      if (!VALID_KDS_STATUS.has(nextStatus)) throw new HttpError(400, 'Trạng thái không hợp lệ');

      const updated = await db.tx(async tx => {
        const item = await tx.get('SELECT * FROM bep_order_items WHERE id = ? FOR UPDATE', id);
        if (!item) throw new HttpError(404, 'Không tìm thấy món');
        if (item.kds_status === 'da_huy') throw new HttpError(409, 'Món đã bị hủy');
        if (item.kds_status === 'cho_duyet') throw new HttpError(409, 'Món chưa được duyệt xuống bếp');

        const row = await tx.get(
          `UPDATE bep_order_items
           SET kds_status = ?,
               completed_at = CASE WHEN ?::text = 'da_len' THEN now() ELSE NULL END,
               is_held = CASE WHEN ?::text = 'da_len' THEN false ELSE is_held END,
               updated_at = now()
           WHERE id = ?
           RETURNING *`,
          nextStatus, nextStatus, nextStatus, id,
        );
        if (item.parent_order_item_id) {
          const sibs = await tx.all(
            "SELECT kds_status FROM bep_order_items WHERE parent_order_item_id = ? AND kds_status <> 'da_huy'",
            item.parent_order_item_id,
          );
          if (sibs.length) {
            const allDone = sibs.every(s => s.kds_status === 'da_len');
            const anyWork = sibs.some(s => s.kds_status === 'dang_lam' || s.kds_status === 'da_len');
            const pSt = allDone ? 'da_len' : (anyWork ? 'dang_lam' : 'moi');
            await tx.run(
              `UPDATE bep_order_items
               SET kds_status = ?,
                   completed_at = CASE WHEN ?::text = 'da_len' THEN now() ELSE NULL END,
                   updated_at = now()
               WHERE id = ?`,
              pSt, pSt, item.parent_order_item_id,
            );
          }
        }
        return row;
      });
      return json({ item: updated }, 200, hdr);
    }

    // POST /api/kds/items/:id/cancel (bắt buộc lý do + tự hoàn tồn BOM)
    m = /^\/api\/kds\/items\/(\d+)\/cancel$/.exec(path);
    if (method === 'POST' && m) {
      const id = Number(m[1]);
      const body = await readJson(req);
      const reason = optStr(body.reason, 200);
      if (!reason) throw new HttpError(400, 'Vui lòng nhập lý do hủy món');

      const out = await db.tx(async tx => {
        const item = await tx.get('SELECT * FROM bep_order_items WHERE id = ? FOR UPDATE', id);
        if (!item) throw new HttpError(404, 'Không tìm thấy món');
        if (item.kds_status === 'da_huy') return { already_cancelled: true, restored_bom_rows: 0 };

        await tx.run(
          "UPDATE bep_order_items SET kds_status = 'da_huy', cancel_reason = ?, updated_at = now() WHERE id = ?",
          reason, id,
        );
        let restored = await reverseBomForOrderItemTx(tx, id);
        if (!item.is_combo_child) {
          // Nếu hủy món cha Combo -> hủy luôn các dòng con
          await tx.run(
            "UPDATE bep_order_items SET kds_status = 'da_huy', cancel_reason = ?, updated_at = now() WHERE parent_order_item_id = ?",
            reason, id,
          );
        } else if (item.parent_order_item_id) {
          // Nếu tất cả dòng con Combo đều bị hủy -> hủy dòng cha & hoàn BOM dòng cha
          const left = await tx.get(
            "SELECT count(*)::int AS n FROM bep_order_items WHERE parent_order_item_id = ? AND kds_status <> 'da_huy'",
            item.parent_order_item_id,
          );
          if ((left?.n || 0) === 0) {
            await tx.run(
              "UPDATE bep_order_items SET kds_status = 'da_huy', cancel_reason = ?, updated_at = now() WHERE id = ?",
              reason, item.parent_order_item_id,
            );
            restored += await reverseBomForOrderItemTx(tx, item.parent_order_item_id);
          }
        }
        return { ok: true, id, restored_bom_rows: restored };
      });
      return json(out, 200, hdr);
    }

    // Menu management & settings
    if (method === 'GET' && path === '/api/menu-manage') {
      const menu = await loadPublicMenu(db);
      const settings = await getBranchSettings(db, branchId);
      return json({ ...menu, settings }, 200, hdr);
    }

    m = /^\/api\/menu-manage\/items\/(\d+)\/stock$/.exec(path);
    if (method === 'PATCH' && m) {
      const id = Number(m[1]);
      const body = await readJson(req);
      const inStock = Boolean(body.in_stock);
      await db.run('UPDATE bep_items SET in_stock = ? WHERE id = ?', inStock, id);
      return json({ ok: true, id, in_stock: inStock }, 200, hdr);
    }

    if (method === 'GET' && path === '/api/tables') {
      const tables = await db.all('SELECT * FROM bep_tables WHERE branch_id = ? ORDER BY table_code', branchId);
      return json({ branch_id: branchId, tables }, 200, hdr);
    }

    if (method === 'POST' && path === '/api/tables') {
      const body = await readJson(req);
      const code = optStr(body.table_code, 20).toUpperCase();
      const name = optStr(body.name, 60) || `Bàn ${code}`;
      const area = optStr(body.area, 60) || 'Tầng trệt';
      if (!code) throw new HttpError(400, 'Thiếu mã bàn');
      const qrToken = optStr(body.qr_token, 60) || `cn${branchId}-${code.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
      const id = await db.insert(
        'INSERT INTO bep_tables (branch_id, table_code, name, area, qr_token, active) VALUES (?, ?, ?, ?, ?, true)',
        branchId, code, name, area, qrToken,
      );
      const table = await db.get('SELECT * FROM bep_tables WHERE id = ?', id);
      return json({ table }, 201, hdr);
    }

    if (method === 'PUT' && path === '/api/settings') {
      const body = await readJson(req);
      const cur = await getBranchSettings(db, branchId);
      const reqApp = body.require_approval !== undefined ? Boolean(body.require_approval) : cur.require_approval;
      const reqPin = body.require_pin !== undefined ? Boolean(body.require_pin) : cur.require_pin;
      const auto86 = body.auto_86_from_bom !== undefined ? Boolean(body.auto_86_from_bom) : cur.auto_86_from_bom;
      await db.run(
        `INSERT INTO bep_branch_settings (branch_id, require_approval, require_pin, auto_86_from_bom, updated_at)
         VALUES (?, ?, ?, ?, now())
         ON CONFLICT (branch_id) DO UPDATE SET
           require_approval = EXCLUDED.require_approval,
           require_pin = EXCLUDED.require_pin,
           auto_86_from_bom = EXCLUDED.auto_86_from_bom,
           updated_at = now()`,
        branchId, reqApp, reqPin, auto86,
      );
      return json({ settings: { branch_id: branchId, require_approval: reqApp, require_pin: reqPin, auto_86_from_bom: auto86 } }, 200, hdr);
    }

    if (method === 'POST' && path === '/api/admin/seed-menu') {
      const res = await seedMenuCatalog(db);
      return json({ ok: true, ...res }, 200, hdr);
    }

    // ===== BOM & INVENTORY ROUTES =====
    if (method === 'GET' && path === '/api/bom/stock') {
      const data = await computeRealtimeBomStock(db, branchId, today);
      return json(data, 200, hdr);
    }

    if (method === 'GET' && path === '/api/bom/variance') {
      const data = await getBomVariance(db, {
        branchId,
        from: url.searchParams.get('from'),
        to: url.searchParams.get('to'),
      });
      return json(data, 200, hdr);
    }

    if (method === 'GET' && path === '/api/bom/ingredients') {
      const rows = await db.all('SELECT * FROM bep_ingredients WHERE active = true ORDER BY category, name');
      return json({ ingredients: rows }, 200, hdr);
    }

    if (method === 'POST' && path === '/api/bom/ingredients') {
      const b = await readJson(req);
      const code = optStr(b.code, 50).toUpperCase();
      const name = optStr(b.name, 150);
      if (!code || !name) throw new HttpError(400, 'Thiếu mã hoặc tên nguyên liệu');
      const id = await db.insert(
        `INSERT INTO bep_ingredients
          (code, name, category, stock_unit, recipe_unit, conversion_rate, unit_cost_vnd, default_waste_pct, kk_product_id, safety_stock_days, active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, true)`,
        code, name, optStr(b.category, 80) || 'Nguyên liệu',
        optStr(b.stock_unit, 30) || 'kg', optStr(b.recipe_unit, 30) || 'g',
        Math.max(0.0001, Number(b.conversion_rate) || 1000),
        Math.max(0, Math.round(Number(b.unit_cost_vnd) || 0)),
        Math.max(0, Math.min(99, Number(b.default_waste_pct) || 0)),
        b.kk_product_id ? Number(b.kk_product_id) : null,
        Math.max(0, Number(b.safety_stock_days) || 2),
      );
      return json({ ingredient: await db.get('SELECT * FROM bep_ingredients WHERE id = ?', id) }, 201, hdr);
    }

    if (method === 'POST' && path === '/api/bom/ingredients/sync-kk') {
      const body = await readJson(req);
      const res = await syncIngredientsFromKk(db, body.branch_id ? Number(body.branch_id) : null);
      return json(res, 200, hdr);
    }

    if (method === 'GET' && path === '/api/bom/recipes') {
      const variants = await db.all(
        `SELECT v.id AS variant_id, v.item_id, v.label AS variant_label, v.price_vnd, v.sku,
                i.name AS item_name, i.is_combo, i.station, i.in_stock,
                c.slug AS category_slug, c.name AS category_name
         FROM bep_item_variants v
         JOIN bep_items i ON i.id = v.item_id
         JOIN bep_categories c ON c.id = i.category_id
         WHERE v.active = true AND i.active = true
         ORDER BY c.sort_order, i.sort_order, v.sort_order`,
      );
      const bomMap = await resolveEffectiveBomByVariant(db);
      const recipes = variants.map(v => {
        const lines = (bomMap.get(v.variant_id) || []).map(l => {
          const mt = calcRecipeLineMetrics(l);
          return {
            ingredient_id: l.ingredient_id,
            code: l.code,
            ingredient_name: l.ingredient_name,
            qty_recipe_unit: Number(l.qty_recipe_unit),
            recipe_unit: l.recipe_unit,
            stock_unit: l.stock_unit,
            waste_pct: mt.waste_pct,
            cost_vnd: Math.round(mt.cost_vnd),
            source: l.source || 'direct',
          };
        });
        const cost = Math.round(lines.reduce((s, l) => s + l.cost_vnd, 0));
        const price = Number(v.price_vnd) || 0;
        return {
          ...v,
          price_vnd: price,
          has_recipe: lines.length > 0,
          theoretical_cost_vnd: cost,
          food_cost_pct: price > 0 ? Math.round((cost / price) * 1000) / 10 : 0,
          lines,
        };
      });
      return json({
        total_variants: recipes.length,
        configured_count: recipes.filter(r => r.has_recipe).length,
        recipes,
      }, 200, hdr);
    }

    m = /^\/api\/bom\/recipes\/(\d+)$/.exec(path);
    if (method === 'PUT' && m) {
      const variantId = Number(m[1]);
      const v = await db.get('SELECT id, price_vnd FROM bep_item_variants WHERE id = ?', variantId);
      if (!v) throw new HttpError(404, 'Không tìm thấy biến thể món');
      const body = await readJson(req);
      const lines = Array.isArray(body.lines) ? body.lines : [];
      await db.tx(async tx => {
        await tx.run('DELETE FROM bep_recipes WHERE variant_id = ?', variantId);
        const seen = new Set();
        for (const l of lines) {
          const ingId = Number(l.ingredient_id);
          const qty = Number(l.qty_recipe_unit);
          if (!Number.isInteger(ingId) || ingId <= 0 || !Number.isFinite(qty) || qty <= 0) continue;
          if (seen.has(ingId)) continue;
          seen.add(ingId);
          const waste = l.waste_pct === null || l.waste_pct === undefined || l.waste_pct === '' ? null : Math.max(0, Math.min(99, Number(l.waste_pct)));
          await tx.run(
            'INSERT INTO bep_recipes (variant_id, ingredient_id, qty_recipe_unit, waste_pct, note) VALUES (?, ?, ?, ?, ?)',
            variantId, ingId, qty, waste, optStr(l.note, 200),
          );
        }
      });
      const bomMap = await resolveEffectiveBomByVariant(db, [variantId]);
      const saved = (bomMap.get(variantId) || []).map(l => ({
        ingredient_id: l.ingredient_id,
        ingredient_name: l.ingredient_name,
        qty_recipe_unit: Number(l.qty_recipe_unit),
        recipe_unit: l.recipe_unit,
        cost_vnd: Math.round(calcRecipeLineMetrics(l).cost_vnd),
      }));
      const cost = saved.reduce((s, l) => s + l.cost_vnd, 0);
      return json({
        variant_id: variantId,
        lines: saved,
        theoretical_cost_vnd: cost,
        food_cost_pct: v.price_vnd > 0 ? Math.round((cost / v.price_vnd) * 1000) / 10 : 0,
      }, 200, hdr);
    }

    m = /^\/api\/bom\/recipes\/(\d+)\/copy-from$/.exec(path);
    if (method === 'POST' && m) {
      const targetId = Number(m[1]);
      const body = await readJson(req);
      const sourceId = Number(body.source_variant_id);
      const mult = Math.max(0.1, Math.min(20, Number(body.multiplier) || 2));
      if (!Number.isInteger(sourceId) || sourceId <= 0 || sourceId === targetId) {
        throw new HttpError(400, 'Biến thể nguồn không hợp lệ');
      }
      const src = await db.all('SELECT * FROM bep_recipes WHERE variant_id = ? ORDER BY id', sourceId);
      if (!src.length) throw new HttpError(400, 'Biến thể nguồn chưa có định lượng');
      await db.tx(async tx => {
        await tx.run('DELETE FROM bep_recipes WHERE variant_id = ?', targetId);
        for (const l of src) {
          await tx.run(
            'INSERT INTO bep_recipes (variant_id, ingredient_id, qty_recipe_unit, waste_pct, note) VALUES (?, ?, ?, ?, ?)',
            targetId, l.ingredient_id, Math.round(Number(l.qty_recipe_unit) * mult * 1000) / 1000, l.waste_pct, l.note || '',
          );
        }
      });
      return json({ ok: true, target_variant_id: targetId, copied_lines: src.length, multiplier: mult }, 200, hdr);
    }

    throw new HttpError(404, 'Không tìm thấy API');
  }

  return {
    async handle(request, { db, assets = null } = {}, mode = 'admin') {
      const url = new URL(request.url);
      if (!url.pathname.startsWith('/api/')) {
        return typeof assets === 'function' ? assets(request) : new Response('Not found', { status: 404 });
      }
      try {
        return mode === 'guest'
          ? await handleGuest(request, url, request.method, db)
          : await handleAdmin(request, url, request.method, db);
      } catch (err) {
        if (err instanceof HttpError) return json({ error: err.message, code: err.code || undefined }, err.status);
        console.error('[bep error]', err);
        return json({ error: err?.message || 'Lỗi máy chủ' }, 500);
      }
    },
  };
}
