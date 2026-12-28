# KẺNG BBQ TỔNG v5 (cửa vào của chuỗi)

Admin tổng đăng nhập một lần, rồi chọn trang quản trị: **Kho Tổng**, **QL Nhân Sự**, và các trang khác sau này. Mỗi trang quản trị hỏi đăng nhập riêng, có tài khoản, dữ liệu và version riêng.

Từ v2 có hai mục quản lý:
- **Chi nhánh:** tạo, sửa, tắt chi nhánh. Chi nhánh tự được gửi sang QL Nhân Sự (kèm ca làm và chức vụ mặc định).
- **Tài khoản quản lý:** tạo tài khoản cho trang QL Nhân Sự và chọn chi nhánh cho tài khoản (hoặc "Tất cả chi nhánh" cho chủ chuỗi), đổi chi nhánh, khóa, đặt lại mật khẩu. Mật khẩu chỉ gửi qua một lần, trang tổng không lưu.

Dữ liệu được đẩy sang trang con qua `POST /internal/sync` với khóa bí mật `SYNC_SECRET` (đặt cùng giá trị ở trang tổng và trang con). Gửi lỗi thì trang tổng không lưu.

## Thêm trang quản trị mới

Thêm một dòng vào `sites.json` (không cần sửa code). Trang nào có `sync_url` thì tạo được tài khoản cho trang đó:

```json
{ "id": "ten-ngan", "name": "Tên hiển thị", "desc": "Mô tả ngắn", "icon": "store", "url": "https://dia-chi-trang-do", "sync_url": "https://dia-chi-nhan-dong-bo" }
```

Tên icon lấy trong `public/icons.js`. Khi đưa lên web thật, đổi `url` và `sync_url` thành địa chỉ thật.

## Chạy

```
npm run demo     # http://localhost:3200, tài khoản demo hiện trên trang đăng nhập (cần QL Nhân Sự demo đang chạy để đồng bộ)
SYNC_SECRET=<chuoi-bi-mat> npm start   # http://localhost:3220, lần đầu tạo tài khoản tong, mật khẩu ở data/MAT-KHAU-ADMIN-TONG.txt
npm test
```

## Dashboard Tổng (v5)

Mục **Dashboard Tổng** (thẻ ghim đầu màn chọn trang, hoặc tab riêng): hub gọi song song `GET /internal/summary?days=&branch=` của từng trang có `summary_url` trong `sites.json`, kèm khóa `SYNC_SECRET`. Chỉ đọc, hub không lưu số liệu. Tự làm mới mỗi 60 giây. Có lọc Hôm nay / 7 ngày / 30 ngày và theo chi nhánh, ô "Cần chú ý" gom cảnh báo, mỗi trang một mục KPI + biểu đồ + bảng (xuất CSV mở bằng Excel, nút In / lưu PDF). Trang nào chưa chạy chỉ báo lỗi ở mục của nó.

Mỗi trang con trả cùng định dạng `{ site, kpis, charts, tables, alerts }`; thêm trang mới chỉ cần thêm `summary_url` và viết đường `/internal/summary` ở trang đó. Kho Tổng cần biến môi trường `SYNC_SECRET` (không đặt thì đường này tắt). Kho Tổng bản cloud (Cloudflare/Supabase) chưa có đường này.

Bảng trong `tables` có thể kèm `wide: true` (chiếm cả hàng, dùng cho lịch tuần) và `limit: N` (chỉ hiện N dòng đầu, nút "Xem thêm" mở đủ).

## v6: đăng nhập một lần và xác thực 2 bước
- Bấm vào một trang quản trị là hub cấp mã 30 giây (dùng một lần, ký bằng `SYNC_SECRET`), trang đó tự đăng nhập bằng tài khoản quản lý chuỗi của nó. Mỗi trang cần `GET /sso` và file `sso.js` giống hệt hub; `id` trong `sites.json` phải khớp id trang.
- Nút "Bảo mật": bật xác thực 2 bước (mã 6 số từ Google Authenticator/Authy). Đăng nhập sai 5 lần bị khóa 1 phút.
- Chạy thử: `npm run demo` ở hub và các trang con, tất cả cùng `SYNC_SECRET`. Test: `npm test`.

## v7: quản lý chi nhánh đăng nhập ở hub
- Tab "Quản lý chi nhánh" (admin tổng): tạo quản lý, chọn chi nhánh và tick các trang được vào. Hub tạo tài khoản cùng tên và mật khẩu ở từng trang đó; bỏ tick là khóa tài khoản ở trang đó.
- Quản lý đăng nhập ở hub chỉ thấy các trang được cấp; chỉ được một trang thì vào thẳng. Mọi chức năng khác của hub bị chặn (403).
- Chưa cấp được Kho Tổng (chưa có đồng bộ tài khoản). Demo: `ql1` (3 trang), `ql2` (chỉ KIỂM KHO CN, vào thẳng), mật khẩu `demo1234`.

