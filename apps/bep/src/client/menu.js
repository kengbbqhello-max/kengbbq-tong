// Kẻng BBQ Guest QR Menu — FineDine (Full-Bleed Hero, Grid/List, Luxury Dark Mode, Full-Bleed Dish Modal, Pairing, Rating)
// + Hayde (Instagram-style Dish Stories, Visual Photo Categories, VI/EN toggle)
// + Instant 1-tap ordering (+ / − 1 + inline stepper) & Scroll-Spy.
import { CALL_TYPES, CALL_TYPE_LABELS, KDS_STATUS_LABELS } from '../shared/modifiers.js';

const root = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtVnd = n => `${Math.round(Number(n) || 0).toLocaleString('vi-VN')}đ`;
const fmtTime = iso => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const STORY_SLUGS = [
  'combo-169k', 'combo-359k', 'ba-chi-bo-mix', 'so-diep-mo-hanh',
  'lau-thai-pot', 'chan-ga-sot-thai', 'ba-chi-heo-mix',
];

const CAT_PHOTOS = {
  'combo-set': '/menu/img/menu/cat-combo.webp',
  'bo-bbq': '/menu/img/menu/cat-bo-bbq.webp',
  'heo-bbq': '/menu/img/menu/cat-heo-bbq.webp',
  'ga-bbq': '/menu/img/menu/cat-ga-bbq.webp',
  'hai-san-bbq': '/menu/img/menu/cat-hai-san.webp',
  'lau': '/menu/img/menu/cat-lau.webp',
  'khai-vi': '/menu/img/menu/cat-khai-vi.webp',
  'dan-bung': '/menu/img/menu/cat-dan-bung.webp',
  'do-uong': '/menu/img/menu/cat-do-uong.webp',
};

const CALL_ICONS = {
  doi_vi: '▦', them_than: '♨', them_chen_dua: '🥢',
  them_nuoc_cham: '💧', goi_phuc_vu: '🔔', thanh_toan: '🧾',
};

const I18N = {
  vi: {
    menu: 'Thực đơn', orders: 'Đã gọi', callBtn: 'Gọi NV', storiesLabel: 'Nổi bật hôm nay',
    heroTitle: 'Kẻng BBQ — Lẩu & Nướng', heroDesc: 'Chạm ảnh để xem chi tiết & topping · Bấm + thêm ngay',
    swapGrill: 'Đổi vỉ nhanh', addCharcoal: 'Thêm than', ready: 'Sẵn sàng gọi món',
    orderedPrefix: 'Đã gọi', searchPh: 'Tìm món nướng, lẩu, combo...',
    fAll: 'Tất cả', fBest: '🔥 Bán chạy', fBbq: '🥩 Nướng', fHotpot: '🍲 Lẩu', fDrink: '🥤 Uống',
    chooseSize: 'Chọn size', soldOut: 'Tạm hết', addToCart: 'Thêm',
    viewCart: 'Xem giỏ hàng', cartTitle: 'Giỏ hàng', pairsWith: 'Ăn kèm cực hợp',
    noteForRound: 'Lời nhắn cho đợt gọi này', sendOrder: 'Gửi đơn', sending: 'Đang gửi đơn...',
    subtotal: 'Tạm tính bàn', payBill: 'Tính tiền', orderMore: '+ Gọi thêm món',
    rateTitle: 'Đánh giá bữa ăn tại bàn', ratePh: 'Góp ý món ăn hoặc phục vụ (tùy chọn)...',
    rateBtn: 'Gửi đánh giá', rateThanks: 'Cảm ơn bạn đã đánh giá Kẻng BBQ!',
    emptyOrders: 'Chưa có món nào được gọi', emptyOrdersSub: 'Chọn món từ thực đơn để gửi ngay xuống bếp nhé!',
    openMenu: 'Xem thực đơn', itemsWord: 'món', prepNote: 'Ghi chú thêm cho bếp',
    steps: ['Gửi đơn', 'Đã duyệt', 'Bếp làm', 'Đã lên'],
    approvalHint: 'Nhân viên duyệt 1 chạm & đẩy ngay xuống bếp',
    directHint: 'Đẩy thẳng vào màn hình bếp KDS',
  },
  en: {
    menu: 'Menu', orders: 'Orders', callBtn: 'Staff', storiesLabel: 'Today Highlights',
    heroTitle: 'Kẻng BBQ — Grill & Hotpot', heroDesc: 'Tap photo for details & toppings · Tap + to quick add',
    swapGrill: 'Change grill', addCharcoal: 'Add charcoal', ready: 'Ready to order',
    orderedPrefix: 'Ordered', searchPh: 'Search BBQ, hotpot, combos...',
    fAll: 'All', fBest: '🔥 Popular', fBbq: '🥩 BBQ', fHotpot: '🍲 Hotpot', fDrink: '🥤 Drinks',
    chooseSize: 'Size', soldOut: 'Sold out', addToCart: 'Add',
    viewCart: 'View cart', cartTitle: 'Your cart', pairsWith: 'Pairs great with',
    noteForRound: 'Note for this round', sendOrder: 'Send order', sending: 'Sending...',
    subtotal: 'Table subtotal', payBill: 'Bill', orderMore: '+ Add more dishes',
    rateTitle: 'Rate your dining experience', ratePh: 'Share feedback on food or service...',
    rateBtn: 'Submit rating', rateThanks: 'Thank you for rating Kẻng BBQ!',
    emptyOrders: 'No orders yet', emptyOrdersSub: 'Pick dishes from the menu to send to the kitchen!',
    openMenu: 'Browse menu', itemsWord: 'items', prepNote: 'Special kitchen note',
    steps: ['Sent', 'Approved', 'Cooking', 'Served'],
    approvalHint: 'Staff confirms in 1 tap & sends straight to kitchen',
    directHint: 'Orders go straight to Kitchen KDS',
  },
};

