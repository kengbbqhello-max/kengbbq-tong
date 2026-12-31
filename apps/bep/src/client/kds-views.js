// Kẻng BBQ Flagship KDS — Unified Bespoke Kitchen Display System (.kd-*)
// Designed mobile-first (360px+) and kitchen-tablet ready (768px-1440px)
// Zero visual clutter, cohesive Dark Obsidian & Porcelain Light themes.

function getTicketMeta(tk, rowStationFilter) {
  const rows = rowStationFilter ? tk.rows.filter(r => rowStationFilter.includes(r.station)) : tk.rows;
  const activeRows = rows.filter(r => r.kds_status !== 'da_len');
  const doneRows = rows.filter(r => r.kds_status === 'da_len');
  if (!activeRows.length) return null;
  const startAt = activeRows.reduce((min, it) => {
    const cur = it.fired_at || it.created_at;
    return Date.parse(cur) < Date.parse(min) ? cur : min;
  }, activeRows[0].fired_at || activeRows[0].created_at);
  const totalCount = activeRows.length + doneRows.length;
  return {
    rows,
    activeRows,
    doneRows,
    totalCount,
    startAt,
    progressPct: Math.round((doneRows.length / totalCount) * 100),
  };
}

function renderTicketCard(ctx, tk, { isExpo = false, rowStationFilter = null } = {}) {
  const { state, esc, fmtTimer, getTicketTone, I, STATION_SHORT } = ctx;
  const meta = getTicketMeta(tk, rowStationFilter);
  if (!meta) return '';
  const { rows, activeRows, doneRows, totalCount, startAt, progressPct } = meta;
  const tone = getTicketTone(startAt, false);
  const hasHl = state.kdsHighlight && rows.some(r => r.item_name === state.kdsHighlight);
  const heldStations = [...new Set(tk.heldItems.map(h => STATION_SHORT[h.station] || h.station))].join(', ');
  const showStationTag = state.station === 'all' || isExpo;
  const bumpStAttr = rowStationFilter ? rowStationFilter.join(',') : '';
  const almostDone = progressPct >= 50 || activeRows.length === 1;

  const expoStrip = isExpo ? `<div class="kd-expo">
    ${['bep_nuong', 'bep_nong', 'bep_lau', 'bar'].map(stId => {
      const info = tk.stationMap.get(stId);
      if (!info) return '';
      const cls = info.held > 0 ? 'held' : (info.active === 0 ? 'done' : 'wip');
      const txt = info.held > 0 ? `Giữ ${info.held}` : (info.active === 0 ? '✓' : `${info.done}/${info.total}`);
      return `<span class="kd-expo-pill ${cls}">${STATION_SHORT[stId]} <b>${txt}</b></span>`;
    }).join('')}
  </div>` : '';

  return `<article class="kd-card kd-${tone} ${hasHl ? 'hl' : ''}" data-round-card="${tk.round_id}">
    <div class="kd-card-accent"></div>
    <header class="kd-head">
      <div class="kd-head-main">
        <div class="kd-head-r1">
          <div class="kd-title">
            <strong>${esc(tk.table_name)}</strong>
            <span class="kd-round">#${tk.round_no}</span>
          </div>
          <div class="kd-head-r">
            <span class="kd-timer" data-timer-from="${esc(startAt)}">${fmtTimer(startAt)}</span>
            <button class="kd-dots" data-ticket-menu="${tk.round_id}" aria-label="Tùy chọn phiếu">${I.dots}</button>
          </div>
        </div>
        <div class="kd-head-r2">
          <span>${esc(tk.area)}${tk.hasNew && !isExpo ? ' · Mới' : ''}</span>
          <span class="kd-prog-txt">${doneRows.length}/${totalCount} xong</span>
        </div>
      </div>
      <div class="kd-prog"><div class="kd-prog-fill" style="width:${progressPct}%"></div></div>
    </header>
    ${expoStrip}
    ${tk.heldItems.length ? `<div class="kd-held-strip">
      <span>${I.hold} ${tk.heldItems.length} món giữ (${esc(heldStations)})</span>
      <button class="kd-fire-btn" data-hold-round="${tk.round_id}" data-hold-val="0">${I.fire} Bắn ngay</button>
    </div>` : ''}
    ${tk.round_note ? `<div class="kd-note-strip"><span>★</span><span>${esc(tk.round_note)}</span></div>` : ''}
    <div class="kd-items">
      ${rows.map(r => {
        const done = r.kds_status === 'da_len';
        const isHl = state.kdsHighlight && r.item_name === state.kdsHighlight;
        const multi = Number(r.qty) > 1;
        return `<button class="kd-item ${done ? 'done' : ''} ${isHl ? 'hl' : ''}" data-strike-item="${r.id}" data-cur-st="${r.kds_status}" data-round-id="${tk.round_id}">
          <span class="kd-qty ${multi ? 'multi' : ''}">${r.qty}</span>
          <span class="kd-ibody">
            <span class="kd-iline">
              <span class="kd-iname">${esc(r.item_name)}</span>
              ${done ? `<span class="kd-done-mark">${I.check}</span>` : (showStationTag ? `<span class="kd-st-tag">${STATION_SHORT[r.station] || r.station}</span>` : '')}
            </span>
            ${r.variant_label && r.variant_label !== 'Tiêu chuẩn' && !r.is_combo_child ? `<span class="kd-var">${esc(r.variant_label)}</span>` : ''}
            ${r.modifier_text ? `<span class="kd-mod">${esc(r.modifier_text)}</span>` : ''}
            ${r.note ? `<span class="kd-inote">Ghi chú: ${esc(r.note)}</span>` : ''}
          </span>
        </button>`;
      }).join('')}
    </div>
    <div class="kd-cfoot">
      <button class="kd-bump-btn ${almostDone ? 'ready' : ''}" data-bump-round="${tk.round_id}" data-bump-st="${bumpStAttr}">
        ${I.check}<span>${isExpo ? `Đủ món · Ra bàn` : `Hoàn tất phiếu (${activeRows.length})`}</span>
      </button>
    </div>
  </article>`;
}

