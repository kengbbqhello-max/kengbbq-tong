import test from 'node:test';
import assert from 'node:assert/strict';
import { buildInsight, addNotes, DEFAULTS } from '../insight.js';
import { createHub } from '../server.js';

const tc = (cur, prev) => ({ id: 'taichinh', ok: true, data: { insights: { cur, prev }, kpis: [], charts: [], tables: [], alerts: [] } });
const row = o => ({ id: 1, name: 'Q1', revenue: 1000, cogs_ok: true, used: 300, waste: 20, labor: 200, opex: 500, net: 180, ...o });

test('Nhận định: tỉ lệ, so kỳ trước, mục tiêu, hòa vốn và lời khuyên', () => {
  const sites = [tc([row({}), row({ id: 2, name: 'Q3', revenue: 500, used: 300, waste: 100, labor: 200, opex: 400, net: -500 })], [{ id: 1, revenue: 2000, opex: 0, labor: 0 }, { id: 2, revenue: 500, opex: 0, labor: 0 }])];
  const targets = new Map([[1, { rev_day: 200, food_max: 30 }]]); // Q1: mục tiêu 200/ngày x 5 ngày = 1000
  const s = buildInsight({ sites, targets, days: 5 }), d = s.data;
  assert.equal(s.id, 'nhandinh'); assert.ok(s.insight);
  const rows = d.tables[0].rows, q1 = rows[0];
  assert.equal(q1[2].v, -50); assert.equal(q1[2].status, 'bad'); // doanh thu giảm 50% > ngưỡng 10%
  assert.equal(q1[3].v, 100); // đạt 100% mục tiêu
  assert.equal(q1[4].v, 32); assert.equal(q1[4].status, 'bad'); // giá vốn 32% vượt mức riêng của Q1 là 30%
  assert.equal(rows.at(-1)[0], 'Cả chuỗi');
  assert.ok(d.alerts.some(a => /Q1: doanh thu giảm 50%/.test(a.text) && a.advice));
  assert.ok(d.alerts.some(a => /Q3: đang lỗ/.test(a.text) && /hòa vốn/.test(a.advice)));
  assert.ok(d.kpis.every(k => k.label && 'note' in k));
});

test('Nhận định: thiếu dữ liệu giá vốn thì báo chưa có, không bịa số; mặc định ngưỡng', () => {
  const s = buildInsight({ sites: [tc([row({ cogs_ok: false, used: 0, waste: 0, net: null })], [])], targets: new Map(), days: 7 });
  const k = Object.fromEntries(s.data.kpis.map(x => [x.label, x]));
  assert.equal(k['Giá vốn / doanh thu'].value, null); assert.equal(k['Lãi ròng'].value, null); assert.equal(k['Hòa vốn mỗi ngày'].value, null);
  assert.ok(s.data.alerts.some(a => /Chưa đủ dữ liệu giá vốn/.test(a.text)));
  assert.equal(DEFAULTS.food_max, 35); assert.equal(buildInsight({ sites: [], targets: new Map(), days: 7 }), null);
});

test('Lời khuyên cho trang khác: gắn note vào chỉ số, bảng và cảnh báo', () => {
  const site = { id: 'kiemkho', ok: true, data: { kpis: [{ label: 'Hàng cần nhập', value: 4 }, { label: 'Mặt hàng hết tồn', value: 0 }], tables: [{ title: 'Hàng cần nhập (4 mặt hàng)', rows: [[1], [2]] }], charts: [], alerts: [{ level: 'warn', text: '3 chi nhánh chưa chốt kho hôm nay: A' }] } };
  addNotes(site); const d = site.data;
  assert.equal(d.kpis[0].status, 'warn'); assert.ok(d.kpis[0].note.text); assert.equal(d.kpis[1].note, undefined);
  assert.ok(d.tables[0].note); assert.ok(d.alerts[0].advice);
});

test('API mục tiêu: lưu riêng từng chi nhánh, trống = mặc định, giá trị sai bị từ chối', async () => {
  const { server, db } = createHub({ demo: true, syncSecret: 's', seed: ({ run }) => run("insert into branches (id, name, address) values (1, 'Q1', 'x')") });
  await new Promise(r => server.listen(0, r));
  const base = `http://localhost:${server.address().port}`; let cookie = '';
  const call = async (m, p, b) => { const r = await fetch(base + p, { method: m, headers: { 'Content-Type': 'application/json', cookie }, body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; return { status: r.status, body: await r.json().catch(() => ({})) }; };
  try {
    assert.equal((await call('GET', '/api/targets')).status, 401);
    assert.equal((await call('POST', '/api/login', { username: 'tong', password: 'demo1234' })).status, 200);
    assert.equal((await call('POST', '/api/targets', { branch_id: 1, values: { food_max: 30, rev_day: 5000000 } })).status, 200);
    let t = (await call('GET', '/api/targets')).body; assert.deepEqual(t.branches[0].values, { food_max: 30, rev_day: 5000000 }); assert.equal(t.defaults.labor_max, 25);
    await call('POST', '/api/targets', { branch_id: 1, values: { food_max: null } });
    t = (await call('GET', '/api/targets')).body; assert.deepEqual(t.branches[0].values, { rev_day: 5000000 });
    assert.equal((await call('POST', '/api/targets', { branch_id: 1, values: { food_max: 500 } })).status, 400);
    assert.equal((await call('POST', '/api/targets', { branch_id: 77, values: { food_max: 30 } })).status, 400);
  } finally { server.closeAllConnections(); server.close(); db.close(); }
});
