// Mục "Nhận định kinh doanh" của Dashboard Tổng + cảnh báo và lời khuyên cho từng chỉ số/bảng. Chỉ đọc, lời khuyên theo quy tắc cố định (so với ngưỡng), không phải AI.
// Số thô lấy từ `insights` của TÀI CHÍNH (doanh thu, giá vốn, hủy, lương, chi phí; kỳ này và kỳ trước) và bảng "Món xuất dùng" của KIỂM KHO CN.
export const DEFAULTS = { rev_day: null, food_max: 35, labor_max: 25, waste_max: 5, drop_max: 10 }; // % trừ rev_day (đ/ngày); chỉnh riêng từng chi nhánh ở bảng dash_targets
export const KEYS = Object.keys(DEFAULTS);
const r1 = n => Math.round(n * 10) / 10, fmtD = n => Math.round(n).toLocaleString('vi-VN') + ' đ';
const pct = (a, b) => (b > 0 ? r1(a / b * 100) : null), lvl = (c, ok, warn) => (c ? 'bad' : warn ? 'warn' : ok ? 'ok' : '');

// targets: Map<branchId, {key: value}>; trả về giới hạn đã gộp mặc định cho một chi nhánh
export const limitsOf = (targets, id) => ({ ...DEFAULTS, ...(targets.get(id) || {}) });

function metrics(c, p, lim, days) {
  const cogs = c.cogs_ok ? c.used + c.waste : null, rev = c.revenue;
  const food = cogs == null ? null : pct(cogs, rev), waste = c.cogs_ok && c.used > 0 ? pct(c.waste, c.used) : null, labor = pct(c.labor, rev);
  const delta = p && p.revenue > 0 ? r1((rev - p.revenue) / p.revenue * 100) : null, target = lim.rev_day ? lim.rev_day * days : null;
  const brk = cogs != null && rev > 0 && cogs < rev ? Math.round(c.opex / days / (1 - cogs / rev)) : null; // doanh thu tối thiểu mỗi ngày để không lỗ
  return { ...c, cogs, food, waste_pct: waste, labor_pct: labor, delta, target, progress: target ? Math.round(rev / target * 100) : null, rev_day: Math.round(rev / days), breakeven: brk, lim,
    s: { rev: lvl(delta !== null && delta < -lim.drop_max || (target && rev < target * .7), target ? rev >= target : delta !== null && delta >= 0, delta !== null && delta < 0 || (target && rev < target)), food: food == null ? '' : lvl(food > lim.food_max, true, food > lim.food_max * .9), labor: labor == null ? '' : lvl(labor > lim.labor_max, true, labor > lim.labor_max * .9),
      waste: waste == null ? '' : lvl(waste > lim.waste_max, true, waste > lim.waste_max * .8), net: c.net == null ? '' : lvl(c.net < 0, true, false) } };
}

// Lời khuyên cho từng cảnh báo của một chi nhánh (m: kết quả metrics)
function branchAlerts(m, days) {
  const a = [], L = m.lim, n = m.name;
  if (m.delta !== null && m.delta < -L.drop_max) a.push({ level: 'bad', text: `${n}: doanh thu giảm ${-m.delta}% so với ${days} ngày trước đó.`, advice: 'Xem khung giờ vắng khách, đọc feedback khách gần đây, thử ưu đãi giờ thấp điểm hoặc đẩy combo.' });
  if (m.target && m.revenue < m.target * .7) a.push({ level: 'warn', text: `${n}: doanh thu mới đạt ${m.progress}% mục tiêu ${days} ngày.`, advice: 'Đặt mục tiêu theo ngày cho ca trưởng, theo dõi từng ngày thay vì chờ cuối kỳ.' });
  if (m.food !== null && m.food > L.food_max) a.push({ level: 'bad', text: `${n}: giá vốn ${m.food}% doanh thu, vượt mức ${L.food_max}%.`, advice: 'Rà định lượng từng món, hàng hủy, giá nhập; đối chiếu hàng kiểm tồn bị lệch để tìm hao hụt.' });
  if (m.waste_pct !== null && m.waste_pct > L.waste_max) a.push({ level: 'warn', text: `${n}: hàng hủy bằng ${m.waste_pct}% giá trị xuất dùng, vượt mức ${L.waste_max}%.`, advice: 'Nhập ít lần hơn với hàng tươi, xem lại cách bảo quản và quy trình FIFO (hàng cũ dùng trước).' });
  if (m.id !== 9001 && m.labor_pct !== null && m.labor_pct > L.labor_max) a.push({ level: 'warn', text: `${n}: lương ${m.labor_pct}% doanh thu, vượt mức ${L.labor_max}%.`, advice: 'Bớt người giờ thấp điểm, xếp ca theo giờ cao điểm; đối chiếu giờ công với doanh thu từng ngày.' });
  if (m.net !== null && m.net < 0) a.push({ level: 'bad', text: `${n}: đang lỗ ${fmtD(-m.net)} trong ${days} ngày.`, advice: m.breakeven ? `Cần doanh thu khoảng ${fmtD(m.breakeven)}/ngày để hòa vốn (hiện ${fmtD(m.rev_day)}/ngày).` : 'Xem lại chi phí cố định và giá vốn trước.' });
  return a;
}

