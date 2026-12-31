// Seed idempotent thực đơn thật 156 món / 198 biến thể / 8 Combo + bàn QR + dữ liệu BOM mẫu cho demo & kiểm thử.
import { MENU_CATEGORIES, MENU_ITEMS } from '../shared/menu-data.js';
import { getDefaultModifiers, getDefaultUpsellSlugs, getBusinessDate } from '../shared/modifiers.js';

let cachedStaticPreview = null;
export function getStaticPreviewCatalog() {
  if (cachedStaticPreview) return cachedStaticPreview;
  const categories = MENU_CATEGORIES.map((c, idx) => ({
    id: idx + 1,
    slug: c.slug,
    name: c.name,
    sort_order: c.sort_order ?? idx + 1,
  }));
  const catIdBySlug = new Map(categories.map(c => [c.slug, c.id]));
  let nextVarId = 1;
  const variantById = new Map();
  const items = MENU_ITEMS.map((it, idx) => {
    const itemId = idx + 1;
    const catId = catIdBySlug.get(it.category_slug) || 1;
    const modifiers = getDefaultModifiers(it.category_slug, !!it.is_combo);
    const upsells = getDefaultUpsellSlugs(it.category_slug);
    const variants = (it.variants || []).map((v, vIdx) => {
      const vid = nextVarId++;
      const row = {
        id: vid,
        item_id: itemId,
        label: v.label || 'Tiêu chuẩn',
        price_vnd: Number(v.price_vnd) || 0,
        sku: v.sku || `SKU-${vid}`,
        in_stock: true,
        sort_order: v.sort_order || vIdx + 1,
      };
      variantById.set(vid, { ...row, item_name: it.name, station: it.station || 'bep_nuong', modifier_groups: modifiers });
      return row;
    });
    return {
      id: itemId,
      category_id: catId,
      slug: it.slug,
      name: it.name,
      badge: it.badge || '',
      description: it.description || '',
      photo: it.photo || '',
      station: it.station || 'bep_nuong',
      is_combo: !!it.is_combo,
      in_stock: true,
      modifier_groups: modifiers,
      upsell_slugs: upsells,
      sort_order: it.sort_order || idx + 1,
      variants,
    };
  });
  const tables = Array.from({ length: 8 }, (_, idx) => {
    const n = idx + 1;
    const code = `B${String(n).padStart(2, '0')}`;
    return {
      id: n,
      branch_id: 1,
      table_code: code,
      name: `Bàn ${String(n).padStart(2, '0')}`,
      area: n <= 4 ? 'Tầng trệt' : 'Sân thượng',
      qr_token: `cn1-${code.toLowerCase()}`,
      is_open: false,
    };
  });
  cachedStaticPreview = { menu: { categories, items }, tables, variantById };
  return cachedStaticPreview;
}

