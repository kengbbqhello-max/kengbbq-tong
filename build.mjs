// Dựng dist cho Cloudflare Pages: node build.mjs  (project kengbbq-tong). File tĩnh phục vụ thẳng, chỉ /api/* chạy code.
import { cpSync, mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { dashboardHtml } from './pwa.js';
rmSync('dist', { recursive: true, force: true }); mkdirSync('dist', { recursive: true });
cpSync('public', 'dist', { recursive: true });
writeFileSync('dist/dashboard.html', dashboardHtml(readFileSync('public/index.html', 'utf8'))); // trang Dashboard riêng cho icon màn hình chính
writeFileSync('dist/_routes.json', JSON.stringify({ version: 1, include: ['/api/*'], exclude: [] }, null, 1));
writeFileSync('wrangler.toml', `# Tạo tự động bởi build.mjs (không sửa tay, không đưa lên GitHub)
name = "kengbbq-tong"
pages_build_output_dir = "dist"
compatibility_date = "2025-12-01"
compatibility_flags = ["nodejs_compat"]

# Cho code chạy gần database (Supabase Tokyo), đỡ mỗi truy vấn một vòng xa
[placement]
mode = "smart"

# Hyperdrive nối tới Supabase (mã cấu hình, không phải bí mật)
[[hyperdrive]]
binding = "HYPERDRIVE"
id = "070088671a13463d8c348a61fa56b50b"
`);
console.log('Đã dựng dist');
// Font và ảnh ít đổi: điện thoại giữ 7 ngày, khỏi hỏi lại mỗi lần mở (đổi ảnh thì đặt tên mới)
writeFileSync('dist/_headers', ['/fonts/*', '/img/*', '/logo.png'].map(p => p + '\n  Cache-Control: public, max-age=604800\n').join(''));