export function buildInsight({ sites, targets, days }) {
  const tc = sites.find(s => s.id === 'taichinh' && s.ok && s.data?.insights), kk = sites.find(s => s.id === 'kiemkho' && s.ok);
  if (!tc) return null;
  const { cur, prev } = tc.data.insights, pmap = new Map(prev.map(p => [p.id, p]));
  const ms = cur.map(c => metrics(c, pmap.get(c.id), limitsOf(targets, c.id), days));
  const sum = k => ms.reduce((t, m) => t + (m[k] || 0), 0), allOk = ms.length > 0 && ms.every(m => m.cogs_ok), prevOk = ms.every(m => pmap.get(m.id)?.revenue != null);
  const T = { id: 0, name: 'Cả chuỗi', revenue: sum('revenue'), used: sum('used'), waste: sum('waste'), labor: sum('labor'), opex: sum('opex'), cogs_ok: allOk, net: allOk ? sum('net') : null };
  const P = prevOk ? { revenue: prev.reduce((t, p) => t + p.revenue, 0) } : null, lims = ms.map(m => m.lim), allTarget = lims.length > 0 && lims.every(l => l.rev_day);
  const lim = { ...DEFAULTS, rev_day: allTarget ? lims.reduce((t, l) => t + l.rev_day, 0) : null }; // mức chung của chuỗi dùng ngưỡng mặc định
  const t = metrics(T, P, lim, days);
  const note = (level, text) => ({ level, text });
  const kpis = [
    { label: `Doanh thu (${days} ngày)`, value: t.revenue, fmt: 'vnd', delta: t.delta, progress: t.progress, status: t.s.rev, note: t.delta !== null && t.delta < -lim.drop_max ? note('bad', `Giảm ${-t.delta}% so với kỳ trước. Xem chi nhánh nào kéo xuống ở bảng bên dưới, rồi kiểm tra giờ vắng khách và feedback.`) : t.progress !== null && t.progress < 100 ? note('warn', `Mới đạt ${t.progress}% mục tiêu. Tập trung chi nhánh đang thấp nhất.`) : note('ok', t.delta !== null ? `${t.delta >= 0 ? 'Tăng' : 'Giảm'} ${Math.abs(t.delta)}% so với kỳ trước.` : 'Chưa có số kỳ trước để so sánh.') },
    { label: 'Lãi ròng', value: t.net, fmt: 'vnd', status: t.s.net, note: t.net == null ? note('warn', 'Chưa đủ dữ liệu giá vốn: cần chốt kho đều mỗi ngày.') : t.net < 0 ? note('bad', 'Đang lỗ. Xem giá vốn và chi phí cố định, và điểm hòa vốn bên cạnh.') : note('ok', `Lãi ròng ${pct(t.net, t.revenue) ?? 0}% doanh thu.`) },
    { label: 'Giá vốn / doanh thu', value: t.food, fmt: '%', status: t.s.food, note: t.food == null ? note('warn', 'Chưa đủ dữ liệu giá vốn.') : t.food > lim.food_max ? note('bad', `Vượt mức ${lim.food_max}%. Rà định lượng, hàng hủy và giá nhập.`) : note('ok', `Trong mức ${lim.food_max}%.`) },
    { label: 'Lương / doanh thu', value: t.labor_pct, fmt: '%', status: t.s.labor, note: t.labor_pct == null ? note('warn', 'Chưa có doanh thu.') : t.labor_pct > lim.labor_max ? note('warn', `Vượt mức ${lim.labor_max}%. Bớt người giờ thấp điểm, xếp ca theo giờ cao điểm.`) : note('ok', `Trong mức ${lim.labor_max}%.`) },
    { label: 'Hàng hủy / xuất dùng', value: t.waste_pct, fmt: '%', status: t.s.waste, note: t.waste_pct == null ? note('warn', 'Chưa có số xuất dùng.') : t.waste_pct > lim.waste_max ? note('warn', `Vượt mức ${lim.waste_max}%. Xem cách bảo quản và nhập hàng tươi vừa đủ.`) : note('ok', `Trong mức ${lim.waste_max}%.`) },
    { label: 'Hòa vốn mỗi ngày', value: t.breakeven, fmt: 'vnd', status: t.breakeven == null ? '' : t.rev_day < t.breakeven ? 'bad' : 'ok', note: t.breakeven == null ? note('warn', 'Chưa đủ dữ liệu để tính điểm hòa vốn.') : t.rev_day < t.breakeven ? note('bad', `Doanh thu hiện ${fmtD(t.rev_day)}/ngày, thấp hơn mức hòa vốn.`) : note('ok', `Doanh thu hiện ${fmtD(t.rev_day)}/ngày, trên mức hòa vốn.`) }];
  const cell = (v, fmt, status) => ({ v, fmt, status });
  const tables = [{ title: 'Chỉ số từng chi nhánh', wide: true, open: true, note: note('', 'Màu xanh là ổn, vàng cần theo dõi, đỏ cần xử lý. Mức mục tiêu và ngưỡng chỉnh ở nút "Đặt mục tiêu".'),
    cols: ['Chi nhánh', 'Doanh thu', 'So kỳ trước', 'Đạt mục tiêu', 'Giá vốn %', 'Lương %', 'Hàng hủy %', 'Lãi ròng', 'Hòa vốn/ngày'],
    rows: [...ms, t].map(m => [m.name, cell(m.revenue, 'vnd', m.s.rev), m.delta === null ? '—' : cell(m.delta, '%', m.delta < -m.lim.drop_max ? 'bad' : m.delta < 0 ? 'warn' : 'ok'), m.progress === null ? '—' : cell(m.progress, '%', m.progress >= 100 ? 'ok' : m.progress < 70 ? 'bad' : 'warn'),
      m.food === null ? '—' : cell(m.food, '%', m.s.food), m.labor_pct === null ? '—' : cell(m.labor_pct, '%', m.s.labor), m.waste_pct === null ? '—' : cell(m.waste_pct, '%', m.s.waste), m.net === null ? '—' : cell(m.net, 'vnd', m.s.net), m.breakeven === null ? '—' : cell(m.breakeven, 'vnd', '')]) }];
  const sold = kk?.data.tables?.find(x => x.title.startsWith('Món xuất dùng'));
  if (sold) tables.push({ ...sold, open: true, note: note('', sold.rows.length ? 'Đây là ước tính từ lượng xuất dùng (hệ thống chưa ghi bán từng món). Món xuất dùng nhiều là món bán chạy: giữ đủ tồn và thương lượng giá nhập các món này.' : 'Chưa có số xuất dùng: cần chốt kho đều mỗi ngày.') });
  const shops = ms.filter(m => m.id !== 9001), charts = [{ title: 'Doanh thu so với mục tiêu', type: 'bar', labels: ms.map(m => m.name), series: [{ name: 'Doanh thu', data: ms.map(m => m.revenue) }, { name: 'Mục tiêu', data: ms.map(m => m.target || 0) }] },
    { title: 'Giá vốn % và lương % (không gồm Kho Tổng)', type: 'bar', labels: shops.map(m => m.name), series: [{ name: 'Giá vốn %', data: shops.map(m => m.food || 0) }, { name: 'Lương %', data: shops.map(m => m.labor_pct || 0) }, { name: 'Giá vốn tối đa %', data: shops.map(m => m.lim.food_max) }] }];
  const used = kk?.data.charts?.find(x => x.title.startsWith('Giá trị xuất dùng theo ngày'));
  if (used) charts.push({ ...used, title: 'Xuất dùng mỗi ngày (ước tính bán ra)' });
  const noCogs = ms.filter(m => m.food === null && m.revenue > 0), alerts = [...ms.flatMap(m => branchAlerts(m, days)), ...(noCogs.length ? [{ level: 'warn', text: `Chưa đủ dữ liệu giá vốn: ${noCogs.map(m => m.name).join(', ')}.`, advice: 'Chi nhánh cần chốt kho đều mỗi ngày ở KIỂM KHO CN thì mới tính được giá vốn và lãi.' }] : [])].sort((a, b) => (a.level === 'bad' ? 0 : 1) - (b.level === 'bad' ? 0 : 1));
  return { id: 'nhandinh', name: 'Nhận định kinh doanh', icon: 'chart', url: '', ok: true, insight: true, data: { kpis, charts, tables, alerts, targets: ms.map(m => ({ id: m.id, name: m.name })) } };
}

