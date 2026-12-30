// Mobile-first Staff / KDS / BOM App (/bep)
// Bottom nav 4 tab: Duyệt & Bàn | Bếp KDS 4 trạm (SLA Timer + Dark Mode) | BOM & Tồn kho real-time | Menu & QR
import { CALL_TYPE_LABELS, STATION_LABELS, KDS_STATUS_LABELS } from '../shared/modifiers.js';

const root = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtVnd = n => `${Math.round(Number(n) || 0).toLocaleString('vi-VN')}đ`;
const fmtNum = n => (Math.round((Number(n) || 0) * 100) / 100).toString();
const minsSince = iso => Math.max(0, Math.floor((Date.now() - Date.parse(iso || Date.now())) / 60000));

const state = {
  loading: true,
  authenticated: false,
  user: null,
  branches: [],
  branchId: 1,
  tab: 'duyet', // 'duyet' | 'kds' | 'bom' | 'menu'
  bomSub: 'stock', // 'stock' | 'recipes' | 'variance'
  station: 'all',
  kdsView: 'tickets', // 'tickets' | 'grouped'
  kdsHighlight: '',
  kdsDark: false,
  soundOn: false,
  lastRev: '',
  lastKdsPending: 0,
  pulse: { pending_approvals: 0, open_calls: 0, kds_pending: 0, low_stock_count: 0 },
  // data
  overview: { settings: { require_approval: true, auto_86_from_bom: false }, open_calls: [], pending_rounds: [], active_sessions: [], all_tables: [] },
  kds: { counts: { bep_nuong: 0, bep_nong: 0, bep_lau: 0, bar: 0, total: 0 }, items: [] },
  bomStock: { kk_connected: false, out_count: 0, low_count: 0, items: [] },
  bomRecipes: { total_variants: 0, configured_count: 0, recipes: [] },
  bomIngredients: [],
  bomVariance: { rows: [], from: '', to: '' },
  menuData: { categories: [], items: [], settings: { require_approval: true, auto_86_from_bom: false } },
  tables: [],
  searchMenu: '',
  searchRecipe: '',
  sheet: null, // null | { type:'cancel', item } | { type:'recipe', recipe, lines }
  toast: null,
  busy: false,
};

let audioCtx = null;
function playChime() {
  if (!state.soundOn) return;
  try {
    audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'sine'; osc.frequency.value = 880;
    g.gain.setValueAtTime(0.08, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.35);
    osc.connect(g); g.connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + 0.35);
  } catch {}
}

let toastTimer = null;
function showToast(msg, kind = '') {
  state.toast = { msg, kind };
  let el = document.querySelector('.b-toast');
  if (!el) { el = document.createElement('div'); document.body.appendChild(el); }
  el.className = `b-toast ${kind}`; el.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { state.toast = null; el?.remove(); }, 2500);
}

