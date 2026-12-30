// 4 hoàn toàn độc lập — 100% chuẩn giao diện & UX của từng hệ thống KDS top đầu thế giới:
//   1. Fresh KDS (.fk-*)   — Dark Slate Chrome + Masonry White Cards + Circle Strike + Right Item Summary
//   2. Toast KDS (.tk-*)   — Dark Cockpit + Orange Underline Tabs + 2-Line Steel-Blue Headers + Row Fill + Horizontal All-Day
//   3. Square KDS (.sq-*)  — Apple Minimal Pure White + 2 Tabs (Đang làm | Đã xong) + Soft Headers + Full-Width #006AFF Complete
//   4. QSR CSK (.qsr-*)    — Industrial Steel Fixed 4×2 8-Slot Matrix + Yellow Focus Cursor + KP-7500 Virtual Bump Bar

export function renderBrandSwitcherBar(state, nowClock = '') {
  const brand = state.kdsBrand;
  return `<div class="kds-sw-bar" role="tablist" aria-label="Chọn 1 trong 4 app KDS độc lập">
    <span class="kds-sw-lbl">App KDS:</span>
    <button class="${brand === 'fresh' ? 'active' : ''}" data-set-brand="fresh">Fresh KDS</button>
    <button class="${brand === 'toast' ? 'active' : ''}" data-set-brand="toast">Toast KDS</button>
    <button class="${brand === 'square' ? 'active' : ''}" data-set-brand="square">Square KDS</button>
    <button class="${brand === 'qsr' ? 'active' : ''}" data-set-brand="qsr">QSR CSK</button>
    ${brand === 'square' && nowClock ? `<span class="kds-sw-clock">${nowClock}</span>` : ''}
  </div>`;
}

function getTicketMeta(tk, rowStationFilter) {
  const rows = rowStationFilter ? tk.rows.filter(r => rowStationFilter.includes(r.station)) : tk.rows;
  const activeRows = rows.filter(r => r.kds_status !== 'da_len');
  const doneRows = rows.filter(r => r.kds_status === 'da_len');
  if (!activeRows.length) return null;
  const startAt = activeRows.reduce((min, it) => {
    const cur = it.fired_at || it.created_at;
    return Date.parse(cur) < Date.parse(min) ? cur : min;
  }, activeRows[0].fired_at || activeRows[0].created_at);
  return {
    rows,
    activeRows,
    doneRows,
    totalCount: activeRows.length + doneRows.length,
    startAt,
    progressPct: Math.round((doneRows.length / (activeRows.length + doneRows.length)) * 100),
  };
}

/* =====================================================================
   1. FRESH KDS — Standalone Renderer (.fk-*)
   ===================================================================== */