function renderDoneBoard(ctx, recallRounds) {
  const { esc, fmtClock, fmtDuration, I } = ctx;
  if (!recallRounds.length) {
    return `<div class="kd-empty">
      <div class="kd-empty-ico">${I.check}</div>
      <div class="kd-empty-title">Chưa có phiếu hoàn thành</div>
      <div class="kd-empty-sub">Các phiếu vừa ra món hôm nay sẽ lưu tại đây để gọi lại trong 1 chạm.</div>
    </div>`;
  }
  return `<div class="kd-grid">
    ${recallRounds.map(r => `<article class="kd-card kd-done-card">
      <div class="kd-card-accent"></div>
      <header class="kd-head">
        <div class="kd-head-main">
          <div class="kd-head-r1">
            <div class="kd-title"><strong>${esc(r.table_name)}</strong><span class="kd-round">#${r.round_no}</span></div>
            <span class="kd-timer">${fmtDuration(r.duration_sec)}</span>
          </div>
          <div class="kd-head-r2"><span>Xong lúc ${fmtClock(r.completed_at)}</span><span>${r.items.length} món</span></div>
        </div>
      </header>
      <div class="kd-items">
        ${r.items.map(it => `<div class="kd-item static">
          <span class="kd-qty">${it.qty}</span>
          <span class="kd-ibody"><span class="kd-iname">${esc(it.item_name)}</span></span>
        </div>`).join('')}
      </div>
      <div class="kd-cfoot">
        <button class="kd-bump-btn recall" data-recall-round="${r.round_id}">${I.recall}<span>Gọi lại phiếu</span></button>
      </div>
    </article>`).join('')}
  </div>`;
}

