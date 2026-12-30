# Kẻng BBQ Cloud (`f:/hi/kengbbq-cloud`)

Monorepo hợp nhất **100% code mới nhất nhánh `main` từ 6 repo GitHub `kengbbqhello-max`** (KHÔNG chứa code POS / BOM / HĐĐT của `kengbbq-app`), chạy trên **1 Cloudflare Pages project / 1 Worker duy nhất** với **0 HTTP hop nội bộ** và **Multi-PWA 9 icon độc lập** (cài riêng trên cả iPhone & Android).

## Nguồn GitHub đã gộp (nhánh `main`)

| Thư mục | Repo GitHub gốc | Commit |
|---|---|---|
| `apps/tong` | `kengbbq-tong` | `69e5fc2` (v10.5: mã PIN riêng từng trang con + PIN chung) |
| `apps/taichinh` | `kengbbq-taichinh` | `e9042eb` (v7: nhiều nguồn thu trong ngày) |
| `apps/kiemkho` | `kengbbq-kiemkho` | `dcff6a8` (v16 + session revocation) |
| `apps/khachhang` | `kengbbq-khachhang` | `7eca79a` (booking mobile fixes, nhánh `main`) |
| `apps/nhansu` | `kengbbq-nhansu` (≡ `kengbbq-nv`) | `810c588` (auto-close +90m, chặn double-tap) |
| `apps/order` | `kengbbq-order` (≡ `kengbbq-tong-kho`) | `e060413` (product-import lock + session revocation) |
| `ui-lab/` | *(Khu vực riêng)* | Chỗ lưu bản thiết kế / UI mới không ảnh hưởng bản chạy thật |

## 8 Đường dẫn & 9 Icon PWA Độc lập

Mở từng link trên **iPhone (Safari → Thêm vào MH chính)** hoặc **Android (Chrome → Cài đặt ứng dụng)** để có icon màu riêng, đa nhiệm riêng:

- `/tong/` — **KẺNG TỔNG** (cookie `sid_hub`)
- `/tong/dashboard` — **Dashboard Tổng** (icon riêng, mở thẳng Dashboard)
- `/tc/` — **TÀI CHÍNH** (cookie `sid_tc`)
- `/kk/` — **KIỂM KHO CN** (cookie `sid_kk`)
- `/kh/` — **QL KHÁCH HÀNG** (cookie `sid_kh`)
- `/nhansu/` — **QL NHÂN SỰ** (cookie `sid_admin`, bật `geolocation=(self)`)
- `/nv/` — **KẺNG NV** (cookie `sid_staff`, bật `geolocation=(self)`)
- `/tong-kho/` — **KHO TỔNG Admin** (cookie `sid`, bật `camera=(self)`)
- `/order/` — **CHI NHÁNH ORDER** (cookie `ksid`)

## Cài đặt, Build, Kiểm thử & Demo (PGlite — KHÔNG chạm Supabase thật)

```powershell
cd f:\hi\kengbbq-cloud
npm install
npm run build
npm test
npm run demo
```

## Triển khai 1 Cloudflare Pages duy nhất (Supabase giữ nguyên 100%)

1. Tạo repo **Private** trên GitHub và đẩy toàn bộ `f:\hi\kengbbq-cloud` lên.
2. Tạo 1 Cloudflare Pages project nối vào repo đó:
   - **Build command:** `npm run build`
   - **Output directory:** `dist`
   - **Hyperdrive binding:** `HYPERDRIVE` → ID `070088671a13463d8c348a61fa56b50b`
   - **Biến môi trường (Secrets):** `SYNC_SECRET`, `SESSION_SECRET` (giữ giống hệt giá trị cũ).
3. Chạy thử ổn định trên link `kengbbq-cloud.pages.dev` trước khi chuyển mọi người từ 8 link cũ sang.
