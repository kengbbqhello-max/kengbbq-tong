// Danh sách trang quản trị trên web thật (địa chỉ Cloudflare Pages). Thêm trang mới = thêm một dòng ở đây (bản chạy trên máy dùng sites.json).
// Khi một trang chưa lên cloud, hub vẫn hiện thẻ nhưng bấm vào sẽ không mở được; đồng bộ/Dashboard của trang đó báo lỗi kết nối.
const S = (id, name, desc, icon, host, extra = {}) => ({ id, name, desc, icon, url: `https://${host}.pages.dev`, ...extra });
export const SITES = [
  { ...S('kho', 'Kho Tổng', 'Kho, nhập hàng, bán hàng, đơn các chi nhánh', 'store', 'kengbbq-tongkho'), summary_url: 'https://kengbbq-tongkho.pages.dev', scope: 'hq' },
  ...[['nhansu', 'QL Nhân Sự', 'Xếp ca, bảng công, lương, nhân viên theo từng chi nhánh', 'users', 'kengbbq-nhansu'],
    ['khachhang', 'QL Khách Hàng', 'Booking, feedback và thống kê khách theo từng chi nhánh', 'contact', 'kengbbq-khachhang'],
    ['kiemkho', 'KIỂM KHO CN', 'Nhập hàng, kiểm kho cuối ngày, xuất dùng, tồn kho và báo hủy hàng theo chi nhánh', 'box', 'kengbbq-kiemkho'],
    ['taichinh', 'TÀI CHÍNH', 'Thu chi tiền mặt, chuyển khoản, tài khoản chi tiêu, lãi gộp, lãi ròng, tồn kho theo chi nhánh', 'cash', 'kengbbq-taichinh']]
    .map(([id, name, desc, icon, host]) => S(id, name, desc, icon, host, { sync_url: `https://${host}.pages.dev`, summary_url: `https://${host}.pages.dev` })),
];
