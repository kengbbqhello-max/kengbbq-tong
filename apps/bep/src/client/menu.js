// 100% Authentic FineDine App Experience for Kẻng BBQ (/menu & /menu/t/:qrToken)
// 5 Screens:
//   1. Full-Screen Welcome Cover (group-table.webp + Gold Kẻng crest + VN/EN + XEM THỰC ĐƠN)
//   2. Visual Photo Categories Hub (Chef's Selection + 9 cat-*.webp photographic banners)
//   3. Category Dish View (underlined gold tabs + Grid 2-col / List right-photo + 1-tap + / − 1 +)
//   4. Full-Screen Editorial Dish Detail Modal (edge-to-edge photo + Prev ‹ / Next › flipping + swipe + Pairings)
//   5. Persistent 4-tab Bottom Dock + Cart Sheet + 4-step Orders Tracker + 2×3 Call Staff + 5-star Feedback
import { CALL_TYPES, CALL_TYPE_LABELS, KDS_STATUS_LABELS } from '../shared/modifiers.js';

const root = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtVnd = n => `${Math.round(Number(n) || 0).toLocaleString('vi-VN')}đ`;
const fmtCompactVnd = n => {
  const v = Math.round(Number(n) || 0);
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(v % 100_000 === 0 ? 1 : 2).replace(/\.0$/, '').replace('.', ',')}tr`;
  if (v >= 1_000) return `${Math.round(v / 1000)}k`;
  return `${v}đ`;
};
const isSpicyDish = it => /cay|thái|kim ?chi|tomyum|sốt thái|sa tế|muối ớt/i.test(`${it.name} ${it.description}`);
const chiliSvg = `<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M16 3c0 2-1.5 3-3 3 0-1.5 1-3 3-3ZM14 7c3.5 0 6 2.8 5.2 6.8-.9 4.5-5.6 8.2-11.2 8.2-1.4 0-2-.8-1.5-1.6 1.7-2.6 3.5-5 4-8.4.3-2.6 1.5-5 3.5-5Z"/></svg>`;
const fmtTime = iso => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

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

const STORY_SLUGS = [
  'combo-359k', 'combo-169k', 'ba-chi-bo-mix',
  'so-diep-mo-hanh', 'lau-thai-pot', 'chan-ga-sot-thai',
];

const I = {
  search: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>`,
  sun: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>`,
  moon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>`,
  menu: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H12v18H4.5A2.5 2.5 0 0 1 2 18.5Z"/><path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H12v18h7.5a2.5 2.5 0 0 0 2.5-2.5Z"/></svg>`,
  orders: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17h18M5 17a7 7 0 0 1 14 0M12 7v3M9 7h6"/></svg>`,
  bell: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9Z"/><path d="M10 21a2 2 0 0 0 4 0"/></svg>`,
  bag: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8h12l1 13H5L6 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>`,
  grid: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>`,
  list: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>`,
  bill: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3h14v18l-3-2-4 2-4-2-3 2V3Z"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>`,
  flame: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22c4 0 7-3 7-7 0-3-2-5-4-7 0 2-1 3-2 3 1-3-1-6-3-8-1 4-5 6-5 12 0 4 3 7 7 7Z"/></svg>`,
  utensils: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M4 3v7a3 3 0 0 0 6 0V3M7 3v18M18 3v18M18 3c2 2 2 6 0 9"/></svg>`,
  drop: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M12 3s6 6.5 6 11a6 6 0 1 1-12 0c0-4.5 6-11 6-11Z"/></svg>`,
  grill: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 10h18M3 15h18M9 4v16M15 4v16"/></svg>`,
  clock: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="vertical-align:-1px"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
};
const CALL_SVG = {
  doi_vi: I.grill, them_than: I.flame, them_chen_dua: I.utensils,
  them_nuoc_cham: I.drop, goi_phuc_vu: I.bell, thanh_toan: I.bill,
};

const I18N = {
  vi: {
    eyebrow: 'LẨU NƯỚNG THAN HOA',
    tagline: 'Thực đơn điện tử tinh tuyển — chạm để khám phá hương vị & gọi món ngay tại bàn.',
    viewMenu: 'Xem thực đơn', callStaff: 'Gọi nhân viên', ordered: 'Đã gọi', rate: 'Đánh giá',
    chefPick: "Chef's Selection", explore: 'Khám phá ›', categories: 'Danh mục',
    backCats: 'Danh mục', menuDock: 'Thực đơn', callDock: 'Gọi NV', cartDock: 'Giỏ hàng',
    searchPh: 'Tìm món nướng, lẩu, combo...', dishes: 'món', chooseSize: 'Chọn size',
    soldOut: 'Tạm hết', addToOrder: 'Thêm vào đơn', noteLabel: 'Ghi chú cho bếp',
    pairsWith: 'Gợi ý dùng kèm', yourOrder: 'Đơn của bàn', roundNote: 'Lời nhắn đợt gọi',
    sendOrder: 'Gửi đơn xuống bếp', sending: 'Đang gửi đơn...',
    subtotal: 'Tạm tính bàn', payBill: 'Tính tiền', orderMore: '+ Xem thêm thực đơn',
    approvalHint: 'Nhân viên duyệt 1 chạm & đẩy xuống bếp', directHint: 'Đẩy thẳng vào bếp KDS',
    rateTitle: 'Đánh giá trải nghiệm', ratePh: 'Chia sẻ cảm nhận về món ăn hoặc phục vụ...',
    rateBtn: 'Gửi đánh giá', rateThanks: 'Cảm ơn bạn đã đánh giá Kẻng BBQ!',
    emptyOrders: 'Chưa có món nào được gọi', emptyOrdersSub: 'Khám phá thực đơn để bắt đầu bữa tiệc nướng.',
    steps: ['Gửi đơn', 'Đã duyệt', 'Bếp làm', 'Đã lên'],
    doneAll: 'Đã lên đủ', cooking: 'Bếp đang làm', pending: 'Chờ duyệt', rejected: 'Từ chối',
    storiesEyebrow: "Chef's Stories", storyDetail: 'Chi tiết',
  },
  en: {
    eyebrow: 'CHARCOAL BBQ & HOTPOT',
    tagline: 'Curated digital dining — explore dishes visually and order right from your table.',
    viewMenu: 'View Menu', callStaff: 'Call Staff', ordered: 'Orders', rate: 'Rate Us',
    chefPick: "Chef's Selection", explore: 'Explore ›', categories: 'Categories',
    backCats: 'Categories', menuDock: 'Menu', callDock: 'Staff', cartDock: 'Cart',
    searchPh: 'Search grill, hotpot, combos...', dishes: 'dishes', chooseSize: 'Size',
    soldOut: 'Sold out', addToOrder: 'Add to Order', noteLabel: 'Special instructions',
    pairsWith: 'Pairs great with', yourOrder: 'Your Order', roundNote: 'Note for kitchen',
    sendOrder: 'Send to Kitchen', sending: 'Sending...',
    subtotal: 'Table Subtotal', payBill: 'Bill', orderMore: '+ Browse more dishes',
    approvalHint: 'Staff confirms in 1 tap before kitchen', directHint: 'Sent directly to Kitchen KDS',
    rateTitle: 'Rate Your Experience', ratePh: 'Share thoughts on food or service...',
    rateBtn: 'Submit Rating', rateThanks: 'Thank you for dining with Kẻng BBQ!',
    emptyOrders: 'No orders placed yet', emptyOrdersSub: 'Explore the menu to begin your dining experience.',
    steps: ['Sent', 'Approved', 'Cooking', 'Served'],
    doneAll: 'Served', cooking: 'Cooking', pending: 'Pending', rejected: 'Declined',
    storiesEyebrow: "Chef's Stories", storyDetail: 'Details',
  },
};

