// Tùy chọn nhanh (Modifiers) & Gợi ý ăn kèm (Upsell) kiểu mMenu, thiết kế sẵn cho thực đơn Kẻng BBQ.

const BBQ_SPICE = {
  id: 'cay',
  name: 'Mức cay',
  type: 'single',
  options: [
    { label: 'Vừa miệng', price_vnd: 0 },
    { label: 'Ít cay', price_vnd: 0 },
    { label: 'Không cay', price_vnd: 0 },
    { label: 'Cay nồng', price_vnd: 0 },
  ],
};

const BBQ_TOPPING = {
  id: 'topping',
  name: 'Topping ăn kèm',
  type: 'multi',
  options: [
    { label: 'Thêm sốt phô mai', price_vnd: 15000 },
    { label: 'Thêm trứng muối', price_vnd: 15000 },
    { label: 'Không hành/tỏi', price_vnd: 0 },
  ],
};

const HOTPOT_BROTH = {
  id: 'vi_lau',
  name: 'Vị nước lẩu',
  type: 'single',
  options: [
    { label: 'Lẩu Thái chua cay', price_vnd: 0 },
    { label: 'Lẩu Kimchi Hàn Quốc', price_vnd: 0 },
    { label: 'Ít cay (cho bé)', price_vnd: 0 },
  ],
};

const HOTPOT_TOPPING = {
  id: 'nhung',
  name: 'Gọi thêm nhúng lẩu',
  type: 'multi',
  options: [
    { label: 'Thêm mì gói', price_vnd: 10000 },
    { label: 'Thêm bún tươi', price_vnd: 10000 },
    { label: 'Thêm nấm kim châm', price_vnd: 25000 },
  ],
};

const DRINK_ICE = {
  id: 'da',
  name: 'Đá / Uống',
  type: 'single',
  options: [
    { label: 'Đá vừa', price_vnd: 0 },
    { label: 'Đá riêng', price_vnd: 0 },
    { label: 'Ít đá', price_vnd: 0 },
    { label: 'Không đá / Ướp lạnh', price_vnd: 0 },
  ],
};

const SIDE_NOTE = {
  id: 'yeu_cau',
  name: 'Yêu cầu nhanh',
  type: 'multi',
  options: [
    { label: 'Ít cay', price_vnd: 0 },
    { label: 'Không hành', price_vnd: 0 },
    { label: 'Ra trước', price_vnd: 0 },
  ],
};

export function getDefaultModifiers(categorySlug, isCombo = false) {
  if (isCombo || categorySlug === 'combo-set') {
    return [BBQ_SPICE, { id: 'yeu_cau', name: 'Ghi chú combo', type: 'multi', options: [
      { label: 'Lẩu lên sau', price_vnd: 0 },
      { label: 'Không hành/tỏi', price_vnd: 0 },
      { label: 'Thêm sốt phô mai', price_vnd: 15000 },
    ]}];
  }
  switch (categorySlug) {
    case 'bo-bbq':
    case 'heo-bbq':
    case 'ga-bbq':
    case 'hai-san-bbq':
      return [BBQ_SPICE, BBQ_TOPPING];
    case 'lau':
      return [HOTPOT_BROTH, HOTPOT_TOPPING];
    case 'do-uong':
      return [DRINK_ICE];
    case 'khai-vi':
    case 'dan-bung':
    default:
      return [SIDE_NOTE];
  }
}

export function getDefaultUpsellSlugs(categorySlug) {
  switch (categorySlug) {
    case 'bo-bbq':
    case 'heo-bbq':
    case 'ga-bbq':
    case 'hai-san-bbq':
      return ['kim-chi-han-quoc', 'com-chien-toi-trung', 'buffet-rau', 'pepsi', 'tiger'];
    case 'combo-set':
      return ['pepsi', 'tiger', 'soju', 'khoai-tay-lac-pho-mai', 'banh-bao-chien-sua'];
    case 'lau':
      return ['kim-chi-han-quoc', 'khoai-tay-nguyen-vi', 'pepsi', 'com-chien-toi-trung'];
    case 'khai-vi':
    case 'dan-bung':
      return ['pepsi', '7up', 'kim-chi-han-quoc', 'combo-169k'];
    case 'do-uong':
      return ['khoai-tay-lac-pho-mai', 'nem-chua-ran-ha-noi', 'chan-ga-sot-thai'];
    default:
      return ['kim-chi-han-quoc', 'pepsi', 'com-chien-toi-trung'];
  }
}

export const CALL_TYPES = [
  { id: 'doi_vi', label: 'Đổi vỉ nướng', icon: 'grid' },
  { id: 'them_than', label: 'Thêm than', icon: 'flame' },
  { id: 'them_chen_dua', label: 'Chén / Đũa', icon: 'utensils' },
  { id: 'them_nuoc_cham', label: 'Nước chấm', icon: 'droplet' },
  { id: 'goi_phuc_vu', label: 'Gọi phục vụ', icon: 'bell' },
  { id: 'thanh_toan', label: 'Gọi tính tiền', icon: 'receipt' },
];

export const CALL_TYPE_LABELS = Object.fromEntries(CALL_TYPES.map(c => [c.id, c.label]));
export const STATION_LABELS = {
  bep_nuong: 'Bếp Nướng',
  bep_nong: 'Bếp Nóng',
  bep_lau: 'Bếp Lẩu',
  bar: 'Quầy Bar',
};
export const KDS_STATUS_LABELS = {
  cho_duyet: 'Chờ duyệt',
  moi: 'Bếp đã nhận',
  dang_lam: 'Đang làm',
  da_len: 'Đã lên',
  da_huy: 'Đã hủy',
};

export function getBusinessDate(now = new Date()) {
  // Ngày kinh doanh Kẻng BBQ (giờ VN UTC+7, chuyển ngày lúc 04:00 sáng)
  const vn = new Date(now.getTime() + 7 * 3600_000 - 4 * 3600_000);
  return vn.toISOString().slice(0, 10);
}

export function addDaysYmd(ymd, delta) {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export function isValidYmd(s) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
}
