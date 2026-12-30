// Mobile-first Staff / KDS / BOM App (/bep)
// Bottom nav 4 tab: Duyệt & Bàn | Bếp KDS (100% Authentic Fresh KDS) | BOM & Tồn kho real-time | Menu & QR
import { CALL_TYPE_LABELS, STATION_LABELS } from '../shared/modifiers.js';

const root = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtVnd = n => `${Math.round(Number(n) || 0).toLocaleString('vi-VN')}đ`;
const fmtNum = n => (Math.round((Number(n) || 0) * 100) / 100).toString();
const minsSince = iso => Math.max(0, Math.floor((Date.now() - Date.parse(iso || Date.now())) / 60000));
const fmtDuration = sec => {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
};
const fmtTimer = iso => fmtDuration((Date.now() - Date.parse(iso || Date.now())) / 1000);
const fmtClock = iso => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const STATION_SHORT = { bep_nuong: 'Nướng', bep_nong: 'Nóng', bep_lau: 'Lẩu', bar: 'Bar' };

const I = {
  tiled: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>`,
  classic: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="2" y="4" width="6" height="16" rx="1.5"/><rect x="10" y="4" width="6" height="16" rx="1.5"/><rect x="18" y="4" width="4" height="16" rx="1.5"/></svg>`,
  split: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="18" height="7" rx="1.5"/><rect x="3" y="14" width="18" height="7" rx="1.5"/></svg>`,
  batch: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5"/><path d="m3 16 9 5 9-5"/></svg>`,
  hold: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>`,
  fire: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22c4 0 7-3 7-7 0-3-2-5-4-7 0 2-1 3-2 3 1-3-1-6-3-8-1 4-5 6-5 12 0 4 3 7 7 7Z"/></svg>`,
  recall: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>`,
  sidebar: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/></svg>`,
  settings: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09A1.65 1.65 0 0 0 9 3.09V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>`,
  full: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>`,
  exitFull: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/></svg>`,
  check: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`,
  dots: `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>`,
  back: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>`,
  x: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>`,
  sun: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>`,
  moon: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>`,
  soundOn: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a9.5 9.5 0 0 1 0 14"/></svg>`,
  soundOff: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="m22 9-6 6M16 9l6 6"/></svg>`,
};

const savedView = localStorage.getItem('keng_fkds_view');
const savedFont = localStorage.getItem('keng_fkds_font');
const savedBrand = localStorage.getItem('keng_fkds_brand');
const state = {
  loading: true,
  authenticated: false,
  user: null,
  branches: [],
  branchId: 1,
  tab: 'duyet', // 'duyet' | 'kds' | 'bom' | 'menu'
  bomSub: 'stock', // 'stock' | 'recipes' | 'variance'
  station: 'all', // 'all' | 'bep_nuong' | 'bep_nong' | 'bep_lau' | 'bar' | 'expo'
  kdsBrand: ['fresh', 'toast', 'square', 'qsr'].includes(savedBrand) ? savedBrand : 'fresh',
  kdsView: ['tiled', 'classic', 'split', 'grouped'].includes(savedView) ? savedView : 'tiled',
  kdsHighlight: '',
  kdsDark: localStorage.getItem('keng_fkds_dark') === '1',
  kdsFont: ['sm', 'md', 'lg'].includes(savedFont) ? savedFont : 'md',
  kdsWarnMin: Number(localStorage.getItem('keng_fkds_warn')) || 8,
  kdsLateMin: Number(localStorage.getItem('keng_fkds_late')) || 15,
  kdsAutoBump: localStorage.getItem('keng_fkds_autobump') === '1',
  kdsSummaryOpen: localStorage.getItem('keng_fkds_summary') != null
    ? localStorage.getItem('keng_fkds_summary') === '1'
    : (typeof window !== 'undefined' && window.innerWidth >= 900),
  kdsFullscreen: false,
  kdsPanel: null, // null | 'holds' | 'recall' | 'settings'
  kdsTicketMenu: null, // null | round_id
  kdsRecall: { rounds: [] },
  kdsUndo: null, // null | { roundId, tableName, roundNo, itemIds }
  soundOn: false,
  lastRev: '',
  lastKdsPending: 0,
  pulse: { pending_approvals: 0, open_calls: 0, kds_pending: 0, low_stock_count: 0 },
  // data
  overview: { settings: { require_approval: true, auto_86_from_bom: false }, open_calls: [], pending_rounds: [], active_sessions: [], all_tables: [] },
  kds: {
    counts: { bep_nuong: 0, bep_nong: 0, bep_lau: 0, bar: 0, total: 0 },
    held_count: 0,
    items: [],
    round_done_items: [],
    metrics: { completed_today: 0, avg_ticket_sec: 0, overdue_count: 0, recall_rounds_count: 0 },
  },
  bomStock: { kk_connected: false, out_count: 0, low_count: 0, items: [] },
  bomRecipes: { total_variants: 0, configured_count: 0, recipes: [] },
  bomIngredients: [],
  bomVariance: { rows: [], from: '', to: '' },
  menuData: { categories: [], items: [], settings: { require_approval: true, auto_86_from_bom: false } },
  tables: [],
  searchMenu: '',
  searchRecipe: '',
  sheet: null, // null | { type:'cancel', item } | { type:'recipe', recipe, lines } | { type:'table', table }
  toast: null,
  busy: false,
};

let undoTimer = null;
function showUndoBanner(info) {
  state.kdsUndo = info;
  clearTimeout(undoTimer);
  undoTimer = setTimeout(() => { state.kdsUndo = null; if (state.tab === 'kds') render(); }, 6000);
}

function getTicketTone(startIso, isHeld = false) {
  if (isHeld) return 'held';
  const elapsedMin = Math.max(0, (Date.now() - Date.parse(startIso || Date.now())) / 60000);
  if (elapsedMin >= state.kdsLateMin) return 'late';
  if (elapsedMin >= state.kdsWarnMin) return 'warn';
  return 'ok';
}

function tickFreshTimers() {
  if (state.tab !== 'kds' || !state.authenticated) return;
  document.querySelectorAll('[data-timer-from]').forEach(el => {
    const iso = el.dataset.timerFrom;
    if (!iso) return;
    el.textContent = fmtTimer(iso);
    const card = el.closest('.fk-ticket');
    if (card && !card.classList.contains('fk-held')) {
      const tone = getTicketTone(iso, false);
      card.classList.remove('fk-ok', 'fk-warn', 'fk-late');
      card.classList.add(`fk-${tone}`);
    }
  });
}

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
      if (state.kdsPanel === 'recall') {
        state.kdsRecall = await api(`/api/kds/recall?branch_id=${state.branchId}`).catch(() => ({ rounds: [] }));
      }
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

function groupKdsTickets(items, roundDoneItems = []) {
  const map = new Map();
  const ensure = r => {
    if (!map.has(r.round_id)) {
      map.set(r.round_id, {
        round_id: r.round_id,
        round_no: r.round_no,
        table_code: r.table_code,
        table_name: r.table_name,
        area: r.area,
        round_note: r.round_note || '',
        activeItems: [],
        heldItems: [],
        doneItems: [],
        rows: [],
        startAt: r.fired_at || r.created_at,
        heldAt: r.held_at || r.created_at,
        hasNew: false,
        hasLau: false,
        stationMap: new Map(),
      });
    }
    return map.get(r.round_id);
  };

  for (const r of items) {
    const tk = ensure(r);
    const stInfo = tk.stationMap.get(r.station) || { total: 0, done: 0, held: 0, active: 0 };
    stInfo.total++;
    if (r.is_held) {
      tk.heldItems.push(r);
      stInfo.held++;
      if (!tk.heldAt || Date.parse(r.held_at || r.created_at) < Date.parse(tk.heldAt)) tk.heldAt = r.held_at || r.created_at;
    } else {
      tk.activeItems.push(r);
      tk.rows.push(r);
      stInfo.active++;
      if (r.kds_status === 'moi') tk.hasNew = true;
      if (r.station === 'bep_lau') tk.hasLau = true;
      const sMs = Date.parse(r.fired_at || r.created_at);
      if (!tk.activeItems.length || sMs < Date.parse(tk.startAt) || tk.activeItems.length === 1) tk.startAt = r.fired_at || r.created_at;
    }
    tk.stationMap.set(r.station, stInfo);
  }

  for (const r of roundDoneItems) {
    if (!map.has(r.round_id)) continue;
    const tk = map.get(r.round_id);
    tk.doneItems.push(r);
    tk.rows.push(r);
    const stInfo = tk.stationMap.get(r.station) || { total: 0, done: 0, held: 0, active: 0 };
    stInfo.total++;
    stInfo.done++;
    tk.stationMap.set(r.station, stInfo);
  }

  for (const tk of map.values()) {
    tk.rows.sort((a, b) => a.id - b.id);
    if (tk.activeItems.length) {
      tk.startAt = tk.activeItems.reduce((min, it) => {
        const cur = it.fired_at || it.created_at;
        return Date.parse(cur) < Date.parse(min) ? cur : min;
      }, tk.activeItems[0].fired_at || tk.activeItems[0].created_at);
    }
  }

  const all = [...map.values()];
  const activeTickets = all
    .filter(tk => tk.activeItems.length > 0)
    .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt) || a.round_id - b.round_id);
  const heldTickets = all
    .filter(tk => tk.heldItems.length > 0)
    .sort((a, b) => Date.parse(a.heldAt) - Date.parse(b.heldAt) || a.round_id - b.round_id);

  return { activeTickets, heldTickets };
}

function aggregateKdsItems(items) {
  const map = new Map();
  for (const it of items) {
    if (it.is_held) continue;
    const key = it.item_name;
    if (!map.has(key)) {
      map.set(key, {
        item_name: it.item_name,
        total_qty: 0,
        oldest_at: it.fired_at || it.created_at,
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
    const tAt = it.fired_at || it.created_at;
    if (Date.parse(tAt) < Date.parse(g.oldest_at)) g.oldest_at = tAt;
    g.ids.push(it.id);
    if (it.kds_status === 'moi') g.not_started_ids.push(it.id);
    else if (it.kds_status === 'dang_lam') g.working_ids.push(it.id);
    const modKey = [it.modifier_text, it.note].filter(Boolean).join(' · ') || 'Mặc định';
    g.mods.set(modKey, (g.mods.get(modKey) || 0) + (Number(it.qty) || 1));
    g.tables.set(it.table_name, (g.tables.get(it.table_name) || 0) + (Number(it.qty) || 1));
  }
  return [...map.values()].sort((a, b) => b.total_qty - a.total_qty || Date.parse(a.oldest_at) - Date.parse(b.oldest_at));
}

function renderTicketCard(tk, { isExpo = false, rowStationFilter = null, ticketIdx = 0 } = {}) {
  const rows = rowStationFilter ? tk.rows.filter(r => rowStationFilter.includes(r.station)) : tk.rows;
  const activeRows = rows.filter(r => r.kds_status !== 'da_len');
  const doneRows = rows.filter(r => r.kds_status === 'da_len');
  if (!activeRows.length) return '';

  const totalCount = activeRows.length + doneRows.length;
  const startAt = activeRows.reduce((min, it) => {
    const cur = it.fired_at || it.created_at;
    return Date.parse(cur) < Date.parse(min) ? cur : min;
  }, activeRows[0].fired_at || activeRows[0].created_at);
  const tone = getTicketTone(startAt, false);
  const hasHl = state.kdsHighlight && rows.some(r => r.item_name === state.kdsHighlight);
  const heldStations = [...new Set(tk.heldItems.map(h => STATION_SHORT[h.station] || h.station))].join(', ');
  const progressPct = totalCount ? Math.round((doneRows.length / totalCount) * 100) : 0;
  const brand = state.kdsBrand;
  const showStripe = (state.station === 'all' || isExpo) && brand === 'fresh';
  const bumpStAttr = rowStationFilter ? rowStationFilter.join(',') : '';

  const expoStrip = isExpo ? `<div class="fk-expo-strip">
    ${['bep_nuong', 'bep_nong', 'bep_lau', 'bar'].map(stId => {
      const info = tk.stationMap.get(stId);
      if (!info) return '';
      const cls = info.held > 0 ? 'held' : (info.active === 0 ? 'done' : 'wip');
      const txt = info.held > 0 ? `⏸ ${info.held}` : (info.active === 0 ? '✓' : `${info.done}/${info.total}`);
      return `<span class="fk-expo-chip ${cls}">${STATION_SHORT[stId]} ${txt}</span>`;
    }).join('')}
  </div>
  <div class="fk-expo-bar"><div class="fk-expo-fill" style="width:${progressPct}%"></div></div>` : '';

  return `<article class="fk-ticket fk-${tone} ${hasHl ? 'hl' : ''}" data-round-card="${tk.round_id}">
    <div class="fk-thead">
      ${brand === 'qsr' && ticketIdx > 0 ? `<span class="fk-qsr-num">${ticketIdx}</span>` : ''}
      <button class="fk-thead-bump" data-bump-round="${tk.round_id}" data-bump-st="${bumpStAttr}" title="Chạm để xong cả phiếu">
        <div class="fk-thead-left">
          <div class="fk-tname">${esc(tk.table_name)} <span class="fk-round">#${tk.round_no}</span>${(brand === 'toast' || brand === 'square') ? '<span class="fk-dining-tag">Tại bàn</span>' : ''}</div>
          <div class="fk-tmeta">${esc(tk.area)} · ${doneRows.length}/${totalCount} xong${tk.hasNew && !isExpo ? ' · Mới' : ''}</div>
        </div>
        <span class="fk-timer" data-timer-from="${esc(startAt)}">${fmtTimer(startAt)}</span>
      </button>
      <button class="fk-bump-pill" data-bump-round="${tk.round_id}" data-bump-st="${bumpStAttr}" title="Xong phiếu">${I.check}<span>${isExpo ? 'Đủ' : 'Xong'}</span></button>
      <button class="fk-dots" data-ticket-menu="${tk.round_id}" aria-label="Tùy chọn phiếu">${I.dots}</button>
    </div>
    ${expoStrip}
    ${tk.heldItems.length ? `<div class="fk-held-banner">
      <span>${I.hold} ${tk.heldItems.length} món giữ (${esc(heldStations)})</span>
      <button class="fk-fire-mini" data-hold-round="${tk.round_id}" data-hold-val="0">${I.fire} Bắn</button>
    </div>` : ''}
    ${tk.round_note ? `<div class="fk-round-note">! ${esc(tk.round_note)}</div>` : ''}
    <div class="fk-items">
      ${rows.map(r => {
        const done = r.kds_status === 'da_len';
        const isHl = state.kdsHighlight && r.item_name === state.kdsHighlight;
        const stripeCls = showStripe ? `st-${r.station}` : '';
        const qtyMulti = Number(r.qty) > 1;
        return `<button class="fk-item ${stripeCls} ${done ? 'done' : ''} ${isHl ? 'hl' : ''}" data-strike-item="${r.id}" data-cur-st="${r.kds_status}" data-round-id="${tk.round_id}">
          <span class="fk-chk">${done ? I.check : ''}</span>
          <span class="fk-qty ${qtyMulti ? 'multi' : ''}">${r.qty}</span>
          <span class="fk-item-body">
            <span class="fk-item-name">${esc(r.item_name)}</span>
            ${r.variant_label && r.variant_label !== 'Tiêu chuẩn' && !r.is_combo_child ? `<span class="fk-sub-var">${esc(r.variant_label)}</span>` : ''}
            ${r.modifier_text ? `<span class="fk-mod">• ${esc(r.modifier_text)}</span>` : ''}
            ${r.note ? `<span class="fk-note">! ${esc(r.note)}</span>` : ''}
          </span>
        </button>`;
      }).join('')}
    </div>
    ${brand === 'square' ? `<div class="fk-sq-foot"><button class="fk-sq-btn" data-bump-round="${tk.round_id}" data-bump-st="${bumpStAttr}">${I.check} Hoàn thành (${activeRows.length} món)</button></div>` : ''}
  </article>`;
}

function renderKdsTab() {
  const { counts, held_count: heldCount = 0, items, round_done_items: doneItems = [], metrics = {} } = state.kds;
  const { activeTickets, heldTickets } = groupKdsTickets(items, doneItems);
  const groups = aggregateKdsItems(items);
  const duyetBadge = (state.pulse.pending_approvals || 0) + (state.pulse.open_calls || 0);
  const activeItemQty = items.filter(it => !it.is_held).reduce((s, it) => s + (Number(it.qty) || 1), 0);
  const isExpo = state.station === 'expo';
  const brand = state.kdsBrand;
  const brandTitles = { fresh: 'Fresh KDS', toast: 'Toast KDS', square: 'Square KDS', qsr: 'QSR CSK' };

  const stBtn = (id, label, cnt) => `<button class="fk-st-tab ${state.station === id ? 'active' : ''}" data-station="${id}">${label}${cnt != null ? ` <span class="fk-st-cnt">${cnt}</span>` : ''}</button>`;
  const viewBtn = (id, ico, label) => `<button class="${state.kdsView === id ? 'active' : ''}" data-kds-view="${id}" title="${label}" aria-label="${label}">${ico}</button>`;

  let boardHtml = '';
  if (!activeTickets.length) {
    boardHtml = `<div class="fk-empty">
      <div class="fk-empty-ico">✓</div>
      <div class="fk-empty-title">Bếp đang trống</div>
      <div class="fk-empty-sub">${heldTickets.length ? `Đang có ${heldTickets.length} phiếu giữ (Hold) chờ bắn vào bếp.` : 'Tất cả phiếu đã hoàn thành — sẵn sàng đón đơn mới.'}</div>
      ${heldTickets.length ? `<button class="b-btn primary" style="margin-top:12px" data-kds-panel="holds">${I.fire} Mở danh sách Giữ (${heldTickets.length})</button>` : ''}
    </div>`;
  } else if (state.kdsView === 'grouped' && !isExpo) {
    boardHtml = `<div class="fk-grid-batch">${groups.map(g => {
      const tone = getTicketTone(g.oldest_at, false);
      const targetIds = g.not_started_ids.length ? g.not_started_ids : g.ids;
      const nextSt = g.not_started_ids.length ? 'dang_lam' : 'da_len';
      const btnLbl = g.not_started_ids.length ? `▶ Làm tất cả (${g.not_started_ids.length})` : `✓ Lên tất cả (${g.ids.length})`;
      return `<article class="fk-ticket fk-${tone}">
        <div class="fk-thead">
          <div class="fk-thead-bump" style="cursor:default">
            <div class="fk-thead-left">
              <div class="fk-tname">${g.total_qty}× ${esc(g.item_name)}</div>
              <div class="fk-tmeta">${esc(STATION_LABELS[g.station] || g.station)} · ${g.ids.length} phiếu</div>
            </div>
            <span class="fk-timer" data-timer-from="${esc(g.oldest_at)}">${fmtTimer(g.oldest_at)}</span>
          </div>
        </div>
        <div class="fk-items" style="padding:10px 12px">
          <div class="fk-grp-mods">${[...g.mods.entries()].map(([mk, q]) => `<div class="fk-grp-mod-row"><strong>${q}×</strong> ${esc(mk)}</div>`).join('')}</div>
          <div class="fk-grp-tables">${[...g.tables.entries()].map(([tb, q]) => `<span class="fk-tbl-chip">${esc(tb)} ×${q}</span>`).join('')}</div>
        </div>
        <div class="fk-tfoot">
          <button class="fk-fbtn ${nextSt === 'dang_lam' ? 'soft' : 'bump'}" style="width:100%" data-kds-batch="${targetIds.join(',')}" data-next-st="${nextSt}">${btnLbl}</button>
        </div>
      </article>`;
    }).join('')}</div>`;
  } else if (state.kdsView === 'split' && !isExpo) {
    const row1 = activeTickets.map((tk, i) => renderTicketCard(tk, { rowStationFilter: ['bep_nuong', 'bep_nong'], ticketIdx: i + 1 })).filter(Boolean).join('');
    const row2 = activeTickets.map((tk, i) => renderTicketCard(tk, { rowStationFilter: ['bep_lau', 'bar'], ticketIdx: i + 1 })).filter(Boolean).join('');
    boardHtml = `<div class="fk-split">
      <section class="fk-split-band">
        <div class="fk-split-head">BẾP NƯỚNG &amp; BẾP NÓNG</div>
        <div class="fk-rail-classic">${row1 || '<div class="fk-split-empty">Không có món Nướng / Nóng</div>'}</div>
      </section>
      <section class="fk-split-band">
        <div class="fk-split-head">BẾP LẨU &amp; QUẦY BAR</div>
        <div class="fk-rail-classic">${row2 || '<div class="fk-split-empty">Không có món Lẩu / Bar</div>'}</div>
      </section>
    </div>`;
  } else if (state.kdsView === 'classic' && !isExpo) {
    boardHtml = `<div class="fk-rail-classic">${activeTickets.map((tk, i) => renderTicketCard(tk, { ticketIdx: i + 1 })).join('')}</div>`;
  } else {
    boardHtml = `<div class="fk-grid-tiled">${activeTickets.map((tk, i) => renderTicketCard(tk, { isExpo, ticketIdx: i + 1 })).join('')}</div>`;
  }

  const toastAllDayHtml = (brand === 'toast' && state.kdsSummaryOpen && state.kdsView !== 'grouped' && groups.length)
    ? `<div class="fk-toast-allday">
        <span class="fk-tad-lbl">ALL DAY (${activeItemQty})</span>
        ${groups.map(g => {
          const active = state.kdsHighlight === g.item_name;
          return `<button class="fk-tad-chip ${active ? 'active' : ''}" data-kds-hl="${esc(g.item_name)}"><b>${g.total_qty}</b><span>${esc(g.item_name)}</span></button>`;
        }).join('')}
      </div>`
    : '';

  const sidebarHtml = (brand !== 'toast' && state.kdsSummaryOpen && state.kdsView !== 'grouped' && groups.length) ? `<aside class="fk-sidebar">
    <div class="fk-side-head">
      <span>Tổng món</span>
      <span class="fk-side-total">${activeItemQty}</span>
    </div>
    <div class="fk-side-list">
      ${groups.map(g => {
        const tone = getTicketTone(g.oldest_at, false);
        const active = state.kdsHighlight === g.item_name;
        return `<button class="fk-side-item ${tone} ${active ? 'active' : ''}" data-kds-hl="${esc(g.item_name)}">
          <span class="fk-side-qty">${g.total_qty}</span>
          <span class="fk-side-name">${esc(g.item_name)}</span>
        </button>`;
      }).join('')}
    </div>
  </aside>` : '';

  const qsrBumpBarHtml = brand === 'qsr' ? `<div class="fk-qsr-bumpbar" aria-label="QSR Bump Bar">
    <div class="fk-qsr-keys">
      ${activeTickets.slice(0, 8).map((tk, i) => {
        const tone = getTicketTone(tk.startAt, false);
        return `<button class="fk-qsr-key fk-${tone}" data-bump-round="${tk.round_id}"><b>${i + 1}</b><span>${esc(tk.table_code)}</span></button>`;
      }).join('')}
    </div>
    <button class="fk-qsr-recall" data-kds-panel="recall">${I.recall}<span>RECALL</span></button>
  </div>` : '';

  const hlBanner = state.kdsHighlight ? `<div class="fk-hl-banner">
    <span>Đang lọc món: <strong>${esc(state.kdsHighlight)}</strong></span>
    <button data-kds-hl="${esc(state.kdsHighlight)}">Bỏ chọn ×</button>
  </div>` : '';

  const brandBarHtml = `<div class="fk-brand-bar" role="tablist" aria-label="So sánh 4 giao diện KDS">
    <span class="fk-brand-lbl">Giao diện:</span>
    <button class="${brand === 'fresh' ? 'active' : ''}" data-set-brand="fresh">Fresh KDS</button>
    <button class="${brand === 'toast' ? 'active' : ''}" data-set-brand="toast">Toast KDS</button>
    <button class="${brand === 'square' ? 'active' : ''}" data-set-brand="square">Square KDS</button>
    <button class="${brand === 'qsr' ? 'active' : ''}" data-set-brand="qsr">QSR CSK</button>
    ${brand === 'square' ? `<span class="fk-sq-clock">${fmtClock(new Date().toISOString())}</span>` : ''}
  </div>`;

  return `<div class="fk-root">
    ${brandBarHtml}
    <header class="fk-top">
      <div class="fk-top-row1">
        <div class="fk-top-brand">
          ${state.kdsFullscreen
            ? `<button class="fk-nav-back" data-toggle-full="1">${I.back}<span>Thoát</span></button>`
            : `<button class="fk-nav-back" data-tab="duyet">${I.back}<span class="fk-desk-lbl">Quản lý</span>${duyetBadge ? `<span class="fk-cnt red">${duyetBadge}</span>` : ''}</button>`}
          <span class="fk-brand-txt">${brandTitles[brand]}</span>
          ${duyetBadge && state.kdsFullscreen ? `<button class="fk-nav-back alert" data-tab="duyet">🛎️ <span class="fk-cnt red">${duyetBadge}</span></button>` : ''}
        </div>
        <div class="fk-top-actions">
          <div class="fk-views fk-desk-views">
            ${viewBtn('tiled', I.tiled, 'Lưới')}
            ${viewBtn('classic', I.classic, 'Ngang')}
            ${viewBtn('split', I.split, 'Chia đôi')}
            ${viewBtn('grouped', I.batch, 'Gom')}
          </div>
          <button class="fk-act-btn ${heldCount ? 'held-hot' : ''}" data-kds-panel="holds" title="Phiếu đang giữ" aria-label="Phiếu đang giữ">
            ${I.hold}<span class="fk-vlabel">Giữ</span>${heldCount ? `<span class="fk-cnt indigo">${heldCount}</span>` : ''}
          </button>
          <button class="fk-act-btn" data-kds-panel="recall" title="Gọi lại phiếu đã xong" aria-label="Gọi lại phiếu">
            ${I.recall}<span class="fk-vlabel">Gọi lại</span>${metrics.recall_rounds_count ? `<span class="fk-cnt">${metrics.recall_rounds_count}</span>` : ''}
          </button>
          <button class="fk-icon-btn ${state.kdsSummaryOpen ? 'active' : ''}" data-toggle-summary="1" title="Ẩn/hiện Tổng món" aria-label="Tổng món">${I.sidebar}</button>
          <button class="fk-icon-btn ${state.kdsPanel === 'settings' ? 'active' : ''}" data-kds-panel="settings" title="Cài đặt" aria-label="Cài đặt">${I.settings}</button>
          <button class="fk-icon-btn fk-desk-only" data-toggle-full="1" title="Toàn màn hình Tablet" aria-label="Toàn màn hình">${state.kdsFullscreen ? I.exitFull : I.full}</button>
        </div>
      </div>
      <div class="fk-top-stations">
        <div class="fk-stations">
          ${stBtn('all', 'Tất cả', counts.total || 0)}
          ${stBtn('bep_nuong', 'Nướng', counts.bep_nuong || 0)}
          ${stBtn('bep_nong', 'Nóng', counts.bep_nong || 0)}
          ${stBtn('bep_lau', 'Lẩu', counts.bep_lau || 0)}
          ${stBtn('bar', 'Bar', counts.bar || 0)}
          ${stBtn('expo', 'Expo', activeTickets.length)}
        </div>
        <button class="fk-mob-view" data-kds-view="${state.kdsView === 'grouped' ? 'tiled' : 'grouped'}" title="Đổi chế độ Lưới / Gom">
          ${state.kdsView === 'grouped' ? `${I.tiled}<span>Phiếu</span>` : `${I.batch}<span>Gom</span>`}
        </button>
      </div>
    </header>
    <div class="fk-mob-kpi">
      <span><strong>${activeTickets.length}</strong> phiếu · <strong>${activeItemQty}</strong> món</span>
      <span>TB <strong>${fmtDuration(metrics.avg_ticket_sec)}</strong></span>
      <span>Xong <strong>${metrics.completed_today || 0}</strong></span>
      <span class="${metrics.overdue_count ? 'late' : ''}">Trễ <strong>${metrics.overdue_count || 0}</strong></span>
    </div>
    ${toastAllDayHtml}
    ${hlBanner}
    <div class="fk-workspace ${sidebarHtml ? 'with-side' : ''}">
      <div class="fk-board">${boardHtml}</div>
      ${sidebarHtml}
    </div>
    ${qsrBumpBarHtml}
    <footer class="fk-status-bar">
      <div class="fk-kpis">
        <span>Đang mở: <strong>${activeTickets.length} phiếu (${activeItemQty} món)</strong></span>
        <span>TB ra món: <strong>${fmtDuration(metrics.avg_ticket_sec)}</strong></span>
        <span>Đã xong: <strong>${metrics.completed_today || 0} món</strong></span>
        <span class="${metrics.overdue_count ? 'fk-kpi-late' : ''}">Quá hạn: <strong>${metrics.overdue_count || 0}</strong></span>
      </div>
      <div class="fk-foot-acts">
        ${brand === 'toast' ? `<button class="fk-status-recall toast-all" data-toggle-summary="1">All Day</button>` : ''}
        <button class="fk-status-recall" data-kds-panel="holds">${I.hold} Giữ (${heldCount})</button>
        <button class="fk-status-recall" data-kds-panel="recall">${I.recall} Gọi lại phiếu</button>
      </div>
    </footer>
    ${renderKdsOverlays(heldTickets, activeTickets)}
  </div>`;
}

function renderKdsOverlays(heldTickets = [], activeTickets = []) {
  let html = '';
  if (state.kdsUndo) {
    html += `<div class="fk-undo">
      <span>${I.check} Đã xong <strong>${esc(state.kdsUndo.tableName)} #${state.kdsUndo.roundNo}</strong></span>
      <button data-undo-bump="1">${I.recall} Hoàn tác</button>
    </div>`;
  }
  if (state.kdsTicketMenu !== null) {
    const tk = activeTickets.find(x => x.round_id === state.kdsTicketMenu) || heldTickets.find(x => x.round_id === state.kdsTicketMenu);
    if (tk) {
      html += `<div class="fk-drawer-bg sheet-mob" data-close-ticket-menu="1">
        <div class="fk-act-sheet" data-stop="1">
          <div class="fk-drawer-head">
            <span>${esc(tk.table_name)} #${tk.round_no} · ${esc(tk.area)}</span>
            <button class="fk-icon-btn light" data-close-ticket-menu="1">${I.x}</button>
          </div>
          <div class="fk-drawer-body">
            <div class="fk-act-list">
              ${tk.activeItems.length ? `<button class="fk-act-row ok" data-bump-round="${tk.round_id}">${I.check}<span>Hoàn thành cả phiếu (${tk.activeItems.length} món)</span></button>` : ''}
              ${tk.hasNew ? `<button class="fk-act-row" data-start-round="${tk.round_id}"><span>▶</span><span>Nhận làm cả phiếu</span></button>` : ''}
              ${tk.activeItems.length ? `<button class="fk-act-row indigo" data-hold-round="${tk.round_id}" data-hold-val="1">${I.hold}<span>Giữ cả phiếu (Hold)</span></button>` : ''}
              ${tk.hasLau ? `<button class="fk-act-row indigo" data-hold-round="${tk.round_id}" data-hold-val="1" data-hold-st="bep_lau">${I.hold}<span>Giữ riêng món Lẩu</span></button>` : ''}
              ${tk.heldItems.length ? `<button class="fk-act-row fire" data-hold-round="${tk.round_id}" data-hold-val="0">${I.fire}<span>Bắn ${tk.heldItems.length} món đang giữ vào bếp</span></button>` : ''}
            </div>
            ${tk.activeItems.length ? `<div class="fk-act-div">Hủy từng món (tự hoàn tồn BOM)</div>
              <div class="fk-act-list">
                ${tk.activeItems.map(it => `<button class="fk-act-row danger" data-open-cancel="${it.id}"><span>✕</span><span>${it.qty}× ${esc(it.item_name)}</span></button>`).join('')}
              </div>` : ''}
          </div>
        </div>
      </div>`;
    }
  }
  if (state.kdsPanel === 'holds') {
    html += `<div class="fk-drawer-bg" data-close-kds-panel="1">
      <div class="fk-drawer" data-stop="1">
        <div class="fk-drawer-head">
          <span>${I.hold} Phiếu đang giữ (${heldTickets.length})</span>
          <button class="fk-icon-btn" data-close-kds-panel="1">${I.x}</button>
        </div>
        <div class="fk-drawer-body">
          ${heldTickets.length ? heldTickets.map(tk => `<div class="fk-ticket fk-held" style="margin-bottom:12px">
            <div class="fk-thead">
              <div class="fk-thead-bump" style="cursor:default">
                <div class="fk-thead-left">
                  <div class="fk-tname">${esc(tk.table_name)} <span class="fk-round">#${tk.round_no}</span></div>
                  <div class="fk-tmeta">${esc(tk.area)} · Đã giữ ${minsSince(tk.heldAt)}p</div>
                </div>
                <span class="fk-timer">${fmtTimer(tk.heldAt)}</span>
              </div>
            </div>
            <div class="fk-items">
              ${tk.heldItems.map(it => `<div class="fk-item static">
                <span class="fk-qty">${it.qty}×</span>
                <span class="fk-item-body">
                  <span class="fk-item-line"><span class="fk-item-name">${esc(it.item_name)}</span><span class="fk-st-chip ${it.station}">${STATION_SHORT[it.station] || it.station}</span></span>
                  ${it.modifier_text ? `<span class="fk-mod">• ${esc(it.modifier_text)}</span>` : ''}
                </span>
              </div>`).join('')}
            </div>
            <div class="fk-tfoot">
              <button class="fk-fbtn fire" style="width:100%" data-hold-round="${tk.round_id}" data-hold-val="0">${I.fire} Bắn vào bếp (Fire)</button>
            </div>
          </div>`).join('') : '<div class="b-empty">Chưa có món nào đang giữ.</div>'}
        </div>
      </div>
    </div>`;
  } else if (state.kdsPanel === 'recall') {
    const rounds = state.kdsRecall.rounds || [];
    html += `<div class="fk-drawer-bg" data-close-kds-panel="1">
      <div class="fk-drawer" data-stop="1">
        <div class="fk-drawer-head">
          <span>${I.recall} Gọi lại phiếu đã xong (${rounds.length})</span>
          <button class="fk-icon-btn" data-close-kds-panel="1">${I.x}</button>
        </div>
        <div class="fk-drawer-body">
          ${rounds.length ? rounds.map(r => `<div class="fk-rec-card">
            <div class="fk-rec-head">
              <div><strong>${esc(r.table_name)} #${r.round_no}</strong><div class="b-sub">Xong lúc ${fmtClock(r.completed_at)} · ${fmtDuration(r.duration_sec)}</div></div>
              <button class="b-btn primary sm" data-recall-round="${r.round_id}">${I.recall} Gọi lại</button>
            </div>
            <div class="fk-rec-items">${r.items.map(it => `<span>${it.qty}× ${esc(it.item_name)}</span>`).join(' · ')}</div>
          </div>`).join('') : '<div class="b-empty">Chưa có phiếu nào hoàn thành hôm nay.</div>'}
        </div>
      </div>
    </div>`;
  } else if (state.kdsPanel === 'settings') {
    const optBtn = (attr, val, cur, label) => `<button class="fk-opt ${String(val) === String(cur) ? 'active' : ''}" ${attr}="${val}">${label}</button>`;
    html += `<div class="fk-drawer-bg center" data-close-kds-panel="1">
      <div class="fk-settings" data-stop="1">
        <div class="fk-drawer-head">
          <span>${I.settings} Cài đặt Fresh KDS</span>
          <button class="fk-icon-btn" data-close-kds-panel="1">${I.x}</button>
        </div>
        <div class="fk-drawer-body">
          <div class="fk-set-row">
            <strong>Giao diện màu</strong>
            <div class="fk-opt-grp">
              <button class="fk-opt ${!state.kdsDark ? 'active' : ''}" data-set-dark="0">${I.sun} Sáng Fresh</button>
              <button class="fk-opt ${state.kdsDark ? 'active' : ''}" data-set-dark="1">${I.moon} Tối Fresh</button>
            </div>
          </div>
          <div class="fk-set-row">
            <strong>Cỡ chữ thẻ phiếu</strong>
            <div class="fk-opt-grp">
              ${optBtn('data-set-font', 'sm', state.kdsFont, 'Nhỏ')}
              ${optBtn('data-set-font', 'md', state.kdsFont, 'Vừa')}
              ${optBtn('data-set-font', 'lg', state.kdsFont, 'Lớn')}
            </div>
          </div>
          <div class="fk-set-row">
            <strong>Cảnh báo vàng (phút)</strong>
            <div class="fk-opt-grp">
              ${optBtn('data-set-warn', 6, state.kdsWarnMin, '6p')}
              ${optBtn('data-set-warn', 8, state.kdsWarnMin, '8p')}
              ${optBtn('data-set-warn', 10, state.kdsWarnMin, '10p')}
            </div>
          </div>
          <div class="fk-set-row">
            <strong>Báo quá hạn đỏ (phút)</strong>
            <div class="fk-opt-grp">
              ${optBtn('data-set-late', 12, state.kdsLateMin, '12p')}
              ${optBtn('data-set-late', 15, state.kdsLateMin, '15p')}
              ${optBtn('data-set-late', 20, state.kdsLateMin, '20p')}
            </div>
          </div>
          <div class="b-switch-row">
            <div><strong>Chuông báo đơn mới</strong><div class="b-sub">Phát tiếng ding khi có món mới vào bếp</div></div>
            <button class="b-toggle ${state.soundOn ? 'on' : ''}" data-toggle-sound="1"></button>
          </div>
          <div class="b-switch-row">
            <div><strong>Tự hoàn thành khi gạch món cuối</strong><div class="b-sub">Hiện thanh Hoàn tác 6 giây sau khi xong phiếu</div></div>
            <button class="b-toggle ${state.kdsAutoBump ? 'on' : ''}" data-toggle-autobump="1"></button>
          </div>
        </div>
      </div>
    </div>`;
  }
  return html;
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
  const onKds = state.tab === 'kds' && state.authenticated;
  document.body.classList.toggle('kds-dark', state.kdsDark && onKds);
  document.body.classList.toggle('fk-mode', onKds);
  document.body.classList.toggle('fk-full', onKds && state.kdsFullscreen);
  document.body.classList.remove('fk-font-sm', 'fk-font-md', 'fk-font-lg', 'fk-brand-fresh', 'fk-brand-toast', 'fk-brand-square', 'fk-brand-qsr');
  if (onKds) {
    document.body.classList.add(`fk-font-${state.kdsFont}`);
    document.body.classList.add(`fk-brand-${state.kdsBrand}`);
  }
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

  const ckp = e.target.closest('[data-close-kds-panel]');
  if (ckp && (!stop || ckp.tagName === 'BUTTON')) { state.kdsPanel = null; render(); return; }

  const ctm = e.target.closest('[data-close-ticket-menu]');
  if (ctm && (!stop || ctm.tagName === 'BUTTON')) { state.kdsTicketMenu = null; render(); return; }

  const tab = e.target.closest('[data-tab]');
  if (tab) { state.tab = tab.dataset.tab; state.kdsTicketMenu = null; state.kdsPanel = null; await loadCurrentTab(); return; }

  const bs = e.target.closest('[data-bom-sub]');
  if (bs) { state.bomSub = bs.dataset.bomSub; await loadCurrentTab(); return; }

  const st = e.target.closest('[data-station]');
  if (st) { state.station = st.dataset.station; state.kdsHighlight = ''; state.kdsTicketMenu = null; await loadCurrentTab(); return; }

  const sb = e.target.closest('[data-set-brand]');
  if (sb) {
    state.kdsBrand = sb.dataset.setBrand;
    localStorage.setItem('keng_fkds_brand', state.kdsBrand);
    state.kdsTicketMenu = null;
    render(); return;
  }

  const kv = e.target.closest('[data-kds-view]');
  if (kv) { state.kdsView = kv.dataset.kdsView; localStorage.setItem('keng_fkds_view', state.kdsView); render(); return; }

  const khl = e.target.closest('[data-kds-hl]');
  if (khl) {
    const name = khl.dataset.kdsHl;
    state.kdsHighlight = state.kdsHighlight === name ? '' : name;
    render(); return;
  }

  const tmb = e.target.closest('[data-ticket-menu]');
  if (tmb) {
    e.stopPropagation();
    const rid = Number(tmb.dataset.ticketMenu);
    state.kdsTicketMenu = state.kdsTicketMenu === rid ? null : rid;
    render(); return;
  }

  const kp = e.target.closest('[data-kds-panel]');
  if (kp) {
    const p = kp.dataset.kdsPanel;
    state.kdsPanel = state.kdsPanel === p ? null : p;
    state.kdsTicketMenu = null;
    if (state.kdsPanel === 'recall') {
      state.kdsRecall = await api(`/api/kds/recall?branch_id=${state.branchId}`).catch(() => ({ rounds: [] }));
    }
    render(); return;
  }

  if (e.target.closest('[data-toggle-summary]')) {
    state.kdsSummaryOpen = !state.kdsSummaryOpen;
    localStorage.setItem('keng_fkds_summary', state.kdsSummaryOpen ? '1' : '0');
    render(); return;
  }
  if (e.target.closest('[data-toggle-full]')) {
    state.kdsFullscreen = !state.kdsFullscreen;
    render(); return;
  }
  if (e.target.closest('[data-toggle-autobump]')) {
    state.kdsAutoBump = !state.kdsAutoBump;
    localStorage.setItem('keng_fkds_autobump', state.kdsAutoBump ? '1' : '0');
    render(); return;
  }
  const sd = e.target.closest('[data-set-dark]');
  if (sd) { state.kdsDark = sd.dataset.setDark === '1'; localStorage.setItem('keng_fkds_dark', state.kdsDark ? '1' : '0'); render(); return; }
  const sf = e.target.closest('[data-set-font]');
  if (sf) { state.kdsFont = sf.dataset.setFont; localStorage.setItem('keng_fkds_font', state.kdsFont); render(); return; }
  const sw = e.target.closest('[data-set-warn]');
  if (sw) { state.kdsWarnMin = Number(sw.dataset.setWarn); localStorage.setItem('keng_fkds_warn', String(state.kdsWarnMin)); render(); return; }
  const sl = e.target.closest('[data-set-late]');
  if (sl) { state.kdsLateMin = Number(sl.dataset.setLate); localStorage.setItem('keng_fkds_late', String(state.kdsLateMin)); render(); return; }

  const si = e.target.closest('[data-strike-item]');
  if (si) {
    const id = Number(si.dataset.strikeItem);
    const curSt = si.dataset.curSt;
    const roundId = Number(si.dataset.roundId);
    const nextSt = curSt === 'da_len' ? 'dang_lam' : 'da_len';
    try {
      const roundActiveBefore = state.kds.items.filter(x => x.round_id === roundId && !x.is_held);
      const isLast = nextSt === 'da_len' && roundActiveBefore.length === 1 && roundActiveBefore[0].id === id;
      await api(`/api/kds/items/${id}/status`, { method: 'PATCH', body: { status: nextSt } });
      if (isLast && roundActiveBefore[0]) {
        showUndoBanner({
          roundId,
          tableName: roundActiveBefore[0].table_name,
          roundNo: roundActiveBefore[0].round_no,
          itemIds: [id],
        });
      }
      await Promise.all([loadPulse(), loadCurrentTab()]);
    } catch (err) { showToast(err.message, 'bad'); }
    return;
  }

  const srBtn = e.target.closest('[data-start-round]');
  if (srBtn) {
    const roundId = Number(srBtn.dataset.startRound);
    const ids = state.kds.items.filter(x => x.round_id === roundId && !x.is_held && x.kds_status === 'moi').map(x => x.id);
    state.kdsTicketMenu = null;
    if (ids.length) {
      try {
        await api('/api/kds/items/batch-status', { method: 'POST', body: { ids, status: 'dang_lam' } });
        showToast('Đã nhận làm cả phiếu!', 'ok');
        await Promise.all([loadPulse(), loadCurrentTab()]);
      } catch (err) { showToast(err.message, 'bad'); }
    }
    return;
  }

  const br = e.target.closest('[data-bump-round]');
  if (br) {
    const roundId = Number(br.dataset.bumpRound);
    const stList = br.dataset.bumpSt ? br.dataset.bumpSt.split(',').filter(Boolean) : null;
    const targets = state.kds.items.filter(x => x.round_id === roundId && !x.is_held && (!stList || stList.includes(x.station)));
    state.kdsTicketMenu = null;
    if (!targets.length) return;
    try {
      const ids = targets.map(x => x.id);
      await api('/api/kds/items/batch-status', { method: 'POST', body: { ids, status: 'da_len' } });
      showUndoBanner({ roundId, tableName: targets[0].table_name, roundNo: targets[0].round_no, itemIds: ids });
      await Promise.all([loadPulse(), loadCurrentTab()]);
    } catch (err) { showToast(err.message, 'bad'); }
    return;
  }

  const hr = e.target.closest('[data-hold-round]');
  if (hr) {
    const roundId = Number(hr.dataset.holdRound);
    const hold = hr.dataset.holdVal === '1';
    const station = hr.dataset.holdSt || undefined;
    state.kdsTicketMenu = null;
    try {
      const res = await api(`/api/kds/rounds/${roundId}/hold`, { method: 'POST', body: { hold, station } });
      showToast(hold ? `Đã giữ ${res.updated_count} món (Hold)` : `Đã bắn ${res.updated_count} món vào bếp (Fire)!`, 'ok');
      await Promise.all([loadPulse(), loadCurrentTab()]);
    } catch (err) { showToast(err.message, 'bad'); }
    return;
  }

  if (e.target.closest('[data-undo-bump]') && state.kdsUndo) {
    const u = state.kdsUndo;
    state.kdsUndo = null; clearTimeout(undoTimer);
    try {
      await api(`/api/kds/rounds/${u.roundId}/recall`, { method: 'POST', body: { item_ids: u.itemIds } });
      showToast(`Đã gọi lại ${u.tableName} #${u.roundNo}`, 'ok');
      await Promise.all([loadPulse(), loadCurrentTab()]);
    } catch (err) { showToast(err.message, 'bad'); }
    return;
  }

  const recBtn = e.target.closest('[data-recall-round]');
  if (recBtn) {
    const roundId = Number(recBtn.dataset.recallRound);
    try {
      const res = await api(`/api/kds/rounds/${roundId}/recall`, { method: 'POST' });
      state.kdsPanel = null;
      showToast(`Đã gọi lại ${res.recalled_count} món về bếp!`, 'ok');
      await Promise.all([loadPulse(), loadCurrentTab()]);
    } catch (err) { showToast(err.message, 'bad'); }
    return;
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

  if (e.target.closest('[data-toggle-dark]')) { state.kdsDark = !state.kdsDark; localStorage.setItem('keng_fkds_dark', state.kdsDark ? '1' : '0'); render(); return; }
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
    state.kdsTicketMenu = null;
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
setInterval(tickFreshTimers, 1000);
document.addEventListener('keydown', e => {
  if (state.tab !== 'kds' || state.kdsBrand !== 'qsr' || !state.authenticated) return;
  if (/input|textarea|select/i.test(document.activeElement?.tagName || '')) return;
  if (/^[1-9]$/.test(e.key)) {
    const idx = Number(e.key) - 1;
    const keys = document.querySelectorAll('.fk-qsr-bumpbar .fk-qsr-key');
    if (keys[idx]) keys[idx].click();
  }
});