const CAT_EN = {
  'combo-set': 'Combos & Sets', 'bo-bbq': 'Beef BBQ', 'heo-bbq': 'Pork BBQ',
  'ga-bbq': 'Chicken BBQ', 'hai-san-bbq': 'Seafood BBQ', 'lau': 'Hotpot',
  'khai-vi': 'Starters', 'dan-bung': 'Sides & Rice', 'do-uong': 'Beverages',
};

const CALL_EN = {
  doi_vi: 'Change Grill', them_than: 'Add Charcoal', them_chen_dua: 'Utensils',
  them_nuoc_cham: 'Dipping Sauce', goi_phuc_vu: 'Call Server', thanh_toan: 'Request Bill',
};

const EMBLEM_SVG = `<svg class="fd-crest" viewBox="0 0 320 300" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="fdG" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#F6DFB8"/><stop offset="55%" stop-color="#DEB47C"/><stop offset="100%" stop-color="#C0884E"/>
    </linearGradient>
    <linearGradient id="fdF" x1="50%" y1="0%" x2="50%" y2="100%">
      <stop offset="0%" stop-color="#FFE6B2"/><stop offset="55%" stop-color="#F09A49"/><stop offset="100%" stop-color="#CA662A"/>
    </linearGradient>
  </defs>
  <path d="M52 246 L151 34 C155 25 165 25 169 34 L183 64" stroke="url(#fdG)" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M198 96 L268 246" stroke="url(#fdG)" stroke-width="20" stroke-linecap="round"/>
  <rect x="82" y="256" width="156" height="18" rx="9" fill="url(#fdG)"/>
  <path d="M160 88 C176 122 208 148 208 188 C208 218 186 240 160 240 C133 240 112 218 112 188 C112 164 126 144 136 128 C137 142 143 149 148 153 C143 128 151 104 160 88 Z" fill="url(#fdF)"/>
  <path d="M160 132 C170 152 186 168 186 192 C186 212 174 226 160 226 C145 226 134 212 134 192 C134 176 143 164 149 155 C150 164 154 170 157 173 C154 157 156 142 160 132 Z" fill="#FFF2D6" opacity=".9"/>
</svg>`;

function detectQrToken() {
  const m = location.pathname.match(/\/t\/([^/?#]+)/);
  return m ? decodeURIComponent(m[1]) : '';
}

const qrToken = detectQrToken();
const welcomeKey = `keng_fd_entered:${qrToken}`;

const state = {
  qrToken,
  loading: true,
  error: '',
  branches: [],
  tables: [],
  table: null,
  settings: { require_approval: true, require_pin: false },
  menu: { categories: [], items: [] },
  rounds: [],
  orderItems: [],
  subtotalVnd: 0,
  openCalls: [],
  // FineDine 5-screen navigation
  screen: qrToken && sessionStorage.getItem(welcomeKey) === '1' ? 'categories' : 'welcome',
  activeCatSlug: 'combo-set',
  viewMode: localStorage.getItem('keng_fd_view') === 'list' ? 'list' : 'grid',
  light: localStorage.getItem('keng_fd_light') === '1',
  lang: localStorage.getItem('keng_fd_lang') === 'en' ? 'en' : 'vi',
  searchOpen: false,
  search: '',
  cart: [],
  dishModal: null, // { listIds, idx, variantId, selectedMods:Set, qty, note }
  sheet: null, // null | 'cart' | 'call'
  roundNote: '',
  rating: 0,
  rateComment: '',
  ratedDone: false,
  cartPopKey: 0,
  storyIdx: -1,
  seenStories: new Set(),
  busy: false,
};

const t = k => (I18N[state.lang] || I18N.vi)[k] || k;
const catLabel = c => state.lang === 'en' ? (CAT_EN[c.slug] || c.name) : c.name;
const callLabel = id => state.lang === 'en' ? (CALL_EN[id] || CALL_TYPE_LABELS[id]) : (CALL_TYPE_LABELS[id] || id);
const prepTimeOf = item => item.is_combo ? '~12p' : (item.station === 'bar' ? '~3p' : (item.station === 'bep_lau' ? '~10p' : '~8p'));
const orderedCount = () => state.orderItems.filter(it => !it.is_combo_child && it.kds_status !== 'da_huy').reduce((s, it) => s + Number(it.qty), 0);

let toastTimer = null;
let storyTimer = null;

function getStoryItems() {
  const bySlug = new Map(state.menu.items.map(it => [it.slug, it]));
  return STORY_SLUGS.map(s => bySlug.get(s)).filter(it => it && it.photo);
}

function openStory(idx) {
  clearTimeout(storyTimer);
  const items = getStoryItems();
  if (!items.length) return;
  if (idx < 0) idx = 0;
  if (idx >= items.length) { closeStory(); return; }
  state.storyIdx = idx;
  state.seenStories.add(items[idx].slug);
  render();
  storyTimer = setTimeout(() => {
    if (state.storyIdx >= 0) openStory(state.storyIdx + 1);
  }, 6000);
}

function closeStory() {
  clearTimeout(storyTimer);
  state.storyIdx = -1;
  render();
}
function showToast(msg, kind = '') {
  let el = document.querySelector('.fd-toast');
  if (!el) { el = document.createElement('div'); document.body.appendChild(el); }
  el.className = `fd-toast ${kind}`;
  el.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el?.remove(), 2100);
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
      if (state.menu.categories[0]) state.activeCatSlug = state.menu.categories[0].slug;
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
    state.rounds = data.rounds || [];
    state.orderItems = data.items || [];
    state.subtotalVnd = Number(data.subtotal_vnd) || 0;
    state.openCalls = data.open_calls || [];
    if (state.screen === 'orders' || state.screen === 'welcome') render();
  } catch {}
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
  for (const g of (item.modifier_groups || [])) for (const o of (g.options || [])) if (modLabels.includes(o.label)) modPrice += Number(o.price_vnd) || 0;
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
  const avail = item.variants.filter(v => v.in_stock);
  if (avail.length > 1) { openDishModal(item.id); return; }
  if (!avail[0]) return;
  pushCartLine(item, avail[0], [], 1, '');
  showToast(`+1 ${item.name}`);
  render();
}

function decOneQuick(itemId) {
  for (let i = state.cart.length - 1; i >= 0; i--) {
    if (state.cart[i].item_id === itemId) {
      state.cart[i].qty -= 1;
      if (state.cart[i].qty <= 0) state.cart.splice(i, 1);
      render(); return;
    }
  }
}

function currentDishList() {
  const q = state.search.trim().toLowerCase();
  if (q) return state.menu.items.filter(it => `${it.name} ${it.description} ${it.badge}`.toLowerCase().includes(q));
  const cat = state.menu.categories.find(c => c.slug === state.activeCatSlug) || state.menu.categories[0];
  return cat ? state.menu.items.filter(it => it.category_id === cat.id) : state.menu.items;
}

function openDishModal(itemId, customListIds = null) {
  const listIds = customListIds || currentDishList().map(x => x.id);
  const idx = Math.max(0, listIds.indexOf(itemId));
  const item = state.menu.items.find(x => x.id === (listIds[idx] ?? itemId));
  if (!item) return;
  const firstVar = item.variants.find(v => v.in_stock) || item.variants[0];
  state.dishModal = {
    listIds: listIds.length ? listIds : [item.id],
    idx: listIds.length ? idx : 0,
    variantId: firstVar?.id || 0,
    selectedMods: new Set(),
    qty: 1,
    note: '',
  };
  render();
}

function flipDishModal(delta) {
  if (!state.dishModal) return;
  const ids = state.dishModal.listIds;
  if (ids.length <= 1) return;
  const nextIdx = (state.dishModal.idx + delta + ids.length) % ids.length;
  const item = state.menu.items.find(x => x.id === ids[nextIdx]);
  if (!item) return;
  const firstVar = item.variants.find(v => v.in_stock) || item.variants[0];
  state.dishModal = {
    listIds: ids, idx: nextIdx, variantId: firstVar?.id || 0,
    selectedMods: new Set(), qty: 1, note: '',
  };
  render();
}

function getPairings(slugs, excludeId = null) {
  const wanted = new Set(slugs || []);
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
    state.cart = []; state.roundNote = ''; state.sheet = null; state.screen = 'orders';
    await pollSession();
    showToast(res.approval_status === 'cho_duyet' ? `Đợt ${res.round_no} — chờ NV duyệt` : `Đợt ${res.round_no} đã vào bếp!`);
  } catch (e) { showToast(e.message, 'bad'); }
  finally { state.busy = false; render(); }
}