function renderBatchBoard(ctx, groups) {
  const { esc, fmtTimer, getTicketTone, STATION_LABELS } = ctx;
  return `<div class="kd-grid">${groups.map(g => {
    const tone = getTicketTone(g.oldest_at, false);
    const targetIds = g.not_started_ids.length ? g.not_started_ids : g.ids;
    const nextSt = g.not_started_ids.length ? 'dang_lam' : 'da_len';
    const btnLbl = g.not_started_ids.length ? `Bắt đầu làm (${g.not_started_ids.length})` : `Hoàn tất tất cả (${g.ids.length})`;
    return `<article class="kd-card kd-${tone}">
      <div class="kd-card-accent"></div>
      <header class="kd-head">
        <div class="kd-head-main">
          <div class="kd-head-r1">
            <div class="kd-title"><strong>${g.total_qty}× ${esc(g.item_name)}</strong></div>
            <span class="kd-timer" data-timer-from="${esc(g.oldest_at)}">${fmtTimer(g.oldest_at)}</span>
          </div>
          <div class="kd-head-r2"><span>${esc(STATION_LABELS[g.station] || g.station)}</span><span>${g.ids.length} phiếu</span></div>
        </div>
      </header>
      <div class="kd-batch-body">
        <div class="kd-batch-mods">${[...g.mods.entries()].map(([mk, q]) => `<div class="kd-batch-row"><b>${q}×</b><span>${esc(mk)}</span></div>`).join('')}</div>
        <div class="kd-batch-tables">${[...g.tables.entries()].map(([tb, q]) => `<span class="kd-tbl-chip">${esc(tb)} ×${q}</span>`).join('')}</div>
      </div>
      <div class="kd-cfoot">
        <button class="kd-bump-btn ${nextSt === 'da_len' ? 'ready' : ''}" data-kds-batch="${targetIds.join(',')}" data-next-st="${nextSt}">${btnLbl}</button>
      </div>
    </article>`;
  }).join('')}</div>`;
}

