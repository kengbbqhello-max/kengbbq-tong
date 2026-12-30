// Tạo trang xem thử "màn hình chính điện thoại" với các icon thật: node scripts/xem-thu-man-hinh.mjs → scripts/xem-thu-man-hinh.html (icon nhúng sẵn, mở thẳng bằng trình duyệt)
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'xem-thu-man-hinh.html');
const APPS = [['Kẻng Tổng', 'keng-tong/public/apple-touch-icon.png'], ['Kho Tổng', 'quan-ly-cua-hang/public/apple-touch-icon.png'], ['Khách Hàng', 'keng-kh/public/apple-touch-icon.png'], ['Nhân Sự', 'keng-nv/public-admin/apple-touch-icon.png'],
  ['Tài Chính', 'keng-taichinh/public/apple-touch-icon.png'], ['Kiểm Kho', 'keng-kiemkho/public/apple-touch-icon.png'], ['Dashboard', 'keng-tong/public/icon-dashboard-apple.png']];
const img = f => 'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, f)).toString('base64');
fs.writeFileSync(OUT, `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Xem thử màn hình chính</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#222;font-family:system-ui,sans-serif}
.phone{width:min(100vw,390px);height:min(100vh,800px);box-sizing:border-box;padding:70px 22px 30px;background:linear-gradient(160deg,#3a5a7a,#1d2c40 60%,#2c1f3a);color:#fff;display:flex;flex-direction:column}
.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:26px 8px;text-align:center;font-size:11.5px}
.grid img{width:62px;height:62px;border-radius:14px;display:block;margin:0 auto 6px;box-shadow:0 2px 8px rgba(0,0,0,.35)}
.dock{margin-top:auto;display:grid;grid-template-columns:repeat(4,1fr);padding:12px 10px;border-radius:26px;background:rgba(255,255,255,.2)}
.dock i{width:62px;height:62px;border-radius:14px;margin:auto;background:rgba(255,255,255,.35)}
.time{position:absolute;top:0}</style>
<div class="phone"><div class="grid">${APPS.map(([n, f]) => `<div><img src="${img(f)}" alt="">${n}</div>`).join('')}</div><div class="dock"><i></i><i></i><i></i><i></i></div></div></html>`);
console.log('Đã tạo scripts/xem-thu-man-hinh.html');