async function sendCall(callType) {
  if (state.busy) return;
  state.busy = true;
  try {
    await api(`/api/table/${encodeURIComponent(state.qrToken)}/call`, { method: 'POST', body: { call_type: callType } });
    state.sheet = null;
    await pollSession();
    showToast(callLabel(callType));
  } catch (e) { showToast(e.message, 'bad'); }
  finally { state.busy = false; render(); }
}

async function submitRating() {
  if (!state.rating || state.busy) return;
  state.busy = true; render();
  try {
    await api(`/api/table/${encodeURIComponent(state.qrToken)}/feedback`, {
      method: 'POST', body: { rating: state.rating, comment: state.rateComment },
    });
    state.ratedDone = true; showToast(t('rateThanks'));
  } catch (e) { showToast(e.message, 'bad'); }
  finally { state.busy = false; render(); }
}

function renderCardAction(item) {
  if (!item.in_stock) return `<button class="fd-size-btn" disabled>${t('soldOut')}</button>`;
  const avail = item.variants.filter(v => v.in_stock).length;
  const qtyIn = itemQtyInCart(item.id);
  if (avail > 1) return `<button class="fd-size-btn" data-open-dish="${item.id}">${qtyIn ? `${qtyIn} · ` : ''}${t('chooseSize')}</button>`;
  if (qtyIn > 0) {
    return `<div class="fd-inline-step" data-stop-card="1">
      <button data-dec-item="${item.id}" aria-label="−">−</button>
      <span>${qtyIn}</span>
      <button data-inc-item="${item.id}" aria-label="+">+</button>
    </div>`;
  }
  return `<button class="fd-plus" data-inc-item="${item.id}" aria-label="+">+</button>`;
}

function renderWelcome() {
  const oc = orderedCount();
  return `<div class="fd-welcome">
    <img class="fd-welcome-bg" src="/menu/img/restaurant/group-table.webp" alt="Kẻng BBQ">
    <div class="fd-welcome-scrim"></div>
    <div class="fd-welcome-top">
      <span class="fd-table-pill">${esc(state.table.name)} · ${esc(state.table.area)}</span>
      <div class="fd-lang-switch">
        <button class="${state.lang === 'vi' ? 'active' : ''}" data-set-lang="vi">VN</button>
        <button class="${state.lang === 'en' ? 'active' : ''}" data-set-lang="en">EN</button>
      </div>
    </div>
    <div class="fd-welcome-mid">
      ${EMBLEM_SVG}
      <h1 class="fd-welcome-title">Kẻng BBQ</h1>
      <div class="fd-welcome-eyebrow">${t('eyebrow')}</div>
      <div class="fd-hairline"></div>
      <div class="fd-welcome-branch">${esc(state.table.branch_name)}</div>
      <p class="fd-welcome-tag">${t('tagline')}</p>
    </div>
    <div class="fd-welcome-bot">
      <button class="fd-gold-btn" data-enter-menu="1"><span class="fd-u">${t('viewMenu')}</span> <span>›</span></button>
      <div class="fd-welcome-subrow">
        <button class="fd-glass-btn" data-open-sheet="call">${I.bell} ${t('callStaff')}</button>
        <button class="fd-glass-btn" data-go-screen="orders">${oc ? `${I.orders} ${t('ordered')} (${oc})` : `★ ${t('rate')}`}</button>
      </div>
    </div>
  </div>`;
}

function renderHeader(titleMode) {
  const leftHtml = titleMode === 'dishes'
    ? `<button class="fd-back-btn" data-go-screen="categories">‹ ${t('backCats')}</button>`
    : `<button class="fd-brand-btn" data-go-screen="welcome">
         <div><div class="fd-brand-name">Kẻng BBQ</div><div class="fd-head-table">${esc(state.table.name)} · ${esc(state.table.area)}</div></div>
       </button>`;
  return `<header class="fd-head">
    <div class="fd-head-left">${leftHtml}</div>
    <div class="fd-head-right">
      <button class="fd-icon-btn" data-toggle-lang="1">${state.lang === 'vi' ? 'EN' : 'VN'}</button>
      <button class="fd-icon-btn" data-toggle-light="1" aria-label="Theme">${state.light ? I.moon : I.sun}</button>
      <button class="fd-icon-btn" data-toggle-search="1" aria-label="Search">${I.search}</button>
    </div>
  </header>
  ${state.searchOpen ? `<div class="fd-search-bar">
    <input class="fd-search-in" id="fd-search-in" placeholder="${esc(t('searchPh'))}" value="${esc(state.search)}">
    <button class="fd-icon-btn" data-clear-search="1">×</button>
  </div>` : ''}`;
}