## Dashboard Tổng: cập nhật 2026-12-11 (đã duyệt trên demo)
- Ô "Chọn Danh Mục": chọn xem một trang (Kho Tổng, QL Nhân Sự, QL Khách Hàng, KIỂM KHO CN, TÀI CHÍNH); hộp "Cần chú ý" lọc theo.
- Mỗi trang con có thêm: lịch tuần (QL Nhân Sự), hàng kiểm tồn hôm nay và hàng cần nhập (KIỂM KHO CN), chi tiêu các chi nhánh (TÀI CHÍNH).
- Các trang con chỉ trả thêm dữ liệu đọc, không đổi dữ liệu cũ. Chưa trang nào trong số này đưa lên web thật (chỉ Kho Tổng đang chạy trên cloud, và bản cloud chưa có `/internal/summary`).

## v10.1 (chờ deploy chung)
- Thông báo lỗi nằm trên cửa sổ (popover), không bị cửa sổ "Thêm quản lý" che.
- Thêm quản lý chi nhánh: tick nhiều chi nhánh một lúc, mỗi chi nhánh một tài khoản (tên đăng nhập thêm đuôi `_mã chi nhánh`).
- Tab "Quản trị tổng" (chỉ `tong` gốc): tạo/khóa/đặt lại mật khẩu tài khoản Tổng phụ toàn quyền (`/api/owners`, cả bản máy và cloud).

## v10.2 (chờ deploy chung)
- Tab "Sao lưu" (chỉ `tong` gốc): `POST /api/backup` xuất mọi bảng (bản cloud: toàn bộ bảng public của cả chuỗi, trừ phiên), trình duyệt mã hóa bằng mật khẩu rồi tải file `.kbbak`.
- Công cụ trên máy (thư mục quan-ly-cua-hang/scripts): `khoi-phuc.mjs` (khôi phục), `dat-lich-sao-luu.mjs` (đổi chu kỳ tự động). Xem README của quan-ly-cua-hang.

## v10.3 (demo, chờ duyệt deploy)
- Icon "Thêm vào màn hình chính" riêng cho từng trang (manifest + apple-touch-icon): Tổng (logo nền nâu), Kho (logo be, nền nâu), QL Khách Hàng (xanh lá đậm), QL Nhân Sự (be), Tài Chính (navy), Kiểm Kho (logo kem sáng, nền cam), Dashboard Tổng (logo màu đất, nền đen; trang `/dashboard.html` mở thẳng Dashboard).
- Tạo lại icon: `node scripts/tao-icon.mjs` (bảng ICONS trong file: đổi màu rồi chạy lại); xem thử: `node scripts/tao-icon.mjs xem`. Muốn dùng ảnh riêng: thay thẳng `icon-512.png`, `icon-192.png`, `apple-touch-icon.png` trong thư mục public của trang.
- Icon đã thêm trước đây không tự đổi: xóa icon cũ trên điện thoại rồi thêm lại.

## v10.4: Nhận định kinh doanh (2026-12-17, đã duyệt kế hoạch, chạy trên demo, chờ deploy)
- Mục "Nhận định kinh doanh" đầu Dashboard: thẻ doanh thu, lãi ròng, giá vốn %, lương %, hàng hủy %, hòa vốn/ngày, có màu xanh/vàng/đỏ, ▲▼ so với kỳ liền trước, thanh tiến độ mục tiêu, bảng chỉ số từng chi nhánh và bảng "Món xuất dùng nhiều nhất (ước tính bán ra)".
- Nút "Đặt mục tiêu" (admin tổng): mục tiêu doanh thu/ngày và ngưỡng giá vốn 35%, lương 25%, hủy 5%, doanh thu giảm 10%, riêng từng chi nhánh, để trống là mặc định. Lưu ở bảng `dash_targets` (local) / `hub_dash_targets` (cloud, chạy `supabase/03-dash-targets.sql` trước khi deploy).
- Lời khuyên là quy tắc cố định trong `insight.js` (không phải AI), gắn vào từng chỉ số, bảng và cảnh báo. Dùng chung cho bản local (`server.js`) và cloud (`src/cloud/hub.js`).
- Số thô lấy từ `insights` của TÀI CHÍNH (kỳ này và kỳ trước) và bảng "Món xuất dùng" của KIỂM KHO CN. Hạn chế: kỳ trước chưa có giá vốn (KIỂM KHO CN chỉ trả N ngày gần nhất), Kho Tổng không có doanh thu kỳ trước, "bán ra" chỉ là ước tính từ xuất dùng.
- Deploy cần cả: hub (code + SQL 03), TÀI CHÍNH (report.js, cả `src/cloud/report.js`), KIỂM KHO CN (`summary.js`, `src/cloud/summary.js`).

## v10.5: Mã PIN ở hub tổng (2026-12-28)
- PIN riêng cho từng trang con (bắt khi mở trang) và một PIN chung (sửa tài khoản, sao lưu, đặt/đổi PIN). Chỉ `tong` đặt được; mở khóa 15 phút; sai 5 lần khóa 15 phút; quản lý chi nhánh không bị hỏi.
- Chạy `supabase/09-ma-pin.sql` trước khi deploy. Quên PIN chung: `delete from public.hub_pin;`. Không chặn đăng nhập thẳng ở trang con; bản `server.js` không có PIN.
