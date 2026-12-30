// Mobile-first Guest QR Menu (/menu & /menu/t/:qrToken)
// Học hỏi Sunday App, Toast Mobile Order, GrabFood:
// Hero Banner · Carousel Combo/Best-Seller · 1-chạm + / − 1 + ngay trên thẻ · Scroll-Spy tự nhảy danh mục · Progress bar bếp 4 bước
import { CALL_TYPES, CALL_TYPE_LABELS, KDS_STATUS_LABELS } from '../shared/modifiers.js';

const root = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtVnd = n => `${Math.round(Number(n) || 0).toLocaleString('vi-VN')}đ`;
const fmtTime = iso => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const FEATURED_SLUGS = [
  'combo-169k', 'combo-359k', 'ba-chi-bo-mix', 'ba-chi-heo-mix',
  'so-diep-mo-hanh', 'lau-thai-pot', 'chan-ga-sot-thai', 'combo-trang-trai',
];

const CALL_ICONS = {
  doi_vi: '▦',
  them_than: '♨',
  them_chen_dua: '🥢',
  them_nuoc_cham: '💧',
  goi_phuc_vu: '🔔',
  thanh_toan: '🧾',
};

function detectQrToken() {
  const m = location.pathname.match(/\/t\/([^/?#]+)/);
  return m ? decodeURIComponent(m[1]) : '';
}

const state = {
  qrToken: detectQrToken(),
  loading: true,
  error: '',
  branches: [],
  tables: [],
  table: null,
  settings: { require_approval: true, require_pin: false },
  menu: { categories: [], items: [] },
  sessionOpen: false,
  rounds: [],
  orderItems: [],
  subtotalVnd: 0,
  openCalls: [],
  tab: 'menu', // 'menu' | 'orders'
  activeCat: 'all',
  searchOpen: false,
  search: '',
  cart: [],
  sheet: null,
  roundNote: '',
  cartPopKey: 0,
  busy: false,
  toast: null,
};

let toastTimer = null;
let spyObserver = null;
let suppressSpyUntil = 0;

function showToast(msg, kind = '') {
  state.toast = { msg, kind };
  let el = document.querySelector('.m-toast');
  if (!el) { el = document.createElement('div'); document.body.appendChild(el); }
  el.className = `m-toast ${kind}`;
  el.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { state.toast = null; el?.remove(); }, 2200);
}

async function api(path, opts = {}) {
  const res = await fetch(path, {
    method: opts.method || 'GET',
    headers: opts.body ? { 'Content-Type': 'application/json' } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Lỗi ${res.status}`);
  return data;
}

async function loadInitial() {
  state.loading = true; render();
  try {
    if (!state.qrToken) {
      const data = await api('/api/tables');
      state.branches = data.branches || [];
      state.tables = data.tables || [];
    } else {
      const data = await api(`/api/table/${encodeURIComponent(state.qrToken)}`);
      state.table = data.table;
      state.settings = data.settings || state.settings;
      state.menu = data.menu || { categories: [], items: [] };
      state.sessionOpen = !!data.session_open;
      state.rounds = data.rounds || [];
      state.orderItems = data.items || [];
      state.subtotalVnd = Number(data.subtotal_vnd) || 0;
      state.openCalls = data.open_calls || [];
    }
  } catch (e) {
    state.error = e.message;
  } finally {
    state.loading = false; render();
  }
}

async function pollSession() {
  if (!state.qrToken || document.visibilityState !== 'visible') return;
  try {
    const data = await api(`/api/session/${encodeURIComponent(state.qrToken)}`);
    state.sessionOpen = !!data.session_open;
    state.rounds = data.rounds || [];
    state.orderItems = data.items || [];
    state.subtotalVnd = Number(data.subtotal_vnd) || 0;
    state.openCalls = data.open_calls || [];
    if (state.tab === 'orders' || (!state.sheet && !state.searchOpen)) render();
  } catch {}
}

function cartSummary() {
  let count = 0, total = 0;
  for (const c of state.cart) {
    count += c.qty;
    total += (c.unit_price + c.mod_price) * c.qty;
  }
  return { count, total };
}

function itemQtyInCart(itemId) {
  return state.cart.filter(c => c.item_id === itemId).reduce((s, c) => s + c.qty, 0);
}

function pushCartLine(item, variant, modLabels, qty, note) {
  let modPrice = 0;
  for (const g of (item.modifier_groups || [])) {
    for (const opt of (g.options || [])) {
      if (modLabels.includes(opt.label)) modPrice += Number(opt.price_vnd) || 0;
    }
  }
  const key = `${variant.id}|${modLabels.slice().sort().join(',')}|${note.trim()}`;
  const ex = state.cart.find(c => c.key === key);
  if (ex) ex.qty += qty;
  else state.cart.push({
    key,
    variant_id: variant.id,
    item_id: item.id,
    item_name: item.name,
    label: variant.label,
    photo: item.photo,
    unit_price: Number(variant.price_vnd) || 0,
    mod_price: modPrice,
    modifiers: modLabels,
    qty,
    note: note.trim(),
    upsell_slugs: item.upsell_slugs || [],
  });
  state.cartPopKey++;
}

function incOneQuick(item) {
  if (!item.in_stock) { showToast('Món này hiện đang tạm hết', 'bad'); return; }
  const availVars = item.variants.filter(v => v.in_stock);
  if (availVars.length > 1) { openItemSheet(item); return; }
  const v = availVars[0];
  if (!v) return;
  pushCartLine(item, v, [], 1, '');
  showToast(`Đã thêm ${item.name}`, 'ok');
  render();
}

function decOneQuick(itemId) {
  for (let i = state.cart.length - 1; i >= 0; i--) {
    if (state.cart[i].item_id === itemId) {
      state.cart[i].qty -= 1;
      if (state.cart[i].qty <= 0) state.cart.splice(i, 1);
      state.cartPopKey++;
      render();
      return;
    }
  }
}

function openItemSheet(item) {
  if (!item.in_stock) { showToast('Món này hiện đang tạm hết', 'bad'); return; }
  const firstAvail = item.variants.find(v => v.in_stock) || item.variants[0];
  if (!firstAvail) return;
  state.sheet = {
    type: 'item',
    item,
    variantId: firstAvail.id,
    selectedMods: new Set(),
    qty: 1,
    note: '',
  };
  render();
}

function getUpsellItems() {
  const inCartIds = new Set(state.cart.map(c => c.item_id));
  const wanted = new Set();
  for (const c of state.cart) for (const s of (c.upsell_slugs || [])) wanted.add(s);
  if (!wanted.size) ['kim-chi-han-quoc', 'pepsi', 'com-chien-toi-trung'].forEach(s => wanted.add(s));
  return state.menu.items.filter(it => wanted.has(it.slug) && it.in_stock && !inCartIds.has(it.id)).slice(0, 6);
}

async function submitOrder() {
  if (state.busy || !state.cart.length) return;
  state.busy = true; render();
  try {
    const res = await api(`/api/table/${encodeURIComponent(state.qrToken)}/order`, {
      method: 'POST',
      body: {
        note: state.roundNote,
        items: state.cart.map(c => ({ variant_id: c.variant_id, qty: c.qty, modifiers: c.modifiers, note: c.note })),
      },
    });
    state.cart = []; state.roundNote = ''; state.sheet = null; state.tab = 'orders';
    await pollSession();
    showToast(res.approval_status === 'cho_duyet' ? `Đã gửi Đợt ${res.round_no} — chờ NV duyệt` : `Đã đẩy Đợt ${res.round_no} vào bếp!`, 'ok');
  } catch (e) {
    showToast(e.message, 'bad');
  } finally {
    state.busy = false; render();
  }
}

async function sendServiceCall(callType) {
  if (state.busy) return;
  state.busy = true;
  try {
    await api(`/api/table/${encodeURIComponent(state.qrToken)}/call`, { method: 'POST', body: { call_type: callType } });
    state.sheet = null;
    await pollSession();
    showToast(`Đã gửi: ${CALL_TYPE_LABELS[callType]}`, 'ok');
  } catch (e) {
    showToast(e.message, 'bad');
  } finally {
    state.busy = false; render();
  }
}

function updateActiveCatPill(slug) {
  if (state.activeCat === slug) return;
  state.activeCat = slug;
  const rail = document.querySelector('.m-cats');
  if (!rail) return;
  for (const btn of rail.querySelectorAll('.m-cat')) {
    const isAct = btn.dataset.cat === slug;
    btn.classList.toggle('active', isAct);
    if (isAct) btn.scrollIntoView({ inline: 'center', behavior: 'smooth', block: 'nearest' });
  }
}

function setupScrollSpy() {
  if (spyObserver) { spyObserver.disconnect(); spyObserver = null; }
  if (state.tab !== 'menu' || state.search.trim()) return;
  const secs = [...document.querySelectorAll('[data-cat-sec]')];
  if (!secs.length || typeof IntersectionObserver === 'undefined') return;
  spyObserver = new IntersectionObserver(entries => {
    if (Date.now() < suppressSpyUntil) return;
    const vis = entries.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
    if (vis[0]) updateActiveCatPill(vis[0].target.dataset.catSec);
  }, { rootMargin: '-155px 0px -55% 0px', threshold: 0.01 });
  for (const s of secs) spyObserver.observe(s);
}

function renderCardAction(item) {
  if (!item.in_stock) return `<button class="m-add-btn" disabled>Hết</button>`;
  const availCount = item.variants.filter(v => v.in_stock).length;
  const qtyIn = itemQtyInCart(item.id);
  if (availCount > 1) {
    return qtyIn > 0
      ? `<button class="m-add-btn" data-open-item="${item.id}">${qtyIn} · Chọn</button>`
      : `<button class="m-add-btn" data-open-item="${item.id}">Chọn size</button>`;
  }
  if (qtyIn > 0) {
    return `<div class="m-inline-step" data-stop-card="1">
      <button data-dec-item="${item.id}" aria-label="Giảm">−</button>
      <span>${qtyIn}</span>
      <button data-inc-item="${item.id}" aria-label="Tăng">+</button>
    </div>`;
  }
  return `<button class="m-plus-btn" data-inc-item="${item.id}" aria-label="Thêm ${esc(item.name)}">+</button>`;
}

function renderFeaturedCarousel() {
  if (state.search.trim()) return '';
  const bySlug = new Map(state.menu.items.map(it => [it.slug, it]));
  const feat = FEATURED_SLUGS.map(s => bySlug.get(s)).filter(it => it && it.in_stock);
  if (!feat.length) return '';
  return `<section class="m-feat-sec">
    <div class="m-feat-head">
      <h2 class="m-feat-title">🔥 Combo &amp; Bán Chạy</h2>
      <span class="m-sub">Chạm + để thêm ngay</span>
    </div>
    <div class="m-feat-rail">
      ${feat.map(it => {
        const minP = Math.min(...it.variants.map(v => v.price_vnd));
        return `<div class="m-feat-card" data-open-item="${it.id}">
          <div class="m-feat-img-wrap">
            ${it.photo ? `<img class="m-feat-img" src="${esc(it.photo)}" alt="${esc(it.name)}" loading="eager">` : ''}
            <span class="m-feat-price-tag">${fmtVnd(minP)}</span>
          </div>
          <div class="m-feat-body">
            <div class="m-feat-name">${esc(it.name)}</div>
            <div class="m-feat-foot">${renderCardAction(it)}</div>
          </div>
        </div>`;
      }).join('')}
    </div>
  </section>`;
}

function renderItemCard(item) {
  const minPrice = item.variants.length ? Math.min(...item.variants.map(v => v.price_vnd)) : 0;
  const priceLabel = item.variants.length > 1 ? `Từ ${fmtVnd(minPrice)}` : fmtVnd(minPrice);
  const img = item.photo
    ? `<img class="m-thumb" src="${esc(item.photo)}" alt="${esc(item.name)}" loading="lazy" decoding="async">`
    : `<div class="m-thumb-ph">${esc(item.name.slice(0, 1))}</div>`;
  return `<article class="m-card ${item.in_stock ? '' : 'oos'}" data-open-item="${item.id}">
    <div class="m-thumb-wrap">${img}${item.in_stock ? '' : '<div class="m-oos-tag">TẠM HẾT</div>'}</div>
    <div class="m-card-body">
      <div>
        <div class="m-card-name">${esc(item.name)}</div>
        ${item.badge ? `<span class="m-card-badge">${esc(item.badge)}</span>` : ''}
        ${item.description ? `<div class="m-card-desc">${esc(item.description)}</div>` : ''}
      </div>
      <div class="m-card-foot">
        <div class="m-price">${priceLabel}</div>
        ${renderCardAction(item)}
      </div>
    </div>
  </article>`;
}

function getRoundStep(round, items) {
  if (round.approval_status === 'tu_choi') return 0;
  if (round.approval_status === 'cho_duyet') return 1;
  const active = items.filter(it => it.kds_status !== 'da_huy');
  if (active.length && active.every(it => it.kds_status === 'da_len')) return 4;
  if (active.some(it => it.kds_status === 'dang_lam' || it.kds_status === 'da_len')) return 3;
  return 2;
}

function renderOrdersTab() {
  if (!state.rounds.length) {
    return `<div class="m-empty">
      <div style="font-size:38px;margin-bottom:8px">🔥</div>
      <div style="font-weight:800;color:var(--ink)">Chưa có món nào được gọi</div>
      <p style="margin:6px 0 16px">Chọn món từ thực đơn để gửi ngay xuống bếp nhé!</p>
      <button class="m-cta" data-tab="menu" style="max-width:220px;margin:0 auto">Xem thực đơn</button>
    </div>`;
  }
  const callsBanner = state.openCalls.length
    ? `<div class="m-banner">🔔 Yêu cầu đang chờ NV: ${state.openCalls.map(c => esc(CALL_TYPE_LABELS[c.call_type] || c.call_type)).join(', ')}</div>`
    : '';
  const labels = ['Gửi đơn', 'Đã duyệt', 'Bếp làm', 'Đã lên'];
  const roundsHtml = state.rounds.slice().reverse().map(r => {
    const rItems = state.orderItems.filter(it => it.round_id === r.id && !it.is_combo_child);
    const step = getRoundStep(r, rItems);
    return `<div class="m-round-card">
      <div class="m-round-head">
        <div><strong>Đợt ${r.round_no}</strong> <span class="m-sub">· ${fmtTime(r.created_at)}</span></div>
        <span class="m-pill ${r.approval_status === 'cho_duyet' ? 'cho_duyet' : (r.approval_status === 'tu_choi' ? 'da_huy' : (step === 4 ? 'da_len' : 'dang_lam'))}">${r.approval_status === 'cho_duyet' ? 'Chờ NV duyệt' : (r.approval_status === 'tu_choi' ? 'Đã từ chối' : (step === 4 ? 'Đã lên đủ' : 'Bếp đang xử lý'))}</span>
      </div>
      ${step > 0 ? `<div class="m-prog">
        ${labels.map((lb, idx) => {
          const n = idx + 1;
          const cls = n < step || step === 4 ? 'done' : (n === step ? 'cur' : '');
          return `<div class="m-step ${cls}"><div class="m-step-bar"></div>${lb}</div>`;
        }).join('')}
      </div>` : ''}
      ${rItems.map(it => `<div class="m-ord-line">
        <div style="min-width:0">
          <div style="font-weight:700">${it.qty}× ${esc(it.item_name)}</div>
          ${it.variant_label && it.variant_label !== 'Tiêu chuẩn' ? `<div class="m-sub">${esc(it.variant_label)}</div>` : ''}
          ${it.modifier_text ? `<div class="m-sub">${esc(it.modifier_text)}</div>` : ''}
          ${it.note ? `<div class="m-sub">Ghi chú: ${esc(it.note)}</div>` : ''}
        </div>
        <span class="m-pill ${it.kds_status}">${esc(KDS_STATUS_LABELS[it.kds_status] || it.kds_status)}</span>
      </div>`).join('')}
    </div>`;
  }).join('');

  return `${callsBanner}
    <div style="padding:12px 14px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:10px;padding:13px 14px;background:var(--surface);border:1px solid var(--line);border-radius:16px">
        <div style="min-width:0"><div class="m-sub">Tạm tính bàn</div><strong style="font-size:19px;color:var(--brand-dark);white-space:nowrap">${fmtVnd(state.subtotalVnd)}</strong></div>
        <button class="m-cta dark" data-call-type="thanh_toan" style="flex:0 0 auto;width:auto;height:42px;padding:0 14px;font-size:13px;white-space:nowrap">🧾 Tính tiền</button>
      </div>
      ${roundsHtml}
      <button class="m-cta soft" data-tab="menu" style="margin-top:6px">+ Gọi thêm món</button>
    </div>`;
}

function renderSheet() {
  if (!state.sheet) return '';
  if (state.sheet.type === 'item') {
    const sh = state.sheet, it = sh.item;
    const v = it.variants.find(x => x.id === sh.variantId) || it.variants[0];
    let modPrice = 0;
    for (const g of (it.modifier_groups || [])) for (const o of (g.options || [])) if (sh.selectedMods.has(o.label)) modPrice += Number(o.price_vnd) || 0;
    const lineTotal = ((Number(v?.price_vnd) || 0) + modPrice) * sh.qty;
    return `<div class="m-backdrop" data-close-sheet="1">
      <div class="m-sheet" data-stop="1">
        <div class="m-sheet-grab"></div>
        <div class="m-sheet-head"><div class="m-sheet-title">${esc(it.name)}</div><button class="m-sheet-close" data-close-sheet="1">×</button></div>
        <div class="m-sheet-body">
          ${it.photo ? `<img class="m-hero" src="${esc(it.photo)}" alt="${esc(it.name)}">` : ''}
          ${it.description ? `<p style="color:var(--muted);font-size:13.5px;margin:10px 0 0">${esc(it.description)}</p>` : ''}
          ${it.variants.length > 1 ? `<div class="m-opt-group">
            <div class="m-opt-title">Chọn kích cỡ / phần (bắt buộc)</div>
            <div class="m-chips">
              ${it.variants.map(vr => `<button class="m-chip ${vr.id === v.id ? 'sel' : ''}" data-pick-var="${vr.id}" ${vr.in_stock ? '' : 'disabled'}><span class="m-chip-dot"></span>${esc(vr.label)} · ${fmtVnd(vr.price_vnd)}</button>`).join('')}
            </div>
          </div>` : ''}
          ${(it.modifier_groups || []).map(g => `<div class="m-opt-group">
            <div class="m-opt-title">${esc(g.name)} ${g.type === 'multi' ? '(chọn nhiều)' : ''}</div>
            <div class="m-chips">
              ${(g.options || []).map(o => `<button class="m-chip ${sh.selectedMods.has(o.label) ? 'sel' : ''}" data-pick-mod="${esc(o.label)}" data-mod-group="${esc(g.id)}" data-mod-type="${esc(g.type)}"><span class="m-chip-dot ${g.type === 'multi' ? 'sq' : ''}"></span>${esc(o.label)}${o.price_vnd > 0 ? ` +${fmtVnd(o.price_vnd)}` : ''}</button>`).join('')}
            </div>
          </div>`).join('')}
          <div class="m-opt-group">
            <div class="m-opt-title">Ghi chú thêm cho bếp</div>
            <input class="m-note-in" id="item-note-in" placeholder="Ví dụ: cắt nhỏ cho bé, ít dầu..." value="${esc(sh.note)}">
          </div>
        </div>
        <div class="m-sheet-foot">
          <div class="m-stepper-row">
            <div class="m-stepper">
              <button class="m-step-btn" data-sh-qty="-1">−</button>
              <span class="m-step-val">${sh.qty}</span>
              <button class="m-step-btn" data-sh-qty="1">+</button>
            </div>
            <button class="m-cta" data-confirm-item="1">Thêm vào giỏ · ${fmtVnd(lineTotal)}</button>
          </div>
        </div>
      </div>
    </div>`;
  }
  if (state.sheet.type === 'cart') {
    const { total } = cartSummary();
    const upsells = getUpsellItems();
    return `<div class="m-backdrop" data-close-sheet="1">
      <div class="m-sheet" data-stop="1">
        <div class="m-sheet-grab"></div>
        <div class="m-sheet-head"><div class="m-sheet-title">Giỏ hàng · ${esc(state.table?.name || '')}</div><button class="m-sheet-close" data-close-sheet="1">×</button></div>
        <div class="m-sheet-body">
          ${state.cart.length ? state.cart.map((c, idx) => `<div class="m-cart-row">
            <div class="m-cart-row-info">
              <div class="m-cart-row-name">${esc(c.item_name)}</div>
              <div class="m-cart-row-meta">${[c.label !== 'Tiêu chuẩn' ? c.label : '', c.modifiers.join(', '), c.note].filter(Boolean).map(esc).join(' · ') || 'Mặc định'}</div>
              <div class="m-cart-row-price">${fmtVnd((c.unit_price + c.mod_price) * c.qty)}</div>
            </div>
            <div class="m-stepper">
              <button class="m-step-btn" data-cart-idx="${idx}" data-delta="-1">−</button>
              <span class="m-step-val">${c.qty}</span>
              <button class="m-step-btn" data-cart-idx="${idx}" data-delta="1">+</button>
            </div>
          </div>`).join('') : '<div class="m-empty">Giỏ hàng đang trống</div>'}
          ${upsells.length ? `<div class="m-upsell">
            <div class="m-opt-title">Gợi ý ăn kèm ngon hơn</div>
            <div class="m-upsell-rail">
              ${upsells.map(u => `<div class="m-upsell-card">
                ${u.photo ? `<img class="m-upsell-img" src="${esc(u.photo)}" alt="${esc(u.name)}" loading="lazy">` : '<div class="m-upsell-img"></div>'}
                <div class="m-upsell-name">${esc(u.name)}</div>
                <div class="m-upsell-foot"><span class="m-upsell-price">${fmtVnd(u.variants[0]?.price_vnd || 0)}</span><button class="m-upsell-add" data-upsell-add="${u.id}">+</button></div>
              </div>`).join('')}
            </div>
          </div>` : ''}
          <div class="m-opt-group">
            <div class="m-opt-title">Lời nhắn cho đợt gọi này</div>
            <input class="m-note-in" id="round-note-in" placeholder="Ví dụ: lên món nướng trước giúp bàn..." value="${esc(state.roundNote)}">
          </div>
        </div>
        <div class="m-sheet-foot">
          <button class="m-cta" data-submit-order="1" ${state.busy || !state.cart.length ? 'disabled' : ''}>${state.busy ? 'Đang gửi đơn...' : `Gửi đơn (${fmtVnd(total)})`}</button>
          <div class="m-sub" style="text-align:center;margin-top:6px">${state.settings.require_approval ? 'Nhân viên duyệt 1 chạm & đẩy ngay xuống bếp' : 'Đẩy thẳng vào màn hình bếp KDS'}</div>
        </div>
      </div>
    </div>`;
  }
  if (state.sheet.type === 'call') {
    return `<div class="m-backdrop" data-close-sheet="1">
      <div class="m-sheet" data-stop="1">
        <div class="m-sheet-grab"></div>
        <div class="m-sheet-head"><div class="m-sheet-title">Gọi nhân viên · ${esc(state.table?.name || '')}</div><button class="m-sheet-close" data-close-sheet="1">×</button></div>
        <div class="m-sheet-body">
          <div class="m-call-grid">
            ${CALL_TYPES.map(c => `<button class="m-call-tile ${c.id === 'thanh_toan' ? 'pay' : ''}" data-call-type="${c.id}">
              <span style="font-size:24px">${CALL_ICONS[c.id] || '🔔'}</span>
              <span>${esc(c.label)}</span>
            </button>`).join('')}
          </div>
        </div>
      </div>
    </div>`;
  }
  return '';
}

function renderLanding() {
  const byBr = new Map();
  for (const t of state.tables) { if (!byBr.has(t.branch_id)) byBr.set(t.branch_id, []); byBr.get(t.branch_id).push(t); }
  root.innerHTML = `<div class="m-landing">
    <div class="m-brand">
      <div class="m-logo"><svg width="22" height="22" viewBox="0 0 128 128"><path d="M64 26L98 92H30L64 26Z" fill="none" stroke="#fff" stroke-width="9" stroke-linejoin="round"/><path d="M64 52c8 10 12 18 12 24a12 12 0 1 1-24 0c0-6 4-14 12-24Z" fill="#fff"/></svg></div>
      <div><div style="font-size:20px;font-weight:800">Kẻng BBQ — Menu QR</div><div class="m-sub">Chọn số bàn bạn đang ngồi để gọi món</div></div>
    </div>
    ${state.loading ? '<div class="m-empty">Đang tải danh sách bàn...</div>' : state.branches.map(br => `<section style="margin-top:18px">
      <h2 style="font-size:17px;margin:0 0 4px">${esc(br.name)}</h2>
      <div class="m-table-grid">${(byBr.get(br.id) || []).map(t => `<a class="m-table-btn ${t.is_open ? 'open' : ''}" href="/menu/t/${encodeURIComponent(t.qr_token)}">
        <div style="font-size:17px;font-weight:800">${esc(t.name)}</div>
        <div class="m-sub">${esc(t.area)}</div>
        <div style="font-size:11.5px;font-weight:800;color:${t.is_open ? 'var(--brand-dark)' : 'var(--muted)'}">${t.is_open ? 'Đang phục vụ' : 'Bàn trống'}</div>
      </a>`).join('')}</div>
    </section>`).join('')}
  </div>`;
}

function render() {
  if (!state.qrToken) { renderLanding(); return; }
  if (state.loading) { root.innerHTML = '<div class="m-empty" style="padding-top:80px">Đang tải thực đơn Kẻng BBQ...</div>'; return; }
  if (state.error) { root.innerHTML = `<div class="m-empty" style="padding-top:80px">${esc(state.error)}<br><br><a href="/menu/" class="m-cta" style="max-width:200px;margin:0 auto;text-decoration:none">Chọn lại bàn</a></div>`; return; }

  const { count: cartCount, total: cartTotal } = cartSummary();
  const orderedCount = state.orderItems.filter(it => !it.is_combo_child && it.kds_status !== 'da_huy').reduce((s, it) => s + Number(it.qty), 0);
  const q = state.search.trim().toLowerCase();
  const filteredItems = state.menu.items.filter(it => !q || `${it.name} ${it.description} ${it.badge}`.toLowerCase().includes(q));

  const sections = state.menu.categories.map(c => {
    const list = filteredItems.filter(it => it.category_id === c.id);
    if (!list.length) return '';
    return `<section class="m-sec" id="cat-${esc(c.slug)}" data-cat-sec="${esc(c.slug)}">
      <div class="m-sec-title"><span>${esc(c.name)}</span><span class="m-sec-count">${list.length} món</span></div>
      <div class="m-list">${list.map(renderItemCard).join('')}</div>
    </section>`;
  }).join('');

  root.innerHTML = `<div class="m-shell">
    <header class="m-head">
      <div class="m-head-row">
        <div class="m-brand">
          <div class="m-logo"><svg width="20" height="20" viewBox="0 0 128 128"><path d="M64 26L98 92H30L64 26Z" fill="none" stroke="#fff" stroke-width="10" stroke-linejoin="round"/><path d="M64 52c8 10 12 18 12 24a12 12 0 1 1-24 0c0-6 4-14 12-24Z" fill="#fff"/></svg></div>
          <div style="min-width:0">
            <div class="m-title">${esc(state.table.name)} · ${esc(state.table.area)}</div>
            <div class="m-sub">${esc(state.table.branch_name)}</div>
          </div>
        </div>
        <div class="m-head-actions">
          <button class="m-icon-btn" data-toggle-search="1" aria-label="Tìm món">🔍</button>
          <button class="m-call-pill" data-open-call="1">🔔 Gọi NV</button>
        </div>
      </div>
      ${state.searchOpen ? `<div class="m-search-wrap">
        <input class="m-search" id="menu-search" placeholder="Tìm tên món nướng, lẩu, combo..." value="${esc(state.search)}">
        ${state.search ? '<button class="m-search-clear" data-clear-search="1">×</button>' : ''}
      </div>` : ''}
      <div class="m-mode-tabs">
        <button class="m-mode-tab ${state.tab === 'menu' ? 'active' : ''}" data-tab="menu">Thực đơn</button>
        <button class="m-mode-tab ${state.tab === 'orders' ? 'active' : ''}" data-tab="orders">Đã gọi ${orderedCount ? `<span class="m-badge">${orderedCount}</span>` : ''}</button>
      </div>
    </header>

    ${state.tab === 'menu' ? `
      <nav class="m-cats">
        ${state.menu.categories.map((c, idx) => {
          const act = state.activeCat === c.slug || (state.activeCat === 'all' && idx === 0);
          return `<button class="m-cat ${act ? 'active' : ''}" data-cat="${esc(c.slug)}">${esc(c.name)}</button>`;
        }).join('')}
      </nav>
      ${!q ? `<div class="m-hero-card">
        <div class="m-hero-top">
          <span class="m-hero-pill">● ${esc(state.table.name)} · ${esc(state.table.area)}</span>
          <span class="m-hero-status">${orderedCount ? `Đã gọi ${fmtVnd(state.subtotalVnd)}` : 'Sẵn sàng gọi món'}</span>
        </div>
        <h1 class="m-hero-title">Kẻng BBQ — Lẩu &amp; Nướng</h1>
        <p class="m-hero-desc">Chọn món nhanh 1 chạm · Chạm vào ảnh để tùy chỉnh size &amp; topping</p>
        <div class="m-hero-actions">
          <button class="m-hero-btn primary" data-call-type="doi_vi">▦ Đổi vỉ nhanh</button>
          <button class="m-hero-btn" data-call-type="them_than">♨ Thêm than</button>
        </div>
      </div>` : ''}
      ${renderFeaturedCarousel()}
      ${sections || '<div class="m-empty">Không tìm thấy món phù hợp</div>'}
    ` : renderOrdersTab()}

    ${cartCount > 0 ? `<div class="m-cart-bar-wrap">
      <button class="m-cart-bar ${state.cartPopKey ? 'pop' : ''}" data-open-cart="1" data-pop="${state.cartPopKey}">
        <span class="m-cart-left"><span class="m-cart-cnt">${cartCount}</span> Xem giỏ hàng</span>
        <span class="m-cart-total">${fmtVnd(cartTotal)}</span>
      </button>
    </div>` : ''}

    ${renderSheet()}
  </div>`;

  setupScrollSpy();
  if (state.searchOpen && !state.sheet) {
    const si = document.getElementById('menu-search');
    if (si && document.activeElement !== si) { si.focus(); si.setSelectionRange(si.value.length, si.value.length); }
  }
}

root.addEventListener('click', e => {
  const stop = e.target.closest('[data-stop]');
  const closeSheet = e.target.closest('[data-close-sheet]');
  if (closeSheet && (!stop || closeSheet.classList.contains('m-sheet-close'))) { state.sheet = null; render(); return; }

  const inc = e.target.closest('[data-inc-item]');
  if (inc) {
    e.stopPropagation();
    const it = state.menu.items.find(x => x.id === Number(inc.dataset.incItem));
    if (it) incOneQuick(it);
    return;
  }
  const dec = e.target.closest('[data-dec-item]');
  if (dec) { e.stopPropagation(); decOneQuick(Number(dec.dataset.decItem)); return; }
  if (e.target.closest('[data-stop-card]')) { e.stopPropagation(); return; }

  const oi = e.target.closest('[data-open-item]');
  if (oi) {
    const it = state.menu.items.find(x => x.id === Number(oi.dataset.openItem));
    if (it) openItemSheet(it);
    return;
  }

  const tab = e.target.closest('[data-tab]');
  if (tab) { state.tab = tab.dataset.tab; if (state.tab === 'orders') pollSession(); render(); window.scrollTo({ top: 0, behavior: 'instant' }); return; }

  const cat = e.target.closest('[data-cat]');
  if (cat) {
    const slug = cat.dataset.cat;
    suppressSpyUntil = Date.now() + 700;
    updateActiveCatPill(slug);
    const target = document.getElementById(`cat-${slug}`);
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }

  if (e.target.closest('[data-toggle-search]')) { state.searchOpen = !state.searchOpen; if (!state.searchOpen) state.search = ''; render(); return; }
  if (e.target.closest('[data-clear-search]')) { state.search = ''; render(); return; }
  if (e.target.closest('[data-open-call]')) { state.sheet = { type: 'call' }; render(); return; }
  if (e.target.closest('[data-open-cart]')) { state.sheet = { type: 'cart' }; render(); return; }

  const pv = e.target.closest('[data-pick-var]');
  if (pv && state.sheet?.type === 'item') { state.sheet.variantId = Number(pv.dataset.pickVar); render(); return; }

  const pm = e.target.closest('[data-pick-mod]');
  if (pm && state.sheet?.type === 'item') {
    const lbl = pm.dataset.pickMod, type = pm.dataset.modType, gid = pm.dataset.modGroup;
    if (type === 'single') {
      const grp = (state.sheet.item.modifier_groups || []).find(g => g.id === gid);
      for (const o of (grp?.options || [])) state.sheet.selectedMods.delete(o.label);
      state.sheet.selectedMods.add(lbl);
    } else {
      if (state.sheet.selectedMods.has(lbl)) state.sheet.selectedMods.delete(lbl);
      else state.sheet.selectedMods.add(lbl);
    }
    render(); return;
  }

  const sq = e.target.closest('[data-sh-qty]');
  if (sq && state.sheet?.type === 'item') { state.sheet.qty = Math.max(1, Math.min(50, state.sheet.qty + Number(sq.dataset.shQty))); render(); return; }

  if (e.target.closest('[data-confirm-item]') && state.sheet?.type === 'item') {
    const sh = state.sheet, v = sh.item.variants.find(x => x.id === sh.variantId) || sh.item.variants[0];
    pushCartLine(sh.item, v, [...sh.selectedMods], sh.qty, sh.note);
    state.sheet = null;
    showToast(`Đã thêm ${sh.item.name}`, 'ok');
    render(); return;
  }

  const ci = e.target.closest('[data-cart-idx]');
  if (ci) {
    const idx = Number(ci.dataset.cartIdx), delta = Number(ci.dataset.delta);
    if (state.cart[idx]) {
      state.cart[idx].qty += delta;
      if (state.cart[idx].qty <= 0) state.cart.splice(idx, 1);
      state.cartPopKey++;
      render();
    }
    return;
  }

  const ua = e.target.closest('[data-upsell-add]');
  if (ua) {
    const it = state.menu.items.find(x => x.id === Number(ua.dataset.upsellAdd));
    if (it && it.variants[0]) { pushCartLine(it, it.variants[0], [], 1, ''); showToast(`Đã thêm ${it.name}`, 'ok'); render(); }
    return;
  }

  if (e.target.closest('[data-submit-order]')) { submitOrder(); return; }
  const ct = e.target.closest('[data-call-type]');
  if (ct) { sendServiceCall(ct.dataset.callType); return; }
});

root.addEventListener('input', e => {
  if (e.target.id === 'menu-search') {
    state.search = e.target.value;
    const pos = e.target.selectionStart;
    render();
    const el = document.getElementById('menu-search');
    if (el) { el.focus(); el.setSelectionRange(pos, pos); }
  } else if (e.target.id === 'item-note-in' && state.sheet?.type === 'item') {
    state.sheet.note = e.target.value;
  } else if (e.target.id === 'round-note-in') {
    state.roundNote = e.target.value;
  }
});

loadInitial();
setInterval(pollSession, 8000);