function renderStoriesRail() {
  const items = getStoryItems();
  if (!items.length) return '';
  return `<div class="fd-stories-wrap">
    <div class="fd-stories-label"><span class="fd-eyebrow">${t('storiesEyebrow')}</span></div>
    <div class="fd-stories">
      ${items.map((it, idx) => `<button class="fd-story" data-open-story="${idx}">
        <div class="fd-story-ring ${state.seenStories.has(it.slug) ? 'seen' : ''}">
          <img src="${esc(it.photo)}" alt="${esc(it.name)}" loading="eager">
        </div>
        <div class="fd-story-label">${esc(it.name)}</div>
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
  return `<div class="fd-story-modal">
    <img class="fd-story-bg" src="${esc(it.photo)}" alt="${esc(it.name)}">
    <div class="fd-story-scrim"></div>
    <div class="fd-story-top">
      <div class="fd-story-bars">
        ${items.map((_, i) => `<div class="fd-story-bar ${i < state.storyIdx ? 'done' : (i === state.storyIdx ? 'cur' : '')}"><div class="fd-story-bar-fill"></div></div>`).join('')}
      </div>
      <div class="fd-story-hdr">
        <span class="fd-table-pill">${t('storiesEyebrow')} · ${state.storyIdx + 1} / ${items.length}</span>
        <button class="fd-float-circle" style="position:static" data-close-story="1" aria-label="Close">×</button>
      </div>
    </div>
    <div class="fd-story-tapzone" id="fd-story-swipe">
      <div data-story-nav="-1"></div>
      <div data-story-nav="1"></div>
    </div>
    <div class="fd-story-bot">
      ${it.badge ? `<div class="fd-eyebrow" style="margin-bottom:4px">${esc(it.badge)}</div>` : ''}
      <div style="font-family:var(--serif);font-size:32px;font-weight:600;line-height:1.1">${esc(it.name)}</div>
      ${it.description ? `<p style="font-size:13.5px;color:rgba(247,243,236,.84);margin:8px 0 14px;line-height:1.5">${esc(it.description)}</p>` : '<div style="height:14px"></div>'}
      <div class="fd-story-actions">
        <button class="fd-story-detail-btn" data-story-detail="${it.id}">${t('storyDetail')}</button>
        <button class="fd-gold-btn" data-story-add="${it.id}" style="flex:1"><span class="fd-u">${t('addToOrder')}</span> · ${fmtVnd(minP)}</button>
      </div>
    </div>
  </div>`;
}

function renderCategoriesHub() {
  const chef = state.menu.items.find(it => it.slug === 'combo-359k') || state.menu.items.find(it => it.slug === 'combo-169k') || state.menu.items[0];
  const chefPrice = chef ? Math.min(...chef.variants.map(v => v.price_vnd)) : 0;
  return `<div class="fd-hub fd-enter">
    ${renderStoriesRail()}
    ${chef ? `<button class="fd-chef-card fd-shimmer" data-open-chef="${chef.id}">
      ${chef.photo ? `<img src="${esc(chef.photo)}" alt="${esc(chef.name)}">` : ''}
      <div class="fd-chef-scrim"></div>
      <div class="fd-chef-body">
        <div class="fd-eyebrow">${t('chefPick')}</div>
        <div class="fd-chef-title">${esc(chef.name)}</div>
        <div class="fd-chef-foot">
          <span class="fd-chef-price">${fmtVnd(chefPrice)}${chef.badge ? ` · ${esc(chef.badge)}` : ''}</span>
          <span class="fd-chef-link">${t('explore')}</span>
        </div>
      </div>
    </button>` : ''}
    <div class="fd-hub-heading">
      <h2>${t('categories')}</h2>
      <span class="fd-dishes-count">${state.menu.items.length} ${t('dishes')}</span>
    </div>
    <div class="fd-bento">
      ${state.menu.categories.map((c, idx) => {
        const cnt = state.menu.items.filter(it => it.category_id === c.id).length;
        const photo = CAT_PHOTOS[c.slug] || '';
        return `<button class="fd-cat-card fd-shimmer ${idx === 0 ? 'span2' : ''}" data-open-cat="${esc(c.slug)}">
          ${photo ? `<img src="${photo}" alt="${esc(catLabel(c))}" loading="eager">` : ''}
          <div class="fd-cat-scrim"></div>
          <div class="fd-cat-body">
            <div><div class="fd-cat-name">${esc(catLabel(c))}</div><div class="fd-cat-count">${cnt} ${t('dishes')}</div></div>
            <span class="fd-cat-chev">›</span>
          </div>
        </button>`;
      }).join('')}
    </div>
  </div>`;
}

function renderDishesScreen() {
  const list = currentDishList();
  const q = state.search.trim();
  const curCat = state.menu.categories.find(c => c.slug === state.activeCatSlug);
  const useSpotlight = !q && state.viewMode === 'grid' && list.length >= 3;
  const itemsHtml = state.viewMode === 'grid'
    ? `<div class="fd-grid">${list.map((it, idx) => {
        const minP = Math.min(...it.variants.map(v => v.price_vnd));
        const spicy = isSpicyDish(it);
        if (useSpotlight && idx === 0) {
          return `<article class="fd-spot ${it.in_stock ? '' : 'oos'}" data-open-dish="${it.id}">
            <div class="fd-spot-img fd-shimmer">
              ${it.photo ? `<img src="${esc(it.photo)}" alt="${esc(it.name)}" loading="eager">` : ''}
              ${it.in_stock ? '' : `<div class="fd-oos-ov">${t('soldOut')}</div>`}
              <div class="fd-float-act">${renderCardAction(it)}</div>
            </div>
            <div class="fd-spot-body">
              <div>
                <div class="fd-eyebrow">${esc(it.badge || 'SIGNATURE')}</div>
                <div class="fd-spot-name">${esc(it.name)}</div>
                ${it.description ? `<p class="fd-spot-desc">${esc(it.description)}</p>` : ''}
              </div>
              <div class="fd-spot-foot">
                <span class="fd-price" style="font-size:17px">${fmtVnd(minP)}</span>
                <span class="fd-gmeta">${spicy ? `<span class="fd-spice">${chiliSvg}</span>` : ''}${I.clock} ${prepTimeOf(it)}</span>
              </div>
            </div>
          </article>`;
        }
        return `<article class="fd-gcard ${it.in_stock ? '' : 'oos'}" data-open-dish="${it.id}">
          <div class="fd-gimg-wrap fd-shimmer">
            ${it.photo ? `<img src="${esc(it.photo)}" alt="${esc(it.name)}" loading="lazy">` : ''}
            ${it.in_stock ? '' : `<div class="fd-oos-ov">${t('soldOut')}</div>`}
            <div class="fd-float-act">${renderCardAction(it)}</div>
          </div>
          <div class="fd-gbody">
            <div>
              ${it.badge ? `<div class="fd-geyebrow">${esc(it.badge)}</div>` : ''}
              <div class="fd-gname">${esc(it.name)}</div>
            </div>
            <div class="fd-gmeta-row">
              <span class="fd-price">${fmtVnd(minP)}</span>
              <span class="fd-gmeta">${spicy ? `<span class="fd-spice">${chiliSvg}</span>` : ''}${I.clock} ${prepTimeOf(it)}</span>
            </div>
          </div>
        </article>`;
      }).join('')}</div>`
    : `<div class="fd-list">${list.map(it => {
        const minP = Math.min(...it.variants.map(v => v.price_vnd));
        return `<article class="fd-lrow ${it.in_stock ? '' : 'oos'}" data-open-dish="${it.id}">
          <div class="fd-lbody">
            ${it.badge ? `<div class="fd-geyebrow" style="margin-bottom:2px">${esc(it.badge)}</div>` : ''}
            <div class="fd-lname">${esc(it.name)}</div>
            ${it.description ? `<div class="fd-ldesc">${esc(it.description)}</div>` : ''}
            <div class="fd-lfoot"><span class="fd-price">${fmtVnd(minP)}${it.variants.length > 1 ? '+' : ''}</span>${renderCardAction(it)}</div>
          </div>
          <div class="fd-limg-wrap fd-shimmer">
            ${it.photo ? `<img src="${esc(it.photo)}" alt="${esc(it.name)}" loading="lazy">` : ''}
            ${it.in_stock ? '' : `<div class="fd-oos-ov">${t('soldOut')}</div>`}
          </div>
        </article>`;
      }).join('')}</div>`;

  return `${!q ? `<nav class="fd-tabs">
    ${state.menu.categories.map(c => `<button class="fd-tab ${c.slug === state.activeCatSlug ? 'active' : ''}" data-pick-cat="${esc(c.slug)}">${esc(catLabel(c))}</button>`).join('')}
  </nav>` : ''}
  <div class="fd-dishes-wrap fd-enter">
    <div class="fd-dishes-bar">
      <div class="fd-dishes-count">${q ? `"${esc(q)}" · ` : (curCat ? `${esc(catLabel(curCat))} · ` : '')}${list.length} ${t('dishes')}</div>
      <div class="fd-view-tog">
        <button class="${state.viewMode === 'grid' ? 'active' : ''}" data-view-mode="grid" aria-label="Grid">${I.grid}</button>
        <button class="${state.viewMode === 'list' ? 'active' : ''}" data-view-mode="list" aria-label="List">${I.list}</button>
      </div>
    </div>
    ${list.length ? itemsHtml : '<div class="fd-empty">—</div>'}
  </div>`;
}