const CAT_EN = {
  'combo-set': 'Combos & Sets', 'bo-bbq': 'Beef BBQ', 'heo-bbq': 'Pork BBQ',
  'ga-bbq': 'Chicken BBQ', 'hai-san-bbq': 'Seafood BBQ', 'lau': 'Hotpot',
  'khai-vi': 'Starters', 'dan-bung': 'Sides & Rice', 'do-uong': 'Drinks',
};

const CALL_EN = {
  doi_vi: 'Change grill', them_than: 'Add charcoal', them_chen_dua: 'Utensils',
  them_nuoc_cham: 'Dipping sauce', goi_phuc_vu: 'Call staff', thanh_toan: 'Request bill',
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
  // UI preferences (FineDine + Hayde)
  lang: localStorage.getItem('keng_menu_lang') === 'en' ? 'en' : 'vi',
  dark: localStorage.getItem('keng_menu_dark') === '1',
  viewMode: localStorage.getItem('keng_menu_view') === 'list' ? 'list' : 'grid',
  filter: 'all', // 'all' | 'best' | 'bbq' | 'hotpot' | 'drink'
  tab: 'menu',
  activeCat: 'all',
  searchOpen: false,
  search: '',
  cart: [],
  sheet: null,
  storyIdx: -1, // >= 0 opens Hayde full-screen story viewer
  roundNote: '',
  cartPopKey: 0,
  rating: 0,
  rateComment: '',
  ratedDone: false,
  busy: false,
};

const t = k => (I18N[state.lang] || I18N.vi)[k] || k;
const catLabel = c => state.lang === 'en' ? (CAT_EN[c.slug] || c.name) : c.name;
const callLabel = id => state.lang === 'en' ? (CALL_EN[id] || CALL_TYPE_LABELS[id]) : (CALL_TYPE_LABELS[id] || id);
const prepTimeOf = item => item.is_combo ? '~12p' : (item.station === 'bar' ? '~3p' : (item.station === 'bep_lau' ? '~10p' : '~8p'));
const stationEmoji = item => item.station === 'bar' ? '❄️' : (item.station === 'bep_lau' ? '🍲' : (item.station === 'bep_nong' ? '🍳' : '🔥'));

let toastTimer = null;
let spyObserver = null;
let suppressSpyUntil = 0;
let storyTimer = null;

function showToast(msg, kind = '') {
  let el = document.querySelector('.m-toast');
  if (!el) { el = document.createElement('div'); document.body.appendChild(el); }
  el.className = `m-toast ${kind}`;
  el.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el?.remove(), 2200);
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
  } catch (e) { state.error = e.message; }
  finally { state.loading = false; render(); }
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
    if (state.tab === 'orders' || (!state.sheet && !state.searchOpen && state.storyIdx < 0)) render();
  } catch {}
}

function getStoryItems() {
  const bySlug = new Map(state.menu.items.map(it => [it.slug, it]));
  return STORY_SLUGS.map(s => bySlug.get(s)).filter(it => it && it.photo);
}

function openStory(idx) {
  clearTimeout(storyTimer);
  const items = getStoryItems();
  if (!items.length) return;
  state.storyIdx = ((idx % items.length) + items.length) % items.length;
  render();
  storyTimer = setTimeout(() => {
    if (state.storyIdx >= 0) {
      if (state.storyIdx + 1 < items.length) openStory(state.storyIdx + 1);
      else closeStory();
    }
  }, 6000);
}
function closeStory() {
  clearTimeout(storyTimer);
  state.storyIdx = -1;
  render();
}

function cartSummary() {
  let count = 0, total = 0;
  for (const c of state.cart) { count += c.qty; total += (c.unit_price + c.mod_price) * c.qty; }
  return { count, total };
}
function itemQtyInCart(itemId) {
  return state.cart.filter(c => c.item_id === itemId).reduce((s, c) => s + c.qty, 0);
}

function pushCartLine(item, variant, modLabels, qty, note) {
  let modPrice = 0;
  for (const g of (item.modifier_groups || [])) for (const opt of (g.options || [])) if (modLabels.includes(opt.label)) modPrice += Number(opt.price_vnd) || 0;
  const key = `${variant.id}|${modLabels.slice().sort().join(',')}|${note.trim()}`;
  const ex = state.cart.find(c => c.key === key);
  if (ex) ex.qty += qty;
  else state.cart.push({
    key, variant_id: variant.id, item_id: item.id, item_name: item.name, label: variant.label,
    photo: item.photo, unit_price: Number(variant.price_vnd) || 0, mod_price: modPrice,
    modifiers: modLabels, qty, note: note.trim(), upsell_slugs: item.upsell_slugs || [],
  });
  state.cartPopKey++;
}

function incOneQuick(item) {
  if (!item.in_stock) { showToast(t('soldOut'), 'bad'); return; }
  const availVars = item.variants.filter(v => v.in_stock);
  if (availVars.length > 1) { openItemSheet(item); return; }
  if (!availVars[0]) return;
  pushCartLine(item, availVars[0], [], 1, '');
  showToast(`+1 ${item.name}`, 'ok');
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
  if (!item.in_stock) { showToast(t('soldOut'), 'bad'); return; }
  const firstAvail = item.variants.find(v => v.in_stock) || item.variants[0];
  if (!firstAvail) return;
  state.sheet = { type: 'item', item, variantId: firstAvail.id, selectedMods: new Set(), qty: 1, note: '' };
  render();
}