// ----- lời khuyên cho từng chỉ số / bảng của các trang còn lại -----
const KPI = [
  ['kho', 'Đơn online chờ xử lý', v => v > 0, 'warn', 'Xác nhận đơn online sớm, đơn để lâu dễ bị khách hủy.'],
  ['kho', 'Hàng sắp hết', v => v > 0, 'warn', 'Lập phiếu nhập các mặt hàng này trước khi hết để không mất đơn.'],
  ['kho', 'Khách còn nợ', v => v > 0, 'warn', 'Nhắc khách thanh toán, ưu tiên khoản nợ lâu nhất.'],
  ['kho', 'Nợ nhà cung cấp', v => v > 0, 'warn', 'Lên lịch thanh toán nhà cung cấp theo hạn để giữ giá tốt.'],
  ['kho', 'Giá trị hủy', v => v > 0, 'warn', 'Xem hàng nào hủy nhiều, giảm lượng nhập hoặc đẩy bán sớm.'],
  ['nhansu', 'Đi trễ hôm nay', v => v >= 3, 'warn', 'Nhắc nhân viên và xem lại giờ vào ca, nếu trễ lặp lại thì trao đổi riêng.'],
  ['nhansu', 'Yêu cầu chờ duyệt', v => v > 0, 'warn', 'Duyệt sớm ứng lương và chấm bù để nhân viên không chờ lâu.'],
  ['nhansu', 'Điểm đánh giá', v => v < 70, 'warn', 'Điểm thấp: xem từng nhân viên bị đánh giá thấp và hỗ trợ đào tạo.'],
  ['khachhang', 'Tỉ lệ không đến', v => v > 15, 'warn', 'Gọi nhắc khách trước 2 giờ, và xin đặt cọc cho giờ cao điểm.'],
  ['khachhang', 'Điểm hài lòng', v => v < 4.2, 'warn', 'Điểm hài lòng thấp: đọc feedback gần đây để tìm món hoặc khâu phục vụ đang làm khách chưa vui.'],
  ['khachhang', 'Phản hồi "Chê"', v => v > 0, 'bad', 'Đọc từng feedback chê, xin lỗi và phản hồi khách trong ngày.'],
  ['kiemkho', 'Phiếu hủy chờ duyệt', v => v > 0, 'warn', 'Duyệt phiếu hủy sớm để tồn sổ sách đúng với thực tế.'],
  ['kiemkho', 'Mặt hàng hết tồn', v => v > 0, 'bad', 'Hết hàng là mất doanh thu: nhập bổ sung ngay hàng bán chạy.'],
  ['kiemkho', 'Hàng cần nhập', v => v > 0, 'warn', 'Lập phiếu nhập cho các hàng dưới tồn tối thiểu, ưu tiên món bán chạy.'],
  ['kiemkho', 'Chi nhánh đã chốt kho hôm nay', v => /^(\d+)\/(\d+)$/.test(v) && RegExp.$1 !== RegExp.$2, 'warn', 'Nhắc chi nhánh chốt kho cuối ngày, thiếu số này thì giá vốn và lãi không chính xác.'],
  ['taichinh', 'Số dư TK chi tiêu', v => v < 5e6, 'warn', 'Số dư thấp: nạp thêm vào TK chi tiêu để đủ mua hàng trong tuần.'],
  ['taichinh', 'Lãi ròng', v => v < 0, 'bad', 'Đang lỗ: xem giá vốn và chi phí vận hành ở bảng bên dưới.'],
];
const TBL = [
  ['nhansu', 'Đi trễ hôm nay', n => n > 0, 'warn', 'Nhân viên đi trễ hôm nay: nhắc nhở, và xem lại ca có hợp giờ đi lại không.'],
  ['nhansu', 'Yêu cầu chờ duyệt', n => n > 0, 'warn', 'Còn yêu cầu chưa duyệt, xử lý trong ngày.'],
  ['khachhang', 'Phản hồi "Chê"', n => n > 0, 'bad', 'Có khách chê: phản hồi và xử lý trước khi khách để lại đánh giá công khai.'],
  ['kiemkho', 'Hàng cần nhập', n => n > 0, 'warn', 'Các mặt hàng này dưới tồn tối thiểu, nhập bổ sung trước khi hết.'],
  ['kiemkho', 'Hàng kiểm tồn hôm nay', n => n > 0, 'warn', 'Mặt hàng chênh lệch lớn nằm ở đầu bảng: kiểm lại số đếm, nếu vẫn lệch thì tìm nguyên nhân hao hụt.'],
  ['kiemkho', 'Báo hủy chờ duyệt', n => n > 0, 'warn', 'Duyệt hoặc từ chối các phiếu hủy để số tồn đúng.'],
  ['kiemkho', 'Hàng hết tồn', n => n > 0, 'bad', 'Hàng đã hết: nhập ngay, nhất là món bán chạy.'],
  ['kiemkho', 'Hàng hủy nhiều nhất', n => n > 0, 'warn', 'Món hủy nhiều: giảm lượng nhập mỗi lần và đẩy bán sớm hàng sắp hết hạn.'],
  ['kiemkho', 'Món xuất dùng', n => n > 0, '', 'Ước tính bán ra từ xuất dùng: món xuất dùng nhiều là món bán chạy, giữ đủ tồn và thương lượng giá nhập.'],
  ['taichinh', 'Chi tiêu các chi nhánh', n => n > 0, '', 'So tổng chi tiêu với doanh thu từng chi nhánh: chi nhánh nào chi cao bất thường thì xem phân loại ở bảng bên dưới.'],
  ['taichinh', 'Theo chi nhánh', n => n > 0, '', 'Chi nhánh có lãi ròng thấp hoặc âm: xem giá vốn (kiểm kho) và chi phí vận hành.'],
  ['kho', 'Đơn online đang xử lý', n => n > 0, 'warn', 'Có đơn online đang chờ: xác nhận và giao đúng hẹn.'],
  ['kho', 'Hàng sắp hết', n => n > 0, 'warn', 'Lập phiếu nhập các mặt hàng này.'],
];
const ADV = [[/không đến/, 'Gọi nhắc khách trước 2 giờ và xin đặt cọc cho giờ cao điểm.'], [/phản hồi "Chê"|Chê/, 'Đọc từng phản hồi chê và trả lời khách trong ngày.'], [/chưa chốt kho/, 'Nhắc chi nhánh chốt kho trước khi đóng cửa.'], [/hủy hàng đang chờ duyệt|phiếu hủy/, 'Vào KIỂM KHO CN duyệt phiếu hủy.'], [/dưới tồn tối thiểu/, 'Lập phiếu nhập hàng bổ sung.'], [/chưa nhập doanh thu/, 'Nhắc chi nhánh nhập doanh thu mỗi ngày để lãi lỗ chính xác.'], [/TK chi tiêu/, 'Nạp thêm vào TK chi tiêu.'], [/lượt đi trễ|quên chấm công/, 'Nhắc nhân viên chấm công đúng giờ.'], [/chờ duyệt/, 'Xử lý sớm trong ngày.'], [/Lãi ròng.*âm/, 'Xem giá vốn và chi phí ở mục Nhận định.']];

export function addNotes(site) { // gắn `note` {level,text} vào chỉ số và bảng, và `advice` vào cảnh báo (nếu có quy tắc)
  if (!site.ok || !site.data || site.insight) return site;
  const d = site.data;
  for (const k of d.kpis || []) { const r = KPI.find(([s, l, f]) => s === site.id && String(k.label).startsWith(l) && f(typeof k.value === 'number' ? k.value : String(k.value))); if (r) { k.note = { level: r[3], text: r[4] }; k.status = r[3]; } }
  for (const t of d.tables || []) { const r = TBL.find(([s, l, f]) => s === site.id && t.title.startsWith(l) && f(t.rows.length)); if (r && !t.note) t.note = { level: r[3], text: r[4] }; }
  for (const a of d.alerts || []) { const r = ADV.find(([re]) => re.test(a.text)); if (r && !a.advice) a.advice = r[1]; }
  return site;
}