function getRoundStep(r, items) {
  if (r.approval_status === 'tu_choi') return 0;
  if (r.approval_status === 'cho_duyet') return 1;
  const active = items.filter(it => it.kds_status !== 'da_huy');
  if (active.length && active.every(it => it.kds_status === 'da_len')) return 4;
  if (active.some(it => it.kds_status === 'dang_lam' || it.kds_status === 'da_len')) return 3;
  return 2;
}

function renderOrdersScreen() {
  const rateCard = `<div class="fd-rate-card">
    <div class="fd-eyebrow" style="margin-bottom:4px">FineDine Feedback</div>
    <div style="font-family:var(--serif);font-size:21px;font-weight:600">${t('rateTitle')}</div>
    ${state.ratedDone
      ? `<div style="margin-top:10px;color:var(--ok);font-weight:700">★ ${state.rating}/5 — ${t('rateThanks')}</div>`
      : `<div class="fd-stars">${[1, 2, 3, 4, 5].map(s => `<button class="fd-star ${s <= state.rating ? 'on' : ''}" data-rate-star="${s}">★</button>`).join('')}</div>
         <input class="fd-note-in" id="fd-rate-in" placeholder="${esc(t('ratePh'))}" value="${esc(state.rateComment)}">
         <button class="fd-gold-btn" data-submit-rate="1" style="margin-top:10px;min-height:46px" ${!state.rating || state.busy ? 'disabled' : ''}>${t('rateBtn')}</button>`
    }
  </div>`;

  if (!state.rounds.length) {
    return `<div class="fd-orders-wrap">
      <div class="fd-empty">
        <div style="font-family:var(--serif);font-size:22px;color:var(--ink)">${t('emptyOrders')}</div>
        <p style="margin:6px 0 18px">${t('emptyOrdersSub')}</p>
        <button class="fd-gold-btn" data-go-screen="categories" style="max-width:240px;margin:0 auto">${t('viewMenu')}</button>
      </div>
      ${rateCard}
    </div>`;
  }

  const steps = t('steps');
  return `<div class="fd-orders-wrap">
    <div class="fd-sum-card">
      <div><div class="fd-eyebrow">${t('subtotal')}</div><strong style="font-size:22px;color:var(--gold)">${fmtVnd(state.subtotalVnd)}</strong></div>
      <button class="fd-gold-btn" data-call-type="thanh_toan" style="width:auto;min-height:42px;font-size:12px">${I.bill} <span class="fd-u">${t('payBill')}</span></button>
    </div>
    ${state.openCalls.length ? `<div class="fd-round-card" style="border-color:var(--gold);font-size:13px;display:flex;align-items:center;gap:8px">${I.bell} ${state.openCalls.map(c => esc(callLabel(c.call_type))).join(' · ')}</div>` : ''}
    ${state.rounds.slice().reverse().map(r => {
      const rItems = state.orderItems.filter(it => it.round_id === r.id && !it.is_combo_child);
      const st = getRoundStep(r, rItems);
      return `<div class="fd-round-card">
        <div class="fd-round-head">
          <div><strong style="font-family:var(--serif);font-size:18px">#${r.round_no}</strong> <span style="color:var(--muted);font-size:12px">· ${fmtTime(r.created_at)}</span></div>
          <span class="fd-pill ${r.approval_status === 'cho_duyet' ? 'cho_duyet' : (r.approval_status === 'tu_choi' ? 'da_huy' : (st === 4 ? 'da_len' : 'dang_lam'))}">${r.approval_status === 'cho_duyet' ? t('pending') : (r.approval_status === 'tu_choi' ? t('rejected') : (st === 4 ? t('doneAll') : t('cooking')))}</span>
        </div>
        ${st > 0 ? `<div class="fd-prog">${steps.map((lb, i) => `<div class="fd-step ${i + 1 < st || st === 4 ? 'done' : (i + 1 === st ? 'cur' : '')}"><div class="fd-step-bar"></div>${lb}</div>`).join('')}</div>` : ''}
        ${rItems.map(it => `<div class="fd-ord-line">
          <div style="min-width:0"><strong>${it.qty}× ${esc(it.item_name)}</strong>${it.modifier_text ? `<div style="font-size:11.5px;color:var(--muted)">${esc(it.modifier_text)}</div>` : ''}</div>
          <span class="fd-pill ${it.kds_status}">${esc(KDS_STATUS_LABELS[it.kds_status] || it.kds_status)}</span>
        </div>`).join('')}
      </div>`;
    }).join('')}
    <button class="fd-glass-btn" data-go-screen="categories" style="width:100%;margin-top:4px">${t('orderMore')}</button>
    ${rateCard}
  </div>`;
}