async function api(path, opts = {}) {
  const res = await fetch(path, {
    method: opts.method || 'GET',
    headers: opts.body ? { 'Content-Type': 'application/json' } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !path.includes('/auth/')) {
    state.authenticated = false; state.user = null; render();
    throw new Error('Phiên đăng nhập đã hết hạn');
  }
  if (!res.ok) throw new Error(data.error || `Lỗi ${res.status}`);
  return data;
}

async function checkSession() {
  try {
    const d = await api('/api/auth/session');
    state.authenticated = !!d.authenticated;
    state.user = d.user;
    state.branches = d.branches || [];
    if (d.user?.branch_id) state.branchId = d.user.branch_id;
    else if (state.branches[0]) state.branchId = state.branches[0].id;
    if (state.authenticated) await Promise.all([loadPulse(), loadCurrentTab()]);
  } catch {}
  state.loading = false;
  render();
}

async function loadPulse() {
  if (!state.authenticated) return;
  try {
    const p = await api(`/api/pulse?branch_id=${state.branchId}`);
    if (state.lastKdsPending > 0 && p.kds_pending > state.lastKdsPending) playChime();
    state.lastKdsPending = p.kds_pending;
    state.pulse = p;
    if (p.rev !== state.lastRev) {
      state.lastRev = p.rev;
      await loadCurrentTab(false);
      render();
    }
  } catch {}
}

async function loadCurrentTab(doRender = true) {
  if (!state.authenticated) return;
  try {
    if (state.tab === 'duyet') {
      state.overview = await api(`/api/overview?branch_id=${state.branchId}`);
    } else if (state.tab === 'kds') {
      state.kds = await api(`/api/kds/queue?branch_id=${state.branchId}&station=${state.station}`);
    } else if (state.tab === 'bom') {
      if (state.bomSub === 'stock') state.bomStock = await api(`/api/bom/stock?branch_id=${state.branchId}`);
      else if (state.bomSub === 'recipes') {
        const [r, ing] = await Promise.all([api('/api/bom/recipes'), api('/api/bom/ingredients')]);
        state.bomRecipes = r; state.bomIngredients = ing.ingredients || [];
      } else state.bomVariance = await api(`/api/bom/variance?branch_id=${state.branchId}`);
    } else if (state.tab === 'menu') {
      const [md, tb] = await Promise.all([api(`/api/menu-manage?branch_id=${state.branchId}`), api(`/api/tables?branch_id=${state.branchId}`)]);
      state.menuData = md; state.tables = tb.tables || [];
    }
  } catch (e) { showToast(e.message, 'bad'); }
  if (doRender) render();
}

function renderLogin() {
  root.innerHTML = `<div class="b-login-wrap">
    <form class="b-login-card" id="login-form">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px">
        <div class="b-logo"><svg width="20" height="20" viewBox="0 0 128 128"><path d="M64 26L98 92H30L64 26Z" fill="none" stroke="#fff" stroke-width="10" stroke-linejoin="round"/><path d="M64 52c8 10 12 18 12 24a12 12 0 1 1-24 0c0-6 4-14 12-24Z" fill="#fff"/></svg></div>
        <div>
          <div style="font-size:19px;font-weight:800">Kẻng BBQ — Bếp &amp; BOM</div>
          <div class="b-sub">Dùng chung tài khoản Tổng hoặc Kiểm kho</div>
        </div>
      </div>
      <div class="b-field"><label>Tài khoản</label><input class="b-in" name="username" autocomplete="username" placeholder="tong hoặc admin" required></div>
      <div class="b-field"><label>Mật khẩu</label><input class="b-in" name="password" type="password" autocomplete="current-password" placeholder="••••••" required></div>
      <div style="margin-top:16px"><button class="b-btn primary full" type="submit">Đăng nhập</button></div>
    </form>
  </div>`;
}

function renderDuyetTab() {
  const { open_calls: calls, pending_rounds: rounds, active_sessions: sessions } = state.overview;
  const callsHtml = calls.length ? `
    <div class="b-sec-head"><h3 class="b-sec-title">🔔 Yêu cầu tại bàn (${calls.length})</h3></div>
    ${calls.map(c => `<div class="b-call-row">
      <div><strong>${esc(c.table_name)}</strong> · ${esc(CALL_TYPE_LABELS[c.call_type] || c.call_type)} <span class="b-sub">(${minsSince(c.created_at)}p trước)</span></div>
      <button class="b-btn ok sm" data-resolve-call="${c.id}">Đã xong</button>
    </div>`).join('')}
  ` : '';

  const roundsHtml = rounds.length ? `
    <div class="b-sec-head"><h3 class="b-sec-title">⏳ Đơn khách chờ duyệt 1 chạm (${rounds.length})</h3></div>
    <div class="b-grid cols-2">
      ${rounds.map(r => `<div class="b-card warn">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <div><strong style="font-size:16px">${esc(r.table_name)}</strong> <span class="b-sub">Đợt ${r.round_no} · ${minsSince(r.created_at)}p trước</span></div>
          <span class="b-tag warn">Chờ duyệt</span>
        </div>
        ${r.items.map(it => `<div style="display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px dashed var(--line)">
          <span><strong>${it.qty}×</strong> ${esc(it.item_name)} ${it.modifier_text ? `<span class="b-sub">(${esc(it.modifier_text)})</span>` : ''}</span>
          <span style="font-weight:700">${fmtVnd((Number(it.unit_price_vnd) + Number(it.modifier_price_vnd)) * it.qty)}</span>
        </div>`).join('')}
        ${r.note ? `<div class="b-sub" style="margin-top:6px">Ghi chú bàn: ${esc(r.note)}</div>` : ''}
        <div style="display:grid;grid-template-columns:1fr 2fr;gap:8px;margin-top:10px">
          <button class="b-btn danger" data-reject-round="${r.id}">Từ chối</button>
          <button class="b-btn ok" data-approve-round="${r.id}">✓ Duyệt &amp; Đẩy bếp</button>
        </div>
      </div>`).join('')}
    </div>
  ` : `<div class="b-card b-empty" style="margin-bottom:10px">Không có đơn khách chờ duyệt. Khi khách quét QR gửi món, đơn sẽ hiện ngay tại đây.</div>`;

  const allTables = state.overview.all_tables || [];
  const byArea = new Map();
  for (const t of allTables) {
    if (!byArea.has(t.area)) byArea.set(t.area, []);
    byArea.get(t.area).push(t);
  }
  const tableTileState = t => {
    if (t.open_calls_count > 0) return { cls: 'call', label: `🔔 ${t.open_calls_count} yêu cầu` };
    if (t.pending_rounds_count > 0) return { cls: 'pending', label: `⏳ ${t.pending_rounds_count} chờ duyệt` };
    if (t.session_status === 'payment_requested') return { cls: 'pay', label: `🧾 ${fmtVnd(t.subtotal_vnd)}` };
    if (t.session_status === 'open') return { cls: 'open', label: `${fmtVnd(t.subtotal_vnd)}` };
    return { cls: '', label: 'Trống' };
  };
  const floorPlanHtml = `
    <div class="b-sec-head"><h3 class="b-sec-title">Sơ đồ bàn (${allTables.length})</h3></div>
    <div class="b-fp-legend">
      <span><i class="b-fp-dot" style="background:#D6D3D1"></i>Trống</span>
      <span><i class="b-fp-dot" style="background:#16A34A"></i>Đang ăn</span>
      <span><i class="b-fp-dot" style="background:#F59E0B"></i>Chờ duyệt</span>
      <span><i class="b-fp-dot" style="background:#D9531E"></i>Gọi NV</span>
      <span><i class="b-fp-dot" style="background:#EF4444"></i>Tính tiền</span>
    </div>
    ${[...byArea.entries()].map(([area, list]) => `
      <div class="b-area-title">${esc(area)} (${list.length})</div>
      <div class="b-fp-grid">
        ${list.map(t => {
          const st = tableTileState(t);
          return `<button class="b-fp-tile ${st.cls}" data-open-table="${t.id}">
            <div class="b-fp-name"><span>${esc(t.name)}</span>${t.item_count ? `<span class="b-sub">${t.item_count}m</span>` : ''}</div>
            <div class="b-fp-meta">${st.label}</div>
          </button>`;
        }).join('')}
      </div>
    `).join('')}
  `;

  return `${callsHtml}${roundsHtml}${floorPlanHtml}`;
}

function aggregateKdsItems(items) {
  const map = new Map();
  for (const it of items) {
    const key = it.item_name;
    if (!map.has(key)) {
      map.set(key, {
        item_name: it.item_name,
        total_qty: 0,
        oldest_at: it.created_at,
        station: it.station,
        ids: [],
        not_started_ids: [],
        working_ids: [],
        mods: new Map(),
        tables: new Map(),
      });
    }
    const g = map.get(key);
    g.total_qty += Number(it.qty) || 1;
    if (Date.parse(it.created_at) < Date.parse(g.oldest_at)) g.oldest_at = it.created_at;
    g.ids.push(it.id);
    if (it.kds_status === 'moi') g.not_started_ids.push(it.id);
    else if (it.kds_status === 'dang_lam') g.working_ids.push(it.id);
    const modKey = [it.modifier_text, it.note].filter(Boolean).join(' · ') || 'Mặc định';
    g.mods.set(modKey, (g.mods.get(modKey) || 0) + (Number(it.qty) || 1));
    g.tables.set(it.table_name, (g.tables.get(it.table_name) || 0) + (Number(it.qty) || 1));
  }
  return [...map.values()].sort((a, b) => b.total_qty - a.total_qty || Date.parse(a.oldest_at) - Date.parse(b.oldest_at));
}

function renderKdsTab() {
  const { counts, items } = state.kds;
  const groups = aggregateKdsItems(items);
  const stBtn = (id, label, cnt) => `<button class="b-pill-btn ${state.station === id ? 'active' : ''}" data-station="${id}">${label} <span>(${cnt})</span></button>`;
  const shownItems = state.kdsHighlight ? items.filter(it => it.item_name === state.kdsHighlight) : items;

  const allDayHtml = groups.length ? `<div class="b-allday-strip">
    ${groups.map(g => {
      const mins = minsSince(g.oldest_at);
      const cls = mins >= 15 ? 'bad' : (mins >= 8 ? 'warn' : '');
      const act = state.kdsHighlight === g.item_name ? 'active' : '';
      return `<button class="b-allday-chip ${cls} ${act}" data-kds-hl="${esc(g.item_name)}">
        <span class="b-allday-qty">${g.total_qty}</span>
        <span class="b-allday-name">${esc(g.item_name)}</span>
      </button>`;
    }).join('')}
  </div>` : '';

  const bodyHtml = !items.length
    ? '<div class="b-card b-empty">🎉 Bếp đang trống — chưa có món cần làm.</div>'
    : state.kdsView === 'grouped'
      ? `<div class="b-grid cols-3">
          ${groups.map(g => {
            const mins = minsSince(g.oldest_at);
            const slaCls = mins >= 15 ? 'bad' : (mins >= 8 ? 'warn' : 'ok');
            const targetIds = g.not_started_ids.length ? g.not_started_ids : g.ids;
            const nextSt = g.not_started_ids.length ? 'dang_lam' : 'da_len';
            const btnLbl = g.not_started_ids.length ? `▶ Làm tất cả (${g.not_started_ids.length} phiếu)` : `✓ Lên tất cả (${g.ids.length} phiếu)`;
            return `<div class="b-card ${mins >= 15 ? 'urgent' : (g.working_ids.length ? 'warn' : '')}">
              <div class="b-grp-head">
                <div class="b-grp-bigqty">${g.total_qty}</div>
                <div style="flex:1;min-width:0">
                  <div style="font-size:16px;font-weight:800;line-height:1.2">${esc(g.item_name)}</div>
                  <div style="display:flex;gap:5px;margin-top:4px;align-items:center">
                    <span class="b-tag info">${esc(STATION_LABELS[g.station] || g.station)}</span>
                    <span class="b-sla ${slaCls}">${mins}p</span>
                  </div>
                </div>
              </div>
              <div class="b-grp-sub">
                ${[...g.mods.entries()].map(([mk, q]) => `<div><strong>${q}×</strong> ${esc(mk)}</div>`).join('')}
              </div>
              <div class="b-grp-tables">
                ${[...g.tables.entries()].map(([tb, q]) => `<span class="b-tag">${esc(tb)} ×${q}</span>`).join('')}
              </div>
              <button class="b-btn ${nextSt === 'dang_lam' ? 'primary' : 'ok'} full" style="margin-top:12px" data-kds-batch="${targetIds.join(',')}" data-next-st="${nextSt}">${btnLbl}</button>
            </div>`;
          }).join('')}
        </div>`
      : `<div class="b-grid cols-3">
          ${shownItems.map(it => {
            const mins = minsSince(it.created_at);
            const slaCls = mins >= 15 ? 'bad' : (mins >= 8 ? 'warn' : 'ok');
            const cardCls = mins >= 15 ? 'urgent' : (it.kds_status === 'dang_lam' ? 'warn' : '');
            const nextStatus = it.kds_status === 'moi' ? 'dang_lam' : 'da_len';
            const nextLabel = it.kds_status === 'moi' ? '▶ Bắt đầu làm' : '✓ Đã lên món';
            return `<div class="b-card ${cardCls}">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                <strong style="font-size:16px">${esc(it.table_name)} · Đợt ${it.round_no}</strong>
                <span class="b-sla ${slaCls}">${mins}p</span>
              </div>
              <div style="display:flex;gap:5px;flex-wrap:wrap;margin:6px 0">
                <span class="b-tag info">${esc(STATION_LABELS[it.station] || it.station)}</span>
                ${it.is_combo_child ? '<span class="b-tag warn">Combo bung</span>' : ''}
                <span class="b-tag">${esc(KDS_STATUS_LABELS[it.kds_status] || it.kds_status)}</span>
              </div>
              <div style="font-size:17px;font-weight:800;margin:6px 0">${it.qty}× ${esc(it.item_name)}</div>
              ${it.variant_label && it.variant_label !== 'Tiêu chuẩn' ? `<div class="b-sub">${esc(it.variant_label)}</div>` : ''}
              ${it.modifier_text ? `<div style="margin-top:4px;font-size:13px;font-weight:700;color:var(--brand)">• ${esc(it.modifier_text)}</div>` : ''}
              ${it.note ? `<div style="margin-top:4px;font-size:13px;color:var(--warn);font-weight:700">Ghi chú: ${esc(it.note)}</div>` : ''}
              <div style="display:grid;grid-template-columns:auto 1fr;gap:8px;margin-top:12px">
                <button class="b-btn danger" data-open-cancel="${it.id}">Hủy</button>
                <button class="b-btn ${it.kds_status === 'moi' ? 'primary' : 'ok'}" data-kds-next="${it.id}" data-next-st="${nextStatus}">${nextLabel}</button>
              </div>
            </div>`;
          }).join('')}
        </div>`;

  return `
    <div class="b-sec-head" style="margin-top:2px">
      <div class="b-pills">
        ${stBtn('all', 'Tất cả', counts.total || 0)}
        ${stBtn('bep_nuong', 'Nướng', counts.bep_nuong || 0)}
        ${stBtn('bep_nong', 'Nóng', counts.bep_nong || 0)}
        ${stBtn('bep_lau', 'Lẩu', counts.bep_lau || 0)}
        ${stBtn('bar', 'Bar', counts.bar || 0)}
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
        <div class="b-kds-mode">
          <button class="${state.kdsView === 'tickets' ? 'active' : ''}" data-kds-view="tickets">Theo phiếu</button>
          <button class="${state.kdsView === 'grouped' ? 'active' : ''}" data-kds-view="grouped">Gom theo món</button>
        </div>
        <button class="b-btn soft sm" data-toggle-sound="1">${state.soundOn ? '🔊' : '🔇'}</button>
        <button class="b-btn soft sm" data-toggle-dark="1">${state.kdsDark ? '☀️' : '🌙'}</button>
      </div>
    </div>
    ${allDayHtml}
    ${bodyHtml}
  `;
}

function renderBomTab() {
  const seg = `<div class="b-seg">
    <button class="${state.bomSub === 'stock' ? 'active' : ''}" data-bom-sub="stock">Tồn real-time</button>
    <button class="${state.bomSub === 'recipes' ? 'active' : ''}" data-bom-sub="recipes">Định lượng (${state.bomRecipes.configured_count || 0})</button>
    <button class="${state.bomSub === 'variance' ? 'active' : ''}" data-bom-sub="variance">Hao hụt KK</button>
  </div>`;

  if (state.bomSub === 'stock') {
    const { items, out_count, low_count, kk_connected } = state.bomStock;
    return `${seg}
      <div class="b-sec-head" style="margin-top:0">
        <div class="b-sub">${kk_connected ? 'Đang nối tồn kho Kiểm Kho (kk_stock) · ' : ''}Hết: <strong style="color:var(--bad)">${out_count}</strong> · Sắp hết: <strong style="color:var(--warn)">${low_count}</strong></div>
        <button class="b-btn soft sm" data-sync-kk="1">↻ Đồng bộ KK</button>
      </div>
      <div class="b-grid cols-2">
        ${items.map(s => {
          const pct = s.kk_avail_qty > 0 ? Math.max(0, Math.min(100, Math.round((s.est_remaining_qty / s.kk_avail_qty) * 100))) : 0;
          const badge = s.status === 'out' ? '<span class="b-tag bad">Hết tồn ước tính</span>' : (s.status === 'low' ? '<span class="b-tag warn">Sắp hết</span>' : '<span class="b-tag ok">Ổn định</span>');
          return `<div class="b-card ${s.status === 'out' ? 'urgent' : (s.status === 'low' ? 'warn' : '')}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
              <strong>${esc(s.name)}</strong>${badge}
            </div>
            <div class="b-sub">${esc(s.code)} · ${esc(s.category)} (${esc(s.stock_unit)})</div>
            <div class="b-kv-row">
              <div class="b-kv"><span class="b-sub">Tồn KK</span><strong>${s.kk_avail_qty != null ? fmtNum(s.kk_avail_qty) : '—'}</strong></div>
              <div class="b-kv"><span class="b-sub">BOM hôm nay</span><strong style="color:var(--brand)">−${fmtNum(s.bom_used_today)}</strong></div>
              <div class="b-kv"><span class="b-sub">Còn ước tính</span><strong>${s.est_remaining_qty != null ? fmtNum(s.est_remaining_qty) : '—'}</strong></div>
            </div>
            ${s.kk_avail_qty != null ? `<div class="b-bar-bg"><div class="b-bar-fill ${s.status}" style="width:${pct}%"></div></div>` : ''}
            ${(s.status !== 'ok' && s.affected_items.length) ? `<div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px">
              ${s.affected_items.map(ai => `<button class="b-btn ${ai.in_stock ? 'danger' : 'soft'} sm" data-toggle-stock="${ai.item_id}" data-next-in="${ai.in_stock ? 0 : 1}">${ai.in_stock ? 'Khóa: ' : 'Mở: '}${esc(ai.name)}</button>`).join('')}
            </div>` : ''}
          </div>`;
        }).join('') || '<div class="b-card b-empty">Chưa có nguyên liệu BOM. Bấm "Đồng bộ KK" để kéo từ Kiểm kho.</div>'}
      </div>`;
  }

  if (state.bomSub === 'recipes') {
    const q = state.searchRecipe.trim().toLowerCase();
    const list = (state.bomRecipes.recipes || []).filter(r => !q || `${r.item_name} ${r.variant_label} ${r.category_name}`.toLowerCase().includes(q));
    return `${seg}
      <input class="b-in" id="recipe-search" placeholder="Tìm món để sửa định lượng BOM..." value="${esc(state.searchRecipe)}" style="margin-bottom:10px">
      <div class="b-grid cols-2">
        ${list.slice(0, 60).map(r => `<div class="b-card">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
            <div>
              <strong>${esc(r.item_name)}</strong>
              <div class="b-sub">${esc(r.category_name)} · ${esc(r.variant_label)} · Giá ${fmtVnd(r.price_vnd)}</div>
            </div>
            <span class="b-tag ${r.has_recipe ? 'ok' : 'warn'}">${r.has_recipe ? `FC ${r.food_cost_pct}%` : 'Chưa cài'}</span>
          </div>
          ${r.has_recipe ? `<div class="b-sub" style="margin:6px 0">Giá vốn lý thuyết: <strong>${fmtVnd(r.theoretical_cost_vnd)}</strong> (${r.lines.length} nguyên liệu)</div>` : ''}
          <button class="b-btn soft sm full" style="margin-top:8px" data-edit-recipe="${r.variant_id}">Sửa định lượng</button>
        </div>`).join('')}
      </div>`;
  }

  const rows = state.bomVariance.rows || [];
  return `${seg}
    <div class="b-sub" style="margin-bottom:8px">Đối chiếu tiêu hao lý thuyết (BOM) vs xuất dùng thực tế chốt ngày tại Kiểm kho (kk_closes)</div>
    <div class="b-grid cols-2">
      ${rows.map(r => `<div class="b-card">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <strong>${esc(r.name)}</strong>
          ${r.variance_pct != null ? `<span class="b-tag ${r.variance_pct > 10 ? 'bad' : 'ok'}">${r.variance_pct > 0 ? '+' : ''}${r.variance_pct}%</span>` : '<span class="b-tag">Chưa đủ dữ liệu</span>'}
        </div>
        <div class="b-kv-row">
          <div class="b-kv"><span class="b-sub">Lý thuyết BOM</span><strong>${fmtNum(r.theoretical_qty)} ${esc(r.stock_unit)}</strong></div>
          <div class="b-kv"><span class="b-sub">Thực tế KK</span><strong>${r.actual_qty != null ? fmtNum(r.actual_qty) : '—'} ${esc(r.stock_unit)}</strong></div>
          <div class="b-kv"><span class="b-sub">Chênh lệch</span><strong>${r.variance_qty != null ? (r.variance_qty > 0 ? '+' : '') + fmtNum(r.variance_qty) : '—'}</strong></div>
        </div>
      </div>`).join('') || '<div class="b-card b-empty">Chưa có dữ liệu đối chiếu.</div>'}
    </div>`;
}

function renderMenuTab() {
  const st = state.menuData.settings || {};
  const q = state.searchMenu.trim().toLowerCase();
  const list = (state.menuData.items || []).filter(it => !q || it.name.toLowerCase().includes(q));
  return `
    <div class="b-card" style="margin-bottom:12px">
      <h3 class="b-sec-title" style="margin-bottom:4px">Cấu hình luồng đặt món (kiểu mMenu)</h3>
      <div class="b-switch-row">
        <div><strong>Chờ nhân viên duyệt 1 chạm</strong><div class="b-sub">Bật để chống đặt ảo · Tắt để đẩy thẳng vào bếp</div></div>
        <button class="b-toggle ${st.require_approval ? 'on' : ''}" data-setting="require_approval" data-val="${st.require_approval ? 0 : 1}"></button>
      </div>
      <div class="b-switch-row">
        <div><strong>Tự khóa món khi hết tồn BOM</strong><div class="b-sub">Khi nguyên liệu ước tính ≤ 0 sẽ tự báo hết trên menu khách</div></div>
        <button class="b-toggle ${st.auto_86_from_bom ? 'on' : ''}" data-setting="auto_86_from_bom" data-val="${st.auto_86_from_bom ? 0 : 1}"></button>
      </div>
    </div>

    <div class="b-sec-head"><h3 class="b-sec-title">Link QR từng bàn (${state.tables.length})</h3></div>
    <div class="b-grid cols-3" style="margin-bottom:14px">
      ${state.tables.map(t => `<a class="b-card" style="text-decoration:none;color:inherit;display:flex;justify-content:space-between;align-items:center" href="/menu/t/${encodeURIComponent(t.qr_token)}" target="_blank">
        <div><strong>${esc(t.name)}</strong><div class="b-sub">${esc(t.area)}</div></div>
        <span class="b-tag info">Mở Menu ↗</span>
      </a>`).join('')}
    </div>

    <div class="b-sec-head"><h3 class="b-sec-title">Bật / Tắt món nhanh (Hết món real-time)</h3></div>
    <input class="b-in" id="mgr-menu-search" placeholder="Tìm món cần khóa / mở..." value="${esc(state.searchMenu)}" style="margin-bottom:10px">
    <div class="b-grid cols-2">
      ${list.slice(0, 60).map(it => `<div class="b-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 12px">
        <div style="min-width:0"><strong>${esc(it.name)}</strong><div class="b-sub">${esc(STATION_LABELS[it.station] || it.station)}</div></div>
        <button class="b-toggle ${it.in_stock ? 'on' : ''}" data-toggle-stock="${it.id}" data-next-in="${it.in_stock ? 0 : 1}"></button>
      </div>`).join('')}
    </div>`;
}

function renderSheet() {
  if (!state.sheet) return '';
  if (state.sheet.type === 'table') {
    const t = state.sheet.table;
    return `<div class="b-backdrop" data-close-sheet="1">
      <div class="b-sheet" data-stop="1">
        <div class="b-sheet-head"><span>${esc(t.name)} · ${esc(t.area)}</span><button data-close-sheet="1">×</button></div>
        <div class="b-sheet-body">
          <div class="b-kv-row">
            <div class="b-kv"><span class="b-sub">Trạng thái</span><strong>${t.session_status ? (t.session_status === 'payment_requested' ? 'Tính tiền' : 'Đang ăn') : 'Trống'}</strong></div>
            <div class="b-kv"><span class="b-sub">Số món</span><strong>${t.item_count}</strong></div>
            <div class="b-kv"><span class="b-sub">Tạm tính</span><strong>${fmtVnd(t.subtotal_vnd)}</strong></div>
          </div>
          ${t.open_calls_count ? `<div class="b-tag bad" style="margin-top:10px">Đang có ${t.open_calls_count} yêu cầu gọi NV</div>` : ''}
          ${t.pending_rounds_count ? `<div class="b-tag warn" style="margin-top:10px">Đang có ${t.pending_rounds_count} đợt chờ duyệt</div>` : ''}
        </div>
        <div class="b-sheet-foot">
          <a class="b-btn soft" style="flex:1;text-decoration:none" href="/menu/t/${encodeURIComponent(t.qr_token)}" target="_blank">Mở Menu QR ↗</a>
          ${t.session_id ? `<button class="b-btn dark" style="flex:1" data-close-session="${t.session_id}">Đóng bàn</button>` : ''}
        </div>
      </div>
    </div>`;
  }
  if (state.sheet.type === 'cancel') {
    const it = state.sheet.item;
    return `<div class="b-backdrop" data-close-sheet="1">
      <div class="b-sheet" data-stop="1">
        <div class="b-sheet-head"><span>Hủy món · ${esc(it.item_name)}</span><button data-close-sheet="1">×</button></div>
        <div class="b-sheet-body">
          <div class="b-sub" style="margin-bottom:8px">Khi hủy món, hệ thống sẽ tự hoàn lại lượng nguyên liệu BOM đã ghi.</div>
          <label style="font-weight:700;font-size:13px">Lý do hủy (bắt buộc)</label>
          <input class="b-in" id="cancel-reason-in" placeholder="Ví dụ: Khách đổi ý, hết nguyên liệu..." style="margin-top:6px">
        </div>
        <div class="b-sheet-foot">
          <button class="b-btn soft" style="flex:1" data-close-sheet="1">Đóng</button>
          <button class="b-btn danger" style="flex:1" data-confirm-cancel="${it.id}">Xác nhận hủy</button>
        </div>
      </div>
    </div>`;
  }
  if (state.sheet.type === 'recipe') {
    const { recipe, lines } = state.sheet;
    return `<div class="b-backdrop" data-close-sheet="1">
      <div class="b-sheet" data-stop="1">
        <div class="b-sheet-head"><span>BOM · ${esc(recipe.item_name)} (${esc(recipe.variant_label)})</span><button data-close-sheet="1">×</button></div>
        <div class="b-sheet-body">
          ${lines.map((l, idx) => `<div style="display:grid;grid-template-columns:1fr 90px auto;gap:6px;margin-bottom:8px;align-items:center">
            <select class="b-in" data-rec-ing="${idx}" style="height:40px">
              ${state.bomIngredients.map(ig => `<option value="${ig.id}" ${ig.id === Number(l.ingredient_id) ? 'selected' : ''}>${esc(ig.name)} (${esc(ig.recipe_unit)})</option>`).join('')}
            </select>
            <input class="b-in" type="number" step="0.1" min="0.1" data-rec-qty="${idx}" value="${esc(l.qty_recipe_unit)}" style="height:40px" placeholder="SL">
            <button class="b-btn danger sm" data-rec-del="${idx}">×</button>
          </div>`).join('')}
          <button class="b-btn soft sm full" data-rec-add="1">+ Thêm nguyên liệu</button>
        </div>
        <div class="b-sheet-foot">
          <button class="b-btn soft" style="flex:1" data-close-sheet="1">Hủy</button>
          <button class="b-btn primary" style="flex:1" data-save-recipe="${recipe.variant_id}">Lưu định lượng</button>
        </div>
      </div>
    </div>`;
  }
  return '';
}

function render() {
  document.body.classList.toggle('kds-dark', state.kdsDark && state.tab === 'kds');
  if (state.loading) { root.innerHTML = '<div class="b-empty" style="padding-top:80px">Đang tải...</div>'; return; }
  if (!state.authenticated) { renderLogin(); return; }

  const p = state.pulse;
  const duyetBadge = (p.pending_approvals || 0) + (p.open_calls || 0);
  const kdsBadge = p.kds_pending || 0;
  const bomBadge = p.low_stock_count || 0;

  const navBtn = (id, ico, label, badge) => `<button class="b-nav-pill ${state.tab === id ? 'active' : ''}" data-tab="${id}">${ico} ${label}${badge ? ` <span class="b-badge">${badge}</span>` : ''}</button>`;
  const bnavBtn = (id, ico, label, badge) => `<button class="b-bnav-btn ${state.tab === id ? 'active' : ''}" data-tab="${id}"><span class="b-bnav-ico">${ico}</span>${label}${badge ? `<span class="b-badge">${badge}</span>` : ''}</button>`;

  let content = '';
  if (state.tab === 'duyet') content = renderDuyetTab();
  else if (state.tab === 'kds') content = renderKdsTab();
  else if (state.tab === 'bom') content = renderBomTab();
  else content = renderMenuTab();

  root.innerHTML = `<div class="b-shell">
    <header class="b-top">
      <div class="b-top-left">
        <div class="b-logo"><svg width="18" height="18" viewBox="0 0 128 128"><path d="M64 26L98 92H30L64 26Z" fill="none" stroke="#fff" stroke-width="10" stroke-linejoin="round"/><path d="M64 52c8 10 12 18 12 24a12 12 0 1 1-24 0c0-6 4-14 12-24Z" fill="#fff"/></svg></div>
        <div style="min-width:0">
          <div class="b-title">Kẻng Bếp &amp; BOM</div>
          <div class="b-sub">${esc(state.user?.name || '')}</div>
        </div>
      </div>
      <div class="b-top-right">
        ${state.branches.length > 1 ? `<select class="b-in" id="branch-sel" style="height:36px;width:auto;padding:0 8px">${state.branches.map(b => `<option value="${b.id}" ${b.id === state.branchId ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select>` : ''}
        <button class="b-btn soft sm" data-logout="1">Thoát</button>
      </div>
    </header>
    <nav class="b-nav-desk">
      ${navBtn('duyet', '🛎️', 'Duyệt & Bàn', duyetBadge)}
      ${navBtn('kds', '🔥', 'Bếp KDS', kdsBadge)}
      ${navBtn('bom', '📦', 'BOM & Kho', bomBadge)}
      ${navBtn('menu', '📋', 'Menu & QR', 0)}
    </nav>
    <main class="b-body">${content}</main>
    <nav class="b-bnav">
      ${bnavBtn('duyet', '🛎️', 'Duyệt', duyetBadge)}
      ${bnavBtn('kds', '🔥', 'Bếp KDS', kdsBadge)}
      ${bnavBtn('bom', '📦', 'BOM Kho', bomBadge)}
      ${bnavBtn('menu', '📋', 'Menu QR', 0)}
    </nav>
    ${renderSheet()}
  </div>`;
}

root.addEventListener('submit', async e => {
  if (e.target.id !== 'login-form') return;
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    const res = await api('/api/auth/login', { method: 'POST', body: { username: fd.get('username'), password: fd.get('password') } });
    state.authenticated = true; state.user = res.user;
    if (res.user?.branch_id) state.branchId = res.user.branch_id;
    await Promise.all([loadPulse(), loadCurrentTab()]);
    render();
  } catch (err) { showToast(err.message, 'bad'); }
});

root.addEventListener('click', async e => {
  const stop = e.target.closest('[data-stop]');
  const cs = e.target.closest('[data-close-sheet]');
  if (cs && (!stop || cs.tagName === 'BUTTON')) { state.sheet = null; render(); return; }

  const tab = e.target.closest('[data-tab]');
  if (tab) { state.tab = tab.dataset.tab; await loadCurrentTab(); return; }

  const bs = e.target.closest('[data-bom-sub]');
  if (bs) { state.bomSub = bs.dataset.bomSub; await loadCurrentTab(); return; }

  const st = e.target.closest('[data-station]');
  if (st) { state.station = st.dataset.station; state.kdsHighlight = ''; await loadCurrentTab(); return; }

  const kv = e.target.closest('[data-kds-view]');
  if (kv) { state.kdsView = kv.dataset.kdsView; render(); return; }

  const khl = e.target.closest('[data-kds-hl]');
  if (khl) {
    const name = khl.dataset.kdsHl;
    state.kdsHighlight = state.kdsHighlight === name ? '' : name;
    render(); return;
  }

  const kb = e.target.closest('[data-kds-batch]');
  if (kb) {
    const ids = kb.dataset.kdsBatch.split(',').map(Number).filter(Boolean);
    try {
      const res = await api('/api/kds/items/batch-status', { method: 'POST', body: { ids, status: kb.dataset.nextSt } });
      showToast(`Đã cập nhật ${res.updated_count} phiếu!`, 'ok');
      await Promise.all([loadPulse(), loadCurrentTab()]);
    } catch (err) { showToast(err.message, 'bad'); }
    return;
  }

  const ot = e.target.closest('[data-open-table]');
  if (ot) {
    const tbl = (state.overview.all_tables || []).find(x => x.id === Number(ot.dataset.openTable));
    if (tbl) { state.sheet = { type: 'table', table: tbl }; render(); }
    return;
  }

  if (e.target.closest('[data-toggle-dark]')) { state.kdsDark = !state.kdsDark; render(); return; }
  if (e.target.closest('[data-toggle-sound]')) { state.soundOn = !state.soundOn; if (state.soundOn) playChime(); render(); return; }

  if (e.target.closest('[data-logout]')) {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    state.authenticated = false; state.user = null; render(); return;
  }

  const ar = e.target.closest('[data-approve-round]');
  if (ar) {
    try {
      await api(`/api/rounds/${ar.dataset.approveRound}/approve`, { method: 'POST' });
      showToast('Đã duyệt & đẩy đơn xuống bếp KDS!', 'ok');
      await Promise.all([loadPulse(), loadCurrentTab()]);
    } catch (err) { showToast(err.message, 'bad'); }
    return;
  }

  const rr = e.target.closest('[data-reject-round]');
  if (rr) {
    try {
      await api(`/api/rounds/${rr.dataset.rejectRound}/reject`, { method: 'POST', body: { reason: 'Từ chối tại quầy' } });
      showToast('Đã từ chối đơn', 'ok');
      await Promise.all([loadPulse(), loadCurrentTab()]);
    } catch (err) { showToast(err.message, 'bad'); }
    return;
  }

  const rc = e.target.closest('[data-resolve-call]');
  if (rc) {
    try {
      await api(`/api/calls/${rc.dataset.resolveCall}/resolve`, { method: 'POST' });
      showToast('Đã xử lý yêu cầu bàn', 'ok');
      await Promise.all([loadPulse(), loadCurrentTab()]);
    } catch (err) { showToast(err.message, 'bad'); }
    return;
  }

  const cl = e.target.closest('[data-close-session]');
  if (cl) {
    try {
      await api(`/api/sessions/${cl.dataset.closeSession}/close`, { method: 'POST' });
      state.sheet = null;
      showToast('Đã đóng bàn', 'ok');
      await Promise.all([loadPulse(), loadCurrentTab()]);
    } catch (err) { showToast(err.message, 'bad'); }
    return;
  }

  const kn = e.target.closest('[data-kds-next]');
  if (kn) {
    try {
      await api(`/api/kds/items/${kn.dataset.kdsNext}/status`, { method: 'PATCH', body: { status: kn.dataset.nextSt } });
      await Promise.all([loadPulse(), loadCurrentTab()]);
    } catch (err) { showToast(err.message, 'bad'); }
    return;
  }

  const oc = e.target.closest('[data-open-cancel]');
  if (oc) {
    const it = state.kds.items.find(x => x.id === Number(oc.dataset.openCancel));
    if (it) { state.sheet = { type: 'cancel', item: it }; render(); }
    return;
  }

  const cc = e.target.closest('[data-confirm-cancel]');
  if (cc) {
    const reason = document.getElementById('cancel-reason-in')?.value?.trim() || '';
    if (!reason) { showToast('Vui lòng nhập lý do hủy món', 'bad'); return; }
    try {
      const res = await api(`/api/kds/items/${cc.dataset.confirmCancel}/cancel`, { method: 'POST', body: { reason } });
      state.sheet = null;
      showToast(`Đã hủy món & hoàn ${res.restored_bom_rows || 0} dòng BOM`, 'ok');
      await Promise.all([loadPulse(), loadCurrentTab()]);
    } catch (err) { showToast(err.message, 'bad'); }
    return;
  }

  if (e.target.closest('[data-sync-kk]')) {
    try {
      const res = await api('/api/bom/ingredients/sync-kk', { method: 'POST', body: { branch_id: state.branchId } });
      showToast(`Đã đồng bộ ${res.synced} nguyên liệu từ Kiểm kho`, 'ok');
      await loadCurrentTab();
    } catch (err) { showToast(err.message, 'bad'); }
    return;
  }

  const ts = e.target.closest('[data-toggle-stock]');
  if (ts) {
    try {
      await api(`/api/menu-manage/items/${ts.dataset.toggleStock}/stock`, { method: 'PATCH', body: { in_stock: ts.dataset.nextIn === '1' } });
      showToast(ts.dataset.nextIn === '1' ? 'Đã mở bán lại món' : 'Đã báo hết món trên menu khách', 'ok');
      await loadCurrentTab();
    } catch (err) { showToast(err.message, 'bad'); }
    return;
  }

  const sg = e.target.closest('[data-setting]');
  if (sg) {
    try {
      await api('/api/settings', { method: 'PUT', body: { [sg.dataset.setting]: sg.dataset.val === '1' } });
      showToast('Đã lưu cấu hình chi nhánh', 'ok');
      await loadCurrentTab();
    } catch (err) { showToast(err.message, 'bad'); }
    return;
  }

  const er = e.target.closest('[data-edit-recipe]');
  if (er) {
    const rec = (state.bomRecipes.recipes || []).find(x => x.variant_id === Number(er.dataset.editRecipe));
    if (rec) {
      state.sheet = {
        type: 'recipe',
        recipe: rec,
        lines: rec.lines.map(l => ({ ingredient_id: l.ingredient_id, qty_recipe_unit: l.qty_recipe_unit })),
      };
      render();
    }
    return;
  }

  if (e.target.closest('[data-rec-add]') && state.sheet?.type === 'recipe') {
    const first = state.bomIngredients[0];
    if (!first) { showToast('Chưa có nguyên liệu nào', 'bad'); return; }
    state.sheet.lines.push({ ingredient_id: first.id, qty_recipe_unit: 100 });
    render(); return;
  }

  const rd = e.target.closest('[data-rec-del]');
  if (rd && state.sheet?.type === 'recipe') {
    state.sheet.lines.splice(Number(rd.dataset.recDel), 1);
    render(); return;
  }

  const sr = e.target.closest('[data-save-recipe]');
  if (sr && state.sheet?.type === 'recipe') {
    try {
      await api(`/api/bom/recipes/${sr.dataset.saveRecipe}`, { method: 'PUT', body: { lines: state.sheet.lines } });
      state.sheet = null;
      showToast('Đã lưu định lượng BOM', 'ok');
      await loadCurrentTab();
    } catch (err) { showToast(err.message, 'bad'); }
  }
});

root.addEventListener('change', async e => {
  if (e.target.id === 'branch-sel') {
    state.branchId = Number(e.target.value);
    await Promise.all([loadPulse(), loadCurrentTab()]);
  } else if (e.target.dataset.recIng !== undefined && state.sheet?.type === 'recipe') {
    state.sheet.lines[Number(e.target.dataset.recIng)].ingredient_id = Number(e.target.value);
  }
});

root.addEventListener('input', e => {
  if (e.target.dataset.recQty !== undefined && state.sheet?.type === 'recipe') {
    state.sheet.lines[Number(e.target.dataset.recQty)].qty_recipe_unit = Number(e.target.value);
  } else if (e.target.id === 'mgr-menu-search') {
    state.searchMenu = e.target.value; render();
    const el = document.getElementById('mgr-menu-search'); el?.focus();
  } else if (e.target.id === 'recipe-search') {
    state.searchRecipe = e.target.value; render();
    const el = document.getElementById('recipe-search'); el?.focus();
  }
});

checkSession();
setInterval(() => { if (document.visibilityState === 'visible') loadPulse(); }, 8000);
