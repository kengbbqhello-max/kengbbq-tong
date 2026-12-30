// Lõi Định lượng BOM & Tính Tồn kho Real-time (nối kk_products, kk_stock, kk_min_stock, kk_closes).
// KHÔNG ghi đè trực tiếp lên kk_stock để cuối ngày Kiểm kho CN vẫn đối chiếu được hao hụt thực tế.
import { getBusinessDate, addDaysYmd, isValidYmd } from '../shared/modifiers.js';

const r3 = n => Math.round((Number(n) || 0) * 1000) / 1000;
const r1 = n => Math.round((Number(n) || 0) * 10) / 10;

export function calcRecipeLineMetrics(line) {
  const qtyRecipe = Number(line.qty_recipe_unit) || 0;
  const conv = Number(line.conversion_rate) || 1;
  const wastePct = line.waste_pct != null ? Number(line.waste_pct) : (Number(line.default_waste_pct) || 0);
  const unitCost = Number(line.unit_cost_vnd) || 0;
  const stockQty = (qtyRecipe / conv) * (1 + wastePct / 100);
  return { stock_qty: stockQty, waste_pct: wastePct, cost_vnd: stockQty * unitCost };
}

export async function tableExists(db, name) {
  const r = await db.get('SELECT to_regclass(?) AS t', `public.${name}`);
  return !!r?.t;
}

export async function resolveEffectiveBomByVariant(db, variantIds = null) {
  const hasFilter = Array.isArray(variantIds) && variantIds.length > 0;
  const directRows = hasFilter
    ? await db.all(
        `SELECT r.variant_id, r.ingredient_id, r.qty_recipe_unit, r.waste_pct, r.note,
                i.code, i.name AS ingredient_name, i.stock_unit, i.recipe_unit,
                i.conversion_rate, i.unit_cost_vnd, i.default_waste_pct
         FROM bep_recipes r
         JOIN bep_ingredients i ON i.id = r.ingredient_id
         WHERE r.variant_id = ANY(?)
         ORDER BY r.id`,
        variantIds,
      )
    : await db.all(
        `SELECT r.variant_id, r.ingredient_id, r.qty_recipe_unit, r.waste_pct, r.note,
                i.code, i.name AS ingredient_name, i.stock_unit, i.recipe_unit,
                i.conversion_rate, i.unit_cost_vnd, i.default_waste_pct
         FROM bep_recipes r
         JOIN bep_ingredients i ON i.id = r.ingredient_id
         ORDER BY r.id`,
      );

  const byVariant = new Map();
  for (const r of directRows) {
    if (!byVariant.has(r.variant_id)) byVariant.set(r.variant_id, []);
    byVariant.get(r.variant_id).push({ ...r, source: 'direct' });
  }

  // Auto-sum Combo từ component_variant_id nếu bản thân Combo chưa có BOM trực tiếp
  const comboVariants = await db.all(
    `SELECT v.id AS variant_id, v.item_id
     FROM bep_item_variants v
     JOIN bep_items it ON it.id = v.item_id
     WHERE it.is_combo = true`,
  );
  if (comboVariants.length) {
    const comboComps = await db.all(
      'SELECT combo_item_id, component_variant_id, qty FROM bep_combo_components WHERE component_variant_id IS NOT NULL',
    );
    if (comboComps.length) {
      const compVarIds = [...new Set(comboComps.map(c => c.component_variant_id))];
      const missing = compVarIds.filter(id => !byVariant.has(id));
      if (missing.length && hasFilter) {
        const extra = await db.all(
          `SELECT r.variant_id, r.ingredient_id, r.qty_recipe_unit, r.waste_pct, r.note,
                  i.code, i.name AS ingredient_name, i.stock_unit, i.recipe_unit,
                  i.conversion_rate, i.unit_cost_vnd, i.default_waste_pct
           FROM bep_recipes r
           JOIN bep_ingredients i ON i.id = r.ingredient_id
           WHERE r.variant_id = ANY(?)
           ORDER BY r.id`,
          missing,
        );
        for (const r of extra) {
          if (!byVariant.has(r.variant_id)) byVariant.set(r.variant_id, []);
          byVariant.get(r.variant_id).push({ ...r, source: 'direct' });
        }
      }
      for (const cv of comboVariants) {
        if (byVariant.get(cv.variant_id)?.length) continue;
        const comps = comboComps.filter(c => c.combo_item_id === cv.item_id);
        if (!comps.length) continue;
        const agg = new Map();
        for (const c of comps) {
          const lines = byVariant.get(c.component_variant_id) || [];
          const mult = Number(c.qty) || 1;
          for (const l of lines) {
            const prev = agg.get(l.ingredient_id);
            const qtyAdd = (Number(l.qty_recipe_unit) || 0) * mult;
            if (prev) prev.qty_recipe_unit += qtyAdd;
            else agg.set(l.ingredient_id, { ...l, variant_id: cv.variant_id, qty_recipe_unit: qtyAdd, source: 'combo_auto' });
          }
        }
        if (agg.size > 0) byVariant.set(cv.variant_id, [...agg.values()]);
      }
    }
  }
  return byVariant;
}