function getPairingItems(baseSlugs, excludeId = null) {
  const wanted = new Set(baseSlugs || []);
  if (!wanted.size) ['kim-chi-han-quoc', 'pepsi', 'com-chien-toi-trung'].forEach(s => wanted.add(s));
  return state.menu.items.filter(it => wanted.has(it.slug) && it.in_stock && it.id !== excludeId).slice(0, 6);
}

async function submitOrder() {
  if (state.busy || !state.cart.length) return;
  state.busy = true; render();
  try {
    const res = await api(`/api/table/${encodeURIComponent(state.qrToken)}/order`, {
      method: 'POST',
      body: { note: state.roundNote, items: state.cart.map(c => ({ variant_id: c.variant_id, qty: c.qty, modifiers: c.modifiers, note: c.note })) },
    });
    state.cart = []; state.roundNote = ''; state.sheet = null; state.tab = 'orders';
    await pollSession();
    showToast(res.approval_status === 'cho_duyet' ? `Đợt ${res.round_no} — chờ NV duyệt` : `Đợt ${res.round_no} đã vào bếp!`, 'ok');
  } catch (e) { showToast(e.message, 'bad'); }
  finally { state.busy = false; render(); }
}

async function sendServiceCall(callType) {
  if (state.busy) return;
  state.busy = true;
  try {
    await api(`/api/table/${encodeURIComponent(state.qrToken)}/call`, { method: 'POST', body: { call_type: callType } });
    state.sheet = null;
    await pollSession();
    showToast(callLabel(callType), 'ok');
  } catch (e) { showToast(e.message, 'bad'); }
  finally { state.busy = false; render(); }
}

async function submitRating() {
  if (!state.rating || state.busy) return;
  state.busy = true; render();
  try {
    await api(`/api/table/${encodeURIComponent(state.qrToken)}/feedback`, {
      method: 'POST',
      body: { rating: state.rating, comment: state.rateComment },
    });
    state.ratedDone = true;
    showToast(t('rateThanks'), 'ok');
  } catch (e) { showToast(e.message, 'bad'); }
  finally { state.busy = false; render(); }
}

function updateActiveCatPill(slug) {
  if (state.activeCat === slug) return;
  state.activeCat = slug;
  const rail = document.querySelector('.m-cats');
  if (!rail) return;
  for (const btn of rail.querySelectorAll('.m-cat')) {
    const isAct = btn.dataset.cat === slug;
    btn.classList.toggle('active', isAct);
    if (isAct && window.innerWidth < 860) btn.scrollIntoView({ inline: 'center', behavior: 'smooth', block: 'nearest' });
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
  }, { rootMargin: '-150px 0px -55% 0px', threshold: 0.01 });
  for (const s of secs) spyObserver.observe(s);
}

function renderCardAction(item) {
  if (!item.in_stock) return `<button class="m-add-btn" disabled>${t('soldOut')}</button>`;
  const availCount = item.variants.filter(v => v.in_stock).length;
  const qtyIn = itemQtyInCart(item.id);
  if (availCount > 1) return `<button class="m-add-btn" data-open-item="${item.id}">${qtyIn > 0 ? `${qtyIn} · ` : ''}${t('chooseSize')}</button>`;
  if (qtyIn > 0) {
    return `<div class="m-inline-step" data-stop-card="1">
      <button data-dec-item="${item.id}" aria-label="−">−</button>
      <span>${qtyIn}</span>
      <button data-inc-item="${item.id}" aria-label="+">+</button>
    </div>`;
  }
  return `<button class="m-plus-btn" data-inc-item="${item.id}" aria-label="+">+</button>`;
}

function renderGridCard(item) {
  const minP = item.variants.length ? Math.min(...item.variants.map(v => v.price_vnd)) : 0;
  return `<article class="m-gcard ${item.in_stock ? '' : 'oos'}" data-open-item="${item.id}">
    <div class="m-gimg-wrap">
      ${item.photo ? `<img class="m-gimg" src="${esc(item.photo)}" alt="${esc(item.name)}" loading="lazy" decoding="async">` : `<div class="m-thumb-ph">${esc(item.name.slice(0, 1))}</div>`}
      ${item.badge ? `<span class="m-gbadge">${esc(item.badge)}</span>` : ''}
      <span class="m-gprice-pill">${fmtVnd(minP)}</span>
      ${item.in_stock ? '' : `<div class="m-oos-tag">${t('soldOut').toUpperCase()}</div>`}
    </div>
    <div class="m-gbody">
      <div class="m-gname">${esc(item.name)}</div>
      <div class="m-gmeta">
        <span class="m-gtag">${stationEmoji(item)} ${prepTimeOf(item)}</span>
        ${renderCardAction(item)}
      </div>
    </div>
  </article>`;
}

function renderListCard(item) {
  const minP = item.variants.length ? Math.min(...item.variants.map(v => v.price_vnd)) : 0;
  const priceLbl = item.variants.length > 1 ? `${fmtVnd(minP)}+` : fmtVnd(minP);
  return `<article class="m-card ${item.in_stock ? '' : 'oos'}" data-open-item="${item.id}">
    <div class="m-thumb-wrap">
      ${item.photo ? `<img class="m-thumb" src="${esc(item.photo)}" alt="${esc(item.name)}" loading="lazy" decoding="async">` : `<div class="m-thumb-ph">${esc(item.name.slice(0, 1))}</div>`}
      ${item.in_stock ? '' : `<div class="m-oos-tag">${t('soldOut').toUpperCase()}</div>`}
    </div>
    <div class="m-card-body">
      <div>
        <div class="m-card-name">${esc(item.name)}</div>
        ${item.badge ? `<span class="m-card-badge">${esc(item.badge)}</span>` : ''}
        ${item.description ? `<div class="m-card-desc">${esc(item.description)}</div>` : ''}
      </div>
      <div class="m-card-foot">
        <div class="m-price">${priceLbl}</div>
        ${renderCardAction(item)}
      </div>
    </div>
  </article>`;
}