export function renderKdsWorkspace(ctx, { activeTickets, heldTickets, groups, activeItemQty, duyetBadge, counts, heldCount, metrics }) {
  const { state, esc, fmtDuration, getTicketTone, I } = ctx;
  const isDoneTab = state.kdsSub === 'done';
  const isExpo = state.station === 'expo';
  const recallRounds = state.kdsRecall?.rounds || [];

  const stTab = (id, label, cnt) =>
    `<button class="kd-st ${state.station === id ? 'active' : ''}" data-station="${id}">${label}${cnt != null ? `<span>${cnt}</span>` : ''}</button>`;

  const viewPill = (id, label) =>
    `<button class="${state.kdsView === id ? 'active' : ''}" data-kds-view="${id}">${label}</button>`;

  let boardHtml = '';
  if (isDoneTab) {
    boardHtml = renderDoneBoard(ctx, recallRounds);
  } else if (!activeTickets.length) {
    boardHtml = `<div class="kd-empty">
      <div class="kd-empty-ico">${I.check}</div>
      <div class="kd-empty-title">Bếp đang gọn sạch</div>
      <div class="kd-empty-sub">${heldTickets.length ? `Hiện có ${heldTickets.length} phiếu đang giữ (Hold) chờ bắn.` : 'Chưa có phiếu đang chờ — sẵn sàng đón đơn mới.'}</div>
      ${heldTickets.length ? `<button class="kd-empty-cta" data-kds-panel="holds">${I.fire} Mở danh sách Giữ (${heldCount})</button>` : ''}
    </div>`;
  } else if (state.kdsView === 'grouped' && !isExpo) {
    boardHtml = renderBatchBoard(ctx, groups);
  } else if (state.kdsView === 'split' && !isExpo) {
    const r1 = activeTickets.map(tk => renderTicketCard(ctx, tk, { rowStationFilter: ['bep_nuong', 'bep_nong'] })).filter(Boolean).join('');
    const r2 = activeTickets.map(tk => renderTicketCard(ctx, tk, { rowStationFilter: ['bep_lau', 'bar'] })).filter(Boolean).join('');
    boardHtml = `<div class="kd-split">
      <section class="kd-split-band"><div class="kd-split-lbl">Bếp Nướng &amp; Bếp Nóng</div><div class="kd-rail">${r1 || '<div class="kd-split-empty">Trống</div>'}</div></section>
      <section class="kd-split-band"><div class="kd-split-lbl">Bếp Lẩu &amp; Quầy Bar</div><div class="kd-rail">${r2 || '<div class="kd-split-empty">Trống</div>'}</div></section>
    </div>`;
  } else if (state.kdsView === 'rail' && !isExpo) {
    boardHtml = `<div class="kd-rail">${activeTickets.map(tk => renderTicketCard(ctx, tk)).join('')}</div>`;
  } else {
    boardHtml = `<div class="kd-grid">${activeTickets.map(tk => renderTicketCard(ctx, tk, { isExpo })).join('')}</div>`;
  }

  const sidebarHtml = (!isDoneTab && state.kdsSummaryOpen && state.kdsView !== 'grouped' && groups.length) ? `<aside class="kd-side">
    <div class="kd-side-head">
      <div class="kd-side-title"><span>Tổng món</span><b>${activeItemQty}</b></div>
      <button class="kd-side-close" data-toggle-summary="1" aria-label="Ẩn bảng tổng món">${I.x}</button>
    </div>
    <div class="kd-side-list">
      ${groups.map(g => {
        const tone = getTicketTone(g.oldest_at, false);
        const isAct = state.kdsHighlight === g.item_name;
        return `<button class="kd-side-row ${isAct ? 'active' : ''}" data-kds-hl="${esc(g.item_name)}">
          <span class="kd-side-qty">${g.total_qty}</span>
          <span class="kd-side-name">${esc(g.item_name)}</span>
          ${tone !== 'ok' ? `<i class="kd-side-dot ${tone}"></i>` : ''}
        </button>`;
      }).join('')}
    </div>
  </aside>` : '';

  const hlBanner = (!isDoneTab && state.kdsHighlight) ? `<div class="kd-hl-bar">
    <span>Đang lọc món: <strong>${esc(state.kdsHighlight)}</strong></span>
    <button data-kds-hl="${esc(state.kdsHighlight)}">Bỏ chọn ×</button>
  </div>` : '';

  return `<div class="kd-root">
    <header class="kd-top">
      <div class="kd-top-row1">
        <div class="kd-top-l">
          ${state.kdsFullscreen
            ? `<button class="kd-back" data-toggle-full="1" aria-label="Thoát toàn màn hình">${I.back}<span class="kd-desk-txt">Thoát</span></button>`
            : `<button class="kd-back" data-tab="duyet" aria-label="Mở Duyệt và Bàn">${I.back}<span class="kd-desk-txt">Duyệt &amp; Bàn</span>${duyetBadge ? `<em class="kd-dot-red">${duyetBadge}</em>` : ''}</button>`}
          <div class="kd-subtabs" role="tablist">
            <button class="${!isDoneTab ? 'active' : ''}" data-kds-sub="active">Đang làm <b>${activeTickets.length}</b></button>
            <button class="${isDoneTab ? 'active' : ''}" data-kds-sub="done">Đã xong <b>${metrics.recall_rounds_count || 0}</b></button>
          </div>
        </div>

        <nav class="kd-sts kd-sts-desk" aria-label="Chọn khu bếp">
          ${!isDoneTab ? `${stTab('all', 'Tất cả', counts.total || 0)}${stTab('bep_nuong', 'Nướng', counts.bep_nuong || 0)}${stTab('bep_nong', 'Nóng', counts.bep_nong || 0)}${stTab('bep_lau', 'Lẩu', counts.bep_lau || 0)}${stTab('bar', 'Bar', counts.bar || 0)}${stTab('expo', 'Expo', activeTickets.length)}` : ''}
        </nav>

        <div class="kd-top-r">
          ${heldCount ? `<button class="kd-pill-act held kd-held-desk" data-kds-panel="holds">${I.hold}<span>Giữ</span><b>${heldCount}</b></button>` : ''}
          ${!isDoneTab ? `<button class="kd-pill-act sum ${state.kdsSummaryOpen ? 'on' : ''}" data-toggle-summary="1" aria-label="Tổng món">${I.sidebar}<span class="kd-lbl-lg">Tổng món</span>${activeItemQty ? `<b class="kd-sum-cnt">${activeItemQty}</b>` : ''}</button>` : ''}
          <button class="kd-ico-btn kd-desk-only" data-set-theme="${state.kdsDark ? 'light' : 'dark'}" aria-label="Đổi sáng tối" title="Đổi giao diện Sáng / Tối">${state.kdsDark ? I.sun : I.moon}</button>
          <button class="kd-ico-btn ${state.kdsPanel === 'settings' ? 'on' : ''}" data-kds-panel="settings" aria-label="Cài đặt">${I.settings}</button>
        </div>
      </div>

      ${!isDoneTab ? `<div class="kd-top-row2">
        <div class="kd-sts">
          ${stTab('all', 'Tất cả', counts.total || 0)}${heldCount ? `<button class="kd-st held" data-kds-panel="holds">${I.hold} Giữ<span>${heldCount}</span></button>` : ''}${stTab('bep_nuong', 'Nướng', counts.bep_nuong || 0)}${stTab('bep_nong', 'Nóng', counts.bep_nong || 0)}${stTab('bep_lau', 'Lẩu', counts.bep_lau || 0)}${stTab('bar', 'Bar', counts.bar || 0)}${stTab('expo', 'Expo', activeTickets.length)}
        </div>
        <button class="kd-mob-mode ${state.kdsView === 'grouped' ? 'on' : ''}" data-kds-view="${state.kdsView === 'grouped' ? 'grid' : 'grouped'}">${state.kdsView === 'grouped' ? `${I.tiled}<span>Phiếu</span>` : `${I.batch}<span>Gom</span>`}</button>
      </div>` : ''}
    </header>

    ${!isDoneTab ? `<div class="kd-mob-pulse">
      <span><b>${activeTickets.length}</b> phiếu · <b>${activeItemQty}</b> món</span>
      <span>TB <b>${fmtDuration(metrics.avg_ticket_sec)}</b></span>
      <span>Xong <b>${metrics.completed_today || 0}</b></span>
      <span class="${metrics.overdue_count ? 'late' : ''}">Trễ <b>${metrics.overdue_count || 0}</b></span>
    </div>` : ''}

    ${hlBanner}

    <div class="kd-work ${sidebarHtml ? 'with-side' : ''}">
      <main class="kd-board">${boardHtml}</main>
      ${sidebarHtml}
    </div>

    <footer class="kd-foot">
      <div class="kd-kpis">
        <span class="kd-live-dot"><i></i> Trực tuyến</span>
        <span>Đang mở <b>${activeTickets.length} phiếu · ${activeItemQty} món</b></span>
        <span>TB ra món <b>${fmtDuration(metrics.avg_ticket_sec)}</b></span>
        <span>Đã xong <b>${metrics.completed_today || 0} món</b></span>
        <span class="${metrics.overdue_count ? 'late' : ''}">Quá hạn <b>${metrics.overdue_count || 0}</b></span>
      </div>
      <div class="kd-foot-r">
        ${!isDoneTab && !isExpo ? `<div class="kd-view-seg">
          ${viewPill('grid', 'Lưới')}${viewPill('rail', 'Ngang')}${viewPill('split', 'Chia đôi')}${viewPill('grouped', 'Gom món')}
        </div>` : ''}
        <button class="kd-foot-btn" data-toggle-full="1" title="Toàn màn hình">${state.kdsFullscreen ? I.exitFull : I.full}</button>
      </div>
    </footer>
  </div>`;
}
