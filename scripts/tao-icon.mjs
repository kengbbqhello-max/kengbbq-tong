// Tạo biểu tượng "thêm vào màn hình chính" cho từng trang quản trị từ logo.png (không cần thư viện ngoài).
//   node scripts/tao-icon.mjs            tạo lại toàn bộ icon vào thư mục public của từng trang
//   node scripts/tao-icon.mjs xem        chỉ tạo bản xem thử (1 ảnh gộp) ở scripts/xem-thu-icon.png
// Muốn đổi màu/kiểu: sửa bảng ICONS bên dưới rồi chạy lại. Hoặc thay thẳng file icon-512.png / icon-192.png / apple-touch-icon.png trong thư mục public của trang.
//   mode 'tile' : nguyên logo (nền nâu của logo) thu nhỏ, bo góc, đặt trên nền màu bg
//   mode 'key'  : tách nền nâu của logo, đặt hình logo lên nền màu bg
//   mode 'mono' : logo một màu (fg) trên nền bg
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), LOGO = path.join(ROOT, 'keng-tong/public/logo.png');
const ICONS = [
  { id: 'tong',      dir: 'keng-tong/public',          name: 'icon', mode: 'key',  bg: '#47382b' },
  { id: 'kho',       dir: 'quan-ly-cua-hang/public',   name: 'icon', mode: 'mono', bg: '#47382b', fg: '#d2b184' },
  { id: 'khachhang', dir: 'keng-kh/public',            name: 'icon', mode: 'key',  bg: '#2f4a38' },
  { id: 'nhansu',    dir: 'keng-nv/public-admin',      name: 'icon', mode: 'mono', bg: '#d2b184', fg: '#f7ecd9' },
  { id: 'nhanvien',  dir: 'keng-nv/public-staff',     name: 'icon', mode: 'tile', scale: 1 }, // logo gốc nguyên bản
  { id: 'taichinh',  dir: 'keng-taichinh/public',      name: 'icon', mode: 'key',  bg: '#12315f' },
  { id: 'kiemkho',   dir: 'keng-kiemkho/public',       name: 'icon', mode: 'mono', bg: '#c9692f', fg: '#f7ecd9' },
  { id: 'dashboard', dir: 'keng-tong/public',          name: 'icon-dashboard', mode: 'mono', bg: '#000000', fg: '#b4693f' },
];
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