function renderStoriesRail() {
  if (state.search.trim()) return '';
  const stories = getStoryItems();
  if (!stories.length) return '';
  return `<div class="m-stories-wrap">
    <div class="m-stories-label">✨ ${t('storiesLabel')}</div>
    <div class="m-stories">
      ${stories.map((it, idx) => `<button class="m-story" data-open-story="${idx}">
        <div class="m-story-ring"><img src="${esc(it.photo)}" alt="${esc(it.name)}" loading="eager"></div>
        <div class="m-story-name">${esc(it.name)}</div>
      </button>`).join('')}
    </div>
  </div>`;
}

function renderStoryModal() {
  if (state.storyIdx < 0) return '';
  const items = getStoryItems();
  const it = items[state.storyIdx];
  if (!it) return '';
  const minP = Math.min(...it.variants.map(v => v.price_vnd));
  return `<div class="m-story-modal">
    <img class="m-story-bg" src="${esc(it.photo)}" alt="${esc(it.name)}">
    <div class="m-story-scrim"></div>
    <div class="m-story-top">
      <div class="m-story-bars">
        ${items.map((_, i) => `<div class="m-story-bar ${i < state.storyIdx ? 'done' : (i === state.storyIdx ? 'cur' : '')}"><div class="m-story-bar-fill"></div></div>`).join('')}
      </div>
      <div class="m-story-hdr">
        <span class="m-hero-pill">${stationEmoji(it)} ${esc(it.badge || 'Kẻng BBQ Signature')}</span>
        <button class="m-story-close" data-close-story="1">×</button>
      </div>
    </div>
    <div class="m-story-tapzone">
      <div data-story-nav="-1"></div>
      <div data-story-nav="1"></div>
    </div>
    <div class="m-story-bot">
      <div style="font-size:26px;font-weight:800;line-height:1.15">${esc(it.name)}</div>
      ${it.description ? `<p style="font-size:13.5px;color:rgba(255,255,255,.86);margin:8px 0 14px">${esc(it.description)}</p>` : '<div style="height:12px"></div>'}
      <button class="m-cta" data-story-add="${it.id}">+ ${t('addToCart')} · ${fmtVnd(minP)}</button>
    </div>
  </div>`;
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
  const rateCard = `<div class="m-rate-card">
    <div style="font-weight:800;font-size:15.5px">${t('rateTitle')}</div>
    ${state.ratedDone
      ? `<div style="margin-top:8px;color:var(--ok);font-weight:800">★ ${state.rating}/5 — ${t('rateThanks')}</div>`
      : `<div class="m-stars">${[1, 2, 3, 4, 5].map(s => `<button class="m-star ${s <= state.rating ? 'on' : ''}" data-rate-star="${s}" aria-label="${s} sao">★</button>`).join('')}</div>
         <input class="m-note-in" id="rate-comment-in" placeholder="${esc(t('ratePh'))}" value="${esc(state.rateComment)}">
         <button class="m-cta" data-submit-rate="1" style="margin-top:10px;height:44px" ${!state.rating || state.busy ? 'disabled' : ''}>${t('rateBtn')}</button>`
    }
  </div>`;

  if (!state.rounds.length) {
    return `<div class="m-orders-wrap">
      <div class="m-empty">
        <div style="font-size:38px;margin-bottom:8px">🔥</div>
        <div style="font-weight:800;color:var(--ink)">${t('emptyOrders')}</div>
        <p style="margin:6px 0 16px">${t('emptyOrdersSub')}</p>
        <button class="m-cta" data-tab="menu" style="max-width:220px;margin:0 auto">${t('openMenu')}</button>
      </div>
      ${rateCard}
    </div>`;
  }

  const callsBanner = state.openCalls.length
    ? `<div class="m-banner" style="margin:0 0 10px">🔔 ${state.openCalls.map(c => esc(callLabel(c.call_type))).join(', ')}</div>`
    : '';
  const labels = t('steps');
  const roundsHtml = state.rounds.slice().reverse().map(r => {
    const rItems = state.orderItems.filter(it => it.round_id === r.id && !it.is_combo_child);
    const step = getRoundStep(r, rItems);
    return `<div class="m-round-card">
      <div class="m-round-head">
        <div><strong>#${r.round_no}</strong> <span class="m-sub">· ${fmtTime(r.created_at)}</span></div>
        <span class="m-pill ${r.approval_status === 'cho_duyet' ? 'cho_duyet' : (r.approval_status === 'tu_choi' ? 'da_huy' : (step === 4 ? 'da_len' : 'dang_lam'))}">${r.approval_status === 'cho_duyet' ? 'Chờ duyệt' : (r.approval_status === 'tu_choi' ? 'Từ chối' : (step === 4 ? 'Đã lên đủ' : 'Bếp đang làm'))}</span>
      </div>
      ${step > 0 ? `<div class="m-prog">${labels.map((lb, i) => `<div class="m-step ${i + 1 < step || step === 4 ? 'done' : (i + 1 === step ? 'cur' : '')}"><div class="m-step-bar"></div>${lb}</div>`).join('')}</div>` : ''}
      ${rItems.map(it => `<div class="m-ord-line">
        <div style="min-width:0">
          <div style="font-weight:700">${it.qty}× ${esc(it.item_name)}</div>
          ${it.modifier_text ? `<div class="m-sub">${esc(it.modifier_text)}</div>` : ''}
          ${it.note ? `<div class="m-sub">${esc(it.note)}</div>` : ''}
        </div>
        <span class="m-pill ${it.kds_status}">${esc(KDS_STATUS_LABELS[it.kds_status] || it.kds_status)}</span>
      </div>`).join('')}
    </div>`;
  }).join('');

  return `<div class="m-orders-wrap">
    ${callsBanner}
    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:10px;padding:13px 14px;background:var(--surface);border:1px solid var(--line);border-radius:16px">
      <div style="min-width:0"><div class="m-sub">${t('subtotal')}</div><strong style="font-size:19px;color:var(--brand-dark);white-space:nowrap">${fmtVnd(state.subtotalVnd)}</strong></div>
      <button class="m-cta dark" data-call-type="thanh_toan" style="flex:0 0 auto;width:auto;height:42px;padding:0 14px;font-size:13px;white-space:nowrap">🧾 ${t('payBill')}</button>
    </div>
    ${roundsHtml}
    <button class="m-cta soft" data-tab="menu" style="margin-top:6px">${t('orderMore')}</button>
    ${rateCard}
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
    const pairings = getPairingItems(it.upsell_slugs, it.id);
    return `<div class="m-backdrop" data-close-sheet="1">
      <div class="m-sheet" data-stop="1">
        <div class="m-sheet-body flush">
          <div class="m-dish-hero">
            ${it.photo ? `<img src="${esc(it.photo)}" alt="${esc(it.name)}">` : ''}
            <button class="m-dish-float-x" data-close-sheet="1">×</button>
            ${it.badge ? `<span class="m-dish-float-badge">${esc(it.badge)}</span>` : ''}
          </div>
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-top:14px">
            <h2 style="font-size:21px;font-weight:800;margin:0;line-height:1.2">${esc(it.name)}</h2>
            <strong style="font-size:19px;color:var(--brand-dark);white-space:nowrap">${fmtVnd(v?.price_vnd || 0)}</strong>
          </div>
          <div class="m-dish-meta-row">
            <span class="m-dtag">⏱ ${prepTimeOf(it)}</span>
            <span class="m-dtag">${stationEmoji(it)} ${it.is_combo ? 'Combo' : 'Kẻng BBQ'}</span>
          </div>
          ${it.description ? `<p style="color:var(--muted);font-size:13.5px;margin:10px 0 0">${esc(it.description)}</p>` : ''}
          ${it.variants.length > 1 ? `<div class="m-opt-group">
            <div class="m-opt-title">${t('chooseSize')}</div>
            <div class="m-chips">${it.variants.map(vr => `<button class="m-chip ${vr.id === v.id ? 'sel' : ''}" data-pick-var="${vr.id}" ${vr.in_stock ? '' : 'disabled'}><span class="m-chip-dot"></span>${esc(vr.label)} · ${fmtVnd(vr.price_vnd)}</button>`).join('')}</div>
          </div>` : ''}
          ${(it.modifier_groups || []).map(g => `<div class="m-opt-group">
            <div class="m-opt-title">${esc(g.name)} ${g.type === 'multi' ? '(+)' : ''}</div>
            <div class="m-chips">${(g.options || []).map(o => `<button class="m-chip ${sh.selectedMods.has(o.label) ? 'sel' : ''}" data-pick-mod="${esc(o.label)}" data-mod-group="${esc(g.id)}" data-mod-type="${esc(g.type)}"><span class="m-chip-dot ${g.type === 'multi' ? 'sq' : ''}"></span>${esc(o.label)}${o.price_vnd > 0 ? ` +${fmtVnd(o.price_vnd)}` : ''}</button>`).join('')}</div>
          </div>`).join('')}
          <div class="m-opt-group">
            <div class="m-opt-title">${t('prepNote')}</div>
            <input class="m-note-in" id="item-note-in" placeholder="VD: cắt nhỏ cho bé, ít dầu..." value="${esc(sh.note)}">
          </div>
          ${pairings.length ? `<div class="m-upsell">
            <div class="m-opt-title">✨ ${t('pairsWith')}</div>
            <div class="m-upsell-rail">${pairings.map(u => `<div class="m-upsell-card">
              ${u.photo ? `<img class="m-upsell-img" src="${esc(u.photo)}" alt="${esc(u.name)}" loading="lazy">` : '<div class="m-upsell-img"></div>'}
              <div class="m-upsell-name">${esc(u.name)}</div>
              <div class="m-upsell-foot"><span class="m-upsell-price">${fmtVnd(u.variants[0]?.price_vnd || 0)}</span><button class="m-upsell-add" data-upsell-add="${u.id}">+</button></div>
            </div>`).join('')}</div>
          </div>` : ''}
        </div>
        <div class="m-sheet-foot">
          <div class="m-stepper-row">
            <div class="m-stepper">
              <button class="m-step-btn" data-sh-qty="-1">−</button>
              <span class="m-step-val">${sh.qty}</span>
              <button class="m-step-btn" data-sh-qty="1">+</button>
            </div>
            <button class="m-cta" data-confirm-item="1">${t('addToCart')} · ${fmtVnd(lineTotal)}</button>
          </div>
        </div>
      </div>
    </div>`;
  }
  if (state.sheet.type === 'cart') {
    const { total } = cartSummary();
    const inCartIds = new Set(state.cart.map(c => c.item_id));
    const slugs = []; for (const c of state.cart) slugs.push(...(c.upsell_slugs || []));
    const upsells = getPairingItems(slugs).filter(u => !inCartIds.has(u.id));
    return `<div class="m-backdrop" data-close-sheet="1">
      <div class="m-sheet" data-stop="1">
        <div class="m-sheet-grab"></div>
        <div class="m-sheet-head"><div class="m-sheet-title">${t('cartTitle')} · ${esc(state.table?.name || '')}</div><button class="m-sheet-close" data-close-sheet="1">×</button></div>
        <div class="m-sheet-body">
          ${state.cart.length ? state.cart.map((c, idx) => `<div class="m-cart-row">
            <div class="m-cart-row-info">
              <div class="m-cart-row-name">${esc(c.item_name)}</div>
              <div class="m-cart-row-meta">${[c.label !== 'Tiêu chuẩn' ? c.label : '', c.modifiers.join(', '), c.note].filter(Boolean).map(esc).join(' · ') || '—'}</div>
              <div class="m-cart-row-price">${fmtVnd((c.unit_price + c.mod_price) * c.qty)}</div>
            </div>
            <div class="m-stepper">
              <button class="m-step-btn" data-cart-idx="${idx}" data-delta="-1">−</button>
              <span class="m-step-val">${c.qty}</span>
              <button class="m-step-btn" data-cart-idx="${idx}" data-delta="1">+</button>
            </div>
          </div>`).join('') : '<div class="m-empty">—</div>'}
          ${upsells.length ? `<div class="m-upsell">
            <div class="m-opt-title">✨ ${t('pairsWith')}</div>
            <div class="m-upsell-rail">${upsells.map(u => `<div class="m-upsell-card">
              ${u.photo ? `<img class="m-upsell-img" src="${esc(u.photo)}" alt="${esc(u.name)}" loading="lazy">` : '<div class="m-upsell-img"></div>'}
              <div class="m-upsell-name">${esc(u.name)}</div>
              <div class="m-upsell-foot"><span class="m-upsell-price">${fmtVnd(u.variants[0]?.price_vnd || 0)}</span><button class="m-upsell-add" data-upsell-add="${u.id}">+</button></div>
            </div>`).join('')}</div>
          </div>` : ''}
          <div class="m-opt-group">
            <div class="m-opt-title">${t('noteForRound')}</div>
            <input class="m-note-in" id="round-note-in" placeholder="VD: lên món nướng trước..." value="${esc(state.roundNote)}">
          </div>
        </div>
        <div class="m-sheet-foot">
          <button class="m-cta" data-submit-order="1" ${state.busy || !state.cart.length ? 'disabled' : ''}>${state.busy ? t('sending') : `${t('sendOrder')} (${fmtVnd(total)})`}</button>
          <div class="m-sub" style="text-align:center;margin-top:6px">${state.settings.require_approval ? t('approvalHint') : t('directHint')}</div>
        </div>
      </div>
    </div>`;
  }
  if (state.sheet.type === 'call') {
    return `<div class="m-backdrop" data-close-sheet="1">
      <div class="m-sheet" data-stop="1">
        <div class="m-sheet-grab"></div>
        <div class="m-sheet-head"><div class="m-sheet-title">${t('callBtn')} · ${esc(state.table?.name || '')}</div><button class="m-sheet-close" data-close-sheet="1">×</button></div>
        <div class="m-sheet-body">
          <div class="m-call-grid">${CALL_TYPES.map(c => `<button class="m-call-tile ${c.id === 'thanh_toan' ? 'pay' : ''}" data-call-type="${c.id}"><span style="font-size:24px">${CALL_ICONS[c.id] || '🔔'}</span><span>${esc(callLabel(c.id))}</span></button>`).join('')}</div>
        </div>
      </div>
    </div>`;
  }
  return '';
}

function renderLanding() {
  const byBr = new Map();
  for (const tb of state.tables) { if (!byBr.has(tb.branch_id)) byBr.set(tb.branch_id, []); byBr.get(tb.branch_id).push(tb); }
  root.innerHTML = `<div class="m-landing">
    <div class="m-brand">
      <div class="m-logo"><svg width="22" height="22" viewBox="0 0 128 128"><path d="M64 26L98 92H30L64 26Z" fill="none" stroke="#fff" stroke-width="9" stroke-linejoin="round"/><path d="M64 52c8 10 12 18 12 24a12 12 0 1 1-24 0c0-6 4-14 12-24Z" fill="#fff"/></svg></div>
      <div><div style="font-size:20px;font-weight:800">Kẻng BBQ — Menu QR</div><div class="m-sub">Chọn số bàn bạn đang ngồi để gọi món</div></div>
    </div>
    ${state.loading ? '<div class="m-empty">...</div>' : state.branches.map(br => `<section style="margin-top:18px">
      <h2 style="font-size:17px;margin:0 0 4px">${esc(br.name)}</h2>
      <div class="m-table-grid">${(byBr.get(br.id) || []).map(tb => `<a class="m-table-btn ${tb.is_open ? 'open' : ''}" href="/menu/t/${encodeURIComponent(tb.qr_token)}">
        <div style="font-size:17px;font-weight:800">${esc(tb.name)}</div>
        <div class="m-sub">${esc(tb.area)}</div>
        <div style="font-size:11.5px;font-weight:800;color:${tb.is_open ? 'var(--brand-dark)' : 'var(--muted)'}">${tb.is_open ? 'Đang phục vụ' : 'Bàn trống'}</div>
      </a>`).join('')}</div>
    </section>`).join('')}
  </div>`;
}

function passesFilter(item, catSlug) {
  if (state.filter === 'best') return STORY_SLUGS.includes(item.slug) || item.is_combo;
  if (state.filter === 'bbq') return item.station === 'bep_nuong' && !item.is_combo;
  if (state.filter === 'hotpot') return catSlug === 'lau' || item.station === 'bep_lau';
  if (state.filter === 'drink') return catSlug === 'do-uong' || item.station === 'bar';
  return true;
}

function render() {
  document.body.classList.toggle('m-dark', state.dark);
  if (!state.qrToken) { renderLanding(); return; }
  if (state.loading) { root.innerHTML = '<div class="m-empty" style="padding-top:80px">Đang tải thực đơn Kẻng BBQ...</div>'; return; }
  if (state.error) { root.innerHTML = `<div class="m-empty" style="padding-top:80px">${esc(state.error)}<br><br><a href="/menu/" class="m-cta" style="max-width:200px;margin:0 auto;text-decoration:none">Chọn lại bàn</a></div>`; return; }

  const { count: cartCount, total: cartTotal } = cartSummary();
  const orderedCount = state.orderItems.filter(it => !it.is_combo_child && it.kds_status !== 'da_huy').reduce((s, it) => s + Number(it.qty), 0);
  const q = state.search.trim().toLowerCase();
  const catSlugById = new Map(state.menu.categories.map(c => [c.id, c.slug]));
  const filteredItems = state.menu.items.filter(it => {
    if (q && !`${it.name} ${it.description} ${it.badge}`.toLowerCase().includes(q)) return false;
    return passesFilter(it, catSlugById.get(it.category_id));
  });

  const sections = state.menu.categories.map(c => {
    const list = filteredItems.filter(it => it.category_id === c.id);
    if (!list.length) return '';
    const inner = state.viewMode === 'grid'
      ? `<div class="m-grid">${list.map(renderGridCard).join('')}</div>`
      : `<div class="m-list">${list.map(renderListCard).join('')}</div>`;
    return `<section class="m-sec" id="cat-${esc(c.slug)}" data-cat-sec="${esc(c.slug)}">
      <div class="m-sec-title"><span>${esc(catLabel(c))}</span><span class="m-sec-count">${list.length} ${t('itemsWord')}</span></div>
      ${inner}
    </section>`;
  }).join('');

  root.innerHTML = `<div class="m-shell">
    <header class="m-head">
      <div class="m-head-row">
        <div class="m-brand">
          <div class="m-logo"><svg width="19" height="19" viewBox="0 0 128 128"><path d="M64 26L98 92H30L64 26Z" fill="none" stroke="#fff" stroke-width="10" stroke-linejoin="round"/><path d="M64 52c8 10 12 18 12 24a12 12 0 1 1-24 0c0-6 4-14 12-24Z" fill="#fff"/></svg></div>
          <div style="min-width:0">
            <div class="m-title">${esc(state.table.name)}</div>
            <div class="m-sub">${esc(state.table.area)}</div>
          </div>
        </div>
        <div class="m-head-actions">
          <button class="m-mini-btn" data-toggle-lang="1">${state.lang === 'vi' ? 'EN' : 'VI'}</button>
          <button class="m-mini-btn" data-toggle-dark="1" aria-label="Theme">${state.dark ? '☀️' : '🌙'}</button>
          <button class="m-mini-btn" data-toggle-search="1" aria-label="Search">🔍</button>
          <button class="m-call-pill" data-open-call="1">🔔 ${t('callBtn')}</button>
        </div>
      </div>
      ${state.searchOpen ? `<div class="m-search-wrap">
        <input class="m-search" id="menu-search" placeholder="${esc(t('searchPh'))}" value="${esc(state.search)}">
        ${state.search ? '<button class="m-search-clear" data-clear-search="1">×</button>' : ''}
      </div>` : ''}
      <div class="m-mode-tabs">
        <button class="m-mode-tab ${state.tab === 'menu' ? 'active' : ''}" data-tab="menu">${t('menu')}</button>
        <button class="m-mode-tab ${state.tab === 'orders' ? 'active' : ''}" data-tab="orders">${t('orders')} ${orderedCount ? `<span class="m-badge">${orderedCount}</span>` : ''}</button>
      </div>
    </header>

    ${state.tab === 'menu' ? `<div class="m-layout">
      <nav class="m-cats">
        ${state.menu.categories.map((c, idx) => {
          const act = state.activeCat === c.slug || (state.activeCat === 'all' && idx === 0);
          const photo = CAT_PHOTOS[c.slug] || '';
          return `<button class="m-cat ${act ? 'active' : ''}" data-cat="${esc(c.slug)}">${photo ? `<img class="m-cat-img" src="${photo}" alt="" loading="eager">` : ''}<span>${esc(catLabel(c))}</span></button>`;
        }).join('')}
      </nav>
      <div class="m-main-col">
        ${!q ? `<div class="m-hero-card">
          <img class="m-hero-bg" src="/menu/img/restaurant/table.webp" alt="Kẻng BBQ">
          <div class="m-hero-scrim"></div>
          <div class="m-hero-content">
            <div class="m-hero-top">
              <span class="m-hero-pill">● ${esc(state.table.name)} · ${esc(state.table.area)}</span>
              <span class="m-hero-status">${orderedCount ? `${t('orderedPrefix')} ${fmtVnd(state.subtotalVnd)}` : t('ready')}</span>
            </div>
            <h1 class="m-hero-title">${t('heroTitle')}</h1>
            <p class="m-hero-desc">${t('heroDesc')}</p>
            <div class="m-hero-actions">
              <button class="m-hero-btn primary" data-call-type="doi_vi">▦ ${t('swapGrill')}</button>
              <button class="m-hero-btn" data-call-type="them_than">♨ ${t('addCharcoal')}</button>
            </div>
          </div>
        </div>` : ''}
        ${renderStoriesRail()}
        <div class="m-toolbar">
          <div class="m-filters">
            ${[['all', t('fAll')], ['best', t('fBest')], ['bbq', t('fBbq')], ['hotpot', t('fHotpot')], ['drink', t('fDrink')]].map(([id, lb]) => `<button class="m-fchip ${state.filter === id ? 'active' : ''}" data-filter="${id}">${lb}</button>`).join('')}
          </div>
          <div class="m-view-tog">
            <button class="${state.viewMode === 'grid' ? 'active' : ''}" data-view-mode="grid" aria-label="Grid">⊞</button>
            <button class="${state.viewMode === 'list' ? 'active' : ''}" data-view-mode="list" aria-label="List">☰</button>
          </div>
        </div>
        ${sections || '<div class="m-empty">Không tìm thấy món phù hợp</div>'}
      </div>
    </div>` : renderOrdersTab()}

    ${cartCount > 0 ? `<div class="m-cart-bar-wrap">
      <button class="m-cart-bar ${state.cartPopKey ? 'pop' : ''}" data-open-cart="1" data-pop="${state.cartPopKey}">
        <span class="m-cart-left"><span class="m-cart-cnt">${cartCount}</span> ${t('viewCart')}</span>
        <span class="m-cart-total">${fmtVnd(cartTotal)}</span>
      </button>
    </div>` : ''}

    ${renderSheet()}
    ${renderStoryModal()}
  </div>`;

  setupScrollSpy();
  if (state.searchOpen && !state.sheet && state.storyIdx < 0) {
    const si = document.getElementById('menu-search');
    if (si && document.activeElement !== si) { si.focus(); si.setSelectionRange(si.value.length, si.value.length); }
  }
}

root.addEventListener('click', e => {
  if (e.target.closest('[data-close-story]')) { closeStory(); return; }
  const snav = e.target.closest('[data-story-nav]');
  if (snav) { openStory(state.storyIdx + Number(snav.dataset.storyNav)); return; }
  const sadd = e.target.closest('[data-story-add]');
  if (sadd) {
    const it = state.menu.items.find(x => x.id === Number(sadd.dataset.storyAdd));
    if (it && it.variants[0]) { pushCartLine(it, it.variants[0], [], 1, ''); showToast(`+1 ${it.name}`, 'ok'); closeStory(); }
    return;
  }
  const os = e.target.closest('[data-open-story]');
  if (os) { openStory(Number(os.dataset.openStory)); return; }

  const stop = e.target.closest('[data-stop]');
  const closeSheet = e.target.closest('[data-close-sheet]');
  if (closeSheet && (!stop || closeSheet.tagName === 'BUTTON')) { state.sheet = null; render(); return; }

  const inc = e.target.closest('[data-inc-item]');
  if (inc) { e.stopPropagation(); const it = state.menu.items.find(x => x.id === Number(inc.dataset.incItem)); if (it) incOneQuick(it); return; }
  const dec = e.target.closest('[data-dec-item]');
  if (dec) { e.stopPropagation(); decOneQuick(Number(dec.dataset.decItem)); return; }
  if (e.target.closest('[data-stop-card]')) { e.stopPropagation(); return; }

  const ua = e.target.closest('[data-upsell-add]');
  if (ua) {
    e.stopPropagation();
    const it = state.menu.items.find(x => x.id === Number(ua.dataset.upsellAdd));
    if (it && it.variants[0]) { pushCartLine(it, it.variants[0], [], 1, ''); showToast(`+1 ${it.name}`, 'ok'); render(); }
    return;
  }

  const oi = e.target.closest('[data-open-item]');
  if (oi) { const it = state.menu.items.find(x => x.id === Number(oi.dataset.openItem)); if (it) openItemSheet(it); return; }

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

  const fl = e.target.closest('[data-filter]');
  if (fl) { state.filter = fl.dataset.filter; render(); return; }

  const vm = e.target.closest('[data-view-mode]');
  if (vm) { state.viewMode = vm.dataset.viewMode; localStorage.setItem('keng_menu_view', state.viewMode); render(); return; }

  if (e.target.closest('[data-toggle-dark]')) { state.dark = !state.dark; localStorage.setItem('keng_menu_dark', state.dark ? '1' : '0'); render(); return; }
  if (e.target.closest('[data-toggle-lang]')) { state.lang = state.lang === 'vi' ? 'en' : 'vi'; localStorage.setItem('keng_menu_lang', state.lang); render(); return; }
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
    showToast(`+ ${sh.item.name}`, 'ok');
    render(); return;
  }

  const ci = e.target.closest('[data-cart-idx]');
  if (ci) {
    const idx = Number(ci.dataset.cartIdx), delta = Number(ci.dataset.delta);
    if (state.cart[idx]) { state.cart[idx].qty += delta; if (state.cart[idx].qty <= 0) state.cart.splice(idx, 1); state.cartPopKey++; render(); }
    return;
  }

  const rs = e.target.closest('[data-rate-star]');
  if (rs) { state.rating = Number(rs.dataset.rateStar); render(); return; }
  if (e.target.closest('[data-submit-rate]')) { submitRating(); return; }
  if (e.target.closest('[data-submit-order]')) { submitOrder(); return; }
  const ct = e.target.closest('[data-call-type]');
  if (ct) { sendServiceCall(ct.dataset.callType); return; }
});

root.addEventListener('input', e => {
  if (e.target.id === 'menu-search') {
    state.search = e.target.value;
    const pos = e.target.selectionStart; render();
    const el = document.getElementById('menu-search');
    if (el) { el.focus(); el.setSelectionRange(pos, pos); }
  } else if (e.target.id === 'item-note-in' && state.sheet?.type === 'item') {
    state.sheet.note = e.target.value;
  } else if (e.target.id === 'round-note-in') {
    state.roundNote = e.target.value;
  } else if (e.target.id === 'rate-comment-in') {
    state.rateComment = e.target.value;
  }
});

window.addEventListener('scroll', () => {
  if (state.tab === 'menu' && !state.search.trim() && window.scrollY < 160 && state.menu.categories[0]) {
    if (Date.now() >= suppressSpyUntil) updateActiveCatPill(state.menu.categories[0].slug);
  }
}, { passive: true });

loadInitial();
setInterval(pollSession, 8000);