export async function seedMenuCatalog(db, { tablesPerBranch = 8 } = {}) {
  // 1. Seed categories
  const catIdBySlug = new Map();
  for (const cat of MENU_CATEGORIES) {
    await db.run(
      `INSERT INTO bep_categories (slug, name, sort_order, active)
       VALUES (?, ?, ?, true)
       ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, sort_order = EXCLUDED.sort_order`,
      cat.slug, cat.name, cat.sort_order,
    );
    const row = await db.get('SELECT id FROM bep_categories WHERE slug = ?', cat.slug);
    catIdBySlug.set(cat.slug, row.id);
  }

  // 2. Seed items & variants
  const itemIdBySlug = new Map();
  let itemCount = 0;
  let variantCount = 0;
  for (const it of MENU_ITEMS) {
    const catId = catIdBySlug.get(it.category_slug);
    if (!catId) continue;
    const modifiers = getDefaultModifiers(it.category_slug, !!it.is_combo);
    const upsells = getDefaultUpsellSlugs(it.category_slug);

    await db.run(
      `INSERT INTO bep_items
        (category_id, slug, name, badge, description, photo, station, is_combo, in_stock, modifier_groups, upsell_slugs, sort_order, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, true, ?::jsonb, ?::jsonb, ?, true)
       ON CONFLICT (slug) DO UPDATE SET
         category_id = EXCLUDED.category_id,
         name = EXCLUDED.name,
         badge = EXCLUDED.badge,
         description = EXCLUDED.description,
         photo = EXCLUDED.photo,
         station = EXCLUDED.station,
         is_combo = EXCLUDED.is_combo,
         sort_order = EXCLUDED.sort_order`,
      catId, it.slug, it.name, it.badge || '', it.description || '', it.photo || '',
      it.station || 'bep_nuong', !!it.is_combo, JSON.stringify(modifiers), JSON.stringify(upsells), it.sort_order || 0,
    );
    const itemRow = await db.get('SELECT id FROM bep_items WHERE slug = ?', it.slug);
    itemIdBySlug.set(it.slug, itemRow.id);
    itemCount++;

    for (const v of (it.variants || [])) {
      await db.run(
        `INSERT INTO bep_item_variants (item_id, label, price_vnd, sku, in_stock, sort_order, active)
         VALUES (?, ?, ?, ?, true, ?, true)
         ON CONFLICT (sku) DO NOTHING`,
        itemRow.id, v.label || 'Tiêu chuẩn', Number(v.price_vnd) || 0, v.sku, v.sort_order || 1,
      );
      variantCount++;
    }
  }

  // 3. Seed combo components (chỉ chèn nếu combo chưa có component nào)
  for (const it of MENU_ITEMS) {
    if (!it.is_combo || !Array.isArray(it.combo_components) || !it.combo_components.length) continue;
    const comboId = itemIdBySlug.get(it.slug);
    if (!comboId) continue;
    const existing = await db.get('SELECT count(*)::int AS n FROM bep_combo_components WHERE combo_item_id = ?', comboId);
    if ((existing?.n || 0) > 0) continue;
    for (const comp of it.combo_components) {
      await db.run(
        `INSERT INTO bep_combo_components (combo_item_id, component_name, component_variant_id, qty, station)
         VALUES (?, ?, NULL, ?, ?)`,
        comboId, comp.component_name, Number(comp.qty) || 1, comp.station || 'bep_nuong',
      );
    }
  }

  // 4. Seed branch settings & default QR tables from hub_branches (nếu có)
  let branches = [];
  const hasHubBranches = await db.get("SELECT to_regclass('public.hub_branches') AS t");
  if (hasHubBranches?.t) {
    branches = await db.all('SELECT id, name FROM hub_branches WHERE active = 1 ORDER BY id');
  }
  if (!branches.length) branches = [{ id: 1, name: 'Kẻng BBQ Quận 1' }];

  for (const br of branches) {
    await db.run(
      `INSERT INTO bep_branch_settings (branch_id, require_approval, require_pin, auto_86_from_bom)
       VALUES (?, true, false, false)
       ON CONFLICT (branch_id) DO NOTHING`,
      br.id,
    );
    for (let i = 1; i <= tablesPerBranch; i++) {
      const code = `B${String(i).padStart(2, '0')}`;
      const qrToken = `cn${br.id}-${code.toLowerCase()}`;
      const area = i <= 4 ? 'Tầng trệt' : 'Sân thượng';
      await db.run(
        `INSERT INTO bep_tables (branch_id, table_code, name, area, qr_token, active)
         VALUES (?, ?, ?, ?, ?, true)
         ON CONFLICT (qr_token) DO NOTHING`,
        br.id, code, `Bàn ${String(i).padStart(2, '0')}`, area, qrToken,
      );
    }
  }

  return { categories: MENU_CATEGORIES.length, items: itemCount, variants: variantCount, branches: branches.length };
}