function renderDishModal() {
  if (!state.dishModal) return '';
  const dm = state.dishModal;
  const item = state.menu.items.find(x => x.id === dm.listIds[dm.idx]);
  if (!item) return '';
  const v = item.variants.find(x => x.id === dm.variantId) || item.variants[0];
  let modPrice = 0;
  for (const g of (item.modifier_groups || [])) for (const o of (g.options || [])) if (dm.selectedMods.has(o.label)) modPrice += Number(o.price_vnd) || 0;
  const total = ((Number(v?.price_vnd) || 0) + modPrice) * dm.qty;
  const pairings = getPairings(item.upsell_slugs, item.id);
  const canFlip = dm.listIds.length > 1;

  return `<div class="fd-modal-bg" data-close-dish="1">
    <div class="fd-dish-modal" data-stop="1">
      <div class="fd-dish-scroll">
        <div class="fd-dish-hero" id="fd-dish-swipe">
          ${item.photo ? `<img src="${esc(item.photo)}" alt="${esc(item.name)}">` : ''}
          <div class="fd-dish-hero-scrim"></div>
          <button class="fd-float-circle fd-float-close" data-close-dish="1" aria-label="Close">×</button>
          ${canFlip ? `<button class="fd-float-circle fd-float-prev" data-flip-dish="-1" aria-label="Prev">‹</button>
                      <button class="fd-float-circle fd-float-next" data-flip-dish="1" aria-label="Next">›</button>` : ''}
          <span class="fd-dish-counter">${dm.idx + 1} / ${dm.listIds.length}</span>
        </div>
        <div class="fd-dish-body">
          ${item.badge ? `<div class="fd-eyebrow">${esc(item.badge)}</div>` : ''}
          <h2 class="fd-dish-title">${esc(item.name)}</h2>
          <div class="fd-dish-price-row">
            <span class="fd-dish-price">${fmtVnd(v?.price_vnd || 0)}</span>
            <div class="fd-dish-tags">
              ${isSpicyDish(item) ? `<span class="fd-dtag" style="color:#F87171">${chiliSvg} Cay</span>` : ''}
              <span class="fd-dtag">${I.clock} ${prepTimeOf(item)}</span>
              ${item.is_combo ? '<span class="fd-dtag">Combo</span>' : ''}
            </div>
          </div>
          ${item.description ? `<p class="fd-dish-desc">${esc(item.description)}</p>` : ''}
          ${item.variants.length > 1 ? `<div class="fd-opt-group">
            <div class="fd-opt-title">${t('chooseSize')}</div>
            <div class="fd-chips">${item.variants.map(vr => `<button class="fd-chip ${vr.id === v.id ? 'sel' : ''}" data-pick-var="${vr.id}" ${vr.in_stock ? '' : 'disabled'}>${esc(vr.label)} · ${fmtVnd(vr.price_vnd)}</button>`).join('')}</div>
          </div>` : ''}
          ${(item.modifier_groups || []).map(g => `<div class="fd-opt-group">
            <div class="fd-opt-title">${esc(g.name)}</div>
            <div class="fd-chips">${(g.options || []).map(o => `<button class="fd-chip ${dm.selectedMods.has(o.label) ? 'sel' : ''}" data-pick-mod="${esc(o.label)}" data-mod-group="${esc(g.id)}" data-mod-type="${esc(g.type)}">${esc(o.label)}${o.price_vnd > 0 ? ` +${fmtVnd(o.price_vnd)}` : ''}</button>`).join('')}</div>
          </div>`).join('')}
          <div class="fd-opt-group">
            <div class="fd-opt-title">${t('noteLabel')}</div>
            <input class="fd-note-in" id="fd-dish-note" placeholder="VD: ít dầu, cắt nhỏ..." value="${esc(dm.note)}">
          </div>
          ${pairings.length ? `<div class="fd-opt-group">
            <div class="fd-opt-title">${t('pairsWith')}</div>
            <div class="fd-pair-rail">${pairings.map(u => `<div class="fd-pair-card">
              ${u.photo ? `<img src="${esc(u.photo)}" alt="${esc(u.name)}" loading="lazy">` : ''}
              <div class="fd-pair-info">
                <div class="fd-pair-name">${esc(u.name)}</div>
                <div class="fd-pair-foot"><span class="fd-price" style="font-size:12px">${fmtVnd(u.variants[0]?.price_vnd || 0)}</span><button class="fd-plus" style="width:26px;height:26px;font-size:16px" data-pair-add="${u.id}">+</button></div>
              </div>
            </div>`).join('')}</div>
          </div>` : ''}
        </div>
      </div>
      <div class="fd-dish-foot">
        <div class="fd-stepper">
          <button data-dm-qty="-1">−</button><span>${dm.qty}</span><button data-dm-qty="1">+</button>
        </div>
        <button class="fd-gold-btn" data-dm-add="1" style="min-height:50px;font-size:12.5px"><span class="fd-u">${t('addToOrder')}</span> · ${fmtVnd(total)}</button>
      </div>
    </div>
  </div>`;
}

function renderSheets() {
  if (state.sheet === 'cart') {
    const { total } = cartSummary();
    const inCart = new Set(state.cart.map(c => c.item_id));
    const slugs = []; for (const c of state.cart) slugs.push(...(c.upsell_slugs || []));
    const pairs = getPairings(slugs).filter(u => !inCart.has(u.id));
    return `<div class="fd-sheet-bg" data-close-sheet="1">
      <div class="fd-sheet" data-stop="1">
        <div class="fd-sheet-head"><h3>${t('yourOrder')}</h3><button class="fd-icon-btn" data-close-sheet="1">×</button></div>
        <div class="fd-sheet-body">
          ${state.cart.length ? state.cart.map((c, idx) => `<div class="fd-cart-row">
            ${c.photo ? `<img class="fd-cart-thumb" src="${esc(c.photo)}" alt="">` : ''}
            <div class="fd-cart-info">
              <div class="fd-cart-name">${esc(c.item_name)}</div>
              <div class="fd-cart-meta">${[c.label !== 'Tiêu chuẩn' ? c.label : '', c.modifiers.join(', '), c.note].filter(Boolean).map(esc).join(' · ') || '—'}</div>
              <div class="fd-price" style="margin-top:3px">${fmtVnd((c.unit_price + c.mod_price) * c.qty)}</div>
            </div>
            <div class="fd-stepper" style="height:36px">
              <button data-cart-idx="${idx}" data-delta="-1" style="width:26px;height:26px;font-size:17px">−</button>
              <span style="min-width:18px;font-size:13px">${c.qty}</span>
              <button data-cart-idx="${idx}" data-delta="1" style="width:26px;height:26px;font-size:17px">+</button>
            </div>
          </div>`).join('') : '<div class="fd-empty">—</div>'}
          ${pairs.length ? `<div class="fd-opt-group">
            <div class="fd-opt-title">${t('pairsWith')}</div>
            <div class="fd-pair-rail">${pairs.map(u => `<div class="fd-pair-card">
              ${u.photo ? `<img src="${esc(u.photo)}" alt="${esc(u.name)}" loading="lazy">` : ''}
              <div class="fd-pair-info">
                <div class="fd-pair-name">${esc(u.name)}</div>
                <div class="fd-pair-foot"><span class="fd-price" style="font-size:12px">${fmtVnd(u.variants[0]?.price_vnd || 0)}</span><button class="fd-plus" style="width:26px;height:26px;font-size:16px" data-pair-add="${u.id}">+</button></div>
              </div>
            </div>`).join('')}</div>
          </div>` : ''}
          <div class="fd-opt-group">
            <div class="fd-opt-title">${t('roundNote')}</div>
            <input class="fd-note-in" id="fd-round-note" placeholder="VD: lên món nướng trước..." value="${esc(state.roundNote)}">
          </div>
        </div>
        <div class="fd-sheet-foot">
          <button class="fd-gold-btn" data-submit-order="1" ${state.busy || !state.cart.length ? 'disabled' : ''}>${state.busy ? t('sending') : `<span class="fd-u">${t('sendOrder')}</span> · ${fmtVnd(total)}`}</button>
          <div style="text-align:center;font-size:11px;color:var(--muted);margin-top:6px">${state.settings.require_approval ? t('approvalHint') : t('directHint')}</div>
        </div>
      </div>
    </div>`;
  }
  if (state.sheet === 'call') {
    return `<div class="fd-sheet-bg" data-close-sheet="1">
      <div class="fd-sheet" data-stop="1">
        <div class="fd-sheet-head"><h3>${t('callStaff')} · ${esc(state.table?.name || '')}</h3><button class="fd-icon-btn" data-close-sheet="1">×</button></div>
        <div class="fd-sheet-body">
          <div class="fd-call-grid">${CALL_TYPES.map(c => `<button class="fd-call-tile ${c.id === 'thanh_toan' ? 'pay' : ''}" data-call-type="${c.id}"><span style="color:var(--gold)">${CALL_SVG[c.id] || I.bell}</span><span>${esc(callLabel(c.id))}</span></button>`).join('')}</div>
        </div>
      </div>
    </div>`;
  }
  return '';
}