// ---- PNG đọc (RGB/RGBA 8 bit, không xen kẽ) và ghi (RGB)
function readPng(buf) {
  let p = 8, w, h, ct, idat = []; while (p < buf.length) { const len = buf.readUInt32BE(p), type = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len); if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; if (d[8] !== 8 || d[12] || (ct !== 2 && ct !== 6)) throw new Error('Logo phải là PNG RGB/RGBA 8 bit'); } if (type === 'IDAT') idat.push(d); p += 12 + len; }
  const bpp = ct === 6 ? 4 : 3, raw = zlib.inflateSync(Buffer.concat(idat)), px = Buffer.alloc(w * h * 3), stride = w * bpp; let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) { const a = i >= bpp ? line[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0; let v = line[i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1; else if (f === 4) { const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; } line[i] = v & 255; }
    for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) px[(y * w + x) * 3 + k] = line[x * bpp + k]; prev = line;
  }
  return { w, h, px };
}
const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(zlib.crc32(b.subarray(4, 8 + d.length)) >>> 0, 8 + d.length); return b; };
function writePng(w, h, px) {
  const raw = Buffer.alloc(h * (w * 3 + 1)); for (let y = 0; y < h; y++) px.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// ---- vẽ icon vuông cạnh S: logo chiếm `scale` bề rộng ở giữa (chừa lề cho icon "maskable"/bo góc của điện thoại)
const logo = readPng(fs.readFileSync(LOGO)), B = [logo.px[0], logo.px[1], logo.px[2]]; // màu nền của logo lấy ở góc trên trái
const sample = (x, y) => { x = Math.min(Math.max(x, 0), logo.w - 1.001); y = Math.min(Math.max(y, 0), logo.h - 1.001); const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, o = [0, 0, 0];
  for (let k = 0; k < 3; k++) { const g = (xx, yy) => logo.px[(yy * logo.w + xx) * 3 + k]; o[k] = g(x0, y0) * (1 - fx) * (1 - fy) + g(x0 + 1, y0) * fx * (1 - fy) + g(x0, y0 + 1) * (1 - fx) * fy + g(x0 + 1, y0 + 1) * fx * fy; } return o; };
const EDGE = 12; // mép ảnh gốc có vệt lệch màu, coi như nền
const bbox = (() => { let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for (let y = EDGE; y < logo.h - EDGE; y += 2) for (let x = EDGE; x < logo.w - EDGE; x += 2) { const i = (y * logo.w + x) * 3; if (Math.hypot(logo.px[i] - B[0], logo.px[i + 1] - B[1], logo.px[i + 2] - B[2]) > 45) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } } return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 }; })();
function draw(S, { mode, bg, fg }, scale) {
  const out = Buffer.alloc(S * S * 3), N = bg ? hex(bg) : B, F = fg && hex(fg), tile = mode === 'tile', side = tile ? S * scale : S, off = (S - side) / 2, win = tile ? logo.w : bbox.w / scale, x0 = tile ? 0 : bbox.cx - win / 2, y0 = tile ? 0 : bbox.cy - win / 2, step = win / side, SS = 3, r = side * 0.18; // tile: cả logo thu nhỏ, bo góc (r); còn lại: cắt sát hình logo, hình chiếm `scale` bề rộng icon
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let acc = [0, 0, 0];
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const u = x + (sx + .5) / SS - off, v = y + (sy + .5) / SS - off; let c = N;
      if (u >= 0 && v >= 0 && u < side && v < side) {
        const sxp = x0 + u * step, syp = y0 + v * step, s = sample(sxp, syp), edge = sxp < EDGE || syp < EDGE || sxp > logo.w - EDGE || syp > logo.h - EDGE;
        if (mode === 'tile') { const dx = Math.max(r - u, u - (side - r), 0), dy = Math.max(r - v, v - (side - r), 0); c = dx * dx + dy * dy <= r * r ? s : N; }
        else { const d = Math.hypot(s[0] - B[0], s[1] - B[1], s[2] - B[2]), t = edge ? 0 : Math.min(1, d / 45); // t = độ "có hình" của điểm ảnh so với nền logo
          c = edge ? N : mode === 'mono' ? [0, 1, 2].map(k => t * F[k] + (1 - t) * N[k]) : [0, 1, 2].map(k => Math.min(255, Math.max(0, s[k] + (1 - t) * (N[k] - B[k])))); }
      }
      acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2];
    }
    for (let k = 0; k < 3; k++) out[(y * S + x) * 3 + k] = Math.round(acc[k] / (SS * SS));
  }
  return out;
}

const only = process.argv[2] === 'xem';
if (only) { // ảnh gộp để xem thử: mỗi icon 256 px, 4 cột
  const S = 256, cols = 4, rows = Math.ceil(ICONS.length / cols), W = cols * (S + 24) + 24, H = rows * (S + 24) + 24, sheet = Buffer.alloc(W * H * 3, 235);
  ICONS.forEach((ic, i) => { const px = draw(S, ic, ic.scale || (ic.mode === 'tile' ? 0.78 : 0.74)), ox = 24 + (i % cols) * (S + 24), oy = 24 + Math.floor(i / cols) * (S + 24); for (let y = 0; y < S; y++) px.copy(sheet, ((oy + y) * W + ox) * 3, y * S * 3, (y + 1) * S * 3); });
  fs.writeFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'xem-thu-icon.png'), writePng(W, H, sheet)); console.log('Đã tạo scripts/xem-thu-icon.png');
} else for (const ic of ICONS) {
  const dir = path.join(ROOT, ic.dir); if (!fs.existsSync(dir)) { console.log('Bỏ qua (không thấy thư mục):', ic.dir); continue; }
  const files = ic.name === 'icon' ? [['icon-512.png', 512], ['icon-192.png', 192], ['apple-touch-icon.png', 180]] : [[ic.name + '-512.png', 512], [ic.name + '-192.png', 192], [ic.name + '-apple.png', 180]];
  for (const [f, S] of files) fs.writeFileSync(path.join(dir, f), writePng(S, S, draw(S, ic, ic.scale || (ic.mode === 'tile' ? 0.78 : 0.74))));
  console.log('Đã tạo icon', ic.id, '→', ic.dir);
}