// Ghi tiêu hao BOM ngay khi món được đẩy vào bếp (duyệt 1 chạm hoặc đẩy thẳng).
// Nếu bật auto_86_from_bom và tồn ước tính của nguyên liệu về <= 0 -> tự khóa các món liên quan.
export async function recordBomForOrderItemsTx(tx, { sessionId, branchId, businessDate, orderItems }) {
  const active = (orderItems || []).filter(it => it.kds_status !== 'da_huy' && !it.is_combo_child && it.variant_id);
  if (!active.length) return { logged: 0, auto_locked_items: [] };

  const variantIds = [...new Set(active.map(it => it.variant_id))];
  const bomMap = await resolveEffectiveBomByVariant(tx, variantIds);
  const touchedIngIds = new Set();
  let logged = 0;

  for (const item of active) {
    const lines = bomMap.get(item.variant_id);
    if (!lines?.length) continue;
    const soldQty = Number(item.qty) || 0;
    if (soldQty <= 0) continue;
    for (const line of lines) {
      const m = calcRecipeLineMetrics(line);
      await tx.run(
        `INSERT INTO bep_bom_usage_log
          (order_item_id, session_id, branch_id, business_date, variant_id, ingredient_id, sold_qty, used_stock_qty, unit_cost_vnd)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        item.id, sessionId, branchId, businessDate, item.variant_id,
        line.ingredient_id, soldQty, m.stock_qty * soldQty, Math.round(Number(line.unit_cost_vnd) || 0),
      );
      touchedIngIds.add(line.ingredient_id);
      logged++;
    }
  }

  const autoLocked = [];
  if (touchedIngIds.size > 0) {
    const settings = await tx.get('SELECT auto_86_from_bom FROM bep_branch_settings WHERE branch_id = ?', branchId);
    if (settings?.auto_86_from_bom) {
      const stock = await computeRealtimeBomStock(tx, branchId, businessDate);
      for (const s of stock.items) {
        if (!touchedIngIds.has(s.ingredient_id)) continue;
        if (s.kk_avail_qty != null && s.est_remaining_qty <= 0) {
          for (const aff of s.affected_items) {
            if (aff.in_stock) {
              await tx.run('UPDATE bep_items SET in_stock = false WHERE id = ?', aff.item_id);
              autoLocked.push(aff.item_id);
            }
          }
        }
      }
    }
  }

  return { logged, auto_locked_items: [...new Set(autoLocked)] };
}

// Hoàn tiêu hao BOM tức thì khi hủy món trên KDS
export async function reverseBomForOrderItemTx(tx, orderItemId) {
  const res = await tx.run('DELETE FROM bep_bom_usage_log WHERE order_item_id = ?', orderItemId);
  return res?.changes || 0;
}

export async function computeRealtimeBomStock(db, branchId, businessDate = getBusinessDate()) {
  const ingredients = await db.all('SELECT * FROM bep_ingredients WHERE active = true ORDER BY category, name');
  const usageRows = await db.all(
    `SELECT ingredient_id, SUM(used_stock_qty) AS used_qty
     FROM bep_bom_usage_log
     WHERE branch_id = ? AND business_date = ?
     GROUP BY ingredient_id`,
    branchId, businessDate,
  );
  const usedByIng = new Map(usageRows.map(r => [r.ingredient_id, Number(r.used_qty) || 0]));

  // Map nguyên liệu -> danh sách món bị ảnh hưởng (để cảnh báo khóa món 1 chạm)
  const recipeItems = await db.all(
    `SELECT DISTINCT r.ingredient_id, it.id AS item_id, it.name AS item_name, it.in_stock
     FROM bep_recipes r
     JOIN bep_item_variants v ON v.id = r.variant_id
     JOIN bep_items it ON it.id = v.item_id
     WHERE v.active = true AND it.active = true
     ORDER BY it.name`,
  );
  const itemsByIng = new Map();
  for (const r of recipeItems) {
    if (!itemsByIng.has(r.ingredient_id)) itemsByIng.set(r.ingredient_id, []);
    itemsByIng.get(r.ingredient_id).push({ item_id: r.item_id, name: r.item_name, in_stock: !!r.in_stock });
  }

  const hasKkStock = await tableExists(db, 'kk_stock');
  const hasKkProducts = hasKkStock && await tableExists(db, 'kk_products');
  const hasKkMin = await tableExists(db, 'kk_min_stock');

  const stockByKkId = new Map();
  const stockByCode = new Map();
  if (hasKkStock) {
    const rows = hasKkProducts
      ? await db.all(
          `SELECT s.product_id, s.open_qty, s.in_qty, s.huy_qty, p.code
           FROM kk_stock s LEFT JOIN kk_products p ON p.id = s.product_id
           WHERE s.branch_id = ?`,
          branchId,
        )
      : await db.all('SELECT product_id, open_qty, in_qty, huy_qty FROM kk_stock WHERE branch_id = ?', branchId);
    for (const s of rows) {
      const avail = Math.max(0, (Number(s.open_qty) || 0) + (Number(s.in_qty) || 0) - (Number(s.huy_qty) || 0));
      stockByKkId.set(s.product_id, avail);
      if (s.code) stockByCode.set(String(s.code).trim().toUpperCase(), avail);
    }
  }

  const minByKkId = new Map();
  if (hasKkMin) {
    const mrows = await db.all('SELECT product_id, min_qty FROM kk_min_stock WHERE branch_id = ?', branchId);
    for (const m of mrows) minByKkId.set(m.product_id, Number(m.min_qty) || 0);
  }

  let outCount = 0;
  let lowCount = 0;
  const items = ingredients.map(ing => {
    const normCode = String(ing.code || '').trim().toUpperCase();
    const kkAvail = ing.kk_product_id != null && stockByKkId.has(ing.kk_product_id)
      ? stockByKkId.get(ing.kk_product_id)
      : (stockByCode.has(normCode) ? stockByCode.get(normCode) : null);
    const minQty = ing.kk_product_id != null ? (minByKkId.get(ing.kk_product_id) ?? 0) : 0;
    const usedToday = usedByIng.get(ing.id) || 0;
    const estRemaining = kkAvail != null ? Math.max(0, kkAvail - usedToday) : null;

    let status = 'ok';
    if (kkAvail != null) {
      if (estRemaining <= 0) { status = 'out'; outCount++; }
      else if (minQty > 0 && estRemaining <= minQty) { status = 'low'; lowCount++; }
    }

    return {
      ingredient_id: ing.id,
      code: ing.code,
      name: ing.name,
      category: ing.category,
      stock_unit: ing.stock_unit,
      recipe_unit: ing.recipe_unit,
      conversion_rate: Number(ing.conversion_rate) || 1,
      unit_cost_vnd: Number(ing.unit_cost_vnd) || 0,
      default_waste_pct: Number(ing.default_waste_pct) || 0,
      kk_product_id: ing.kk_product_id,
      kk_avail_qty: kkAvail != null ? r3(kkAvail) : null,
      bom_used_today: r3(usedToday),
      est_remaining_qty: estRemaining != null ? r3(estRemaining) : null,
      min_qty: r3(minQty),
      status,
      affected_items: itemsByIng.get(ing.id) || [],
    };
  });

  return {
    branch_id: branchId,
    business_date: businessDate,
    kk_connected: hasKkStock,
    out_count: outCount,
    low_count: lowCount,
    items,
  };
}

export async function getBomVariance(db, { branchId, from, to }) {
  const today = getBusinessDate();
  const f = isValidYmd(from) ? from : addDaysYmd(today, -6);
  const t = isValidYmd(to) ? to : today;

  const theoRows = await db.all(
    `SELECT l.ingredient_id, i.code, i.name, i.category, i.stock_unit, i.kk_product_id,
            SUM(l.used_stock_qty) AS theoretical_qty,
            SUM(l.used_stock_qty * l.unit_cost_vnd) AS theoretical_cost_vnd
     FROM bep_bom_usage_log l
     JOIN bep_ingredients i ON i.id = l.ingredient_id
     WHERE l.branch_id = ? AND l.business_date >= ? AND l.business_date <= ?
     GROUP BY l.ingredient_id, i.code, i.name, i.category, i.stock_unit, i.kk_product_id
     ORDER BY theoretical_cost_vnd DESC`,
    branchId, f, t,
  );

  const hasKkCloses = await tableExists(db, 'kk_closes');
  const actualByKkId = new Map();
  if (hasKkCloses) {
    const aRows = await db.all(
      `SELECT product_id, SUM(used_qty) AS actual_qty, SUM(used_qty * price) AS actual_cost_vnd
       FROM kk_closes
       WHERE branch_id = ? AND date >= ? AND date <= ?
       GROUP BY product_id`,
      branchId, f, t,
    );
    for (const r of aRows) {
      actualByKkId.set(r.product_id, { qty: Number(r.actual_qty) || 0, cost: Number(r.actual_cost_vnd) || 0 });
    }
  }

  const allIngs = await db.all('SELECT id, code, name, category, stock_unit, unit_cost_vnd, kk_product_id FROM bep_ingredients WHERE active = true ORDER BY name');
  const theoById = new Map(theoRows.map(r => [r.ingredient_id, r]));

  const rows = [];
  for (const ing of allIngs) {
    const theo = theoById.get(ing.id);
    const act = ing.kk_product_id != null ? actualByKkId.get(ing.kk_product_id) : null;
    if (!theo && !act) continue;
    const theoQty = Number(theo?.theoretical_qty) || 0;
    const theoCost = Math.round(Number(theo?.theoretical_cost_vnd) || 0);
    const actQty = act ? act.qty : null;
    const actCost = act ? Math.round(act.cost) : null;
    const diffQty = actQty != null ? actQty - theoQty : null;
    const diffPct = actQty != null && theoQty > 0 ? r1(((actQty - theoQty) / theoQty) * 100) : null;
    rows.push({
      ingredient_id: ing.id,
      code: ing.code,
      name: ing.name,
      category: ing.category,
      stock_unit: ing.stock_unit,
      theoretical_qty: r3(theoQty),
      theoretical_cost_vnd: theoCost,
      actual_qty: actQty != null ? r3(actQty) : null,
      actual_cost_vnd: actCost,
      variance_qty: diffQty != null ? r3(diffQty) : null,
      variance_pct: diffPct,
    });
  }

  return { branch_id: branchId, from: f, to: t, kk_closes_connected: hasKkCloses, rows };
}

export async function syncIngredientsFromKk(db, branchId = null) {
  if (!await tableExists(db, 'kk_products')) {
    return { synced: 0, kk_connected: false, message: 'Chưa tìm thấy bảng kk_products' };
  }
  const kkRows = branchId
    ? await db.all(
        `SELECT id, branch_id, code, name, unit, price, category
         FROM kk_products
         WHERE active = 1 AND (branch_id IS NULL OR branch_id = ?)
         ORDER BY (branch_id IS NOT NULL), id`,
        branchId,
      )
    : await db.all(
        `SELECT id, branch_id, code, name, unit, price, category
         FROM kk_products WHERE active = 1 ORDER BY (branch_id IS NOT NULL), id`,
      );
  let synced = 0;
  const seen = new Set();
  for (const p of kkRows) {
    const code = String(p.code || `KK-${p.id}`).trim().toUpperCase();
    if (seen.has(code)) continue;
    seen.add(code);
    const u = String(p.unit || 'kg').trim().toLowerCase();
    let recipeUnit = p.unit || 'g';
    let conv = 1;
    if (u === 'kg') { recipeUnit = 'g'; conv = 1000; }
    else if (u === 'lít' || u === 'lit' || u === 'l') { recipeUnit = 'ml'; conv = 1000; }
    else if (u === 'thùng' || u === 'thung') { recipeUnit = 'lon'; conv = 24; }

    const ex = await db.get('SELECT id FROM bep_ingredients WHERE kk_product_id = ? OR code = ?', p.id, code);
    if (ex) {
      await db.run(
        `UPDATE bep_ingredients
         SET name = ?, category = ?, stock_unit = ?, unit_cost_vnd = ?, kk_product_id = ?, active = true, updated_at = now()
         WHERE id = ?`,
        p.name, p.category || 'Kho Tổng', p.unit || 'kg', Number(p.price) || 0, p.id, ex.id,
      );
    } else {
      await db.run(
        `INSERT INTO bep_ingredients
          (code, name, category, stock_unit, recipe_unit, conversion_rate, unit_cost_vnd, default_waste_pct, kk_product_id, active)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, true)`,
        code, p.name, p.category || 'Kho Tổng', p.unit || 'kg', recipeUnit, conv, Number(p.price) || 0, p.id,
      );
    }
    synced++;
  }
  return { synced, kk_connected: true };
}