function renderDock() {
  const { count, total } = cartSummary();
  const oc = orderedCount();
  const cartLabel = count ? fmtCompactVnd(total) : t('cartDock');
  return `<nav class="fd-dock"><div class="fd-dock-inner">
    <button class="fd-dock-btn ${state.screen === 'categories' || state.screen === 'dishes' ? 'active' : ''}" data-go-screen="categories"><span class="ico">${I.menu}</span>${t('menuDock')}</button>
    <button class="fd-dock-btn ${state.screen === 'orders' ? 'active' : ''}" data-go-screen="orders"><span class="ico">${I.orders}</span>${t('ordered')}${oc ? `<span class="fd-dock-badge">${oc}</span>` : ''}</button>
    <button class="fd-dock-btn" data-open-sheet="call"><span class="ico">${I.bell}</span>${t('callDock')}</button>
    <button class="fd-dock-btn ${count ? 'cart-hot pulse' : ''}" data-pop="${state.cartPopKey}" data-open-sheet="cart"><span class="ico">${I.bag}</span>${cartLabel}${count ? `<span class="fd-dock-badge">${count}</span>` : ''}</button>
  </div></nav>`;
}

function renderLanding() {
  const byBr = new Map();
  for (const tb of state.tables) { if (!byBr.has(tb.branch_id)) byBr.set(tb.branch_id, []); byBr.get(tb.branch_id).push(tb); }
  root.innerHTML = `<div class="fd-landing">
    <div style="text-align:center;margin-bottom:20px">
      ${EMBLEM_SVG}
      <h1 style="font-family:var(--serif);font-size:34px;margin:0;color:var(--gold-2)">Kẻng BBQ</h1>
      <div class="fd-welcome-eyebrow">SELECT TABLE</div>
    </div>
    ${state.loading ? '<div class="fd-empty">...</div>' : state.branches.map(br => `<section style="margin-top:18px">
      <h2 style="font-family:var(--serif);font-size:20px;margin:0 0 4px">${esc(br.name)}</h2>
      <div class="fd-tbl-grid">${(byBr.get(br.id) || []).map(tb => `<a class="fd-tbl-btn ${tb.is_open ? 'open' : ''}" href="/menu/t/${encodeURIComponent(tb.qr_token)}">
        <div style="font-family:var(--serif);font-size:20px;font-weight:600">${esc(tb.name)}</div>
        <div style="font-size:11px;color:var(--muted)">${esc(tb.area)}</div>
        <div style="font-size:11px;font-weight:700;margin-top:4px;color:${tb.is_open ? 'var(--gold)' : 'var(--muted)'}">${tb.is_open ? 'Đang phục vụ' : 'Trống'}</div>
      </a>`).join('')}</div>
    </section>`).join('')}
  </div>`;
}

function render() {
  document.body.classList.toggle('fd-light', state.light);
  const locked = (state.dishModal || state.sheet || state.storyIdx >= 0) ? 'hidden' : '';
  document.documentElement.style.overflow = locked;
  document.body.style.overflow = locked;
  if (!state.qrToken) { renderLanding(); return; }
  if (state.loading) { root.innerHTML = `<div class="fd-welcome" style="justify-content:center;align-items:center">${EMBLEM_SVG}<div class="fd-welcome-eyebrow">KẺNG BBQ</div></div>`; return; }
  if (state.error) { root.innerHTML = `<div class="fd-empty" style="padding-top:80px">${esc(state.error)}<br><br><a class="fd-gold-btn" style="max-width:220px;margin:0 auto" href="/menu/">Chọn lại bàn</a></div>`; return; }

  if (state.screen === 'welcome') {
    root.innerHTML = `${renderWelcome()}${renderSheets()}`;
    return;
  }

  const body = state.search.trim()
    ? renderDishesScreen()
    : (state.screen === 'categories' ? renderCategoriesHub() : (state.screen === 'dishes' ? renderDishesScreen() : renderOrdersScreen()));

  root.innerHTML = `<div class="fd-shell">
    ${renderHeader(state.screen === 'dishes' && !state.search.trim() ? 'dishes' : 'hub')}
    ${body}
    ${renderDock()}
    ${renderDishModal()}
    ${renderStoryModal()}
    ${renderSheets()}
  </div>`;

  if (state.searchOpen && !state.dishModal && !state.sheet) {
    const si = document.getElementById('fd-search-in');
    if (si && document.activeElement !== si) { si.focus(); si.setSelectionRange(si.value.length, si.value.length); }
  }
}

// Swipe left/right on FineDine Dish Modal hero photo
let swipeStartX = 0;
let storySwipeStartX = 0;
root.addEventListener('touchstart', e => {
  if (e.target.closest('#fd-dish-swipe')) swipeStartX = e.touches[0].clientX;
  if (e.target.closest('#fd-story-swipe')) storySwipeStartX = e.touches[0].clientX;
}, { passive: true });
root.addEventListener('touchend', e => {
  if (storySwipeStartX && state.storyIdx >= 0) {
    const dx = e.changedTouches[0].clientX - storySwipeStartX;
    storySwipeStartX = 0;
    if (Math.abs(dx) > 50) openStory(state.storyIdx + (dx < 0 ? 1 : -1));
    return;
  }
  if (!swipeStartX || !state.dishModal) return;
  const dx = e.changedTouches[0].clientX - swipeStartX;
  swipeStartX = 0;
  if (Math.abs(dx) > 55) flipDishModal(dx < 0 ? 1 : -1);
}, { passive: true });