// Seed nguyên liệu + tồn kho KK mẫu + BOM mẫu cho các món phổ biến (CHỈ dùng cho demo.mjs & unit test, KHÔNG chạy lên Supabase thật)
export async function seedDemoBomAndStock(db, { branchId = 1 } = {}) {
  const sampleIngredients = [
    { code: 'NL-BA-CHI-HEO', name: 'Ba chỉ heo', category: 'Thịt heo', stock_unit: 'kg', recipe_unit: 'g', conv: 1000, cost: 135000, waste: 5, open: 10, inQty: 5, minQty: 4, actualClose: 1.8 },
    { code: 'NL-BA-CHI-BO', name: 'Ba chỉ bò Mỹ', category: 'Thịt bò', stock_unit: 'kg', recipe_unit: 'g', conv: 1000, cost: 210000, waste: 4, open: 6, inQty: 2, minQty: 3, actualClose: 1.2 },
    { code: 'NL-SO-DIEP', name: 'Sò điệp Nhật', category: 'Hải sản', stock_unit: 'kg', recipe_unit: 'g', conv: 1000, cost: 260000, waste: 10, open: 4, inQty: 0, minQty: 1.5, actualClose: 0.6 },
    { code: 'NL-KIM-CHI', name: 'Kim chi Hàn Quốc', category: 'Đồ kèm', stock_unit: 'kg', recipe_unit: 'g', conv: 1000, cost: 65000, waste: 2, open: 5, inQty: 2, minQty: 2, actualClose: 0.9 },
    { code: 'NL-PEPSI', name: 'Pepsi lon 330ml', category: 'Đồ uống', stock_unit: 'thùng', recipe_unit: 'lon', conv: 24, cost: 216000, waste: 0, open: 3, inQty: 1, minQty: 1.5, actualClose: 0.5 },
    { code: 'NL-SOT-BBQ', name: 'Sốt ướp BBQ Kẻng', category: 'Gia vị', stock_unit: 'lít', recipe_unit: 'ml', conv: 1000, cost: 90000, waste: 3, open: 4, inQty: 1, minQty: 1, actualClose: 0.4 },
    { code: 'NL-RAU-SALAD', name: 'Rau xà lách & nấm', category: 'Rau củ', stock_unit: 'kg', recipe_unit: 'g', conv: 1000, cost: 45000, waste: 12, open: 5, inQty: 3, minQty: 2, actualClose: 0.8 },
  ];

  const ingIdByCode = new Map();
  const today = getBusinessDate();
  const nowIso = new Date().toISOString();

  // Tạo bản ghi kk_checks mẫu cho hôm nay để nối kk_closes
  await db.run(
    `INSERT INTO kk_checks (branch_id, date, status, closed_at)
     VALUES (?, ?, 'da_chot', ?)
     ON CONFLICT (branch_id, date) DO NOTHING`,
    branchId, today, nowIso,
  );
  const checkRow = await db.get('SELECT id FROM kk_checks WHERE branch_id = ? AND date = ?', branchId, today);

  for (const s of sampleIngredients) {
    // Seed kk_products + kk_stock + kk_min_stock để demo liên kết tồn kho thực tế
    let kkP = await db.get('SELECT id FROM kk_products WHERE branch_id IS NULL AND code = ?', s.code);
    if (!kkP) {
      await db.run(
        `INSERT INTO kk_products (branch_id, code, name, unit, category, price, active)
         VALUES (NULL, ?, ?, ?, ?, ?, 1)`,
        s.code, s.name, s.stock_unit, s.category, s.cost,
      );
      kkP = await db.get('SELECT id FROM kk_products WHERE branch_id IS NULL AND code = ?', s.code);
    }
    await db.run(
      `INSERT INTO kk_stock (branch_id, product_id, open_qty, in_qty, huy_qty, price)
       VALUES (?, ?, ?, ?, 0, ?)
       ON CONFLICT (branch_id, product_id) DO NOTHING`,
      branchId, kkP.id, s.open, s.inQty, s.cost,
    );
    await db.run(
      `INSERT INTO kk_min_stock (branch_id, product_id, min_qty)
       VALUES (?, ?, ?)
       ON CONFLICT (branch_id, product_id) DO NOTHING`,
      branchId, kkP.id, s.minQty,
    );
    await db.run(
      `INSERT INTO kk_closes (check_id, branch_id, date, product_id, open_qty, in_qty, huy_qty, actual_qty, used_qty, price)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
       ON CONFLICT (check_id, product_id) DO NOTHING`,
      checkRow.id, branchId, today, kkP.id, s.open, s.inQty,
      Math.max(0, s.open + s.inQty - s.actualClose), s.actualClose, s.cost,
    );

    await db.run(
      `INSERT INTO bep_ingredients
        (code, name, category, stock_unit, recipe_unit, conversion_rate, unit_cost_vnd, default_waste_pct, kk_product_id, safety_stock_days, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 2, true)
       ON CONFLICT (code) DO UPDATE SET kk_product_id = EXCLUDED.kk_product_id`,
      s.code, s.name, s.category, s.stock_unit, s.recipe_unit, s.conv, s.cost, s.waste, kkP.id,
    );
    const ingRow = await db.get('SELECT id FROM bep_ingredients WHERE code = ?', s.code);
    ingIdByCode.set(s.code, ingRow.id);
  }

  // Gắn định lượng BOM mẫu theo SKU hoặc tên món
  const attachRecipeByItemSlug = async (slug, lines, variantIndex = 0) => {
    const item = await db.get('SELECT id FROM bep_items WHERE slug = ?', slug);
    if (!item) return;
    const variants = await db.all('SELECT id, sort_order FROM bep_item_variants WHERE item_id = ? ORDER BY sort_order, id', item.id);
    const targetV = variants[variantIndex] || variants[0];
    if (!targetV) return;
    for (const l of lines) {
      const ingId = ingIdByCode.get(l.code);
      if (!ingId) continue;
      await db.run(
        `INSERT INTO bep_recipes (variant_id, ingredient_id, qty_recipe_unit, waste_pct, note)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (variant_id, ingredient_id) DO NOTHING`,
        targetV.id, ingId, l.qty, l.waste ?? null, l.note || '',
      );
    }
  };

  // Combo 169K (nếu muốn định lượng trực tiếp)
  await attachRecipeByItemSlug('combo-169k', [
    { code: 'NL-BA-CHI-HEO', qty: 180, note: 'Ba chỉ + dzú heo' },
    { code: 'NL-BA-CHI-BO', qty: 90, note: 'Bò cuộn nấm' },
    { code: 'NL-SO-DIEP', qty: 100, note: 'Sò điệp mỡ hành' },
    { code: 'NL-KIM-CHI', qty: 120 },
    { code: 'NL-RAU-SALAD', qty: 150 },
    { code: 'NL-SOT-BBQ', qty: 60 },
  ]);
  await attachRecipeByItemSlug('combo-359k', [
    { code: 'NL-BA-CHI-HEO', qty: 300 },
    { code: 'NL-BA-CHI-BO', qty: 220 },
    { code: 'NL-SO-DIEP', qty: 160 },
    { code: 'NL-KIM-CHI', qty: 180 },
    { code: 'NL-RAU-SALAD', qty: 250 },
    { code: 'NL-SOT-BBQ', qty: 110 },
  ]);
  await attachRecipeByItemSlug('ba-chi-heo-mix', [
    { code: 'NL-BA-CHI-HEO', qty: 200 },
    { code: 'NL-SOT-BBQ', qty: 35 },
  ], 0);
  await attachRecipeByItemSlug('ba-chi-bo-mix', [
    { code: 'NL-BA-CHI-BO', qty: 200 },
    { code: 'NL-SOT-BBQ', qty: 35 },
  ], 0);
  await attachRecipeByItemSlug('kim-chi-han-quoc', [
    { code: 'NL-KIM-CHI', qty: 150 },
  ], 0);
  await attachRecipeByItemSlug('buffet-rau', [
    { code: 'NL-RAU-SALAD', qty: 220 },
  ], 0);
  await attachRecipeByItemSlug('pepsi', [
    { code: 'NL-PEPSI', qty: 1 },
  ], 0);

  return { ingredients: sampleIngredients.length };
}