function renderFreshCard(ctx, tk, { isExpo = false, rowStationFilter = null } = {}) {
  const { state, esc, fmtTimer, getTicketTone, I, STATION_SHORT } = ctx;
  const meta = getTicketMeta(tk, rowStationFilter);
  if (!meta) return '';
  const { rows, doneRows, totalCount, startAt, progressPct } = meta;
  const tone = getTicketTone(startAt, false);
  const hasHl = state.kdsHighlight && rows.some(r => r.item_name === state.kdsHighlight);
  const heldStations = [...new Set(tk.heldItems.map(h => STATION_SHORT[h.station] || h.station))].join(', ');
  const showStripe = state.station === 'all' || isExpo;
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
      <button class="fk-thead-bump" data-bump-round="${tk.round_id}" data-bump-st="${bumpStAttr}" title="Chạm để xong cả phiếu">
        <div class="fk-thead-left">
          <div class="fk-tname">${esc(tk.table_name)} <span class="fk-round">#${tk.round_no}</span></div>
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
        return `<button class="fk-item ${stripeCls} ${done ? 'done' : ''} ${isHl ? 'hl' : ''}" data-strike-item="${r.id}" data-cur-st="${r.kds_status}" data-round-id="${tk.round_id}">
          <span class="fk-chk">${done ? I.check : ''}</span>
          <span class="fk-qty ${Number(r.qty) > 1 ? 'multi' : ''}">${r.qty}</span>
          <span class="fk-item-body">
            <span class="fk-item-name">${esc(r.item_name)}</span>
            ${r.variant_label && r.variant_label !== 'Tiêu chuẩn' && !r.is_combo_child ? `<span class="fk-sub-var">${esc(r.variant_label)}</span>` : ''}
            ${r.modifier_text ? `<span class="fk-mod">• ${esc(r.modifier_text)}</span>` : ''}
            ${r.note ? `<span class="fk-note">! ${esc(r.note)}</span>` : ''}
          </span>
        </button>`;
      }).join('')}
    </div>
  </article>`;
}

export function renderFreshKds(ctx, { activeTickets, heldTickets, groups, activeItemQty, duyetBadge, counts, heldCount, metrics }) {
  const { state, esc, fmtDuration, fmtTimer, getTicketTone, I, STATION_LABELS } = ctx;
  const isExpo = state.station === 'expo';
  const stBtn = (id, label, cnt) => `<button class="fk-st-tab ${state.station === id ? 'active' : ''}" data-station="${id}">${label}${cnt != null ? ` <span class="fk-st-cnt">${cnt}</span>` : ''}</button>`;
  const viewBtn = (id, ico, label) => `<button class="${state.kdsView === id ? 'active' : ''}" data-kds-view="${id}" title="${label}" aria-label="${label}">${ico}</button>`;

  let boardHtml = '';
  if (!activeTickets.length) {
    boardHtml = `<div class="fk-empty"><div class="fk-empty-ico">✓</div><div class="fk-empty-title">Bếp đang trống</div><div class="fk-empty-sub">${heldTickets.length ? `Đang có ${heldTickets.length} phiếu giữ (Hold).` : 'Sẵn sàng đón đơn mới.'}</div>${heldTickets.length ? `<button class="b-btn primary" style="margin-top:12px" data-kds-panel="holds">${I.fire} Mở danh sách Giữ</button>` : ''}</div>`;
  } else if (state.kdsView === 'grouped' && !isExpo) {
    boardHtml = `<div class="fk-grid-batch">${groups.map(g => {
      const tone = getTicketTone(g.oldest_at, false);
      const targetIds = g.not_started_ids.length ? g.not_started_ids : g.ids;
      const nextSt = g.not_started_ids.length ? 'dang_lam' : 'da_len';
      const btnLbl = g.not_started_ids.length ? `▶ Làm tất cả (${g.not_started_ids.length})` : `✓ Lên tất cả (${g.ids.length})`;
      return `<article class="fk-ticket fk-${tone}">
        <div class="fk-thead"><div class="fk-thead-bump" style="cursor:default"><div class="fk-thead-left"><div class="fk-tname">${g.total_qty}× ${esc(g.item_name)}</div><div class="fk-tmeta">${esc(STATION_LABELS[g.station] || g.station)} · ${g.ids.length} phiếu</div></div><span class="fk-timer" data-timer-from="${esc(g.oldest_at)}">${fmtTimer(g.oldest_at)}</span></div></div>
        <div class="fk-items" style="padding:10px 12px"><div class="fk-grp-mods">${[...g.mods.entries()].map(([mk, q]) => `<div class="fk-grp-mod-row"><strong>${q}×</strong> ${esc(mk)}</div>`).join('')}</div><div class="fk-grp-tables">${[...g.tables.entries()].map(([tb, q]) => `<span class="fk-tbl-chip">${esc(tb)} ×${q}</span>`).join('')}</div></div>
        <div class="fk-tfoot"><button class="fk-fbtn ${nextSt === 'dang_lam' ? 'soft' : 'bump'}" style="width:100%" data-kds-batch="${targetIds.join(',')}" data-next-st="${nextSt}">${btnLbl}</button></div>
      </article>`;
    }).join('')}</div>`;
  } else if (state.kdsView === 'split' && !isExpo) {
    const r1 = activeTickets.map(tk => renderFreshCard(ctx, tk, { rowStationFilter: ['bep_nuong', 'bep_nong'] })).filter(Boolean).join('');
    const r2 = activeTickets.map(tk => renderFreshCard(ctx, tk, { rowStationFilter: ['bep_lau', 'bar'] })).filter(Boolean).join('');
    boardHtml = `<div class="fk-split"><section class="fk-split-band"><div class="fk-split-head">BẾP NƯỚNG &amp; BẾP NÓNG</div><div class="fk-rail-classic">${r1 || '<div class="fk-split-empty">Trống</div>'}</div></section><section class="fk-split-band"><div class="fk-split-head">BẾP LẨU &amp; QUẦY BAR</div><div class="fk-rail-classic">${r2 || '<div class="fk-split-empty">Trống</div>'}</div></section></div>`;
  } else if (state.kdsView === 'classic' && !isExpo) {
    boardHtml = `<div class="fk-rail-classic">${activeTickets.map(tk => renderFreshCard(ctx, tk)).join('')}</div>`;
  } else {
    boardHtml = `<div class="fk-grid-tiled">${activeTickets.map(tk => renderFreshCard(ctx, tk, { isExpo })).join('')}</div>`;
  }

  const sidebarHtml = (state.kdsSummaryOpen && state.kdsView !== 'grouped' && groups.length) ? `<aside class="fk-sidebar">
    <div class="fk-side-head"><span>Tổng món</span><span class="fk-side-total">${activeItemQty}</span></div>
    <div class="fk-side-list">${groups.map(g => `<button class="fk-side-item ${getTicketTone(g.oldest_at, false)} ${state.kdsHighlight === g.item_name ? 'active' : ''}" data-kds-hl="${esc(g.item_name)}"><span class="fk-side-qty">${g.total_qty}</span><span class="fk-side-name">${esc(g.item_name)}</span></button>`).join('')}</div>
  </aside>` : '';

  const hlBanner = state.kdsHighlight ? `<div class="fk-hl-banner"><span>Đang lọc món: <strong>${esc(state.kdsHighlight)}</strong></span><button data-kds-hl="${esc(state.kdsHighlight)}">Bỏ chọn ×</button></div>` : '';

  return `<div class="fk-root">
    ${renderBrandSwitcherBar(state)}
    <header class="fk-top">
      <div class="fk-top-row1">
        <div class="fk-top-brand">
          ${state.kdsFullscreen
            ? `<button class="fk-nav-back" data-toggle-full="1">${I.back}<span>Thoát</span></button>`
            : `<button class="fk-nav-back" data-tab="duyet">${I.back}<span class="fk-desk-lbl">Quản lý</span>${duyetBadge ? `<span class="fk-cnt red">${duyetBadge}</span>` : ''}</button>`}
          <span class="fk-brand-txt">Fresh KDS</span>
        </div>
        <div class="fk-top-actions">
          <div class="fk-views fk-desk-views">
            ${viewBtn('tiled', I.tiled, 'Lưới')}${viewBtn('classic', I.classic, 'Ngang')}${viewBtn('split', I.split, 'Chia đôi')}${viewBtn('grouped', I.batch, 'Gom')}
          </div>
          <button class="fk-act-btn ${heldCount ? 'held-hot' : ''}" data-kds-panel="holds" aria-label="Phiếu đang giữ">${I.hold}<span class="fk-vlabel">Giữ</span>${heldCount ? `<span class="fk-cnt indigo">${heldCount}</span>` : ''}</button>
          <button class="fk-act-btn" data-kds-panel="recall" aria-label="Gọi lại phiếu">${I.recall}<span class="fk-vlabel">Gọi lại</span>${metrics.recall_rounds_count ? `<span class="fk-cnt">${metrics.recall_rounds_count}</span>` : ''}</button>
          <button class="fk-icon-btn ${state.kdsSummaryOpen ? 'active' : ''}" data-toggle-summary="1" aria-label="Tổng món">${I.sidebar}</button>
          <button class="fk-icon-btn ${state.kdsPanel === 'settings' ? 'active' : ''}" data-kds-panel="settings" aria-label="Cài đặt">${I.settings}</button>
          <button class="fk-icon-btn fk-desk-only" data-toggle-full="1" aria-label="Toàn màn hình">${state.kdsFullscreen ? I.exitFull : I.full}</button>
        </div>
      </div>
      <div class="fk-top-stations">
        <div class="fk-stations">${stBtn('all', 'Tất cả', counts.total || 0)}${stBtn('bep_nuong', 'Nướng', counts.bep_nuong || 0)}${stBtn('bep_nong', 'Nóng', counts.bep_nong || 0)}${stBtn('bep_lau', 'Lẩu', counts.bep_lau || 0)}${stBtn('bar', 'Bar', counts.bar || 0)}${stBtn('expo', 'Expo', activeTickets.length)}</div>
        <button class="fk-mob-view" data-kds-view="${state.kdsView === 'grouped' ? 'tiled' : 'grouped'}">${state.kdsView === 'grouped' ? `${I.tiled}<span>Phiếu</span>` : `${I.batch}<span>Gom</span>`}</button>
      </div>
    </header>
    <div class="fk-mob-kpi"><span><strong>${activeTickets.length}</strong> phiếu · <strong>${activeItemQty}</strong> món</span><span>TB <strong>${fmtDuration(metrics.avg_ticket_sec)}</strong></span><span>Xong <strong>${metrics.completed_today || 0}</strong></span><span class="${metrics.overdue_count ? 'late' : ''}">Trễ <strong>${metrics.overdue_count || 0}</strong></span></div>
    ${hlBanner}
    <div class="fk-workspace ${sidebarHtml ? 'with-side' : ''}"><div class="fk-board">${boardHtml}</div>${sidebarHtml}</div>
    <footer class="fk-status-bar">
      <div class="fk-kpis"><span>Đang mở: <strong>${activeTickets.length} phiếu (${activeItemQty} món)</strong></span><span>TB ra món: <strong>${fmtDuration(metrics.avg_ticket_sec)}</strong></span><span>Đã xong: <strong>${metrics.completed_today || 0} món</strong></span><span class="${metrics.overdue_count ? 'fk-kpi-late' : ''}">Quá hạn: <strong>${metrics.overdue_count || 0}</strong></span></div>
      <button class="fk-status-recall" data-kds-panel="recall">${I.recall} Gọi lại phiếu</button>
    </footer>
  </div>`;
}

/* =====================================================================
   2. TOAST KDS — 100% Standalone Authentic Toast New KDS Experience (.tk-*)
   ===================================================================== */
export function renderToastKds(ctx, { activeTickets, heldTickets, groups, activeItemQty, duyetBadge, counts, heldCount, metrics }) {
  const { state, esc, fmtDuration, fmtTimer, getTicketTone, I, STATION_SHORT } = ctx;
  const stTab = (id, label, cnt) => `<button class="tk-tab ${state.station === id ? 'active' : ''}" data-station="${id}">${label}${cnt != null ? ` <span>${cnt}</span>` : ''}</button>`;

  const allDayHtml = (state.kdsSummaryOpen && groups.length)
    ? `<div class="tk-allday">
        <span class="tk-ad-title">ALL DAY <b>${activeItemQty}</b></span>
        ${groups.map(g => `<button class="tk-ad-chip ${state.kdsHighlight === g.item_name ? 'active' : ''}" data-kds-hl="${esc(g.item_name)}"><b>${g.total_qty}</b><span>${esc(g.item_name)}</span></button>`).join('')}
      </div>`
    : '';

  const hlBanner = state.kdsHighlight ? `<div class="tk-hl-bar"><span>Highlighting: <strong>${esc(state.kdsHighlight)}</strong></span><button data-kds-hl="${esc(state.kdsHighlight)}">Clear ×</button></div>` : '';

  const cardsHtml = activeTickets.length ? activeTickets.map(tk => {
    const meta = getTicketMeta(tk, null);
    if (!meta) return '';
    const { rows, doneRows, totalCount, startAt } = meta;
    const tone = getTicketTone(startAt, false);
    const hasHl = state.kdsHighlight && rows.some(r => r.item_name === state.kdsHighlight);
    const heldStations = [...new Set(tk.heldItems.map(h => STATION_SHORT[h.station] || h.station))].join(', ');
    return `<article class="tk-card tk-${tone} ${hasHl ? 'hl' : ''}" data-round-card="${tk.round_id}">
      <div class="tk-head">
        <div class="tk-head-r1">
          <div class="tk-head-title"><strong>${esc(tk.table_name)}</strong><span>#${tk.round_no}</span></div>
          <div class="tk-head-right">
            <span class="tk-timer" data-timer-from="${esc(startAt)}">${fmtTimer(startAt)}</span>
            <button class="tk-more" data-ticket-menu="${tk.round_id}" aria-label="Menu phiếu">⋮</button>
          </div>
        </div>
        <div class="tk-head-r2"><span>Tại bàn · ${esc(tk.area)}</span><span>${doneRows.length}/${totalCount} xong</span></div>
      </div>
      ${tk.heldItems.length ? `<div class="tk-held-row"><span>${I.hold} ${tk.heldItems.length} món giữ (${esc(heldStations)})</span><button data-hold-round="${tk.round_id}" data-hold-val="0">FIRE</button></div>` : ''}
      ${tk.round_note ? `<div class="tk-note-bar">${esc(tk.round_note)}</div>` : ''}
      <div class="tk-items">
        ${rows.map(r => {
          const done = r.kds_status === 'da_len';
          const isHl = state.kdsHighlight && r.item_name === state.kdsHighlight;
          return `<button class="tk-item ${done ? 'done' : ''} ${isHl ? 'hl' : ''}" data-strike-item="${r.id}" data-cur-st="${r.kds_status}" data-round-id="${tk.round_id}">
            <span class="tk-qty ${Number(r.qty) > 1 ? 'multi' : ''}">${r.qty}</span>
            <span class="tk-ibody">
              <span class="tk-iname">${done ? '<b class="tk-okmark">✓</b> ' : ''}${esc(r.item_name)}</span>
              ${r.variant_label && r.variant_label !== 'Tiêu chuẩn' && !r.is_combo_child ? `<span class="tk-var">${esc(r.variant_label)}</span>` : ''}
              ${r.modifier_text ? `<span class="tk-mod">${esc(r.modifier_text)}</span>` : ''}
              ${r.note ? `<span class="tk-inote">NOTE: ${esc(r.note)}</span>` : ''}
            </span>
          </button>`;
        }).join('')}
      </div>
      <button class="tk-fulfill" data-bump-round="${tk.round_id}">${I.check}<span>HOÀN TẤT PHIẾU</span></button>
    </article>`;
  }).join('') : `<div class="tk-empty">All caught up — chưa có phiếu đang chờ${heldTickets.length ? ` (${heldTickets.length} phiếu giữ)` : ''}.</div>`;

  return `<div class="tk-root">
    ${renderBrandSwitcherBar(state)}
    <header class="tk-top">
      <div class="tk-top-main">
        <div class="tk-top-left">
          <button class="tk-back" data-tab="duyet">${I.back}${duyetBadge ? `<span class="tk-badge-red">${duyetBadge}</span>` : ''}</button>
          <span class="tk-logo-dot"></span>
          <span class="tk-wordmark">toast</span>
        </div>
        <div class="tk-top-right">
          <button class="tk-ctl ${state.kdsSummaryOpen ? 'on' : ''}" data-toggle-summary="1">All Day</button>
          <button class="tk-ctl ${heldCount ? 'held' : ''}" data-kds-panel="holds">Giữ${heldCount ? ` <b>${heldCount}</b>` : ''}</button>
          <button class="tk-ctl" data-kds-panel="recall">Vừa xong${metrics.recall_rounds_count ? ` <b>${metrics.recall_rounds_count}</b>` : ''}</button>
          <button class="tk-ctl icon" data-kds-panel="settings" aria-label="Cài đặt">⋮</button>
        </div>
      </div>
      <nav class="tk-tabs">
        ${stTab('all', 'Tất cả', counts.total || 0)}${stTab('bep_nuong', 'Nướng', counts.bep_nuong || 0)}${stTab('bep_nong', 'Nóng', counts.bep_nong || 0)}${stTab('bep_lau', 'Lẩu', counts.bep_lau || 0)}${stTab('bar', 'Bar', counts.bar || 0)}${stTab('expo', 'Expo', activeTickets.length)}
      </nav>
    </header>
    ${allDayHtml}
    ${hlBanner}
    <main class="tk-canvas"><div class="tk-grid">${cardsHtml}</div></main>
    <footer class="tk-foot">
      <div class="tk-foot-kpi"><span>Mở <b>${activeTickets.length}</b> (${activeItemQty} món)</span><span>TB <b>${fmtDuration(metrics.avg_ticket_sec)}</b></span><span>Xong <b>${metrics.completed_today || 0}</b></span></div>
      <div class="tk-foot-btns">
        <button class="tk-fbtn orange" data-toggle-summary="1">All Day</button>
        <button class="tk-fbtn" data-kds-panel="recall">↩ Recall</button>
      </div>
    </footer>
  </div>`;
}

/* =====================================================================
   3. SQUARE KDS — 100% Standalone Apple-Minimal White + #006AFF (.sq-*)
   ===================================================================== */
export function renderSquareKds(ctx, { activeTickets, heldTickets, counts, heldCount, metrics, duyetBadge }) {
  const { state, esc, fmtClock, fmtDuration, fmtTimer, getTicketTone, I, STATION_SHORT } = ctx;
  const isDone = state.sqSub === 'done';
  const recallRounds = state.kdsRecall?.rounds || [];
  const pill = (id, label, cnt) => `<button class="sq-pill ${state.station === id ? 'active' : ''}" data-station="${id}">${label} <span>${cnt}</span></button>`;

  let contentHtml = '';
  if (isDone) {
    contentHtml = recallRounds.length ? `<div class="sq-grid">${recallRounds.map(r => `<article class="sq-card">
      <div class="sq-head">
        <div class="sq-head-r1"><span class="sq-type done">Đã xong</span><span class="sq-timer">${fmtDuration(r.duration_sec)}</span></div>
        <div class="sq-title-row"><strong>${esc(r.table_name)} · #${r.round_no}</strong><span>Xong lúc ${fmtClock(r.completed_at)}</span></div>
      </div>
      <div class="sq-items">${r.items.map(it => `<div class="sq-item static"><span class="sq-qty">${it.qty}</span><span class="sq-ibody"><span class="sq-iname">${esc(it.item_name)}</span></span></div>`).join('')}</div>
      <div class="sq-foot"><button class="sq-btn outline" data-recall-round="${r.round_id}">${I.recall} Gọi lại phiếu</button></div>
    </article>`).join('')}</div>` : `<div class="sq-empty">Chưa có phiếu hoàn thành hôm nay.</div>`;
  } else {
    contentHtml = activeTickets.length ? `<div class="sq-grid">${activeTickets.map(tk => {
      const meta = getTicketMeta(tk, null);
      if (!meta) return '';
      const { rows, activeRows, doneRows, totalCount, startAt } = meta;
      const tone = getTicketTone(startAt, false);
      const hasHl = state.kdsHighlight && rows.some(r => r.item_name === state.kdsHighlight);
      const heldStations = [...new Set(tk.heldItems.map(h => STATION_SHORT[h.station] || h.station))].join(', ');
      return `<article class="sq-card sq-${tone} ${hasHl ? 'hl' : ''}" data-round-card="${tk.round_id}">
        <div class="sq-head">
          <div class="sq-head-r1">
            <div class="sq-meta-l"><span class="sq-type">Tại bàn</span><span class="sq-rno">#${tk.round_no}</span></div>
            <div class="sq-meta-r"><span class="sq-timer" data-timer-from="${esc(startAt)}">${fmtTimer(startAt)}</span><button class="sq-dots" data-ticket-menu="${tk.round_id}" aria-label="Tùy chọn">···</button></div>
          </div>
          <div class="sq-title-row"><strong>${esc(tk.table_name)}</strong><span>${esc(tk.area)} · ${doneRows.length}/${totalCount}</span></div>
        </div>
        ${tk.heldItems.length ? `<div class="sq-held"><span>${tk.heldItems.length} món giữ (${esc(heldStations)})</span><button data-hold-round="${tk.round_id}" data-hold-val="0">Bắn ngay</button></div>` : ''}
        ${tk.round_note ? `<div class="sq-note">${esc(tk.round_note)}</div>` : ''}
        <div class="sq-items">
          ${rows.map(r => {
            const done = r.kds_status === 'da_len';
            const isHl = state.kdsHighlight && r.item_name === state.kdsHighlight;
            return `<button class="sq-item ${done ? 'done' : ''} ${isHl ? 'hl' : ''}" data-strike-item="${r.id}" data-cur-st="${r.kds_status}" data-round-id="${tk.round_id}">
              <span class="sq-qty ${Number(r.qty) > 1 ? 'multi' : ''}">${r.qty}</span>
              <span class="sq-ibody">
                <span class="sq-iname">${esc(r.item_name)}${done ? ' <b class="sq-ck">✓</b>' : ''}</span>
                ${r.variant_label && r.variant_label !== 'Tiêu chuẩn' && !r.is_combo_child ? `<span class="sq-var">${esc(r.variant_label)}</span>` : ''}
                ${r.modifier_text ? `<span class="sq-mod">${esc(r.modifier_text)}</span>` : ''}
                ${r.note ? `<span class="sq-inote">${esc(r.note)}</span>` : ''}
              </span>
            </button>`;
          }).join('')}
        </div>
        <div class="sq-foot"><button class="sq-btn" data-bump-round="${tk.round_id}">Hoàn thành (${activeRows.length} món)</button></div>
      </article>`;
    }).join('')}</div>` : `<div class="sq-empty">Tất cả đơn đã hoàn thành.${heldTickets.length ? ` <button class="sq-link" data-kds-panel="holds">Xem ${heldTickets.length} phiếu giữ</button>` : ''}</div>`;
  }

  return `<div class="sq-root">
    ${renderBrandSwitcherBar(state, fmtClock(new Date().toISOString()))}
    <header class="sq-top">
      <div class="sq-top-l">
        <button class="sq-back" data-tab="duyet" aria-label="Quản lý">${I.back}${duyetBadge ? '<i class="sq-dot"></i>' : ''}</button>
        <div class="sq-subtabs">
          <button class="${!isDone ? 'active' : ''}" data-sq-sub="active">Đang làm (${activeTickets.length})</button>
          <button class="${isDone ? 'active' : ''}" data-sq-sub="done">Đã xong (${metrics.recall_rounds_count || 0})</button>
        </div>
      </div>
      <div class="sq-top-r">
        <button class="sq-act" data-kds-panel="summary" aria-label="Tổng món">${I.sidebar}<span>Tổng món</span></button>
        <button class="sq-ico" data-kds-panel="settings" aria-label="Cài đặt">${I.settings}</button>
      </div>
    </header>
    ${!isDone ? `<div class="sq-filters">
      ${pill('all', 'Tất cả', counts.total || 0)}${pill('bep_nuong', 'Nướng', counts.bep_nuong || 0)}${pill('bep_nong', 'Nóng', counts.bep_nong || 0)}${pill('bep_lau', 'Lẩu', counts.bep_lau || 0)}${pill('bar', 'Bar', counts.bar || 0)}
      ${heldCount ? `<button class="sq-pill held" data-kds-panel="holds">Đang giữ (${heldCount})</button>` : ''}
    </div>` : ''}
    ${state.kdsHighlight && !isDone ? `<div class="sq-hl-bar"><span>Đang lọc: <strong>${esc(state.kdsHighlight)}</strong></span><button data-kds-hl="${esc(state.kdsHighlight)}">Bỏ chọn</button></div>` : ''}
    <main class="sq-canvas">${contentHtml}</main>
  </div>`;
}

/* =====================================================================
   4. QSR CONNECTSMART KITCHEN — Fixed 4×2 8-Slot Matrix + KP-7500 Bump Bar (.qsr-*)
   ===================================================================== */
export function renderQsrKds(ctx, { activeTickets, activeItemQty, counts, heldCount, metrics, duyetBadge }) {
  const { state, esc, fmtDuration, fmtTimer, getTicketTone, I, STATION_SHORT } = ctx;
  const focusIdx = Math.min(Math.max(0, state.qsrFocusIdx || 0), Math.max(0, activeTickets.length - 1));
  const stBtn = (id, label, cnt) => `<button class="qsr-st ${state.station === id ? 'active' : ''}" data-station="${id}">${label}<b>${cnt}</b></button>`;

  const slots = [];
  for (let i = 0; i < Math.max(8, activeTickets.length); i++) {
    const tk = activeTickets[i];
    if (!tk) {
      slots.push(`<div class="qsr-empty-slot"><span>${i + 1}</span><small>TRỐNG</small></div>`);
      continue;
    }
    const meta = getTicketMeta(tk, null);
    if (!meta) continue;
    const { rows, doneRows, totalCount, startAt } = meta;
    const tone = getTicketTone(startAt, false);
    const isFocused = i === focusIdx;
    const hasHl = state.kdsHighlight && rows.some(r => r.item_name === state.kdsHighlight);
    const heldStations = [...new Set(tk.heldItems.map(h => STATION_SHORT[h.station] || h.station))].join(', ');
    slots.push(`<article class="qsr-cell qsr-${tone} ${isFocused ? 'focus' : ''} ${hasHl ? 'hl' : ''}" data-qsr-focus="${i}" data-round-card="${tk.round_id}">
      <div class="qsr-head">
        <button class="qsr-keynum" data-bump-round="${tk.round_id}" title="Bump ô ${i + 1}">${i + 1}</button>
        <div class="qsr-head-mid" data-bump-round="${tk.round_id}">
          <strong>${esc(tk.table_name)} #${tk.round_no}</strong>
          <small>${esc(tk.area)} · ${doneRows.length}/${totalCount}</small>
        </div>
        <span class="qsr-timer" data-timer-from="${esc(startAt)}">${fmtTimer(startAt)}</span>
        <button class="qsr-more" data-ticket-menu="${tk.round_id}" aria-label="Menu">···</button>
      </div>
      ${tk.heldItems.length ? `<div class="qsr-held"><span>HOLD: ${tk.heldItems.length} (${esc(heldStations)})</span><button data-hold-round="${tk.round_id}" data-hold-val="0">FIRE</button></div>` : ''}
      ${tk.round_note ? `<div class="qsr-note">** ${esc(tk.round_note)}</div>` : ''}
      <div class="qsr-items">
        ${rows.map(r => {
          const done = r.kds_status === 'da_len';
          const isHl = state.kdsHighlight && r.item_name === state.kdsHighlight;
          return `<button class="qsr-item ${done ? 'done' : ''} ${isHl ? 'hl' : ''}" data-strike-item="${r.id}" data-cur-st="${r.kds_status}" data-round-id="${tk.round_id}">
            <span class="qsr-qty ${Number(r.qty) > 1 ? 'multi' : ''}">${r.qty}</span>
            <span class="qsr-ibody">
              <span class="qsr-iname">${esc(r.item_name)}${done ? ' <b>[OK]</b>' : ''}</span>
              ${r.modifier_text ? `<span class="qsr-mod">&gt;&gt; ${esc(r.modifier_text)}</span>` : ''}
              ${r.note ? `<span class="qsr-inote">** ${esc(r.note)}</span>` : ''}
            </span>
          </button>`;
        }).join('')}
      </div>
    </article>`);
  }

  return `<div class="qsr-root">
    ${renderBrandSwitcherBar(state)}
    <header class="qsr-top">
      <div class="qsr-top-l">
        <button class="qsr-btn" data-tab="duyet">${I.back}${duyetBadge ? `<em class="qsr-alert">${duyetBadge}</em>` : ''}</button>
        <div class="qsr-sts">${stBtn('all', 'ALL', counts.total || 0)}${stBtn('bep_nuong', 'NƯỚNG', counts.bep_nuong || 0)}${stBtn('bep_nong', 'NÓNG', counts.bep_nong || 0)}${stBtn('bep_lau', 'LẨU', counts.bep_lau || 0)}${stBtn('bar', 'BAR', counts.bar || 0)}${stBtn('expo', 'EXPO', activeTickets.length)}</div>
      </div>
      <div class="qsr-top-r">
        <div class="qsr-telem"><span>OPEN<b>${activeTickets.length}</b></span><span>QTY<b>${activeItemQty}</b></span><span>AVG<b>${fmtDuration(metrics.avg_ticket_sec)}</b></span><span>DONE<b>${metrics.completed_today || 0}</b></span></div>
        <button class="qsr-btn" data-kds-panel="summary">SUMMARY</button>
        <button class="qsr-btn" data-kds-panel="settings">${I.settings}</button>
      </div>
    </header>
    <main class="qsr-matrix">${slots.join('')}</main>
    <div class="qsr-bar" aria-label="QSR KP-7500 Bump Bar">
      <div class="qsr-numkeys">
        ${activeTickets.slice(0, 8).map((tk, i) => `<button class="qsr-k qsr-k-${getTicketTone(tk.startAt, false)} ${i === focusIdx ? 'focus' : ''}" data-bump-round="${tk.round_id}"><b>${i + 1}</b><span>${esc(tk.table_code)}</span></button>`).join('')}
      </div>
      <div class="qsr-fnkeys">
        <button class="qsr-fn bump" data-qsr-bump-focused="1">✓ BUMP</button>
        <button class="qsr-fn hold" data-kds-panel="holds">HOLD ${heldCount}</button>
        <button class="qsr-fn recall" data-kds-panel="recall">RECALL</button>
      </div>
    </div>
  </div>`;
}