root.addEventListener('click', e => {
  if (e.target.closest('[data-close-story]')) { closeStory(); return; }
  const snav = e.target.closest('[data-story-nav]');
  if (snav) { openStory(state.storyIdx + Number(snav.dataset.storyNav)); return; }
  const osIdx = e.target.closest('[data-open-story]');
  if (osIdx) { openStory(Number(osIdx.dataset.openStory)); return; }
  const sdet = e.target.closest('[data-story-detail]');
  if (sdet) {
    const storyIds = getStoryItems().map(x => x.id);
    clearTimeout(storyTimer); state.storyIdx = -1;
    openDishModal(Number(sdet.dataset.storyDetail), storyIds);
    return;
  }
  const sadd = e.target.closest('[data-story-add]');
  if (sadd) {
    const it = state.menu.items.find(x => x.id === Number(sadd.dataset.storyAdd));
    if (it && it.variants[0]) {
      pushCartLine(it, it.variants[0], [], 1, '');
      showToast(`+1 ${it.name}`);
      closeStory();
    }
    return;
  }

  const stop = e.target.closest('[data-stop]');
  if (e.target.closest('[data-close-dish]') && (!stop || e.target.closest('.fd-float-close'))) { state.dishModal = null; render(); return; }
  if (e.target.closest('[data-close-sheet]') && (!stop || e.target.closest('.fd-icon-btn'))) { state.sheet = null; render(); return; }

  const flip = e.target.closest('[data-flip-dish]');
  if (flip) { e.stopPropagation(); flipDishModal(Number(flip.dataset.flipDish)); return; }

  const inc = e.target.closest('[data-inc-item]');
  if (inc) { e.stopPropagation(); const it = state.menu.items.find(x => x.id === Number(inc.dataset.incItem)); if (it) incOneQuick(it); return; }
  const dec = e.target.closest('[data-dec-item]');
  if (dec) { e.stopPropagation(); decOneQuick(Number(dec.dataset.decItem)); return; }
  if (e.target.closest('[data-stop-card]')) { e.stopPropagation(); return; }

  const pa = e.target.closest('[data-pair-add]');
  if (pa) { e.stopPropagation(); const it = state.menu.items.find(x => x.id === Number(pa.dataset.pairAdd)); if (it && it.variants[0]) { pushCartLine(it, it.variants[0], [], 1, ''); showToast(`+1 ${it.name}`); render(); } return; }

  const chef = e.target.closest('[data-open-chef]');
  if (chef) {
    const comboIds = state.menu.items.filter(it => it.is_combo).map(it => it.id);
    openDishModal(Number(chef.dataset.openChef), comboIds); return;
  }
  const od = e.target.closest('[data-open-dish]');
  if (od) { openDishModal(Number(od.dataset.openDish)); return; }

  if (e.target.closest('[data-enter-menu]')) {
    sessionStorage.setItem(welcomeKey, '1');
    state.screen = 'categories'; render(); window.scrollTo({ top: 0, behavior: 'instant' }); return;
  }
  const gs = e.target.closest('[data-go-screen]');
  if (gs) {
    const sc = gs.dataset.goScreen;
    if (sc !== 'welcome') sessionStorage.setItem(welcomeKey, '1');
    state.screen = sc; state.search = ''; state.searchOpen = false;
    if (sc === 'orders') pollSession();
    render(); window.scrollTo({ top: 0, behavior: 'instant' }); return;
  }
  const oc = e.target.closest('[data-open-cat]');
  if (oc) { state.activeCatSlug = oc.dataset.openCat; state.screen = 'dishes'; state.search = ''; state.searchOpen = false; render(); window.scrollTo({ top: 0, behavior: 'instant' }); return; }
  const pc = e.target.closest('[data-pick-cat]');
  if (pc) { state.activeCatSlug = pc.dataset.pickCat; render(); window.scrollTo({ top: 0, behavior: 'instant' }); return; }

  const sl = e.target.closest('[data-set-lang]');
  if (sl) { state.lang = sl.dataset.setLang; localStorage.setItem('keng_fd_lang', state.lang); render(); return; }
  if (e.target.closest('[data-toggle-lang]')) { state.lang = state.lang === 'vi' ? 'en' : 'vi'; localStorage.setItem('keng_fd_lang', state.lang); render(); return; }
  if (e.target.closest('[data-toggle-light]')) { state.light = !state.light; localStorage.setItem('keng_fd_light', state.light ? '1' : '0'); render(); return; }
  if (e.target.closest('[data-toggle-search]')) { state.searchOpen = !state.searchOpen; if (!state.searchOpen) state.search = ''; render(); return; }
  if (e.target.closest('[data-clear-search]')) { state.search = ''; state.searchOpen = false; render(); return; }
  const vm = e.target.closest('[data-view-mode]');
  if (vm) { state.viewMode = vm.dataset.viewMode; localStorage.setItem('keng_fd_view', state.viewMode); render(); return; }

  const os = e.target.closest('[data-open-sheet]');
  if (os) { document.querySelector('.fd-toast')?.remove(); state.sheet = os.dataset.openSheet; render(); return; }

  const pv = e.target.closest('[data-pick-var]');
  if (pv && state.dishModal) { state.dishModal.variantId = Number(pv.dataset.pickVar); render(); return; }
  const pm = e.target.closest('[data-pick-mod]');
  if (pm && state.dishModal) {
    const lbl = pm.dataset.pickMod, type = pm.dataset.modType, gid = pm.dataset.modGroup;
    const item = state.menu.items.find(x => x.id === state.dishModal.listIds[state.dishModal.idx]);
    if (type === 'single') {
      const grp = (item?.modifier_groups || []).find(g => g.id === gid);
      for (const o of (grp?.options || [])) state.dishModal.selectedMods.delete(o.label);
      state.dishModal.selectedMods.add(lbl);
    } else {
      if (state.dishModal.selectedMods.has(lbl)) state.dishModal.selectedMods.delete(lbl);
      else state.dishModal.selectedMods.add(lbl);
    }
    render(); return;
  }
  const dmq = e.target.closest('[data-dm-qty]');
  if (dmq && state.dishModal) { state.dishModal.qty = Math.max(1, Math.min(50, state.dishModal.qty + Number(dmq.dataset.dmQty))); render(); return; }
  if (e.target.closest('[data-dm-add]') && state.dishModal) {
    const dm = state.dishModal;
    const item = state.menu.items.find(x => x.id === dm.listIds[dm.idx]);
    const v = item?.variants.find(x => x.id === dm.variantId) || item?.variants[0];
    if (item && v) { pushCartLine(item, v, [...dm.selectedMods], dm.qty, dm.note); state.dishModal = null; showToast(`+ ${item.name}`); render(); }
    return;
  }

  const ci = e.target.closest('[data-cart-idx]');
  if (ci) {
    const idx = Number(ci.dataset.cartIdx), delta = Number(ci.dataset.delta);
    if (state.cart[idx]) { state.cart[idx].qty += delta; if (state.cart[idx].qty <= 0) state.cart.splice(idx, 1); render(); }
    return;
  }

  const rs = e.target.closest('[data-rate-star]');
  if (rs) { state.rating = Number(rs.dataset.rateStar); render(); return; }
  if (e.target.closest('[data-submit-rate]')) { submitRating(); return; }
  if (e.target.closest('[data-submit-order]')) { submitOrder(); return; }
  const ct = e.target.closest('[data-call-type]');
  if (ct) { sendCall(ct.dataset.callType); return; }
});

root.addEventListener('input', e => {
  if (e.target.id === 'fd-search-in') {
    state.search = e.target.value;
    const pos = e.target.selectionStart; render();
    const el = document.getElementById('fd-search-in');
    if (el) { el.focus(); el.setSelectionRange(pos, pos); }
  } else if (e.target.id === 'fd-dish-note' && state.dishModal) {
    state.dishModal.note = e.target.value;
  } else if (e.target.id === 'fd-round-note') {
    state.roundNote = e.target.value;
  } else if (e.target.id === 'fd-rate-in') {
    state.rateComment = e.target.value;
  }
});

loadInitial();
setInterval(pollSession, 8000);
